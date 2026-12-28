import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { featureFaqFor } from '../shared/feature-faq.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'

process.env.SUPABASE_URL = 'https://assistant-faq.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture-only'
process.env.SIMKOLL_SWIMMER_CODE = 'faq-swimmer'
process.env.SIMKOLL_COACH_CODE = 'faq-coach'
process.env.OPENAI_API_KEY = 'fixture-only'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/workouts.js')
const { stockholmDate } = await import('../server/profile-auth.js')
const profileId = '11111111-1111-4111-8111-111111111111'
const competitionId = '22222222-2222-4222-8222-222222222222'
const eventId = '33333333-3333-4333-8333-333333333333'
const fetchBeforeTest = globalThis.fetch
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
afterEach(() => {
  globalThis.fetch = fetchBeforeTest
  delete process.env.OPENAI_SWIMMER_CHAT_MODEL
  delete process.env.OPENAI_COACH_CHAT_MODEL
  delete process.env.OPENAI_MODEL
})

async function ask(role, question, options = {}) {
  const reads = [], writes = [], requests = []
  globalThis.fetch = async (url, init = {}) => {
    const parsed = new URL(url), table = parsed.pathname.split('/').at(-1)
    if (parsed.hostname === 'api.openai.com') {
      const body = JSON.parse(init.body)
      assert.equal(parsed.pathname, '/v1/chat/completions')
      requests.push(body)
      if (options.modelStatus && requests.length === 1) return json({ error: { code: 'model_not_found' } }, options.modelStatus)
      return json({ choices: [{ message: { content: JSON.stringify({ text: 'Svar från testmodellen.' }) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } })
    }
    assert.equal(parsed.hostname, 'assistant-faq.invalid', 'no live network or provider calls')
    if (table === 'reward_point_totals') {
      assert.deepEqual(JSON.parse(init.body), { p_profile_ids: [profileId] })
      return json({ [profileId]: 85 })
    }
    if (init.method && init.method !== 'GET') {
      assert.equal(table, 'ai_usage_logs')
      writes.push(JSON.parse(init.body))
      return json([])
    }
    reads.push({ table, query: parsed.searchParams })
    if (Object.hasOwn(options.tables || {}, table)) return json(options.tables[table])
    if (table === 'profile_sessions') return json([{ profile_id: profileId }])
    if (table === 'profiles') return json([{ id: profileId, display_name: 'Exempel', training_group: 'junior', active: true, approval_status: 'approved', flight_record_offer_id: 'fixture-offer', flight_record_choice: 'active' }])
    if (table === 'app_settings') return json([{ setting_key: 'webapp', setting_value: { openChat: { enabled: false } } }])
    return json([])
  }
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  const code = options.coach ? createCoachToken({ id: profileId, role: options.coach }) : `faq-${role}`
  const run = options.coach ? coachSessionFixture(handler) : handler
  await run({ method: 'POST', query: {}, headers: { 'x-simkoll-code': code, cookie: 'simkoll_session=fixture' }, body: { action: 'assistant-chat', question, history: options.history, profileId: 'other' } }, response)
  return {
    response, reads, writes, requests,
    system: requests[0]?.messages[0].content,
    context: requests.length ? JSON.parse(requests[0].messages[1].content).context : null,
  }
}

test('coach help uses current settings and the relevant coach FAQ without any calendar or swimmer reads', async () => {
  const { response, reads, writes, requests, system, context } = await ask('coach', 'Hur skapar jag passförslag med AI?')
  assert.equal(response.code, 200)
  assert.equal(response.data.text, 'Svar från testmodellen.')
  const entry = featureFaqFor('coach').find(item => item.id === 'workout-generation')
  assert.ok(system.includes(entry.question))
  for (const paragraph of entry.answer) assert.ok(system.includes(paragraph))
  assert.doesNotMatch(system, /Hur spelar jag Simkoll Kustrally/)
  assert.match(system, /Simkolls tränarassistent/)
  assert.match(system, /Dold meny och behörighet är olika saker/)
  assert.ok(context.coachFeatureSettings.navigation.length)
  assert.deepEqual(reads.map(row => row.table), ['app_settings', 'app_settings'])
  assert.equal(requests[0].model, 'gpt-6-luna')
  assert.equal(requests[0].reasoning_effort, 'none')
  assert.equal(requests[0].store, false)
  assert.equal(requests[0].max_completion_tokens, 500)
  assert.equal(writes.length, 1)
})

const attendanceSettings = ['followup', 'reports'].map(key => ({ setting_key: 'module_' + key, setting_value: { scope: 'all' } }))

test('a coach can open both attendance views directly without model, calendar or swimmer data', async () => {
  const options = { coach: 'head_coach', tables: { coach_accounts: [{role:'head_coach'}], app_settings: attendanceSettings } }
  for (const question of ['vart hittar jag närvaro rapport', 'Var hittar jag närvarorapporten?', 'Var ser jag närvaron mot simmålet?', 'Narvaro-rapporter ?', 'Var kan jag se närvaro för min grupp?']) {
    const { response, reads, requests, writes } = await ask('coach', question, options)
    assert.equal(response.code, 200)
    assert.match(response.data.text, /Meny → Följa upp/)
    assert.match(response.data.text, /Uppföljning → Närvaro.*Närvaro mot simmål.*månad för månad/)
    assert.match(response.data.text, /Rapporter → Närvaro.*Skapa rapport.*exportera/)
    assert.deepEqual(response.data.destinations, ['followup','reports'])
    assert.deepEqual(requests, [])
    assert.deepEqual(writes, [])
    assert.deepEqual(reads.map(row => row.table), ['app_settings','app_settings','coach_accounts'])
  }
})

test('a coach without the attendance report type gets only the followup shortcut', async () => {
  const navigation_assignment = { coach: { followup: true, reports: true }, reports: { types: ['health'], groups: ['junior'] } }
  const { response } = await ask('coach', 'Var finns närvarorapporten?', {
    coach: 'coach', tables: { coach_accounts: [{ role:'coach', navigation_assignment }], app_settings: attendanceSettings },
  })
  assert.deepEqual(response.data.destinations, ['followup'])
  assert.match(response.data.text, /Rapporter → Närvaro.*syns inte/)
  assert.doesNotMatch(response.data.text, /Skapa rapport/)
})

test('questions about attendance calculations and exports keep both guides, and leave the model room to answer', async () => {
  const { system, requests, context } = await ask('coach', 'Kan jag exportera den?', {
    coach: 'superadmin', tables: { coach_accounts: [{role:'superadmin'}], app_settings: attendanceSettings },
    history: [{from:'user',text:'Vart hittar jag närvaro rapport?'},{from:'assistant',text:'Titta under Följa upp.'}],
  })
  assert.equal(requests.length, 1)
  assert.match(system, /Hur fungerar Uppföljning\?/)
  assert.match(system, /Hur fungerar Rapporter\?/)
  assert.match(system, /Excel eller Skriv ut \/ PDF/)
  assert.doesNotMatch(system, /Assistenten jämför registrerade pass med dina egna planerade pass/)
  assert.equal(context.coachFeatureSettings.navigation.find(item => item.key === 'followup').section, 'Följa upp')
  const more = await ask('coach', 'Var hittar jag närvarorapporten och hur räknas simmålet?')
  assert.match(more.system, /Varje måldag ger en sjundedel/)
})

test('a swimmer asking about attendance keeps their own help with no coach actions', async () => {
  const { response, system } = await ask('swimmer','var hittar jag närvaro rapport')
  assert.match(system, /Hur räknas min närvaro och närvaroprocent/)
  assert.doesNotMatch(system, /Uppföljning → Närvaro|Rapporter → Närvaro/)
  assert.equal(response.data.destinations, undefined)
})

test('swimmer help remains personal and avoids unrelated or private data reads', async () => {
  const { response, reads, writes, system, context } = await ask('swimmer', 'Fan, varför saknas simmeter och hur fungerar sömnpilen?')
  assert.equal(response.code, 200)
  assert.equal(response.data.text, 'Svar från testmodellen.')
  for (const id of ['diary-volume', 'sleep-direction']) {
    assert.ok(system.includes(featureFaqFor('swimmer').find(item => item.id === id).question), id)
  }
  assert.match(system, /Simkolls simmarassistent/)
  assert.doesNotMatch(system, /Skapa passförslag med AI och variationsreglaget/)
  assert.equal(context.swimmerView.flightRecord, 'active')
  assert.equal(context.swimmerView.features.infoFranTranarna, false)
  assert.equal(context.coachFeatureSettings, undefined)
  assert.deepEqual(reads.map(row => row.table), ['app_settings', 'profile_sessions', 'profiles'])
  assert.equal(writes[0].actor_profile_id, profileId)
})

test('swimmer statistics come from their own records, without reading the calendar', async () => {
  const { response, reads, context } = await ask('swimmer', 'Hur många simpass har jag gjort den här veckan?', {
    tables: { personal_training_sessions: [{ activity_type: 'swim', session_slot: 'evening', session_date: stockholmDate() }] },
  })
  assert.equal(response.data.text, 'Svar från testmodellen.')
  assert.equal(context.trainingAndGoals.thisWeekSummary.completedSwim, 1)
  assert.equal(context.upcomingPlans, undefined)
  assert.equal(context.latestCoachMessages, undefined)
  assert.ok(!reads.some(row => row.table === 'development_goals'))
  for (const row of reads.filter(row => row.query.has('profile_id'))) assert.equal(row.query.get('profile_id'), `eq.${profileId}`)
})

test('a progress question gets own test results, comparable changes and PB milestones', async () => {
  const today = stockholmDate(), yesterday = planningAddDays(today, -1)
  const swimTime = { kind: 'test', distance_meters: 100, stroke: 'freestyle', pool_length: 25, start_type: 'push', exercise: 'full', equipment: [], timing_method: 'hand' }
  const { reads, context, system } = await ask('swimmer', 'Hur går det för mig?', {
    tables: {
      training_swim_times: [
        { ...swimTime, result_date: today, result_time: 5870 },
        { ...swimTime, result_date: yesterday, result_time: 6000 },
        { ...swimTime, result_date: yesterday, result_time: 5800, equipment: ['fins'] },
        { ...swimTime, result_date: today, result_time: 4600, kind: 'training' },
      ],
      point_events: [
        { id: 'pb', event_type: 'personal_best', source_key: `pb_competition:${today}:Sprintcupen`, points: 3, created_at: `${today}T12:00:00Z` },
        { id: 'streak', event_type: 'streak_milestone', source_key: 'streak:50', points: 50, created_at: `${today}T12:00:00Z` },
      ],
    },
  })
  assert.equal(context.practiceTimes.matchingCount, 3)
  assert.deepEqual(context.practiceTimes.testRaceComparisons.map(item => item.secondsFaster), [1.3])
  assert.ok(context.recentAchievements.recent.some(item => item.type === 'tempus-personal-best' && item.competition === 'Sprintcupen'))
  assert.ok(context.recentAchievements.recent.some(item => item.type === 'login-streak' && item.days === 50))
  assert.match(system, /testRaceComparisons/)
  assert.equal(context.trainingDiary.range.end, today)
  for (const table of ['training_swim_times', 'point_events']) {
    assert.equal(reads.find(item => item.table === table).query.get('profile_id'), `eq.${profileId}`)
  }
  assert(!reads.some(item => item.table === 'private_messages'))
})

test('schedule follow-up keeps the relevant context and removes hidden and other-group plans', async () => {
  const tomorrow = planningAddDays(stockholmDate(), 1)
  const plan = { plan_date: tomorrow, time_of_day: 'morning', title: 'Mitt kommande pass', activity_type: 'swim', target_groups: ['junior'] }
  const { response, context } = await ask('swimmer', 'Och vilken tid?', {
    history: [{ from: 'user', text: 'När är nästa simpass?' }, { from: 'assistant', text: 'Ett äldre svar.' }],
    tables: { training_plans: [plan, { ...plan, title: 'Dolt', hidden_from_weekly_planning: true }, { ...plan, title: 'Annan grupp', target_groups: ['orange'] }] },
  })
  assert.equal(response.data.text, 'Svar från testmodellen.')
  assert.deepEqual(context.upcomingPlans.map(row => row.title), [plan.title])
  assert.equal(context.swimmerSwimCalendar.length, 1)
})

test('swimmer entries are matched to the actual competition and scoped to their profile', async () => {
  const { reads, context } = await ask('swimmer', 'Vilka grenar har jag skickat in?', {
    tables: {
      competition_entries: [{ competition_id: competitionId, event_id: eventId, status: 'submitted' }],
      competition_events: [{ id: eventId, competition_id: competitionId, label: '100 m frisim' }],
      competition_calendar: [{ id: competitionId, title: 'SIM', target_groups: ['junior'] }],
    },
  })
  assert.equal(reads.find(row => row.table === 'competition_entries').query.get('profile_id'), `eq.${profileId}`)
  assert.equal(context.myCompetitionEntriesStatus, 'available')
  assert.equal(context.myCompetitionEntries[0].event, '100 m frisim')
})

test('role-specific model overrides apply independently and the default falls back on missing access', async () => {
  process.env.OPENAI_COACH_CHAT_MODEL = 'gpt-4.1-mini'
  process.env.OPENAI_MODEL = 'gpt-4o-mini'
  const coach = await ask('coach', 'Hur byter jag meny?')
  assert.equal(coach.requests[0].model, 'gpt-4.1-mini')
  assert.equal(coach.requests[0].reasoning_effort, undefined)
  const swimmer = await ask('swimmer', 'Hur byter jag profilbild?', { modelStatus: 404 })
  assert.equal(swimmer.response.data.text, 'Svar från testmodellen.')
  assert.deepEqual(swimmer.requests.map(body => body.model), ['gpt-6-luna', 'gpt-4o-mini'])
  assert.deepEqual(swimmer.writes.map(row => [row.model, row.status]), [['gpt-6-luna', 'failure'], ['gpt-4o-mini', 'success']])
})

test('tider are read from the session profile and grouped by comparable conditions', async () => {
  const today = stockholmDate()
  const time = { result_date: today, distance_meters: 100, stroke: 'freestyle', pool_length: 25, start_type: 'dive', exercise: 'full', equipment: [], timing_method: 'hand', kind: 'test' }
  const { reads, context } = await ask('swimmer', 'Vad är mitt snabbaste testlopp på 100 frisim i kortbana?', {
    tables: {
      training_swim_times: [
        { ...time, result_time: 6010 },
        { ...time, result_time: 6100 },
        { ...time, result_time: 6200, start_type: 'push' },
        { ...time, result_time: 5550, pool_length: 50 },
        { ...time, result_time: 5300, kind: 'training' },
      ],
    },
  })
  const read = reads.find(row => row.table === 'training_swim_times')
  assert.equal(read.query.get('profile_id'), `eq.${profileId}`)
  assert(!reads.some(row => row.table === 'competition_results' || row.table === 'responses'))
  assert.equal(context.practiceTimes.matchingCount, 3)
  assert.deepEqual(context.practiceTimes.bestByCategory.map(row => row.time), ['1:00,10', '1:02,00'])
})

test('competition history keeps official and manual rows separate and can select a stroke, distance and pool', async () => {
  const result = { event: '100 m Freestyle', pool: '25 M', result_date: stockholmDate(), competition_name: 'Testcupen', swim_time: '01:00.04', result_time: 6004, source: 'tempus' }
  const { context, reads } = await ask('swimmer', 'Vad har jag för personbästa på 100 frisim i 25 m bassäng?', {
    tables: { competition_results: [result, { ...result, source: 'manual', result_time: 5900, swim_time: '59,00' }, { ...result, pool: '50 m' }, { ...result, event: '200 m Freestyle' }] },
  })
  assert.equal(reads.find(row => row.table === 'competition_results').query.get('profile_id'), `eq.${profileId}`)
  assert(!reads.some(row => row.table === 'training_swim_times'))
  assert.equal(context.competitionResults.matchingCount, 2)
  assert.deepEqual(context.competitionResults.bestByCategory.map(row => row.source), ['tempus', 'manual'])
})

test('diary statistics cover the requested period and ordinary stats do not read private text', async () => {
  const today = stockholmDate()
  const { reads, context } = await ask('swimmer', 'Hur många simmeter har jag simmat senaste 3 månaderna?', {
    tables: { responses: [{ id: 'report', activity_date: today, day_type: 'after', activity_type: 'swim', session_slot: 'afternoon_swim', activity_distance_meters: 3400, activity_minutes: 90, rpe: 6, comment: 'PRIVATE COMMENT' }] },
  })
  assert.equal(context.trainingDiary.range.end, today)
  assert(context.trainingDiary.range.days >= 90)
  assert.equal(context.trainingDiary.current.swimMeters, 3400)
  assert.equal(context.trainingDiary.current.minutes, 90)
  assert(!JSON.stringify(context).includes('PRIVATE COMMENT'))
  assert(!reads.some(row => ['training_diary_reflections', 'private_messages', 'coach_activity_notes'].includes(row.table)))
})

test('own reflections are included only upon request and the ignored body profile cannot redirect diary access', async () => {
  const today = stockholmDate()
  const { context, reads } = await ask('swimmer', 'Vad skrev jag i min dagboksreflektion idag?', {
    tables: { training_diary_reflections: [{ entry_key: 'old-entry', activity_date: today, what_worked: 'Vändningarna.', next_time: 'Fokusera på starten.' }] },
  })
  assert.equal(reads.find(row => row.table === 'training_diary_reflections').query.get('profile_id'), `eq.${profileId}`)
  assert.equal(context.trainingDiary.entries[0].reflection.whatWorked, 'Vändningarna.')
  assert(!reads.some(row => row.table === 'private_messages' || row.table === 'coach_activity_notes'))
})

test('planned attendance deduplicates coach marks and separates extra sessions', async () => {
  const today = stockholmDate()
  const row = { profile_id: profileId, session_slot: 'morning_swim' }
  const { context, reads } = await ask('swimmer', 'Hur ser min närvaro ut de senaste 28 dagarna?', { tables: {
    planned_training_sessions: [{ ...row, planned_date: today }, { ...row, planned_date: planningAddDays(today, -1) }],
    session_attendance: [{ ...row, attendance_date: today, present: true }],
    personal_training_sessions: ['morning_swim', 'afternoon_swim'].map(slot => ({ ...row, activity_type: 'swim', session_date: today, session_slot: slot })),
  } })
  assert.deepEqual(context.attendance.current.swim, { completed: 2, planned: 2, completedAsPlanned: 1, extra: 1, percentOfOwnPlan: 50, daysWithTraining: 1 })
  assert.equal(context.attendance.previous.total.percentOfOwnPlan, null)
  for (const table of ['session_attendance','responses','planned_training_sessions','personal_training_sessions']) {
    assert.equal(reads.find(row => row.table === table).query.get('profile_id'), 'eq.' + profileId)
  }
})

test('personal levels use the authenticated total and actual thresholds without awarding points', async () => {
  const { context, reads } = await ask('swimmer', 'Hur många poäng har jag och hur långt har jag kvar till nästa nivå?', { tables: {
    reward_levels: [{ name: 'Säl', min_points: 10 }, { name: 'Delfin', min_points: 100 }],
  } })
  assert.equal(context.rewards.current.name, 'Säl')
  assert.equal(context.rewards.next.remaining, 15)
  assert.equal(context.rewards.total, 85)
  assert(!reads.some(row => ['responses','personal_training_sessions','training_plans'].includes(row.table)))
})

const games = { app_settings: [{ setting_key: 'game_schedule', setting_value: { schedule: [
  { gameKey: 'norrland', startDate: '2025-01-01', endDate: '2099-12-31' },
  { gameKey: 'balance', startDate: '2024-01-01', endDate: '2024-02-01' },
  { gameKey: 'skijump', startDate: '2024-01-01', endDate: '2024-02-01', published: false },
] } }] }

test('ranking returns public leader separately from language model, private ids stay out', async () => {
  const { response, context, requests } = await ask('swimmer', 'Vem leder veckans spel och vilket är mitt rekord?', { tables: {
    ...games, game_scores: [{ game_key: 'norrland', profile_id: 'other-id', score: 500, profiles: { display_name: 'Klubbkompis739' } },
      { game_key: 'norrland', profile_id: profileId, score: 100, profiles: { display_name: 'SimprofilQ92' } }],
  } })
  assert.equal(response.data.leader.name, 'Klubbkompis739')
  assert.equal(context.weeklyGame.standing.yourRankInTop10, 2)
  assert.equal(context.weeklyGame.standing.weekStart, null)
  assert.match(context.weeklyGame.standing.leaderResult, /^50\s000 poäng$/)
  assert.match(context.weeklyGame.standing.yourResult, /^10\s000 poäng$/)
  assert.match(context.weeklyGame.tip, /flipper/)
  assert.doesNotMatch(JSON.stringify(requests), /Klubbkompis739|other-id|SimprofilQ92/)
})

test('only visible games without a saved result are suggested', async () => {
  const { context, reads } = await ask('swimmer', 'Vilka spel har jag inte spelat än?', { tables: {
    ...games, game_scores: [{ game_key: 'norrland' }],
  } })
  assert.deepEqual(context.weeklyGame.history.withoutSavedResult, ['Preppes balansjakt'])
  assert.equal(reads.find(row => row.table === 'game_scores').query.get('profile_id'), 'eq.' + profileId)
})

test('disabled games and talks never fetch leaderboard or conversation', async () => {
  const { reads, context } = await ask('swimmer', 'Vem leder veckans spel? Visa mitt utvecklingssamtal.', { tables: {
    app_settings: ['module_weekly_games','module_development_talks'].map(setting_key => ({ setting_key, setting_value: { scope: 'off' } })),
  } })
  assert.equal(context.weeklyGame.status, 'unavailable')
  assert.equal(context.myDevelopmentTalksStatus, 'unavailable')
  assert(!reads.some(row => ['game_scores','development_talks'].includes(row.table)))
})

test('past competitions and Swedish PB abbreviations come from results rather than calendar', async () => {
  const tables = { competition_results: ['100 m Breaststroke','200 m Breaststroke'].map(event => ({
    event, competition_name: 'Vårcupen', result_date: stockholmDate(), pool: '25 M', source: 'tempus', result_time: 7200, swim_time: '1:12,00',
  })) }
  const { context, reads } = await ask('swimmer', 'Vilka tävlingar har jag simmat i år?', { tables })
  assert.equal(context.competitionResults.meetsByNameAndYear[0].resultCount, 2)
  assert(!reads.some(row => row.table === 'competition_calendar'))
  const pb = await ask('swimmer', 'Mitt pers på 100 bröst i kortbana?', { tables })
  assert.equal(pb.context.competitionResults.matchingCount, 1)
})

test('next submitted meet skips earlier drafts', async () => {
  const { context } = await ask('swimmer', 'Vilka grenar är jag anmäld till på nästa tävling?', { tables: {
    competition_entries: [{ competition_id: competitionId, event_id: eventId, status: 'approved' }, { competition_id: 'draft', event_id: 'other', status: 'draft' }],
    competition_events: [{ id: eventId, competition_id: competitionId, label: '100 m frisim' }, { id: 'other', competition_id: 'draft', label: '50 m frisim' }],
    competition_calendar: [{ id: competitionId, title: 'Cup', start_date: planningAddDays(stockholmDate(), 7), target_groups: ['junior'] }, { id: 'draft', title: 'Utkast', start_date: stockholmDate(), target_groups: ['junior'] }],
  } })
  assert.equal(context.nextSubmittedMeet, 'Cup')
  assert.equal(context.myCompetitionEntries[0].status, 'draft')
})

test('swimmer help includes quiz and group chat without reading private messages', async () => {
  for (const [question, id] of [['Hur fungerar livequiz?', 'swimmer-quiz'], ['Var hittar jag gruppchatten?', 'group-chat']]) {
    const { system, reads } = await ask('swimmer', question)
    assert.ok(system.includes(featureFaqFor('swimmer').find(item => item.id === id).question))
    assert.deepEqual(reads.map(row => row.table), ['app_settings', 'profile_sessions', 'profiles'])
  }
})

test('personal trend compares two periods, while a meet with the pinball name is not a game request', async () => {
  const { context } = await ask('swimmer', 'Hur ser min trend ut de senaste fyra veckorna?')
  assert.equal(context.trainingDiary.range.days, 28)
  assert.ok(context.trainingDiary.previous)
  const meet = await ask('swimmer', 'Mitt PB på Norrlandsmästerskapen?')
  assert.equal(meet.context.weeklyGame, undefined)
  assert.ok(meet.context.competitionResults)
})

test('two-day briefing includes tomorrow’s group celebration and ongoing meet without hidden or locked details', async () => {
  const today = stockholmDate(), tomorrow = planningAddDays(today, 1)
  const { context, system, requests, reads } = await ask('swimmer', 'Vad behöver jag ha koll på idag och imorgon?', {
    history: [{ from: 'user', text: 'Min träningsdagbok' }],
    tables: {
      training_plans: [
        { plan_date: tomorrow, title: 'Luciafirande', target_groups: ['junior'], calendar_link: { time: '18:30' }, location: 'Foajén' },
        { plan_date: tomorrow, title: 'Annan grupp', target_groups: ['senior'] },
        { plan_date: tomorrow, title: 'Dold aktivitet', hidden_from_weekly_planning: true },
        { plan_date: planningAddDays(tomorrow, 1), title: 'Övermorgon' },
      ],
      daily_workouts: [{ id: 'one', workout_date: today, title: 'Frisim', time_of_day: 'morning', content: 'Låst serie', note: 'Privat kommentar' }],
      planned_training_sessions: [{ planned_date: today, session_slot: 'morning_swim' }],
      competition_calendar: [{ title: 'Vintercupen', start_date: planningAddDays(today, -1), end_date: today, target_groups: ['junior'] }],
      development_goals: [{ title: 'Vändningar', next_step: 'Håll linjen' }],
    },
  })
  const [first, second] = context.briefing.days
  assert.equal(first.date, today)
  assert.equal(first.activities[0].plannedBySwimmer, true)
  assert.equal(first.competitions[0].title, 'Vintercupen')
  assert.equal(second.competitions.length, 0)
  assert.equal(second.date, tomorrow)
  assert.deepEqual(second.activities.map(item => [item.title, item.time, item.place]), [['Luciafirande', '18:30', 'Foajén']])
  assert.equal(context.briefing.goals[0].title, 'Vändningar')
  assert.match(system, /firanden/)
  assert.doesNotMatch(JSON.stringify(requests[0].messages[1]), /Annan grupp|Dold aktivitet|Övermorgon|Låst serie|Privat kommentar|Min träningsdagbok/)
  for (const table of ['development_goals', 'planned_training_sessions']) {
    assert.equal(reads.find(row => row.table === table).query.get('profile_id'), 'eq.' + profileId)
  }
  assert(!reads.some(row => ['responses','development_talks','coach_activity_notes'].includes(row.table)))
})

test('coach assistant receives the same Simtävlingar guidance as the module help', async () => {
  const { system } = await ask('coach', 'Hur fungerar Simtävlingar?')
  const entry = featureFaqFor('coach', 'modules').find(item => item.id === 'module-meets')
  for (const text of entry.answer) assert.ok(system.includes(text))
})

const personalBestsQuestion = 'Vilka är mina personbästa per gren och bassänglängd?'
test('swimmer shortcut returns actual personal bests per event, pool and source without a model', async () => {
  const race = { source: 'tempus', event: '100 m Freestyle', pool: '25 m', result_time: 6203,
    result_date: stockholmDate(), competition_name: 'Testcupen' }
  const { response, reads, requests } = await ask('swimmer', personalBestsQuestion, {
    tables: { competition_results: [
      race, { ...race, event: '100m frisim', result_time: 6100 },
      { ...race, pool: 'Långbana', result_time: null, swim_time: '1:04.15' },
      { ...race, source: 'manual', result_time: 6012 },
      { ...race, event: '50 m fjäril', result_time: 2897 },
      { ...race, event: '4x100m frisim' }, { ...race, pool: 'yards' },
      { ...race, result_time: 15, swim_time: 'DQ' }, { ...race, result_time: 0 },
      { ...race, result_time: 1, result_date: '2999-12-01' },
    ] },
  })
  assert.equal(response.code, 200)
  assert.equal(requests.length, 0)
  assert.equal(reads.find(row => row.table === 'competition_results').query.get('profile_id'), 'eq.' + profileId)
  assert.deepEqual(response.data.records.map(row => [row.event, row.pool, row.source, row.time]), [
    ['50 m fjärilsim', 25, 'tempus', '28,97'],
    ['100 m frisim', 25, 'tempus', '1:01,00'],
    ['100 m frisim', 25, 'manual', '1:00,12'],
    ['100 m frisim', 50, 'tempus', '1:04,15'],
  ])
  assert.equal(response.data.records[1].competition, 'Testcupen')
  assert.equal(response.data.records[1].date, stockholmDate())
})

test('personal bests respect disabled competition access and distinguish no results', async () => {
  const blocked = await ask('swimmer', personalBestsQuestion, { tables: {
    app_settings: [{ setting_key: 'module_competition_results', setting_value: { scope: 'off' } }],
  } })
  assert.equal(blocked.requests.length, 0)
  assert(!blocked.reads.some(row => row.table === 'competition_results'))
  assert.match(blocked.response.data.text, /inte tillgång/)
  const empty = await ask('swimmer', 'Visa mina PB!')
  assert.equal(empty.requests.length, 0)
  assert.match(empty.response.data.text, /inga individuella/)
})
