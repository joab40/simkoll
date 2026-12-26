import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { initial } from '../shared/legends-player.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { planningMonday, planningAddDays } from '../shared/weekly-planning.js'

process.env.SUPABASE_URL = 'https://legends-checkin.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'swim'
const { checkinProgress } = await import('../server/legends-checkin.js')
const { stockholmDate } = await import('../server/profile-auth.js')
const { default: points } = await import('../api/points.js')
const { default: responses } = await import('../api/responses.js')

const today = stockholmDate(), since = planningMonday(today)
const morning = { session_date: today, activity_type: 'swim', session_slot: 'morning_swim', source: 'checkin' }
const evening = { ...morning, session_slot: 'afternoon_swim' }
const week = {
  today, since, state: {}, sessions: [morning, evening], rests: [], cross: [],
  swim: [{ start_date: since, active: true, target_sessions_per_week: 4 }],
}
const saved = { date: today, slot: evening.session_slot, added: true }

test('one slot advances the right goal and uses the change in the shared energy balance', () => {
  assert.deepEqual(checkinProgress(week, saved), {
    energy: 25, total: 2, done: 2, target: 4, rest: false, activity: 'swim', alreadyLogged: false,
  })
  const cross = [{ start_date: since, strength_sessions_per_week: 2, dryland_sessions_per_week: 3 }]
  const gym = { ...morning, activity_type: 'strength', session_slot: 'strength' }
  const land = { ...morning, activity_type: 'dryland', session_slot: 'dryland' }
  const mixed = { ...week, cross, sessions: [morning, gym, land, evening] }
  // Combined credit rises from round(36.11) to round(44.44).
  assert.equal(checkinProgress(mixed, saved).energy, 8)
  const strength = checkinProgress(mixed, { ...saved, slot: 'strength' })
  assert.deepEqual([strength.done, strength.target, strength.total, strength.energy], [1, 2, 4, 16])
  assert.equal(checkinProgress(mixed, { ...saved, slot: 'dryland' }).energy, 11)
  const personal = { ...evening, session_slot: 'extra_' + randomUUID() }
  assert.equal(checkinProgress({ ...week, sessions: [morning, evening, personal] }, { ...saved, slot: personal.session_slot }).done, 3)
})

test('missing, previously logged and capped sessions never show a second payout', () => {
  assert.equal(checkinProgress(week, { ...saved, slot: 'strength' }), null)
  assert.equal(checkinProgress(week, { ...saved, added: false }).energy, 0)
  const reportedAt = today + 'T09:00:00Z'
  const own = { ...evening, session_slot: 'extra_' + randomUUID(), created_at: reportedAt }
  const report = { ...saved, slot: own.session_slot, reportedAt }
  assert.equal(checkinProgress({ ...week, sessions: [own] }, report).energy, 25)
  assert.equal(checkinProgress({ ...week, sessions: [own] }, { ...report, reportedAt: today + 'T10:00:00Z' }).energy, 0)
  for (const change of [
    { sessions: [morning, { ...evening, source: 'program' }] },
    { rests: [{ week_start: since }] }, { swim: [] },
    { swim: [{ start_date: since, target_sessions_per_week: 1 }] },
  ]) {
    const receipt = checkinProgress({ ...week, ...change }, saved)
    assert.equal(receipt.energy, 0)
    assert.equal(receipt.done, 2)
  }
})

