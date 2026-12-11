import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import webpush from 'web-push'
import { normalizeQuizDraft } from '../shared/quiz.js'

process.env.SUPABASE_URL = 'https://quiz-test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'quiz-swimmer'
process.env.SIMKOLL_COACH_CODE = 'shared-coach'
process.env.COACH_SESSION_SECRET = 'quiz-test-secret'
const keys = webpush.generateVAPIDKeys()
Object.assign(process.env, { WEB_PUSH_PUBLIC_KEY: keys.publicKey, WEB_PUSH_PRIVATE_KEY: keys.privateKey, WEB_PUSH_SUBJECT: 'mailto:fixture@example.org' })

const { default: handler } = await import('../api/community.js')
const { createCoachToken } = await import('../server/coach-auth.js')
const id = value => `11111111-1111-4111-8111-${String(value).padStart(12, '0')}`
const [coach, junior, youth, juniorPeer, quizId, draftId] = Array.from({ length: 6 }, (_, index) => id(index + 1))
const coachCode = createCoachToken({ id: coach, role: 'coach', display_name: 'Kim' })
const publishedAt = '2026-12-11T08:00:00Z'
const questions = [
  { prompt: 'Vilket simsätt kommer först i individuell medley?', options: ['Ryggsim', 'Fjärilsim', 'Frisim'], correctIndex: 1, explanation: 'Individuell medley börjar med fjärilsim.' },
  { prompt: 'När samlas vi inför passet?', options: ['Före insimmet', 'Efter avsimmet'], correctIndex: 0, explanation: '' },
]
const draft = { title: 'Tävlingsrutiner', targetGroups: ['junior'], questions }

const call = async (code, query = {}, body) => {
  const response = { setHeader() {}, status(status) { this.code = status; return this }, json(data) { this.data = data; return this } }
  await handler({ method: body ? 'POST' : 'GET', query, body,
    headers: { 'x-simkoll-code': code, cookie: 'simkoll_session=fixture' } }, response)
  return response
}
const swimmerCall = (query, body) => call('quiz-swimmer', query, body)

test('a coach can save incomplete questions and publishes complete, unambiguous options', () => {
  const incomplete = { ...draft, questions: [{ prompt: '', options: ['', ''], correctIndex: null }] }
  assert.equal(normalizeQuizDraft(incomplete).questions[0].correctIndex, null)
  assert.throws(() => normalizeQuizDraft(incomplete, { publish: true }), /Fyll i/)
  assert.throws(() => normalizeQuizDraft({ ...draft, questions: [{ ...questions[0], options: ['Frisim', ' frisim '] }] }, { publish: true }), /likadana/)
  assert.throws(() => normalizeQuizDraft({ ...draft, questions: [{ ...questions[0], correctIndex: 3 }] }, { publish: true }), /Markera rätt/)
  assert.throws(() => normalizeQuizDraft({ ...draft, targetGroups: ['injected&scope=all'] }), /träningsgrupper/)
  assert.deepEqual(normalizeQuizDraft(draft, { publish: true }), draft)
})

