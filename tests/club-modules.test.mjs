import test from 'node:test'
import assert from 'node:assert/strict'
import { moduleAllowsGroup } from '../shared/club-modules.js'

process.env.SUPABASE_URL = 'https://club-modules-test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'club-modules-test-secret'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
process.env.SIMKOLL_COACH_CODE = 'shared-fixture'
const { default: goals } = await import('../api/goals.js')
const { default: weeklyReport } = await import('../api/weekly-report.js')
const { default: analytics } = await import('../api/analytics.js')
const { default: notifications } = await import('../api/notifications.js')
const { default: points } = await import('../api/points.js')
const { default: profiles } = await import('../api/profiles.js')
const { default: training } = await import('../api/training.js')
const { default: workouts } = await import('../api/workouts.js')
const { createCoachToken } = await import('../server/coach-auth.js')
const { resolveClubModules } = await import('../server/club-modules.js')
const actor = '11111111-1111-4111-8111-111111111111'
const token = role => createCoachToken({ id: actor, role, display_name: role })
const moduleBody = (module, scope, groupIds = []) => ({ action: 'save-module', module, setting: { scope, groupIds } })
const all = { scope: 'all', groupIds: [] }
const off = { scope: 'off', groupIds: [] }
const juniors = { scope: 'groups', groupIds: ['junior'] }

async function call(code, body, query = {}) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data } }
  await goals({ method: body ? 'POST' : 'GET', query, body, headers: { 'x-simkoll-code': code } }, response)
  return response
}

test('existing settings seed availability while an invalid saved scope stays closed', () => {
  const legacy = { setting_key: 'development_talks', setting_value: { enabled: false } }
  assert.deepEqual(resolveClubModules([legacy]), {
    talks: off, 'flight-record': all, games: all, meeting: all, trends: all, competition: all, quiz: off, followup: off, reports: off, jump: off, meets: off, qualifications: off, legends: off, evaluation: off,
  })
  const rows = [
    legacy,
    { setting_key: 'module_development_talks', setting_value: { scope: 'groups', groupIds: ['ungdom_svart'] } },
    { setting_key: 'module_flight_record', setting_value: { scope: 'groups', groupIds: [''] } },
  ]
  const modules = resolveClubModules(rows)
  assert.equal(moduleAllowsGroup(modules.talks, 'Ungdom Svart'), true)
  assert.equal(moduleAllowsGroup(modules.talks, 'junior'), false)
  assert.equal(moduleAllowsGroup(modules.talks, null), false)
  assert.equal(modules['flight-record'].scope, 'off')
})

test('only an active superadmin can change module scope and saved module choices are independent', async t => {
  const settings = new Map([
    ['development_talks', { enabled: false }], ['webapp', { coach: { talks: false } }],
  ])
  const audits = []
  let suspended = false
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input)
    assert.equal(url.host, 'club-modules-test.invalid')
    const table = url.pathname.split('/').at(-1)
    if (table === 'coach_accounts') return Response.json(suspended ? [] : [{ id: actor }])
    if (table === 'training_groups') {
      assert.equal(url.searchParams.get('active'), 'eq.true')
      return Response.json([{ id: 'junior' }])
    }
    if (table === 'audit_logs') {
      audits.push(JSON.parse(options.body).details)
      return new Response(null, { status: 204 })
    }
    assert.equal(table, 'app_settings')
    if (options.method === 'POST') {
      const { setting_key, setting_value } = JSON.parse(options.body)
      settings.set(setting_key, setting_value)
      return new Response(null, { status: 204 })
    }
    const keys = url.searchParams.get('setting_key').slice(4, -1).split(',')
    return Response.json(keys.filter(key => settings.has(key)).map(key => ({ setting_key: key, setting_value: settings.get(key) })))
  })
  const enable = moduleBody('flight-record', 'groups', ['junior'])
  for (const code of [token('head_coach'), token('coach'), 'shared-fixture', 'swimmer-fixture']) {
    assert.equal((await call(code, enable)).code, 403)
    assert.equal((await call(code, { action: 'toggle-talk-global', enabled: true })).code, 403)
  }
  suspended = true
  assert.equal((await call(token('superadmin'), enable)).code, 401)
  suspended = false
  assert.equal((await call(token('superadmin'), moduleBody('flight-record', 'groups', []))).code, 400)
  assert.equal((await call(token('superadmin'), moduleBody('flight-record', 'groups', ['archived']))).code, 400)
  assert.equal((await call(token('superadmin'), moduleBody('made-up', 'all'))).code, 400)
  assert.equal(settings.size, 2)
  assert.equal((await call(token('superadmin'), enable)).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('talks', 'all'))).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('games', 'off'))).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('trends', 'all'))).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('competition', 'groups', ['junior']))).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('jump', 'groups', ['junior']))).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('meeting', 'groups', ['junior']))).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('followup', 'groups', ['junior']))).code, 200)
  assert.equal((await call(token('superadmin'), moduleBody('evaluation', 'groups', ['junior']))).code, 200)
  assert.deepEqual(settings.get('module_evaluation'), juniors)
  const snapshot = await call(token('head_coach'), null, { settings: 'true' })
  assert.deepEqual(snapshot.data.modules, {
    talks: all, 'flight-record': juniors, games: off, meeting: juniors, trends: all, competition: juniors, quiz: off, followup: juniors, reports: off, jump: juniors, meets: off, qualifications: off, legends: off, evaluation: juniors,
  })
  assert.deepEqual(snapshot.data.settings.coach, { talks: false })
  assert.equal(settings.get('development_talks').enabled, false)
  assert.deepEqual(audits.map(item => [item.module, item.coachAccountId]),
    ['flight-record', 'talks', 'games', 'trends', 'competition', 'jump', 'meeting', 'followup', 'evaluation'].map(module => [module, actor]))
})

