import { coachFromRequest } from './coach-auth.js'
import { getSessionProfile } from './profile-auth.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { writeAuditLog } from './audit.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { queueCategoryPush } from './web-push.js'
import { createQuizImage, quizQuestionsWithImages, validateQuizImages } from './quiz-images.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { isScored, isWritten, isQuizId, scaleOptions, textLimit, LIVE_QUIZ_CORRECT_POINTS, normalizeQuizDraft, QUIZ_LIMITS } from '../shared/quiz.js'

const fail = (status, message) => Object.assign(new Error(message), { status })
const summaryFields = 'id,title,target_groups,question_count,revision,published_at,closed_at,updated_at,live_mode,anonymous_results,cards_hidden'
const detailFields = `${summaryFields},target_profiles,questions,created_by,custom_teams`
const quizActions = new Set(['save-quiz', 'close-quiz', 'delete-quiz', 'submit-quiz', 'remind-quiz', 'upload-quiz-image', 'generate-quiz-image',
  'control-live-quiz', 'vote-live-quiz', 'join-live-lobby', 'quiz-card-visibility'])
const scopeGroups = setting => setting.scope === 'groups' ? setting.groupIds : null

export function isClubQuizRequest(request) {
  return (request.method === 'GET' && request.query?.quiz !== undefined)
    || (request.method === 'POST' && quizActions.has(request.body?.action))
}