test('Quiz routes keep drafts, the answer key and group results within their authorized views', async t => {
  let swimmer = junior
  let enabled = false
  let submitted = false
  const live = { id: quizId, title: draft.title, target_groups: draft.targetGroups, question_count: 2,
    revision: 1, questions, published_at: publishedAt, closed_at: null }
  const unpublished = { ...live, id: draftId, published_at: null }
  const calls = []
  const createdQuizzes = new Map()
  const pushChecks = () => calls.filter(({ table, query }) => table === 'app_settings' && query.get('setting_key') === 'eq.web_push').length
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input)
    assert.equal(url.host, 'quiz-test.invalid')
    const table = url.pathname.split('/').at(-1)
    const query = url.searchParams
    const body = options.body ? JSON.parse(options.body) : null
    calls.push({ table, body, method: options.method, query })
    if (table === 'coach_accounts') return Response.json([{ id: coach }])
    if (table === 'profile_sessions') return Response.json([{ profile_id: swimmer }])
    if (table === 'profiles') return Response.json([{
      id: swimmer, training_group: swimmer === junior ? 'Junior' : 'ungdom_svart', terms_accepted_at: publishedAt,
    }])
    if (table === 'app_settings' && query.get('setting_key') === 'eq.web_push') return Response.json([{ setting_value: { enabled: false } }])
    if (table === 'app_settings') return Response.json(enabled ? [{
      setting_key: 'module_quiz', setting_value: { scope: 'groups', groupIds: ['junior'] },
    }] : [])
    if (table === 'training_groups') return Response.json([{ id: 'junior' }])
    if (table === 'club_quiz_library') {
      assert.deepEqual(body.p_groups, ['junior'])
      const { questions: answerKey, ...row } = live
      return Response.json([row])
    }
    if (table === 'club_quiz_cards') return Response.json([{ ...live, submitted_at: submitted ? publishedAt : null }])
    if (table === 'club_quiz_answers') {
      assert.equal(query.get('profile_id'), `eq.${junior}`)
      return Response.json(submitted ? [{ answer_indices: [1, 0], correct_count: 2, submitted_at: publishedAt }] : [])
    }
    if (table === 'club_quizzes') {
      if (options.method === 'POST') {
        assert.match(options.headers.Prefer, /ignore-duplicates/)
        if (createdQuizzes.has(body.id)) return Response.json([])
        const row = { ...body, revision: 1, question_count: 2, closed_at: null }
        createdQuizzes.set(row.id, row)
        return Response.json([row])
      }
      if (options.method === 'PATCH') {
        const row = createdQuizzes.get(query.get('id')?.slice(3)) ?? live
        Object.assign(row, body)
        return Response.json([row])
      }
      if (query.get('id') === `eq.${draftId}`) return Response.json([unpublished])
      const previouslyCreated = createdQuizzes.get(query.get('id')?.slice(3))
      if (previouslyCreated) return Response.json([previouslyCreated])
      return Response.json([live])
    }
    if (table === 'club_quiz_submit') {
      assert.deepEqual(body, { p_quiz: quizId, p_profile: junior, p_answers: [1, 0], p_groups: ['junior'] })
      submitted = true
      return Response.json(publishedAt)
    }
    if (table === 'club_quiz_results') {
      assert.deepEqual(body, { p_quiz: quizId, p_groups: ['junior'] })
      return Response.json({ respondents: 1, correctTotal: 2, counts: [[0, 1, 0], [1, 0]] })
    }
    if (table === 'audit_logs') return new Response(null, { status: 204 })
    throw new Error(`Unexpected fixture table ${table}`)
  })

  assert.equal((await swimmerCall({ quiz: 'list' })).code, 403)
  assert.equal((await call(coachCode, { quiz: 'list' })).code, 403)
  assert.equal(calls.some(item => item.table.startsWith('club_quiz')), false)
  enabled = true
  assert.equal((await call('shared-coach', { quiz: 'list' })).code, 403)
  assert.equal((await call(coachCode, { quiz: 'list' })).data.quizzes[0].questions, undefined)
  swimmer = youth
  assert.equal((await swimmerCall({ quiz: 'detail', id: quizId, group: 'junior' })).code, 403)
  swimmer = junior
  assert.equal((await swimmerCall({ quiz: 'detail', id: draftId })).code, 404)
  assert.equal((await swimmerCall({}, { action: 'save-quiz', draft, publish: true })).code, 403)
  const card = (await swimmerCall({ quiz: 'list' })).data.quizzes[0]
  assert.deepEqual(Object.keys(card), ['id', 'title', 'questionCount', 'status', 'publishedAt', 'closedAt', 'submittedAt'])
  const open = await swimmerCall({ quiz: 'detail', id: quizId })
  assert.deepEqual(open.data.quiz.questions[0], { prompt: questions[0].prompt, options: questions[0].options })
  assert.equal(open.data.submission, null)
  assert.equal((await swimmerCall({}, { action: 'submit-quiz', quizId, choices: [1, 0], profileId: youth })).code, 200)
  assert.deepEqual((await swimmerCall({ quiz: 'detail', id: quizId })).data.submission, { choices: [1, 0], submittedAt: publishedAt })

  const coachDetail = await call(coachCode, { quiz: 'detail', id: quizId })
  assert.equal(coachDetail.data.results.respondents, 1)
  assert.equal(coachDetail.data.quiz.questions[0].correctIndex, 1)
  assert.equal((await call(coachCode, {}, { action: 'save-quiz', quizId, revision: 1, draft })).code, 409)
  assert.equal((await call(coachCode, {}, { action: 'save-quiz', draft: { ...draft, targetGroups: [] }, publish: true })).code, 400)
  const saved = await call(coachCode, {}, { action: 'save-quiz', createId: id(91), draft })
  assert.equal(saved.data.quiz.status, 'draft')
  assert.equal(pushChecks(), 0)
  const publishedDraft = await call(coachCode, {}, { action: 'save-quiz', quizId: saved.data.quiz.id, revision: 1, draft, publish: true })
  assert.equal(publishedDraft.data.quiz.status, 'open')
  assert.equal(pushChecks(), 1)
  const publish = { action: 'save-quiz', createId: id(90), draft, publish: true }
  const created = await call(coachCode, {}, publish)
  assert.equal(created.data.quiz.status, 'open')
  assert.equal((await call(coachCode, {}, publish)).data.quiz.id, created.data.quiz.id)
  assert.equal((await call(coachCode, {}, { ...publish, draft: { ...draft, title: 'Ett annat quiz' } })).code, 409)
  assert.equal(pushChecks(), 2)
  assert.equal((await call(coachCode, {}, { action: 'close-quiz', quizId })).data.quiz.status, 'closed')
  const ended = await swimmerCall({ quiz: 'detail', id: quizId })
  assert.equal(ended.data.quiz.questions[0].correctIndex, 1)
  assert.equal(ended.data.submission.correctCount, 2)
})