test('evaluation activation distinguishes blocked test cleanup, an open round and other save errors', async t => {
  const enable = moduleBody('evaluation', 'groups', ['junior', 'ungdom_svart'])
  let failure
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/coach_accounts')) return Response.json([{ id: actor }])
    if (url.pathname.endsWith('/training_groups')) return Response.json(enable.setting.groupIds.map(id => ({id})))
    assert.equal(url.pathname, '/rest/v1/app_settings')
    assert.equal(url.searchParams.get('on_conflict'), 'setting_key')
    const { setting_key, setting_value } = JSON.parse(options.body)
    assert.equal(setting_key, 'module_evaluation')
    assert.deepEqual(setting_value, enable.setting)
    return Response.json(failure, {status:400})
  })
  const code = token('superadmin')
  failure = {code:'21000',message:'DELETE requires a WHERE clause'}
  const blocked = await call(code,enable)
  assert.equal(blocked.code,503)
  assert.match(blocked.data.error,/SQL 212/)
  failure = {code:'P0001',message:'close evaluation first'}
  const active = await call(code,enable)
  assert.equal(active.code,409)
  assert.match(active.data.error,/Stäng först/)
  failure = {code:'42501',message:'confidential database details'}
  const other = await call(code,enable)
  assert.equal(other.code,502)
  assert.match(other.data.error,/42501/)
  assert.doesNotMatch(other.data.error,/confidential|SQL 212/)
})

const junior = '22222222-2222-4222-8222-222222222222'
const youth = '33333333-3333-4333-8333-333333333333'
const competitionId = '44444444-4444-4444-8444-444444444444'
const period = {
  start: '2026-10-11T22:00:00Z', end: '2026-10-18T22:00:00Z',
  previousStart: '2026-10-04T22:00:00Z', previousEnd: '2026-10-11T22:00:00Z', period: '7',
}
const respond = async (handler, query = {}, body, code = token('head_coach')) => {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  await handler({ method: body ? 'POST' : 'GET', query, body,
    headers: { 'x-simkoll-code': code, cookie: 'simkoll_session=fixture' } }, response)
  return response
}
const swim = (handler, query, body) => respond(handler, query, body, 'swimmer-fixture')

