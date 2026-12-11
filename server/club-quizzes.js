import { coachFromRequest } from './coach-auth.js'
import { getSessionProfile } from './profile-auth.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { writeAuditLog } from './audit.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { queueCategoryPush } from './web-push.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { isQuizId, normalizeQuizDraft, QUIZ_LIMITS } from '../shared/quiz.js'

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const isId = value => typeof value === 'string' && uuid.test(value)
const fail = (status, message) => Object.assign(new Error(message), { status })
const summaryFields = 'id,title,target_groups,question_count,revision,published_at,closed_at,updated_at'
const detailFields = `${summaryFields},questions,created_by`

export function isClubQuizRequest(request) {
  return (request.method === 'GET' && request.query?.quiz !== undefined)
    || (request.method === 'POST' && ['save-quiz', 'close-quiz', 'submit-quiz'].includes(request.body?.action))
}

async function quizRequest(path, options) {
  const result = await supabaseRequest(path, options)
  if (result.ok) return result.json()
  const error = await result.json().catch(() => ({}))
  if (['PT400', 'PT404', 'PT409'].includes(error?.code)) throw fail(Number(error.code.slice(2)), error.message)
  if (['42P01', '42883', 'PGRST202', 'PGRST205'].includes(error?.code)) throw fail(503, 'Quiz behöver databasuppdatering 159.')
  throw fail(502, 'Quizet kunde inte hämtas eller sparas. Försök igen.')
}

const rpc = (name, body) => quizRequest(`rpc/club_quiz_${name}`, { method: 'POST', body: JSON.stringify(body) })

function quizSummary(row) {
  return {
    id: row.id, title: row.title, questionCount: row.question_count,
    status: row.closed_at ? 'closed' : row.published_at ? 'open' : 'draft',
    publishedAt: row.published_at, closedAt: row.closed_at,
  }
}

function coachQuiz(row) {
  return {
    ...quizSummary(row), targetGroups: row.target_groups, revision: row.revision, updatedAt: row.updated_at,
    ...(row.questions ? { questions: row.questions } : {}),
  }
}

function coachCanRead(row, setting) {
  return setting.scope === 'all' || !row.target_groups.length
    || row.target_groups.some(group => moduleAllowsGroup(setting, group))
}

async function readQuiz(id) {
  if (!isQuizId(id)) throw fail(400, 'Välj ett giltigt quiz.')
  const [row] = await quizRequest(`club_quizzes?id=eq.${id}&select=${detailFields}&limit=1`)
  if (!row) throw fail(404, 'Quizet är inte tillgängligt.')
  return row
}

async function coachDetail(id, setting) {
  const row = await readQuiz(id)
  if (!coachCanRead(row, setting)) throw fail(404, 'Quizet är inte tillgängligt.')
  const quiz = coachQuiz(row)
  const results = row.published_at
    ? await rpc('results', { p_quiz: row.id, p_groups: setting.scope === 'groups' ? setting.groupIds : null }) : null
  return { quiz, results }
}

async function swimmerDetail(id, profile, group) {
  const row = await readQuiz(id)
  if (!row.published_at || (row.target_groups.length && !row.target_groups.includes(group))) {
    throw fail(404, 'Quizet är inte tillgängligt.')
  }
  const [answer] = await quizRequest(`club_quiz_answers?quiz_id=eq.${row.id}&profile_id=eq.${profile.id}&select=answer_indices,correct_count,submitted_at&limit=1`)
  const reveal = Boolean(row.closed_at && answer)
  return {
    quiz: {
      ...quizSummary(row),
      questions: row.questions.map(question => ({
        prompt: question.prompt, options: question.options,
        ...(reveal ? { correctIndex: question.correctIndex, explanation: question.explanation } : {}),
      })),
    },
    submission: answer ? {
      submittedAt: answer.submitted_at, choices: answer.answer_indices,
      ...(reveal ? { correctCount: answer.correct_count } : {}),
    } : null,
  }
}

export async function loadSwimmerQuizCards(profile) {
  const rows = await rpc('cards', { p_profile: profile.id, p_group: trainingGroupId(profile.training_group) })
  return rows.map(row => ({ ...quizSummary(row), submittedAt: row.submitted_at }))
}

async function validateTargets(groups, setting) {
  if (setting.scope === 'groups' && (!groups.length || groups.some(group => !moduleAllowsGroup(setting, group)))) {
    throw fail(400, 'Välj träningsgrupper där Quiz är aktivt.')
  }
  if (!groups.length) return
  const active = await quizRequest(`training_groups?id=in.(${groups.join(',')})&active=eq.true&select=id`)
  if (active.length !== groups.length) throw fail(400, 'Välj aktiva träningsgrupper.')
}