const pgliteModule = process.env.SIMKOLL_PGLITE_MODULE
test('Quiz SQL enforces one immutable answer, checks the audience and aggregates only permitted groups', { skip: !pgliteModule }, async () => {
  const { PGlite } = await import(pgliteModule)
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.profiles(id uuid primary key, training_group text, active boolean default true,
        approval_status text default 'approved', terms_accepted_at timestamptz default now());
      create table public.coach_accounts(id uuid primary key);
      grant select, update on public.profiles to service_role;
    `)
    const migration = await readFile(new URL('../supabase/migrations/159_club_quizzes.sql', import.meta.url), 'utf8')
    await db.exec(migration)
    await db.exec(migration)
    await db.query("insert into public.profiles(id,training_group) values ($1,' Junior '),($2,'Ungdom Svart'),($3,'junior')", [junior, youth, juniorPeer])
    await db.query('insert into public.club_quizzes(id,title,target_groups,questions,published_at) values ($1,$2,$3,$4,now())',
      [quizId, draft.title, ['junior'], JSON.stringify(questions)])
    await db.query('insert into public.club_quizzes(id,title,questions,published_at) values ($1,$2,$3,now())',
      [draftId, 'Klubbquiz', JSON.stringify(questions)])
    await db.exec('set role authenticated')
    await assert.rejects(db.query('select * from public.club_quizzes'), /permission denied/)
    await assert.rejects(db.query('select * from public.club_quiz_answers'), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_cards($1,$2)', [junior, 'junior']), /permission denied/)
    await assert.rejects(db.query("select public.club_quiz_library(array['junior'])"), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_results($1,null)', [quizId]), /permission denied/)

    await db.exec('set role service_role')
    const sql = async (query, args) => (await db.query(query, args)).rows[0].data
    const submit = (id, person, answers, groups = null) => sql('select public.club_quiz_submit($1,$2,$3,$4) as data', [id, person, answers, groups])
    const results = (id, groups = null) => sql('select public.club_quiz_results($1,$2) as data', [id, groups])
    const cards = (person, group) => sql('select public.club_quiz_cards($1,$2) as data', [person, group])
    const coachList = await sql('select public.club_quiz_library($1) as data', [['ungdom_svart']])
    assert.deepEqual(coachList.map(item => item.id), [draftId])
    assert.equal(coachList[0].questions, undefined)
    assert.deepEqual((await cards(youth, 'ungdom_svart')).map(card => card.id), [draftId])
    await assert.rejects(submit(quizId, youth, [1, 0]), { code: 'PT404' })
    await assert.rejects(submit(draftId, youth, [1, 0], ['junior']), { code: 'PT404' })
    await assert.rejects(submit(quizId, junior, [1, 2]), { code: 'PT400' })
    await assert.rejects(submit(quizId, junior, [1]), { code: 'PT400' })
    const saved = await submit(quizId, junior, [1, 0], ['junior'])
    assert.deepEqual(await submit(quizId, junior, [1, 0]), saved)
    await assert.rejects(submit(quizId, junior, [0, 0]), { code: 'PT409' })
    assert.deepEqual(await results(quizId), { respondents: 1, correctTotal: 2, counts: [[0, 1, 0], [1, 0]] })
    await submit(draftId, junior, [1, 0])
    await submit(draftId, youth, [0, 1])
    assert.deepEqual(await results(draftId), { respondents: 2, correctTotal: 2, counts: [[1, 1, 0], [1, 1]] })
    assert.deepEqual(await results(draftId, ['junior']), { respondents: 1, correctTotal: 2, counts: [[0, 1, 0], [1, 0]] })

    await db.query('update public.club_quizzes set closed_at=now() where id=$1', [quizId])
    await assert.rejects(submit(quizId, juniorPeer, [1, 0]), { code: 'PT409' })
    assert.deepEqual(await submit(quizId, junior, [1, 0]), saved)
    const closedCard = (await cards(junior, 'junior')).find(card => card.id === quizId)
    assert.ok(closedCard.closed_at && closedCard.submitted_at)
    assert.equal((await cards(juniorPeer, 'junior')).some(card => card.id === quizId), false)
  } finally { await db.close() }
})