async function quizRequest(path, options) {
  const result = await supabaseRequest(path, options)
  if (result.ok) return result.json()
  const error = await result.json().catch(() => ({}))
  if (['PT400', 'PT404', 'PT409'].includes(error?.code)) throw fail(Number(error.code.slice(2)), error.message)
  if (['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error?.code)) {
    let migration = 160
    if (path.includes('live_mode') || path.startsWith('rpc/club_quiz_live_')) migration = 161
    if (path.includes('live_speed_bonus')) migration = 162
    if (path.endsWith('club_quiz_live_lobby_state')) migration = 163
    if (path.includes('text_answers') || path.endsWith('submit_text')) migration = 167
    if (path.includes('anonymous_results') || path.endsWith('club_quiz_leaderboard')) migration = 168
    if (path.includes('custom_teams')) migration = 169
    if (path.includes('cards_hidden') || path.includes('card_hidden')) migration = 213
    throw fail(503, `Quiz behöver databasuppdatering ${migration}.`)
  }
  throw fail(502, 'Quizet kunde inte hämtas eller sparas. Försök igen.')
}

const rpc = (name, body) => quizRequest(`rpc/club_quiz_${name}`, { method: 'POST', body: JSON.stringify(body) })

function quizSummary(row) {
  const kind = row.kind || row.questions?.[0]?.kind
  return {
    ...(kind ? { kind } : {}),
    ...(!kind && row.questions && 'anonymous_results' in row ? { anonymousResults: row.anonymous_results ?? !row.live_mode } : {}),
    id: row.id, title: row.title, questionCount: row.question_count,
    status: row.closed_at ? 'closed' : row.published_at ? 'open' : 'draft',
    publishedAt: row.published_at, closedAt: row.closed_at,
    ...(row.live_mode ? { liveMode: true } : {}),
  }
}

function coachQuiz(row) {
  const targetCount = row.target_count ?? row.target_profiles?.length
  return {
    ...quizSummary(row), targetGroups: row.target_groups, revision: row.revision, updatedAt: row.updated_at,
    ...(row.cards_hidden && { cardsHidden: true }),
    ...(targetCount != null ? { targetCount } : {}),
    ...(!row.published_at && row.custom_teams ? { teams: row.custom_teams } : {}),
    ...(!row.published_at && row.target_profiles ? { targetProfiles: row.target_profiles } : {}),
    ...(row.questions ? { questions: row.questions } : {}),
  }
}

function coachCanRead(row, setting) {
  return setting.scope === 'all' || !row.target_groups.length
    || row.target_groups.some(group => moduleAllowsGroup(setting, group))
}

async function readQuiz(id, fields = detailFields) {
  if (!isQuizId(id)) throw fail(400, 'Välj ett giltigt quiz.')
  const [row] = await quizRequest(`club_quizzes?id=eq.${id}&select=${fields}&limit=1`)
  if (!row) throw fail(404, 'Quizet är inte tillgängligt.')
  return row
}

async function readCoachQuiz(id, setting, fields) {
  const row = await readQuiz(id, fields)
  if (!coachCanRead(row, setting)) throw fail(404, 'Quizet är inte tillgängligt.')
  return row
}

function canDeleteQuiz(row, coach) {
  return Boolean(row.published_at && row.closed_at &&
    (row.created_by === coach.sub || coach.role === 'admin' || coach.role === 'superadmin'))
}

async function coachDetail(id, setting, requestedGroup, includeQuestions, coach) {
  const row = await readCoachQuiz(id, setting, includeQuestions ? detailFields : summaryFields + ',created_by')
  let groups = scopeGroups(setting)
  if (requestedGroup != null) {
    const group = trainingGroupId(requestedGroup)
    if (!group || !moduleAllowsGroup(setting, group) || (row.target_groups.length && !row.target_groups.includes(group))) {
      throw fail(400, 'Välj en träningsgrupp som fick quizet.')
    }
    groups = [group]
  }
  const [questions, results, leaders] = await Promise.all([
    includeQuestions ? quizQuestionsWithImages(row.questions) : undefined,
    row.published_at ? rpc('results', { p_quiz: row.id, p_groups: groups }) : null,
    row.closed_at && !row.live_mode && row.anonymous_results === false
      ? rpc('leaderboard', { p_quiz: row.id, p_groups: groups }) : null,
  ])
  const quiz = coachQuiz(row)
  quiz.canDelete = canDeleteQuiz(row, coach)
  if (leaders && results) results.leaderboard = leaders
  if (questions) quiz.questions = questions
  return { quiz, results }
}

async function swimmerDetail(id, profile, group) {
  const row = await readQuiz(id)
  if (!row.published_at || row.cards_hidden || (row.target_groups.length && !row.target_groups.includes(group))
    || (row.target_profiles != null && !row.target_profiles.includes(profile.id))) {
    throw fail(404, 'Quizet är inte tillgängligt.')
  }
  const summary = quizSummary(row)
  if (summary.kind === 'team') {
    const ownTeam = row.custom_teams?.find(team => team.members.includes(profile.id))
    if (ownTeam) summary.teamName = ownTeam.name
  }
  if (row.live_mode && !row.closed_at) return { quiz: summary, submission: null }
  const kind = row.questions[0]?.kind
  const bonusField = row.live_mode ? ',live_speed_bonus' : isWritten(kind) ? ',text_answers' : ''
  const [answer] = await quizRequest(`club_quiz_answers?quiz_id=eq.${row.id}&profile_id=eq.${profile.id}&select=answer_indices,correct_count,submitted_at,card_hidden${bonusField}&limit=1`)
  if (answer?.card_hidden) throw fail(404, 'Quizet är inte tillgängligt.')
  const questions = await quizQuestionsWithImages(row.questions)
  const reveal = Boolean(row.closed_at && answer && isScored(kind))
  return {
    quiz: {
      ...summary,
      questions: questions.map(question => ({
        prompt: question.prompt, options: question.options,
        ...(question.image?.url ? { image: { url: question.image.url, alt: question.image.alt } } : {}),
        ...(reveal ? { correctIndex: question.correctIndex, explanation: question.explanation } : {}),
      })),
    },
    submission: answer ? {
      submittedAt: answer.submitted_at, choices: answer.text_answers ?? answer.answer_indices,
      ...(reveal ? { correctCount: answer.correct_count } : {}),
      ...(row.live_mode ? { points: answer.correct_count * LIVE_QUIZ_CORRECT_POINTS
        + (answer.live_speed_bonus || []).reduce((sum, bonus) => sum + (bonus ?? 0), 0) } : {}),
    } : null,
  }
}

export async function loadSwimmerQuizCards(profile) {
  const rows = await rpc('cards', { p_profile: profile.id, p_group: trainingGroupId(profile.training_group) })
  return rows.map(row => ({ ...quizSummary(row), submittedAt: row.submitted_at,
    ...(row.reminder_id ? { reminder: { id: row.reminder_id, sentAt: row.reminder_at } } : {}),
  }))
}

async function validateTargets({ targetGroups: groups, targetProfiles }, setting) {
  if (setting.scope === 'groups' && (!groups.length || groups.some(group => !moduleAllowsGroup(setting, group)))) {
    throw fail(400, 'Välj träningsgrupper där Quiz är aktivt.')
  }
  if (!groups.length) return
  const [active, people] = await Promise.all([
    quizRequest(`training_groups?id=in.(${groups.join(',')})&active=eq.true&select=id`),
    targetProfiles ? rpc('people', { p_groups: groups, p_profiles: targetProfiles }) : null,
  ])
  if (active.length !== groups.length) throw fail(400, 'Välj aktiva träningsgrupper.')
  if (people && (people.length !== targetProfiles.length || groups.some(group => !people.some(person => person.group === group)))) {
    throw fail(400, 'Mottagarlistan har ändrats. Hämta simmarna igen och kontrollera dina val.')
  }
}

async function saveQuiz(request, coach, setting) {
  const { quizId, createId, revision, draft, publish } = request.body
  if (createId != null && (quizId != null || !isQuizId(createId))) throw fail(400, 'Ogiltigt quiz-ID.')
  let data
  try { data = normalizeQuizDraft(draft, { publish: publish === true }) }
  catch (error) { throw fail(400, error.message) }
  let row
  if (quizId != null) {
    row = await readCoachQuiz(quizId, setting)
    if (row.published_at || !Number.isInteger(revision) || revision !== row.revision) {
      throw fail(409, 'Quizet har ändrats. Hämta senaste versionen och försök igen.')
    }
  }
  let allowedImages = row?.questions || []
  if (request.body.copyFrom != null) {
    if (quizId != null) throw fail(400, 'En kopia behöver en ny omgång.')
    const source = await readCoachQuiz(request.body.copyFrom, setting)
    if (!source.closed_at) throw fail(409, 'Välj en avslutad aktivitet att återanvända.')
    allowedImages = source.questions
  }
  await Promise.all([validateTargets(data, setting), validateQuizImages(data.questions, coach.sub, allowedImages)])
  const now = new Date().toISOString()
  if (draft.anonymousResults !== undefined && typeof draft.anonymousResults !== 'boolean') {
    throw fail(400, 'Kontrollera valet för anonyma resultat.')
  }
  const values = {
    custom_teams: data.teams ?? null,
    anonymous_results: data.questions[0].kind ? null : draft.anonymousResults ?? row?.anonymous_results ?? !draft.liveMode,
    title: data.title, target_groups: data.targetGroups, target_profiles: data.targetProfiles ?? null, questions: data.questions,
    live_mode: draft.liveMode === true, updated_at: now,
    ...(publish === true ? { published_at: now } : {}),
  }
  let path = `club_quizzes?select=${detailFields}`
  if (quizId != null) {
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
      && existing.anonymous_results === values.anonymous_results
      && Boolean(existing.live_mode) === values.live_mode
      && Boolean(existing.published_at) === (publish === true)) {
      const previous = normalizeQuizDraft({ title: existing.title, targetGroups: existing.target_groups, targetProfiles: existing.target_profiles,
        questions: existing.questions, teams: existing.custom_teams, liveMode: existing.live_mode === true })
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

async function setCardVisibility(request, coach, setting) {
  const { quizId, revision, profileId, hidden } = request.body
  if (typeof hidden !== 'boolean' || (profileId !== undefined && !isQuizId(profileId))) {
    throw fail(400, 'Kontrollera valet för simmarvyn.')
  }
  const row = await readCoachQuiz(quizId, setting, summaryFields + ',created_by')
  if (!row.closed_at || !row.published_at) throw fail(409, 'Avsluta aktiviteten först.')
  if (!canDeleteQuiz(row, coach)) throw fail(403, 'Endast skaparen eller en administratör kan ändra synligheten.')
  if (revision !== row.revision) throw fail(409, 'Aktiviteten har ändrats. Hämta den igen.')
  let path, patch
  if (profileId) {
    if (row.cards_hidden) throw fail(409, 'Aktiviteten är dold för alla simmare.')
    const people = await rpc('roster', { p_quiz: quizId, p_groups: scopeGroups(setting) })
    if (!people.some(person => person.id === profileId && person.submittedAt)) {
      throw fail(404, 'Simmaren finns inte bland deltagarna som har svarat.')
    }
    path = `club_quiz_answers?quiz_id=eq.${quizId}&profile_id=eq.${profileId}&select=profile_id`
    patch = { card_hidden: hidden }
  } else {
    path = `club_quizzes?id=eq.${quizId}&revision=eq.${revision}&closed_at=not.is.null&select=id`
    patch = { cards_hidden: hidden, revision: revision + 1, updated_at: new Date().toISOString() }
  }
  const [saved] = await quizRequest(path, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch) })
  if (!saved) throw fail(409, 'Aktiviteten har ändrats. Hämta den igen.')
  await writeAuditLog(request, { eventType: 'quiz_card_visibility', role: 'coach',
    details: { quizId, coachAccountId: coach.sub, individual: Boolean(profileId), hidden } })
  return { id: quizId, hidden }
}

async function deleteQuiz(request, coach, setting) {
  const { quizId, revision } = request.body
  const row = await readCoachQuiz(quizId, setting)
  if (!row.published_at || !row.closed_at) throw fail(409, 'Avsluta aktiviteten innan du tar bort den.')
  if (!canDeleteQuiz(row, coach)) throw fail(403, 'Endast skaparen eller en administratör kan ta bort aktiviteten.')
  if (!Number.isInteger(revision) || revision !== row.revision) throw fail(409, 'Aktiviteten har ändrats. Hämta den igen.')
  const [removed] = await quizRequest(
    `club_quizzes?id=eq.${row.id}&revision=eq.${revision}&closed_at=not.is.null&published_at=not.is.null&select=id`,
    { method: 'DELETE', headers: { Prefer: 'return=representation' } })
  if (!removed) throw fail(409, 'Aktiviteten har ändrats eller är redan borttagen.')
  await writeAuditLog(request, { eventType: 'quiz_deleted', role: 'coach', details: { quizId, coachAccountId: coach.sub } })
  return { deleted: removed.id }
}

async function remindQuiz(request, coach, setting) {
  const { quizId, requestId } = request.body
  if (!isQuizId(quizId) || !isQuizId(requestId)) throw fail(400, 'Välj ett quiz att påminna om.')
  const { count, created } = await rpc('remind', {
    p_quiz: quizId, p_id: requestId, p_actor: coach.sub, p_groups: scopeGroups(setting),
  })
  if (created && count) {
    queueCategoryPush({ category: 'quizzes', id: quizId, reminderId: requestId })
    await writeAuditLog(request, { eventType: 'quiz_reminded', role: 'coach', details: { quizId, coachAccountId: coach.sub, count } })
  }
  return { count }
}

async function liveQuizState(id, loadedRound, profile, setting, { joining = false } = {}) {
  if (!isQuizId(id)) throw fail(400, 'Välj ett giltigt livequiz.')
  const round = typeof loadedRound === 'string' && /^\d{1,2}$/.test(loadedRound) ? Number(loadedRound) : null
  const rpcName = joining || !profile ? 'live_lobby_state' : 'live_state'
  const state = await rpc(rpcName, { p_quiz: id, p_profile: profile?.id ?? null,
    p_groups: scopeGroups(setting), p_loaded_round: round })
  if (profile && state.phase === 'finished') {
    const row = await readQuiz(id, 'cards_hidden')
    if (row.cards_hidden) throw fail(404, 'Quizet är inte tillgängligt.')
    const [answer] = await quizRequest(`club_quiz_answers?quiz_id=eq.${id}&profile_id=eq.${profile.id}&select=card_hidden&limit=1`)
    if (answer?.card_hidden) throw fail(404, 'Quizet är inte tillgängligt.')
  }
  if (state.question?.image) {
    const signingStartedAt = performance.now()
    const [question] = await quizQuestionsWithImages([state.question])
    state.question = { ...question, image: { url: question.image.url, alt: question.image.alt } }
    if (state.serverNow) state.serverNow = new Date(Date.parse(state.serverNow) + performance.now() - signingStartedAt).toISOString()
  }
  return state
}

export async function handleClubQuiz(request, response, role) {
  try {
    const coach = role === 'coach' ? coachFromRequest(request) : null
    const profile = role === 'swimmer' ? await getSessionProfile(request) : null
    if (!isQuizId(coach?.sub) && !(isQuizId(profile?.id) && profile.terms_accepted_at)) {
      throw fail(403, 'Logga in på ditt personliga konto för att använda Quiz.')
    }
    const { modules: { quiz: setting } } = await loadClubSettings()
    if (coach) requireModule('quiz', setting)
    else requireModule('quiz', setting, profile.training_group)

    if (request.method === 'GET') {
      const { quiz, id, group } = request.query
      if (quiz === 'live') return sendJson(response, 200, await liveQuizState(id, request.query.round, profile, setting))
      if (quiz === 'detail') {
        return sendJson(response, 200, coach ? await coachDetail(id, setting, group, true, coach) : await swimmerDetail(id, profile, trainingGroupId(profile.training_group)))
      }
      if (coach && quiz === 'scores') return sendJson(response, 200, await coachDetail(id, setting, group, false, coach))
      if (coach && quiz === 'people') {
        return sendJson(response, 200, { people: await rpc('people', { p_groups: scopeGroups(setting), p_profiles: null }) })
      }
      if (coach && quiz === 'roster') {
        const row = await readCoachQuiz(id, setting, summaryFields)
        if (!row.published_at) throw fail(404, 'Quizet är inte publicerat.')
        return sendJson(response, 200, { people: await rpc('roster', { p_quiz: row.id, p_groups: scopeGroups(setting) }) })
      }
      if (quiz !== 'list') throw fail(400, 'Välj en quizvy.')
      if (coach) {
        const rows = await rpc('library', { p_groups: scopeGroups(setting) })
        return sendJson(response, 200, { quizzes: rows.map(coachQuiz) })
      }
      return sendJson(response, 200, { quizzes: await loadSwimmerQuizCards(profile) })
    }
    const { action, quizId, choices } = request.body
    if (action === 'join-live-lobby') {
      if (!profile) throw fail(403, 'Anslut från din simmarprofil.')
      return sendJson(response, 200, await liveQuizState(quizId, request.body.round, profile, setting, { joining: true }))
    }
    if (action === 'vote-live-quiz') {
      if (!profile) throw fail(403, 'Svara från din simmarprofil.')
      const { round, choice } = request.body
      if (!isQuizId(quizId) || !Number.isInteger(round) || round < 0 || round >= QUIZ_LIMITS.questions
        || !Number.isInteger(choice) || choice < 0 || choice >= QUIZ_LIMITS.options) throw fail(400, 'Välj ett giltigt svar på frågan.')
      const saved = await rpc('live_vote', { p_quiz: quizId, p_profile: profile.id, p_round: round, p_choice: choice, p_groups: scopeGroups(setting) })
      return sendJson(response, 200, { choice: saved })
    }
    if (action === 'submit-quiz') {
      if (!profile) throw fail(403, 'Svara från din simmarprofil.')
      if (isQuizId(quizId) && Array.isArray(choices) && choices.length && choices.length <= QUIZ_LIMITS.questions
        && choices.every(text => typeof text === 'string' && text.trim() && text.trim().length <= textLimit('open') && !text.includes('\0'))) {
        const submittedAt = await rpc('submit_text', { p_quiz: quizId, p_profile: profile.id,
          p_answers: choices.map(text => text.trim().normalize('NFC')), p_groups: scopeGroups(setting) })
        return sendJson(response, 200, { submittedAt })
      }
      if (!isQuizId(quizId) || !Array.isArray(choices) || !choices.length || choices.length > QUIZ_LIMITS.questions
        || choices.some(index => !Number.isInteger(index) || index < 0 || index >= scaleOptions.length)) {
        throw fail(400, 'Välj ett giltigt svar på varje fråga.')
      }
      const submittedAt = await rpc('submit', { p_quiz: quizId, p_profile: profile.id, p_answers: choices,
        p_groups: scopeGroups(setting) })
      return sendJson(response, 200, { submittedAt })
    }
    if (!coach) throw fail(403, 'Endast tränaren kan hantera quiz.')
    if (action === 'control-live-quiz') {
      const { command, revision } = request.body
      if (!isQuizId(quizId) || !Number.isSafeInteger(revision) || revision < 1 || revision > 2147483647
        || !['next', 'reveal', 'finish'].includes(command)) throw fail(400, 'Välj ett giltigt steg i livequizet.')
      const updated = await rpc('live_control', { p_quiz: quizId, p_revision: revision, p_command: command, p_groups: scopeGroups(setting) })
      return sendJson(response, 200, { revision: updated })
    }
    if (action === 'save-quiz') return sendJson(response, 200, { quiz: await saveQuiz(request, coach, setting) })
    if (action === 'quiz-card-visibility') return sendJson(response, 200, await setCardVisibility(request, coach, setting))
    if (action === 'delete-quiz') return sendJson(response, 200, await deleteQuiz(request, coach, setting))
    if (action === 'close-quiz') return sendJson(response, 200, { quiz: await closeQuiz(request, coach, setting) })
    if (action === 'remind-quiz') return sendJson(response, 200, await remindQuiz(request, coach, setting))
    if (action === 'upload-quiz-image' || action === 'generate-quiz-image') {
      return sendJson(response, 200, { image: await createQuizImage(request, coach.sub) })
    }
    throw fail(400, 'Okänd quizåtgärd.')
  } catch (error) {
    if (!error.status) console.error(error)
    return sendJson(response, error.status || 500, { error: error.status ? error.message : 'Quizet kunde inte öppnas. Försök igen.' })
  }
}