async function saveQuiz(request, coach, setting) {
  const { quizId, createId, revision, draft, publish } = request.body
  if (createId != null && (quizId != null || !isQuizId(createId))) throw fail(400, 'Ogiltigt quiz-ID.')
  let data
  try { data = normalizeQuizDraft(draft, { publish: publish === true }) }
  catch (error) { throw fail(400, error.message) }
  await validateTargets(data.targetGroups, setting)
  const now = new Date().toISOString()
  const values = {
    title: data.title, target_groups: data.targetGroups, questions: data.questions, updated_at: now,
    ...(publish === true ? { published_at: now } : {}),
  }
  let path = `club_quizzes?select=${detailFields}`
  if (quizId != null) {
    const row = await readQuiz(quizId)
    if (!coachCanRead(row, setting)) throw fail(404, 'Quizet är inte tillgängligt.')
    if (row.published_at || !Number.isInteger(revision) || revision !== row.revision) {
      throw fail(409, 'Quizet har ändrats. Hämta senaste versionen och försök igen.')
    }
    path += `&id=eq.${quizId}&revision=eq.${revision}&published_at=is.null`
    values.revision = revision + 1
  } else {
    values.created_by = coach.sub
    if (createId) {
      values.id = createId
      path += '&on_conflict=id'
    }
  }
  const [saved] = await quizRequest(path, {
    method: quizId ? 'PATCH' : 'POST',
    headers: { Prefer: createId ? 'resolution=ignore-duplicates,return=representation' : 'return=representation' },
    body: JSON.stringify(values),
  })
  if (!saved && createId) {
    const existing = await readQuiz(createId)
    if (existing.created_by === coach.sub && existing.revision === 1 && !existing.closed_at
      && Boolean(existing.published_at) === (publish === true)) {
      const previous = normalizeQuizDraft({ title: existing.title, targetGroups: existing.target_groups, questions: existing.questions })
      if (JSON.stringify(previous) === JSON.stringify(data)) return coachQuiz(existing)
    }
  }
  if (!saved) throw fail(409, 'Quizet har ändrats. Hämta senaste versionen och försök igen.')
  if (publish === true) {
    queueCategoryPush({ category: 'quizzes', id: saved.id })
    await writeAuditLog(request, { eventType: 'quiz_published', role: 'coach', details: { quizId: saved.id, coachAccountId: coach.sub } })
  }
  return coachQuiz(saved)
}

async function closeQuiz(request, coach, setting) {
  const row = await readQuiz(request.body.quizId)
  if (!row.published_at || !coachCanRead(row, setting)) throw fail(404, 'Quizet är inte tillgängligt.')
  if (row.closed_at) return coachQuiz(row)
  const now = new Date(Math.max(Date.now(), Date.parse(row.published_at))).toISOString()
  const [closed] = await quizRequest(`club_quizzes?id=eq.${row.id}&closed_at=is.null&published_at=not.is.null&select=${detailFields}`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ closed_at: now, updated_at: now }),
  })
  if (!closed) return coachQuiz(await readQuiz(row.id))
  await writeAuditLog(request, { eventType: 'quiz_closed', role: 'coach', details: { quizId: row.id, coachAccountId: coach.sub } })
  return coachQuiz(closed)
}

export async function handleClubQuiz(request, response, role) {
  try {
    const coach = role === 'coach' ? coachFromRequest(request) : null
    const profile = role === 'swimmer' ? await getSessionProfile(request) : null
    if (!isId(coach?.sub) && !(isId(profile?.id) && profile.terms_accepted_at)) {
      throw fail(403, 'Logga in på ditt personliga konto för att använda Quiz.')
    }
    const { modules: { quiz: setting } } = await loadClubSettings()
    if (coach) requireModule('quiz', setting)
    else requireModule('quiz', setting, profile.training_group)

    if (request.method === 'GET') {
      const { quiz, id } = request.query
      if (quiz === 'detail') {
        return sendJson(response, 200, coach ? await coachDetail(id, setting) : await swimmerDetail(id, profile, trainingGroupId(profile.training_group)))
      }
      if (quiz !== 'list') throw fail(400, 'Välj en quizvy.')
      if (coach) {
        const rows = await rpc('library', { p_groups: setting.scope === 'groups' ? setting.groupIds : null })
        return sendJson(response, 200, { quizzes: rows.map(coachQuiz) })
      }
      return sendJson(response, 200, { quizzes: await loadSwimmerQuizCards(profile) })
    }
    const { action, quizId, choices } = request.body
    if (action === 'submit-quiz') {
      if (!profile) throw fail(403, 'Svara från din simmarprofil.')
      if (!isQuizId(quizId) || !Array.isArray(choices) || !choices.length || choices.length > QUIZ_LIMITS.questions
        || choices.some(index => !Number.isInteger(index) || index < 0 || index >= QUIZ_LIMITS.options)) {
        throw fail(400, 'Välj ett giltigt svar på varje fråga.')
      }
      const submittedAt = await rpc('submit', { p_quiz: quizId, p_profile: profile.id, p_answers: choices,
        p_groups: setting.scope === 'groups' ? setting.groupIds : null })
      return sendJson(response, 200, { submittedAt })
    }
    if (!coach) throw fail(403, 'Endast tränaren kan hantera quiz.')
    if (action === 'save-quiz') return sendJson(response, 200, { quiz: await saveQuiz(request, coach, setting) })
    if (action === 'close-quiz') return sendJson(response, 200, { quiz: await closeQuiz(request, coach, setting) })
    throw fail(400, 'Okänd quizåtgärd.')
  } catch (error) {
    if (!error.status) console.error(error)
    return sendJson(response, error.status || 500, { error: error.status ? error.message : 'Quizet kunde inte öppnas. Försök igen.' })
  }
}