function moduleFixture(t, setting) {
  let swimmer = youth
  const roster = [
    { id: junior, display_name: 'Kim', training_group: 'Junior', tempus_id: '10' },
    { id: youth, display_name: 'Alex', training_group: 'ungdom_svart', tempus_id: '20' },
  ]
  const reads = []
  const time = { profile_id: junior, event: '100 m Frisim', result_time: 6200, swim_time: '1:02.00', source: 'tempus', result_date: '2026-10-12' }
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input)
    assert.equal(url.host, 'club-modules-test.invalid')
    const table = url.pathname.split('/').at(-1)
    const params = url.searchParams
    reads.push({ table, params })
    if (table === 'coach_accounts') return Response.json([{ id: actor }])
    if (table === 'profile_sessions') return Response.json([{ profile_id: swimmer }])
    if (table === 'profiles') return Response.json(roster.filter(row => !params.get('id') || params.get('id') === `eq.${row.id}`))
    if (table === 'app_settings' && params.get('setting_key')?.startsWith('in.(')) {
      const keys = params.get('setting_key').slice(4, -1).split(',')
      return Response.json(['module_weekly_games', 'module_group_trends', 'module_competition_results']
        .filter(key => keys.includes(key)).map(setting_key => ({ setting_key, setting_value: setting })))
    }
    if (table === 'reward_point_totals') return Response.json({ [swimmer]: 150 })
    if (table === 'responses') return Response.json([junior, youth, null].map(profile_id => ({
      profile_id, created_at: '2026-10-12T12:00:00Z', activity_date: '2026-10-12', day_type: 'after', feeling: 4, body: 4,
    })))
    if (table === 'competition_results') {
      if (params.get('select') === 'profile_id,event,result_time') {
        return Response.json([{ profile_id: junior, event: time.event, result_time: time.result_time }])
      }
      if (params.has('profiles.training_group')) assert.equal(params.get('profiles.training_group'), 'in.("Junior")')
      return Response.json(params.get('profile_id') === `eq.${youth}` ? [] : [time])
    }
    if (table === 'competition_calendar') return Response.json([{
      id: competitionId, title: 'Klubbcupen', start_date: '2026-12-19', end_date: '2026-12-19', entries_open: true,
    }])
    if (table === 'competition_events') return Response.json([{ id: 'event-1', event_number: 1, title: '100 m frisim' }])
    if (table === 'point_events') return Response.json([{
      id: 'streak', event_type: 'streak_milestone', source_key: 'streak:50', points: 50, created_at: '2026-12-11T07:00:00Z',
    }])
    return Response.json([])
  })
  return { reads, setSwimmer: id => { swimmer = id } }
}

test('all three optional modules can be off while points, notifications, lane times, meet entries and Flight Record work', async t => {
  const { reads } = moduleFixture(t, off)
  for (const result of [
    await swim(points, { games: 'true' }),
    await swim(points, { game: 'alltime' }),
    await swim(points, { rallyGhost: 'true' }),
    await swim(points, {}, { action: 'submit-game-score', gameKey: 'rally', score: 100 }),
    await respond(points, {}, { action: 'save-game-schedule', schedule: [] }),
    await respond(analytics, period),
    await respond(analytics, {}, { action: 'ai-insights' }),
    await respond(profiles, { tempusResults: 'true' }),
    await swim(profiles, { competitionResults: 'true' }),
    await respond(profiles, {}, { action: 'sync-tempus-results' }),
  ]) assert.equal(result.code, 403)
  assert.ok(reads.every(({ table }) => !['competition_results', 'game_scores', 'responses', 'ai_insights'].includes(table)))
  assert.equal((await swim(points)).data.total, 150)
  const inbox = await swim(notifications)
  assert.equal(inbox.code, 200)
  assert.deepEqual(inbox.data.highlights.map(item => item.type), ['streak'])
  assert.ok(reads.some(({ table, params }) => table === 'point_events' && params.get('event_type') === 'eq.streak_milestone'))
  assert.ok(reads.every(({ params }) => params.get('setting_key') !== 'eq.game_schedule'))
  assert.deepEqual((await respond(profiles, { laneTimes: 'true' })).data.results, [
    { profile_id: junior, event: '100 m Frisim', result_time: 6200 },
  ])
  assert.equal((await swim(workouts, { calendar: 'true' })).data.competitions[0].id, competitionId)
  assert.equal((await swim(workouts, { program: 'true', id: competitionId })).data.events[0].id, 'event-1')
  assert.equal((await swim(analytics, { ...period, profileId: youth })).code, 200)
  assert.equal((await respond(training, { flightRecord: 'defaults' })).code, 200)
})

