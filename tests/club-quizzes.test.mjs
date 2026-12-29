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
  assert.throws(() => normalizeQuizDraft({ ...draft, targetProfiles: [] }), /simmare/)
  const picture = { id: id(82), alt: 'Bassäng från sidan', url: 'https://ignored.invalid' }
  const selected = normalizeQuizDraft({ ...draft, targetProfiles: [junior, junior],
    questions: [{ ...questions[0], image: picture }] }, { publish: true })
  assert.deepEqual(selected.targetProfiles, [junior])
  assert.deepEqual(selected.questions[0].image, { id: picture.id, alt: picture.alt })
  const liveDraft = { ...draft, liveMode: true, questions: [questions[0], { ...questions[1], timeLimitSeconds: 0 }] }
  assert.deepEqual(normalizeQuizDraft(liveDraft).questions.map(question => question.timeLimitSeconds), [30, 0])
  for (const invalid of [-1, 4, 10.5, 181, '30', '']) {
    assert.throws(() => normalizeQuizDraft({ ...liveDraft, questions: [{ ...questions[0], timeLimitSeconds: invalid }] }), /svarstid/)
  }
})

test('custom teams support a single training group and require a unique assignment per swimmer', () => {
  const teams = [{name:'Hajar',members:[junior]},{name:'Sälar',members:[juniorPeer]}]
  const setup = { ...draft, kind:'team', liveMode:true, targetProfiles:[junior,juniorPeer], teams }
  const normalized = normalizeQuizDraft(setup,{publish:true})
  assert.deepEqual(normalized.teams,teams)
  assert.equal(normalized.questions[0].timeLimitSeconds,30)
  assert.deepEqual(normalizeQuizDraft({...normalized,liveMode:true},{publish:true}),normalized)
  for (const other of [{name:'hajar',members:[juniorPeer]}, {name:'Andra',members:[junior]},
    {name:'Andra',members:[youth]}, {name:'Andra',members:[]}]) {
    assert.throws(()=>normalizeQuizDraft({...setup,teams:[teams[0],other]},{publish:true}))
  }
  assert.throws(()=>normalizeQuizDraft({...setup,targetProfiles:[junior,juniorPeer,youth]},{publish:true}))
  assert.throws(()=>normalizeQuizDraft({...draft, kind:'poll', liveMode:true},{publish:true}))
})