const profile = randomUUID(), id = randomUUID()
async function post(handler, body, query = {}) {
  const res = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data } }
  await handler({ method: 'POST', headers: { 'x-simkoll-code': 'swim', cookie: 'simkoll_session=test' }, query, body }, res)
  return res
}
const body = { identified: true, type: 'after', activityType: 'swim', trainingSlot: evening.session_slot, feeling: 4, registerTraining: true }
const login = {
  profile_sessions: [{ profile_id: profile }],
  profiles: [{ id: profile, training_group: 'junior', terms_accepted_at: since, approval_status: 'approved', active: true }],
}
test('only successful after-reports expose a receipt reference and anonymous ids never enter the game', async t => {
  let duplicate = false
  t.mock.method(globalThis, 'fetch', async (raw, options) => {
    const name = new URL(raw).pathname.split('/').at(-1)
    if (name === 'responses') return Response.json([{ ...JSON.parse(options.body), id }])
    if (name === 'personal_training_sessions' && duplicate) return Response.json({}, { status: 409 })
    if (name === 'personal_training_action') return Response.json({ created: !duplicate, response: { ...JSON.parse(options.body).p_response, id } })
    return Response.json(login[name] || [])
  })
  const save = async change => {
    const res = await post(responses, { ...body, ...change })
    assert.equal(res.code, 201)
    return res.data.checkin
  }
  assert.deepEqual(await save({}), { ...saved, responseId: id })
  assert.deepEqual(await save({ identified: false }), saved)
  assert.equal(await save({ identified: false, registerTraining: false }), undefined)
  assert.deepEqual(await save({ registerTraining: false }), { date: today, responseId: id })
  assert.equal(await save({ type: 'before' }), undefined)
  const personal = { personalSessionId: randomUUID(), trainingSlot: null, trainingOrigin: 'niu', activityFocus: 'fart' }
  assert.equal((await save(personal)).slot, 'extra_' + personal.personalSessionId)
  duplicate = true
  assert.equal((await save({})).added, false)
  assert.equal(await save(personal), undefined)
})

test('read-only game receipt uses the signed-in avatar and the first weekly diary reward, without daily or planning credit', async t => {
  let player = { nickname: 'Lia', model: initial, training_since: since, energy_since: since }
  let first = id, diary = 7, invited = true
  const requests = []
  t.mock.method(globalThis, 'fetch', async (raw, options) => {
    const url = new URL(raw), name = url.pathname.split('/').at(-1)
    requests.push(name)
    if (login[name]) return Response.json(login[name])
    if (name === 'app_settings') return Response.json([
      { setting_key: 'module_swim_legends', setting_value: { scope: 'groups', groupIds: ['junior'] } },
      { setting_key: 'swim_legends_beta', setting_value: { groupId: invited ? 'junior' : 'other' } },
    ])
    if (name === 'training_groups') return Response.json([{ id: 'junior' }])
    if (name === 'planning_week_types') return Response.json([])
    if (name === 'swim_legends_energy_weeks') {
      assert.equal(JSON.parse(options.body).p_profile_id, profile)
      return Response.json([{ week_start: since, rules: { ...defaultEnergyRules, diary }, daily_energy: 10,
        diary: true, planning: true, quiz: true, reflection: false, recovery: false }])
    }
    assert.equal(options.method || 'GET', 'GET')
    assert.equal(url.searchParams.get('profile_id'), 'eq.' + profile)
    if (name === 'swim_legends_players') return Response.json(player ? [player] : [])
    if (name === 'responses') {
      assert.equal(url.searchParams.get('day_type'), 'eq.after')
      assert.equal(url.searchParams.get('select'), 'id')
      return Response.json([{ id: first }])
    }
    if (name === 'personal_training_sessions') return Response.json(week.sessions)
    if (name === 'season_swim_goals') return Response.json(week.swim)
    if (name === 'cross_training_goals') return Response.json([])
    assert.fail(name)
  })
  const read = (checkin, owner = profile) => post(points, { action: 'checkin-receipt', checkin }, { legends: 'true', player: owner })
  const identified = { ...saved, responseId: id }
  assert.equal((await read(identified, randomUUID())).code, 403)
  invited = false
  assert.equal((await read(identified)).code, 403)
  invited = true
  const receipt = (await read(identified)).data.receipt
  assert.deepEqual([receipt.nickname, receipt.energy, receipt.diary], ['Lia', 25, 7])
  assert.equal((await read({ date: today, responseId: id })).data.receipt.energy, 0)
  assert.equal((await read({ ...identified, date: planningAddDays(since, -1) })).data.receipt, null)
  diary = 0
  assert.equal((await read(identified)).data.receipt.diary, 0)
  diary = 7
  first = randomUUID()
  assert.equal((await read(identified)).data.receipt.diary, 0)
  first = id
  requests.length = 0
  assert.equal((await read(saved)).data.receipt.diary, 0)
  assert.ok(!requests.includes('responses'))
  player.bonus = { week: since, awards: { diary: 0 } }
  assert.equal((await read(identified)).data.receipt.diary, 0)
  player = null
  assert.equal((await read(identified)).data.receipt, null)
})