test('module scope follows the real training group and Group Trend excludes anonymous or unrelated swimmer data', async t => {
  const { reads, setSwimmer } = moduleFixture(t, juniors)
  for (const result of [
    await swim(points, { games: 'true', profileId: junior }),
    await swim(profiles, { competitionResults: 'true', profileId: junior }),
    await respond(points, { gameBetaProfileId: youth }),
    await respond(points, {}, { action: 'save-game-beta', profileId: youth, games: ['rally'], revision: null }),
    await respond(profiles, {}, { action: 'sync-tempus-results', profileId: youth }),
    await respond(profiles, {}, { action: 'delete-manual-result', profileId: youth, resultId: 'old-result' }),
  ]) assert.equal(result.code, 403)
  setSwimmer(junior)
  assert.equal((await swim(points, { games: 'true' })).code, 200)
  assert.equal((await swim(profiles, { competitionResults: 'true' })).data.results[0].profile_id, junior)
  assert.equal((await respond(profiles, { tempusResults: 'true' })).data.results[0].profile_id, junior)
  assert.equal((await respond(profiles, { tempusResults: 'true', profileId: junior })).data.results[0].profile_id, junior)
  assert.deepEqual((await respond(profiles, { tempusResults: 'true', profileId: youth })).data.results, [])
  assert.equal((await respond(profiles, { tempusResults: 'true', profileId: 'invalid' })).code, 400)
  assert.equal((await respond(profiles, {}, { action: 'sync-tempus-results', profileId: ' ' })).code, 400)
  assert.ok(reads.some(({ table, params }) => table === 'competition_results' && params.has('profiles.training_group') &&
    params.get('profile_id') === 'eq.' + junior && params.get('order') === 'result_date.desc,id.asc'))
  const group = await respond(analytics, { ...period, profileIds: `${youth},${junior}`, includeAnonymous: 'true' })
  assert.equal(group.code, 200)
  assert.match(group.data.groupScopeKey, /^group:[a-f0-9]{64}$/)
  assert.equal(group.data.current.checkins, 1)
  assert.equal(group.data.groupTrend.current.anonymousResponses, 0)
  assert.ok(reads.some(({ table, params }) => table === 'responses' && params.get('profile_id') === `in.(${junior})`))
  const empty = await respond(analytics, { ...period, profileIds: youth, includeAnonymous: 'true' })
  assert.equal(empty.data.current.checkins, 0)
  assert.equal((await respond(analytics, {}, { action: 'ai-insights', profileIds: junior, groupScopeKey: 'group' })).code, 409)
})

test('weekly meetings intersect the coach selection with active module groups for swimmers and shared sessions', async t => {
  let setting = off
  const week = { ...period, startDay: '2026-10-12', endDay: '2026-10-19' }
  const swimmers = [
    { id: junior, training_group:'Junior', display_name:'A' },
    { id: youth, training_group:'Ungdom Svart', display_name:'B' },
    { id:'test', training_group:'junior', display_name:'Test', is_test_profile:true },
    { id:'unassigned', training_group:null, display_name:'C' },
  ]
  const workout = (id, target_groups) => ({ id, title:id, workout_date:week.startDay, distance_meters:1000, target_groups })
  let reads = 0
  t.mock.method(globalThis,'fetch',async resource => {
    const url = new URL(resource)
    const table = url.pathname.split('/').at(-1)
    if (table === 'coach_accounts') return Response.json([{id:actor}])
    if (table === 'app_settings') {
      assert.match(url.searchParams.get('setting_key'),/module_weekly_meeting/)
      return Response.json([{setting_key:'module_weekly_meeting',setting_value:setting}])
    }
    reads++
    if (table === 'profiles') return Response.json(swimmers)
    if (table === 'daily_workouts') return Response.json([
      workout('shared',['junior','ungdom_svart']), workout('youth',['ungdom_svart']), workout('club',[]),
    ])
    if (table === 'responses') return Response.json(swimmers.map(({id}) => ({profile_id:id,feeling:id===junior ? 5 : 1})))
    if (table === 'kudos') return Response.json([{sender_profile_id:youth,recipient_profile_id:'unassigned'}])
    if (table === 'program_goals') return Response.json(swimmers.map(({id}) => ({program_assignments:{profile_id:id}})))
    return Response.json([])
  })
  assert.equal((await respond(weeklyReport,week)).code,403)
  assert.equal(reads,0)
  setting = juniors
  for (const query of [week,{...week,profileIds:[junior,youth,'test','unassigned'].join(',')}]) {
    const {code,data} = await respond(weeklyReport,query)
    assert.equal(code,200)
    assert.deepEqual(data.attendanceProfiles.map(profile => profile.profileId),[junior])
    assert.equal(data.checkins,1)
    assert.equal(data.feeling,5)
    assert.equal(data.approvedGoals,1)
    assert.equal(data.kudos,0)
    assert.equal(data.offeredMeters,2000)
  }
  const excluded = await respond(weeklyReport,{...week,profileIds:youth})
  assert.deepEqual(excluded.data.attendanceProfiles,[])
  assert.equal(excluded.data.offeredMeters,0)
  assert.equal(excluded.data.checkins,0)
  setting = all
  const selected = await respond(weeklyReport,{...week,profileIds:youth})
  assert.deepEqual(selected.data.attendanceProfiles.map(profile => profile.profileId),[youth])
  assert.equal(selected.data.offeredMeters,3000)
})