test('Quiz routes keep drafts, the answer key and group results within their authorized views', async t => {
  let swimmer = junior
  let enabled = false
  let submitted = false
  let individuallyHidden = false
  let reminded = false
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
      id: swimmer, training_group: swimmer === youth ? 'ungdom_svart' : 'Junior', terms_accepted_at: publishedAt,
    }])
    if (table === 'app_settings' && query.get('setting_key') === 'eq.web_push') return Response.json([{ setting_value: { enabled: false } }])
    if (table === 'app_settings') return Response.json(enabled ? [{
      setting_key: 'module_quiz', setting_value: { scope: 'groups', groupIds: ['junior'] },
    }] : [])
    if (table === 'training_groups') return Response.json([{ id: 'junior' }])
    if (table === 'club_quiz_people') {
      assert.deepEqual(body.p_groups, ['junior'])
      return Response.json([{ id: junior, name: 'Sam', group: 'junior' }])
    }
    if (table === 'club_quiz_roster') {
      assert.deepEqual(body, { p_quiz: quizId, p_groups: ['junior'] })
      return Response.json([{ id: junior, submittedAt: publishedAt }, { id: juniorPeer, submittedAt: null }])
    }
    if (table === 'club_quiz_remind') {
      assert.deepEqual(body, { p_quiz: quizId, p_id: id(80), p_actor: coach, p_groups: ['junior'] })
      const created = !reminded
      reminded = true
      return Response.json({ count: 1, created })
    }
    if (table === 'club_quiz_live_state') {
      assert.deepEqual(body, { p_quiz: quizId, p_profile: junior, p_groups: ['junior'], p_loaded_round: 0 })
      return Response.json({ phase: 'question', round: 0, question: { prompt: questions[0].prompt, options: questions[0].options } })
    }
    if (table === 'club_quiz_live_lobby_state') {
      const duringQuestion = body.p_loaded_round === 0
      assert.deepEqual(body, { p_quiz: quizId, p_profile: body.p_profile === null ? null : junior,
        p_groups: ['junior'], p_loaded_round: duringQuestion ? 0 : null })
      if (duringQuestion) return Response.json(body.p_profile === null
        ? { phase: 'question', responseCount: 0, pendingParticipants: [{ id: junior, name: 'Sam' }] }
        : { phase: 'question' })
      return Response.json(body.p_profile === null
        ? { phase: 'lobby', lobbyParticipants: [{ id: junior, name: 'Sam' }] }
        : { phase: 'lobby' })
    }
    if (table === 'club_quiz_live_vote') {
      assert.deepEqual(body, { p_quiz: quizId, p_profile: junior, p_round: 0, p_choice: 1, p_groups: ['junior'] })
      return Response.json(1)
    }
    if (table === 'club_quiz_live_control') {
      assert.deepEqual(body, { p_quiz: quizId, p_revision: 2, p_command: 'reveal', p_groups: ['junior'] })
      return Response.json(3)
    }
    if (table === 'club_quiz_library') {
      assert.deepEqual(body.p_groups, ['junior'])
      const { questions: answerKey, ...row } = live
      return Response.json([row])
    }
    if (table === 'club_quiz_cards') return Response.json([{ ...live, submitted_at: submitted ? publishedAt : null }])
    if (table === 'club_quiz_answers') {
      assert.equal(query.get('profile_id'), `eq.${junior}`)
      if (options.method === 'PATCH') {
        assert.deepEqual(Object.keys(body), ['card_hidden'])
        individuallyHidden = body.card_hidden
        return Response.json([{profile_id:junior}])
      }
      return Response.json(submitted ? [{ answer_indices: [1, 0], correct_count: 2, submitted_at: publishedAt,
        card_hidden: individuallyHidden,
        ...(query.get('select').includes('text_answers') ? { text_answers: ['Glädje','Fart'] } : {}),
        ...(query.get('select').includes('live_speed_bonus') ? { live_speed_bonus: [325, null] } : {}) }] : [])
    }
    if (table === 'club_quizzes' && options.method === 'DELETE') {
      assert.equal(query.get('id'), 'eq.' + quizId)
      assert.equal(query.get('revision'), 'eq.' + live.revision)
      assert.equal(query.get('closed_at'), 'not.is.null')
      assert.equal(query.get('published_at'), 'not.is.null')
      return Response.json([{ id: quizId }])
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
    if (table === 'club_quiz_submit_text') {
      assert.deepEqual(body, { p_quiz: quizId, p_profile: junior, p_answers: ['Glädje', 'Fart'], p_groups: ['junior'] })
      return Response.json(publishedAt)
    }
    if (table === 'club_quiz_submit') {
      assert.deepEqual(body, { p_quiz: quizId, p_profile: junior, p_answers: [1, 0], p_groups: ['junior'] })
      submitted = true
      return Response.json(publishedAt)
    }
    if (table === 'club_quiz_leaderboard') {
      assert.deepEqual(body, { p_quiz: quizId, p_groups: ['junior'] })
      return Response.json([{rank:1, name:'Kim', correctCount:2, points:1000}])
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
  live.target_profiles = [junior]
  swimmer = juniorPeer
  assert.equal((await swimmerCall({ quiz: 'detail', id: quizId })).code, 404)
  assert.equal((await swimmerCall({ quiz: 'roster', id: quizId })).code, 400)
  assert.equal((await swimmerCall({}, { action: 'remind-quiz', quizId, requestId: id(80) })).code, 403)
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
  assert.equal(coachDetail.data.quiz.targetProfiles, undefined)
  assert.equal((await call(coachCode, { quiz: 'scores', id: quizId, group: 'ungdom_svart' })).code, 400)
  assert.deepEqual((await call(coachCode, { quiz: 'roster', id: quizId })).data.people.map(person => person.id), [junior, juniorPeer])
  assert.deepEqual((await call(coachCode, { quiz: 'people' })).data.people.map(person => person.id), [junior])
  assert.equal((await call(coachCode, {}, { action: 'save-quiz', quizId, revision: 1, draft })).code, 409)
  assert.equal((await call(coachCode, {}, { action: 'save-quiz', draft: { ...draft, targetGroups: [] }, publish: true })).code, 400)
  assert.equal((await call(coachCode, {}, { action: 'save-quiz', draft: { ...draft, targetProfiles: [junior, youth] } })).code, 400)
  const targetedDraft = { ...draft, liveMode: true, targetProfiles: [junior], questions: [
    { ...questions[0], timeLimitSeconds: 25 }, { ...questions[1], timeLimitSeconds: 0 },
  ] }
  const saved = await call(coachCode, {}, { action: 'save-quiz', createId: id(91), draft: targetedDraft })
  assert.equal(saved.data.quiz.status, 'draft')
  assert.deepEqual(saved.data.quiz.questions.map(question => question.timeLimitSeconds), [25, 0])
  assert.deepEqual(saved.data.quiz.targetProfiles, [junior])
  assert.equal(pushChecks(), 0)
  const publishedDraft = await call(coachCode, {}, { action: 'save-quiz', quizId: saved.data.quiz.id, revision: 1, draft: targetedDraft, publish: true })
  assert.equal(publishedDraft.data.quiz.status, 'open')
  assert.equal(publishedDraft.data.quiz.targetCount, 1)
  assert.equal(pushChecks(), 1)
  const publish = { action: 'save-quiz', createId: id(90), draft, publish: true }
  const created = await call(coachCode, {}, publish)
  assert.equal(created.data.quiz.status, 'open')
  assert.equal(created.data.quiz.anonymousResults, true, 'legacy client stays private')
  const named = { ...publish, publish: false, createId: id(95), draft: { ...draft, anonymousResults: false } }
  assert.equal((await call(coachCode, {}, named)).data.quiz.anonymousResults, false)
  assert.equal((await call(coachCode, {}, { ...named, draft: { ...draft, anonymousResults: true } })).code, 409)
  assert.equal((await call(coachCode, {}, publish)).data.quiz.id, created.data.quiz.id)
  assert.equal((await call(coachCode, {}, { ...publish, draft: { ...draft, title: 'Ett annat quiz' } })).code, 409)
  assert.equal(pushChecks(), 2)
  const remind = { action: 'remind-quiz', quizId, requestId: id(80), profileIds: [youth] }
  assert.deepEqual((await call(coachCode, {}, remind)).data, { count: 1 })
  assert.deepEqual((await call(coachCode, {}, remind)).data, { count: 1 })
  assert.equal(pushChecks(), 3)
  assert.equal((await call(coachCode, {}, { action: 'close-quiz', quizId })).data.quiz.status, 'closed')
  const ended = await swimmerCall({ quiz: 'detail', id: quizId })
  assert.equal(ended.data.quiz.questions[0].correctIndex, 1)
  assert.equal(ended.data.submission.correctCount, 2)

  live.anonymous_results = true
  const getBoard = async () => (await call(coachCode, { quiz: 'detail', id: quizId })).data.results.leaderboard
  assert.equal(await getBoard(), undefined)
  live.anonymous_results = false
  assert.equal((await getBoard())[0].name, 'Kim')
  assert.equal((await swimmerCall({ quiz: 'detail', id: quizId })).data.results, undefined)
  live.questions = questions.map(q => ({ ...q, kind: 'cloud', correctIndex: null, options: [] }))
  const written = { action: 'submit-quiz', quizId, choices: [' Glädje ', 'Fart'], profileId: youth }
  assert.equal((await swimmerCall({}, written)).code, 200)
  assert.equal((await swimmerCall({}, { ...written, choices: [' ', 'Fart'] })).code, 400)
  const receipt = (await swimmerCall({ quiz: 'detail', id: quizId })).data
  assert.equal(receipt.quiz.kind, 'cloud')
  assert.deepEqual(receipt.submission, { choices: ['Glädje','Fart'], submittedAt: publishedAt })
  live.questions = questions
  live.live_mode = true
  live.closed_at = null
  live.questions = questions.map(q => ({...q,kind:'team'}))
  live.custom_teams = [{name:'Blå',members:[junior]}, {name:'Röd',members:[juniorPeer]}]
  const personalTeam = (await swimmerCall({quiz:'detail',id:quizId})).data.quiz
  assert.equal(personalTeam.teamName,'Blå')
  assert.equal(personalTeam.teams,undefined)
  assert.equal(personalTeam.questions,undefined)
  delete live.custom_teams
  live.questions = questions
  const liveLobby = await swimmerCall({ quiz: 'detail', id: quizId })
  assert.equal(liveLobby.data.quiz.liveMode, true)
  assert.equal(liveLobby.data.quiz.questions, undefined)
  const join = { action: 'join-live-lobby', quizId, profileId: youth }
  assert.deepEqual((await swimmerCall({}, join)).data, { phase: 'lobby' })
  assert.equal((await call(coachCode, {}, join)).code, 403)
  assert.deepEqual((await call(coachCode, { quiz: 'live', id: quizId })).data.lobbyParticipants, [{ id: junior, name: 'Sam' }])
  assert.deepEqual((await swimmerCall({}, { ...join, round: '0' })).data, { phase: 'question' })
  assert.deepEqual((await call(coachCode, { quiz: 'live', id: quizId, round: '0' })).data.pendingParticipants, [{ id: junior, name: 'Sam' }])
  assert.equal((await swimmerCall({ quiz: 'live', id: quizId, round: '0' })).data.phase, 'question')
  const vote = { action: 'vote-live-quiz', quizId, round: 0, choice: 1, profileId: youth }
  assert.equal((await swimmerCall({}, vote)).data.choice, 1)
  assert.equal((await call(coachCode, {}, vote)).code, 403)
  const control = { action: 'control-live-quiz', quizId, revision: 2, command: 'reveal' }
  assert.equal((await swimmerCall({}, control)).code, 403)
  assert.equal((await call(coachCode, {}, control)).data.revision, 3)
  live.closed_at = publishedAt
  assert.equal((await swimmerCall({ quiz: 'detail', id: quizId })).data.submission.points, 1325)
  const remove = { action: 'delete-quiz', quizId, revision: 1 }
  assert.equal((await swimmerCall({}, remove)).code, 403)
  live.created_by = id(999)
  assert.equal((await call(coachCode, {}, remove)).code, 403)
  live.created_by = coach
  assert.equal((await call(coachCode, {}, { ...remove, revision: 2 })).code, 409)
  live.closed_at = null
  assert.equal((await call(coachCode, {}, remove)).code, 409)
  live.closed_at = publishedAt
  assert.equal((await call(coachCode, { quiz: 'detail', id: quizId })).data.quiz.canDelete, true)
  const hide={action:'quiz-card-visibility',hidden:true,revision:1,quizId}
  assert.equal((await swimmerCall({}, hide)).code,403)
  assert.equal((await call(coachCode, {}, {...hide,profileId:juniorPeer})).code,404)
  assert.equal((await call(coachCode, {}, {...hide,profileId:null})).code,400)
  live.created_by=id(999)
  assert.equal((await call(coachCode, {}, hide)).code,403)
  live.created_by=coach
  live.closed_at=null
  assert.equal((await call(coachCode, {}, hide)).code,409)
  live.closed_at=publishedAt
  assert.equal((await call(coachCode, {}, {...hide,profileId:junior})).code,200)
  assert.equal((await swimmerCall({quiz:'detail',id:quizId})).code,404)
  assert.equal((await call(coachCode, {}, {...hide,profileId:junior,hidden:false})).code,200)
  assert.equal((await swimmerCall({quiz:'detail',id:quizId})).data.submission.points,1325)
  assert.equal((await call(coachCode, {},hide)).code,200)
  assert.equal((await call(coachCode, {},hide)).code,409)
  assert.equal((await swimmerCall({quiz:'detail',id:quizId})).code,404)
  const retained=(await call(coachCode,{quiz:'detail',id:quizId})).data
  assert.equal(retained.quiz.cardsHidden,true)
  assert.equal(retained.quiz.questions.length,2)
  const copy=await call(coachCode, {}, {action:'save-quiz',copyFrom:quizId,createId:id(75),draft:targetedDraft})
  assert.equal(copy.data.quiz.status,'draft')
  assert.equal(copy.data.quiz.id,id(75))
  assert.equal(copy.data.quiz.cardsHidden,undefined)
  assert.equal((await call(coachCode, {},{...hide,hidden:false,revision:2})).code,200)
  assert.equal((await swimmerCall({quiz:'detail',id:quizId})).data.submission.points,1325)
  assert.equal((await call(coachCode, {}, remove)).code,409)
  assert.deepEqual((await call(coachCode, {}, { ...remove, revision: 3 })).data, { deleted: quizId })
  assert.equal(calls.filter(item => item.method === 'DELETE').length, 1)
})

test('question pictures are stored privately and signed only after checking quiz access', async t => {
  const live = { id: quizId, title: draft.title, target_groups: ['junior'], target_profiles: [junior],
    questions, question_count: 2, published_at: publishedAt, closed_at: null }
  const jpeg = Buffer.from([255, 216, 255, 0])
  const webp = Buffer.from('RIFF0000WEBP')
  const assets = new Map()
  let hidden = false, copy
  const foreign = { id: id(90), coach_id: id(91), storage_path: `${id(90)}.jpg` }
  assets.set(foreign.id, foreign)
  let swimmer = junior
  let imageReads = 0
  let aiCalls = 0
  let aiEnabled = false
  const originalKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'fixture'
  t.after(() => {
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = originalKey
  })

  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input)
    if (url.host === 'api.openai.com') {
      aiCalls++
      const { prompt, output_format } = JSON.parse(options.body)
      assert.match(prompt, /Bassäng från sidan/)
      assert.equal(output_format, 'webp')
      return Response.json({ data: [{ b64_json: webp.toString('base64') }] })
    }
    assert.equal(url.host, 'quiz-test.invalid')
    if (url.pathname === '/storage/v1/bucket/club-quiz-images') return Response.json({ public: false })
    if (url.pathname.startsWith('/storage/v1/object/club-quiz-images/')) {
      assert.equal(options.headers['x-upsert'], 'false')
      assert.deepEqual(options.body, url.pathname.endsWith('.webp') ? webp : jpeg)
      return Response.json({})
    }
    if (url.pathname === '/storage/v1/object/sign/club-quiz-images') {
      imageReads++
      const { paths, expiresIn } = JSON.parse(options.body)
      assert.equal(expiresIn, 3600)
      return Response.json(paths.map(path => ({ path, signedURL: `/object/sign/club-quiz-images/${path}?token=fixture` })))
    }
    const table = url.pathname.split('/').at(-1)
    const setting = url.searchParams.get('setting_key')
    if (table === 'coach_accounts') return Response.json([{ id: coach }])
    if (table === 'profile_sessions') return Response.json([{ profile_id: swimmer }])
    if (table === 'profiles') return Response.json([{ id: swimmer, training_group: 'junior', terms_accepted_at: publishedAt }])
    if (table === 'app_settings' && setting === 'eq.webapp') return Response.json([{ setting_value: { aiEnabled } }])
    if (table === 'app_settings') return Response.json([{ setting_key: 'module_quiz', setting_value: { scope: 'all' } }])
    if (table === 'club_quiz_images' && options.method === 'POST') {
      const asset = JSON.parse(options.body)
      assert.equal(asset.coach_id, coach)
      assets.set(asset.id, asset)
      return new Response(null, { status: 201 })
    }
    if (table === 'club_quiz_images') {
      const ids = url.searchParams.get('id').slice(4, -1).split(',')
      return Response.json(ids.map(id => assets.get(id)).filter(Boolean))
    }
    if (table === 'club_quizzes' && options.method === 'POST') {
      copy = JSON.parse(options.body)
      return Response.json([{ ...copy, question_count: 2, revision: 1 }])
    }
    if (table === 'club_quizzes') return Response.json([live])
    if (table === 'training_groups') return Response.json([{ id: 'junior' }])
    if (table === 'club_quiz_answers') return Response.json(hidden ? [{ card_hidden: true }] : [])
    if (['ai_usage_logs', 'storage_usage_events'].includes(table)) return new Response(null, { status: 204 })
    throw new Error(`Unexpected fixture table ${table}`)
  })

  const upload = { action: 'upload-quiz-image', dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}` }
  assert.equal((await swimmerCall({}, upload)).code, 403)
  assert.equal((await call(coachCode, {}, { ...upload, dataUrl: 'data:image/svg+xml;base64,YQ==' })).code, 400)
  const uploaded = await call(coachCode, {}, upload)
  assert.equal(uploaded.code, 200)
  assert.match(uploaded.data.image.url, /object\/sign\/club-quiz-images\/.+\.jpg\?token=fixture/)
  const generate = { action: 'generate-quiz-image', instructions: 'Bassäng från sidan' }
  assert.equal((await call(coachCode, {}, generate)).code, 403)
  assert.equal(aiCalls, 0)
  aiEnabled = true
  const generated = await call(coachCode, {}, generate)
  assert.equal(generated.code, 200)
  assert.match(generated.data.image.url, /\.webp\?token=fixture$/)
  assert.equal(aiCalls, 1)

  const withPicture = id => [{ ...questions[0], image: { id, alt: 'Bassäng från sidan' } }, questions[1]]
  const unowned = await call(coachCode, {}, { action: 'save-quiz', draft: { ...draft, questions: withPicture(foreign.id) } })
  assert.equal(unowned.code, 400)
  live.questions = withPicture(uploaded.data.image.id)
  swimmer = juniorPeer
  assert.equal((await swimmerCall({ quiz: 'detail', id: quizId })).code, 404)
  assert.equal(imageReads, 2)
  swimmer = junior
  const detail = await swimmerCall({ quiz: 'detail', id: quizId })
  assert.deepEqual(detail.data.quiz.questions[0].image, { url: uploaded.data.image.url, alt: 'Bassäng från sidan' })
  assert.equal(detail.data.quiz.questions[0].correctIndex, undefined)
  assert.equal(imageReads, 3)
  live.closed_at = publishedAt
  hidden = true
  assert.equal((await swimmerCall({ quiz: 'detail', id: quizId })).code, 404)
  assert.equal(imageReads, 3)
  const reuse = { action: 'save-quiz', createId: id(82), copyFrom: quizId,
    draft: { ...draft, questions: withPicture(foreign.id) } }
  // Only pictures actually used by the source quiz may be reused across coaches.
  assert.equal((await call(coachCode, {}, reuse)).code, 400)
  live.questions = withPicture(foreign.id)
  live.cards_hidden = true
  assert.equal((await call(coachCode, {}, reuse)).code, 200)
  assert.deepEqual(copy.questions[0].image, { id: foreign.id, alt: 'Bassäng från sidan' })
  assert.equal(copy.published_at, undefined)
  assert.equal(copy.target_profiles, null)
  assert.equal(copy.cards_hidden, undefined)
  assert.equal(copy.created_by, coach)
  assert.notEqual(copy.id, live.id)
})

const pgliteModule = process.env.SIMKOLL_PGLITE_MODULE
test('Quiz SQL scopes invitations, answers, live results and notifications to the quiz audience', { skip: !pgliteModule }, async () => {
  const { PGlite } = await import(pgliteModule)
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.profiles(id uuid primary key, display_name text default 'Simmare', emoji text default '🏊', training_group text, active boolean default true,
        approval_status text default 'approved', terms_accepted_at timestamptz default now());
      create table public.coach_accounts(id uuid primary key);
      create table public.push_subscriptions(id uuid primary key, profile_id uuid, coach_messages boolean, subscription jsonb default '{}');
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      grant select, update on public.profiles to service_role;
      grant select on public.push_subscriptions to service_role;
    `)
    const migration = await readFile(new URL('../supabase/migrations/159_club_quizzes.sql', import.meta.url), 'utf8')
    await db.exec(migration)
    await db.exec(migration)
    const followup = await readFile(new URL('../supabase/migrations/160_club_quiz_participation.sql', import.meta.url), 'utf8')
    await db.exec(followup)
    await db.exec(followup)
    const [notInvited, noTerms, inactive, targeted, reminder, coachBatch] = [8, 9, 10, 11, 12, 13].map(id)
    await db.query('insert into public.coach_accounts values ($1)', [coachBatch])
    await db.query("insert into public.profiles(id,training_group) values ($1,' Junior '),($2,'Ungdom Svart'),($3,'junior')", [junior, youth, juniorPeer])
    await db.query(`insert into public.profiles(id,training_group,active,terms_accepted_at)
      values ($1,'junior',true,now()), ($2,'junior',true,null), ($3,'junior',false,now())`, [notInvited, noTerms, inactive])
    await db.query('insert into public.club_quizzes(id,title,target_groups,questions,published_at) values ($1,$2,$3,$4,now())',
      [quizId, draft.title, ['junior'], JSON.stringify(questions)])
    await db.query('insert into public.club_quizzes(id,title,questions,published_at) values ($1,$2,$3,now())',
      [draftId, 'Klubbquiz', JSON.stringify(questions)])
    const liveMigration = await readFile(new URL('../supabase/migrations/161_club_quiz_live.sql', import.meta.url), 'utf8')
    await db.exec(liveMigration)
    await db.exec(liveMigration)
    const timing = await readFile(new URL('../supabase/migrations/162_club_quiz_timing.sql', import.meta.url), 'utf8')
    await db.exec(timing)
    await db.exec(timing)
    const presence = await readFile(new URL('../supabase/migrations/163_club_quiz_lobby.sql', import.meta.url), 'utf8')
    await db.exec(presence)
    await db.exec(presence)
    const roundProgress = await readFile(new URL('../supabase/migrations/164_club_quiz_round_progress.sql', import.meta.url), 'utf8')
    await db.exec(roundProgress)
    await db.exec(roundProgress)
    const activities = await readFile(new URL('../supabase/migrations/167_quiz_activities.sql', import.meta.url), 'utf8')
    await db.exec(activities)
    await db.exec(activities)
    const podium = await readFile(new URL('../supabase/migrations/168_quiz_podium.sql', import.meta.url), 'utf8')
    await db.exec(podium)
    await db.exec(podium)
    const teamMigration = await readFile(new URL('../supabase/migrations/169_quiz_teams.sql', import.meta.url), 'utf8')
    await db.exec(teamMigration)
    await db.exec(teamMigration)
    const visibility = await readFile(new URL('../supabase/migrations/213_quiz_card_visibility.sql', import.meta.url), 'utf8')
    await db.exec(visibility)
    await db.exec(visibility)
    await db.exec('set role authenticated')
    await assert.rejects(db.query('select public.club_quiz_team_scores($1,null)', [quizId]), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_leaderboard($1,null)', [quizId]), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_submit_text($1,$2,null,null)', [quizId,junior]), /permission denied/)
    await assert.rejects(db.query('select * from public.club_quizzes'), /permission denied/)
    await assert.rejects(db.query('select * from public.club_quiz_answers'), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_cards($1,$2)', [junior, 'junior']), /permission denied/)
    await assert.rejects(db.query("select public.club_quiz_library(array['junior'])"), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_results($1,null)', [quizId]), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_roster($1,null)', [quizId]), /permission denied/)
    await assert.rejects(db.query('select * from public.club_quiz_images'), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_live_state($1,null,null,null)', [quizId]), /permission denied/)
    await assert.rejects(db.query("select public.club_quiz_live_control($1,1,'next',null)", [quizId]), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_live_vote($1,$2,0,1::smallint,null)', [quizId, junior]), /permission denied/)
    await assert.rejects(db.query('select * from public.club_quiz_lobby_presence'), /permission denied/)
    await assert.rejects(db.query('select public.club_quiz_live_lobby_state($1,null,null,null)', [quizId]), /permission denied/)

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
    const hasCard = async () => (await cards(junior,'junior')).some(card=>card.id===quizId)
    await db.query('update public.club_quiz_answers set card_hidden=true where quiz_id=$1 and profile_id=$2',[quizId,junior])
    assert.equal(await hasCard(),false)
    const rosterWithCard = await sql('select public.club_quiz_roster($1,null) as data',[quizId])
    assert.equal(rosterWithCard.find(person=>person.id===junior).cardHidden,true)
    await db.query('update public.club_quizzes set cards_hidden=true where id=$1',[quizId])
    await db.query('update public.club_quiz_answers set card_hidden=false where quiz_id=$1 and profile_id=$2',[quizId,junior])
    assert.equal(await hasCard(),false)
    const library = await sql('select public.club_quiz_library(null) as data')
    assert.equal(library.find(q=>q.id===quizId).cards_hidden,true)
    await db.exec('begin')
    try {
      await db.query(`insert into public.club_quizzes (title,questions,published_at,closed_at,target_groups)
        select 'Omgång ' || n, $1, now(), now(), array['junior'] from generate_series(1,101) n`, [JSON.stringify(questions)])
      const archive = await sql('select public.club_quiz_library(null) as data')
      assert.equal(archive.length,library.length+101)
      assert.ok(archive.some(row=>row.id===quizId && row.cards_hidden))
    } finally { await db.exec('rollback') }
    await db.query('update public.club_quizzes set cards_hidden=false where id=$1',[quizId])
    assert.equal(await hasCard(),true)
    assert.deepEqual(await submit(quizId, junior, [1, 0]), saved)
    assert.equal((await cards(juniorPeer, 'junior')).some(card => card.id === quizId), false)

    await db.query(`insert into public.club_quizzes (id,title,questions,published_at,target_groups,target_profiles)
      values ($1,'Utvalda', $2, now()-interval '16 days', array['junior','ungdom_svart'], $3)`,
      [targeted, JSON.stringify(questions), [junior, juniorPeer, youth, noTerms, inactive]])
    assert.ok((await cards(juniorPeer, 'junior')).some(card => card.id === targeted))
    assert.ok(!(await cards(notInvited, 'junior')).some(card => card.id === targeted))
    await assert.rejects(submit(targeted, notInvited, [1, 0]), { code: 'PT404' })
    await assert.rejects(submit(targeted, noTerms, [1, 0]), { code: 'PT404' })
    await submit(targeted, junior, [1, 0])
    await db.exec('reset role')
    for (const [index, profile] of [junior, juniorPeer, youth, notInvited, noTerms, inactive].entries()) {
      await db.query('insert into public.push_subscriptions(id,profile_id,coach_messages) values ($1,$2,true)', [id(30 + index), profile])
    }
    await db.query('insert into public.push_subscriptions(id,profile_id,coach_messages) values ($1,$2,false)', [id(37), juniorPeer])
    await db.exec('set role service_role')

    const roster = () => sql('select public.club_quiz_roster($1,$2) as data', [targeted, ['junior']])
    const remind = quiz => sql('select public.club_quiz_remind($1,$2,$3,$4) as data', [quiz, reminder, coachBatch, ['junior']])
    const devices = batch => sql('select public.club_quiz_push_devices($1,$2,$3) as data', [targeted, null, batch])
    assert.deepEqual((await roster()).filter(person => person.submittedAt).map(person => person.id), [junior])
    assert.deepEqual((await roster()).filter(person => !person.submittedAt).map(person => person.id), [juniorPeer])
    assert.deepEqual((await devices(null)).map(device => device.profile_id).sort(), [juniorPeer, youth].sort())
    assert.deepEqual(await remind(targeted), { count: 1, created: true })
    assert.deepEqual(await remind(targeted), { count: 1, created: false })
    await assert.rejects(remind(draftId), { code: 'PT409' })
    assert.deepEqual((await devices(reminder)).map(device => device.profile_id), [juniorPeer])
    assert.ok((await roster()).find(person => person.id === juniorPeer).remindedAt)
    assert.equal((await cards(juniorPeer, 'junior'))[0].reminder_id, reminder)
    assert.equal((await cards(youth, 'ungdom_svart')).find(card => card.id === targeted).reminder_id, null)
    await submit(targeted, juniorPeer, [0, 0])
    assert.deepEqual(await devices(reminder), [])
    assert.equal((await cards(juniorPeer, 'junior')).find(card => card.id === targeted).reminder_id, null)
    await db.query('update public.club_quizzes set closed_at=now() where id=$1', [targeted])
    assert.deepEqual(await devices(null), [])

    const liveQuiz = id(56)
    const pictured = [{ ...questions[0], image: { id: id(57), alt: 'Bassäng från sidan' } }, questions[1]]
    await db.query(`insert into public.club_quizzes (id,title,questions,published_at,target_groups,target_profiles,live_mode)
      values ($1,'Livequiz',$2,now(),array['junior'],$3,true)`, [liveQuiz, JSON.stringify(pictured), [junior, juniorPeer]])
    const liveState = (profile = null, loaded = null, groups = ['junior']) => sql(
      'select public.club_quiz_live_state($1,$2,$3,$4) as data', [liveQuiz, profile, groups, loaded])
    const lobbyState = (quiz, profile = null, groups = ['junior']) => sql(
      'select public.club_quiz_live_lobby_state($1,$2,$3,null) as data', [quiz, profile, groups])
    const control = (revision, command) => sql('select public.club_quiz_live_control($1,$2,$3,$4) as data',
      [liveQuiz, revision, command, ['junior']])
    const vote = (profile, round, choice) => sql('select public.club_quiz_live_vote($1,$2,$3,$4,$5) as data',
      [liveQuiz, profile, round, choice, ['junior']])

    assert.equal((await liveState(junior)).phase, 'lobby')
    assert.equal((await liveState(junior)).question, null)
    await assert.rejects(liveState(notInvited), { code: 'PT404' })
    await assert.rejects(liveState(null, null, ['ungdom_svart']), { code: 'PT404' })
    assert.deepEqual((await lobbyState(liveQuiz)).lobbyParticipants, [])
    await assert.rejects(lobbyState(liveQuiz, notInvited), { code: 'PT404' })
    assert.equal((await lobbyState(liveQuiz, junior)).lobbyParticipants, undefined)
    await lobbyState(liveQuiz, junior)
    assert.deepEqual((await lobbyState(liveQuiz)).lobbyParticipants.map(person => person.id), [junior])
    await db.query(`update public.club_quiz_lobby_presence set last_seen_at=statement_timestamp()-interval '16 seconds'
      where quiz_id=$1 and profile_id=$2`, [liveQuiz, junior])
    assert.deepEqual((await lobbyState(liveQuiz)).lobbyParticipants, [])
    await lobbyState(liveQuiz, junior)
    assert.deepEqual((await lobbyState(liveQuiz)).lobbyParticipants.map(person => person.id), [junior])
    await assert.rejects(submit(liveQuiz, junior, [1, 0]), { code: 'PT409' })
    await assert.rejects(submit(liveQuiz, notInvited, [1, 0]), { code: 'PT404' })
    await assert.rejects(vote(junior, 0, 1), { code: 'PT409' })
    assert.equal(await control(1, 'next'), 2)
    assert.equal((await lobbyState(liveQuiz)).lobbyParticipants, undefined)
    assert.deepEqual((await lobbyState(liveQuiz)).pendingParticipants.map(person => person.id), [junior])
    const lateArrival = await lobbyState(liveQuiz, juniorPeer)
    assert.equal(lateArrival.phase, 'question')
    assert.equal(lateArrival.pendingParticipants, undefined)
    assert.deepEqual((await lobbyState(liveQuiz)).pendingParticipants.map(person => person.id).sort(), [junior, juniorPeer].sort())
    assert.equal((await liveState(junior)).question.image.id, id(57))
    assert.equal((await liveState(junior, 0)).question.image, undefined)
    assert.equal((await liveState(junior)).question.correctIndex, undefined)
    await assert.rejects(vote(junior, 1, 0), { code: 'PT409' })
    await assert.rejects(vote(notInvited, 0, 0), { code: 'PT404' })
    await assert.rejects(vote(junior, 0, 3), { code: 'PT400' })
    assert.equal(await vote(junior, 0, 1), 1)
    const firstQuestion = await lobbyState(liveQuiz)
    assert.equal(firstQuestion.responseCount, 1)
    assert.deepEqual(firstQuestion.pendingParticipants.map(person => person.id), [juniorPeer])
    await db.query(`update public.club_quiz_lobby_presence set last_seen_at=statement_timestamp()-interval '16 seconds'
      where quiz_id=$1`, [liveQuiz])
    const disconnected = await lobbyState(liveQuiz)
    assert.equal(disconnected.responseCount, 1)
    assert.deepEqual(disconnected.pendingParticipants, [])
    await lobbyState(liveQuiz, junior)
    await lobbyState(liveQuiz, juniorPeer)
    await assert.rejects(vote(junior, 0, 0), { code: 'PT409' })
    assert.equal((await liveState(junior)).choice, 1)
    assert.equal((await liveState(juniorPeer)).choice, null)
    assert.equal((await liveState()).responseCount, 1)
    assert.equal((await liveState()).counts, null)
    await assert.rejects(control(1, 'next'), { code: 'PT409' })
    assert.equal(await control(2, 'reveal'), 3)
    assert.equal((await lobbyState(liveQuiz)).pendingParticipants, undefined)
    assert.deepEqual((await liveState()).counts, [0, 1, 0])
    assert.equal((await liveState(junior)).question.correctIndex, 1)
    await assert.rejects(vote(juniorPeer, 0, 0), { code: 'PT409' })
    assert.equal(await vote(junior, 0, 1), 1)
    assert.equal(await control(3, 'next'), 4)
    const secondQuestion = await lobbyState(liveQuiz)
    assert.equal(secondQuestion.responseCount, 0)
    assert.deepEqual(secondQuestion.pendingParticipants.map(person => person.id).sort(), [junior, juniorPeer].sort())
    assert.equal(await vote(junior, 1, 0), 0)
    assert.equal(await vote(juniorPeer, 1, 1), 1)
    const allAnswered = await lobbyState(liveQuiz)
    assert.equal(allAnswered.responseCount, 2)
    assert.deepEqual(allAnswered.pendingParticipants, [])
    assert.equal(await control(4, 'reveal'), 5)
    assert.deepEqual((await liveState()).counts, [1, 1])
    assert.equal(await control(5, 'finish'), 6)
    assert.equal((await liveState(juniorPeer)).participated, true)
    assert.deepEqual(await results(liveQuiz), { respondents: 2, correctTotal: 2, counts: [[0, 1, 0], [1, 1]] })
    assert.deepEqual(await sql('select to_jsonb(answer_indices) as data from public.club_quiz_answers where quiz_id=$1 and profile_id=$2',
      [liveQuiz, juniorPeer]), [null, 1])
    assert.deepEqual((await liveState()).leaderboard.map(entry => entry.points), [1000, 0])

    const timedQuiz = id(58)
    const allGroups = ['junior', 'ungdom_svart']
    const timedQuestions = questions.map((question, index) => ({ ...question, timeLimitSeconds: index === 0 ? 30 : 5 }))
    await db.query('update public.profiles set display_name = $2 where id = $1', [junior, 'Första simmaren'])
    await db.query('update public.profiles set display_name = $2 where id = $1', [juniorPeer, 'Andra simmaren'])
    await db.query(`insert into public.club_quizzes (id,title,questions,published_at,target_groups,live_mode)
      values ($1,'Livequiz med tid',$2,now(),$3,true)`, [timedQuiz, JSON.stringify(timedQuestions), allGroups])
    const timedState = (profile = null, groups = allGroups) => sql(
      'select public.club_quiz_live_state($1,$2,$3,null) as data', [timedQuiz, profile, groups])
    const timedControl = (revision, command) => sql('select public.club_quiz_live_control($1,$2,$3,$4) as data',
      [timedQuiz, revision, command, allGroups])
    const timedVote = (profile, round, choice) => sql('select public.club_quiz_live_vote($1,$2,$3,$4,$5) as data',
      [timedQuiz, profile, round, choice, allGroups])

    await lobbyState(timedQuiz, junior)
    await lobbyState(timedQuiz, youth, allGroups)
    assert.deepEqual((await lobbyState(timedQuiz)).lobbyParticipants.map(person => person.id), [junior])
    assert.equal((await lobbyState(timedQuiz, null, allGroups)).lobbyParticipants.length, 2)
    assert.equal(await timedControl(1, 'next'), 2)
    assert.deepEqual((await lobbyState(timedQuiz)).pendingParticipants.map(person => person.id), [junior])
    const firstRound = await timedState()
    assert.equal(Date.parse(firstRound.roundEndsAt) - Date.parse(firstRound.roundStartedAt), 30000)
    assert.equal(await timedVote(junior, 0, 1), 1)
    assert.equal((await timedState(junior)).roundPoints, null)
    await db.query(`update public.club_quizzes set live_round_started_at=statement_timestamp()-interval '25 seconds',
      live_round_ends_at=statement_timestamp()+interval '5 seconds' where id=$1`, [timedQuiz])
    assert.equal(await timedVote(juniorPeer, 0, 1), 1)
    assert.equal(await timedVote(youth, 0, 2), 2)
    await db.query(`update public.club_quizzes set live_round_started_at=statement_timestamp()-interval '31 seconds',
      live_round_ends_at=statement_timestamp()-interval '1 second' where id=$1`, [timedQuiz])
    assert.equal((await timedState()).phase, 'results')
    assert.deepEqual((await timedState()).counts, [0, 2, 1])
    await assert.rejects(timedVote(notInvited, 0, 1), /Tiden för frågan har gått ut/)
    const quick = (await timedState(junior)).roundPoints
    const slow = (await timedState(juniorPeer)).roundPoints
    assert.ok(500 < slow && slow < quick && quick <= 1000)
    assert.equal((await timedState(youth)).roundPoints, 0)
    assert.equal(await timedVote(junior, 0, 1), 1)
    assert.equal((await timedState(junior)).roundPoints, quick)
    assert.equal((await timedState()).leaderboard, null)

    assert.equal(await timedControl(2, 'next'), 3)
    const secondRound = await timedState()
    assert.equal(Date.parse(secondRound.roundEndsAt) - Date.parse(secondRound.roundStartedAt), 5000)
    assert.equal(await timedVote(notInvited, 1, 1), 1)
    await db.query(`update public.club_quizzes set live_round_started_at=statement_timestamp()-interval '6 seconds',
      live_round_ends_at=statement_timestamp()-interval '1 second' where id=$1`, [timedQuiz])
    assert.equal(await timedControl(3, 'finish'), 4)
    assert.deepEqual((await timedState()).leaderboard.map(entry => [entry.rank, entry.points]), [[1, quick], [2, slow], [3, 0], [3, 0]])
    assert.deepEqual((await timedState(null, ['junior'])).leaderboard.map(entry => entry.points), [quick, slow, 0])
    assert.equal((await timedState(junior)).leaderboard, null)

    await db.query('update public.club_quizzes set anonymous_results=true where id=$1', [timedQuiz])
    assert.equal((await timedState()).leaderboard, null)
    const board = (key, filter=null) => sql('select public.club_quiz_leaderboard($1,$2) as data', [key,filter])
    assert.deepEqual(await board(timedQuiz), [])
    const personal = await sql("insert into public.club_quizzes (title,questions,published_at,target_groups) values ('Poäng',$1,now(),$2) returning id as data", [JSON.stringify(questions),allGroups])
    await submit(personal,junior,[1,0])
    await submit(personal,juniorPeer,[1,0])
    await submit(personal,youth,[0,0])
    assert.deepEqual(await board(personal), [])
    await db.query('update public.club_quizzes set closed_at=now() where id=$1',[personal])
    assert.deepEqual(await board(personal), [], 'old self-paced results are private')
    await db.query('update public.club_quizzes set anonymous_results=false where id=$1',[personal])
    assert.deepEqual((await board(personal)).map(e=>[e.rank,e.points]), [[1,1000],[1,1000],[3,500]])
    assert.deepEqual((await board(personal,['ungdom_svart'])).map(e=>e.rank), [1])
    await db.query('update public.club_quizzes set anonymous_results=true where id=$1',[personal])
    assert.deepEqual(await board(personal), [])
    assert.ok((await cards(junior, 'junior')).some(card => card.id === personal))
    await db.query('delete from public.club_quizzes where id=$1 and closed_at is not null', [personal])
    assert.ok(!(await cards(junior, 'junior')).some(card => card.id === personal))
    assert.equal((await results(personal)).respondents, 0)
    const makeActivity = async kind => {
      const { questions } = normalizeQuizDraft({ title: 'Gruppen', kind, targetGroups: allGroups,
        questions: [{ prompt: 'Ditt val?', options: ['A', 'B'], correctIndex: 1 }] }, { publish: true })
      return sql("insert into public.club_quizzes (title,questions,published_at,target_groups) values ('Gruppen',$1,now(),$2) returning id as data", [JSON.stringify(questions),allGroups])
    }
    const cloud = await makeActivity('cloud')
    const write = (id, person, text) => sql('select public.club_quiz_submit_text($1,$2,$3,null) as data', [id,person,[text]])
    await assert.rejects(submit(cloud,junior,[0]), { code: 'PT400' })
    await assert.rejects(write(cloud,junior,'två ord'), { code: 'PT400' })
    const sent = await write(cloud,junior,'Glädje')
    assert.deepEqual(await write(cloud,junior,'Glädje'), sent)
    await assert.rejects(write(cloud,junior,'Nytt'), { code: 'PT409' })
    await write(cloud,youth,'glädje')
    assert.deepEqual((await results(cloud)).texts, [[{text:'glädje',count:2}]])
    assert.equal((await results(cloud,['junior'])).texts[0][0].count, 1)
    assert.equal((await cards(junior,'junior')).find(item=>item.id===cloud).kind,'cloud')
    const openQuestion = await makeActivity('open')
    await write(openQuestion, junior, 'Mer tid i vattnet')
    assert.deepEqual((await results(openQuestion)).texts, [[{text:'Mer tid i vattnet',count:1}]])
    const scale = await makeActivity('scale')
    await submit(scale,junior,[4])
    assert.deepEqual((await results(scale)).counts, [[0,0,0,0,1]])
    const poll = await makeActivity('poll')
    await assert.rejects(write(poll,junior,'Text'), {code:'PT400'})
    await submit(poll,junior,[1])
    assert.equal((await results(poll)).correctTotal, 0)
    const team = await makeActivity('team')
    await submit(team,junior,[1])
    await submit(team,juniorPeer,[0])
    await submit(team,youth,[0])
    assert.deepEqual((await results(team,['junior'])).teams, [{id:'junior',members:2,correct:1}])

    const mixed = [{name:'Blå',members:[junior,youth]}, {name:'Röd',members:[juniorPeer]}]
    const match = await sql(`insert into public.club_quizzes (title,questions,published_at,target_groups,target_profiles,live_mode,custom_teams)
      values ('Lagtävling',$1,now(),$2,$3,true,$4) returning id as data`,
      [JSON.stringify(timedQuestions.map((q,i)=>({...q,kind:'team',timeLimitSeconds:i ? 0 : 30}))), allGroups,
        [junior,juniorPeer,youth],JSON.stringify(mixed)])
    const step = (rev,action)=>sql('select public.club_quiz_live_control($1,$2,$3,null) as data',[match,rev,action])
    const answer = (person,round,choice)=>sql('select public.club_quiz_live_vote($1,$2,$3,$4,null) as data',[match,person,round,choice])
    await step(1,'next')
    await answer(junior,0,1)
    await answer(youth,0,0)
    await answer(juniorPeer,0,1)
    await assert.rejects(answer(notInvited,0,1),{code:'PT404'})
    assert.equal((await lobbyState(match,null,allGroups)).teams,undefined)
    await step(2,'reveal')
    const standings = (await lobbyState(match,null,allGroups)).teams
    assert.deepEqual(standings.map(t=>[t.name,t.members,t.correct]),[['Blå',2,1],['Röd',1,1]])
    assert.ok(standings[0].points>500 && standings[0].points<=1000)
    assert.equal((await lobbyState(match,junior,allGroups)).teams,undefined)
    assert.equal((await results(match,['junior'])).teams[0].members,1)
    await step(3,'next')
    assert.equal((await lobbyState(match,null,allGroups)).roundEndsAt,null)
    await answer(junior,1,0)
    await step(4,'reveal')
    await step(5,'finish')
    const end = await lobbyState(match,null,allGroups)
    assert.equal(end.leaderboard,null)
    assert.equal(end.teams[0].points,standings[0].points+500)
    assert.deepEqual(end.teams,(await results(match)).teams)
  } finally { await db.close() }
})
