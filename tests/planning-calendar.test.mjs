import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarActivityKey, calendarFormValues, calendarLinkKeys, validateCalendarLink, explicitCalendarMatches, selectPlanningCalendarActivity } from '../shared/planning-calendar.js'
import { swimWorkoutOptions } from '../shared/swim-workout-options.js'
import { buildSwimmerPasses } from '../server/individual-analysis.js'

process.env.SUPABASE_URL = 'https://planning-calendar.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'calendar-fixture'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/workouts.js')
const code = createCoachToken({ id: '22222222-2222-4222-8222-222222222222', role: 'head_coach', email: 'coach@example.invalid' })
const date = '2026-10-29', id = '11111111-1111-4111-8111-111111111111'
const activity = { calendarId: 'junior', uid: 'training-29', date, time: '18:00', title: 'Träning', location: 'Himlabadet', targetGroups: ['junior'] }
const later = { ...activity, uid: 'camp-29', time: '22:00', title: 'Anmälan sportlovsläger', location: 'Grekland' }
const sharedActivity = { ...activity, uid: 'black-training-29', title: 'Träning - Ungdom Svart', targetGroups: ['ungdom_svart'] }

test('calendar link preserves booked duration for reminders separately from planned training minutes',()=>{
  const gym={...activity,durationMinutes:90}
  assert.equal(calendarFormValues(gym).calendarLink.durationMinutes,90)
  assert.equal(calendarFormValues([gym,{...sharedActivity,durationMinutes:60}]).calendarLink.durationMinutes,null)
  assert.equal(calendarFormValues(activity).calendarLink.durationMinutes,undefined)
})
const json = (value, status = 200) => new Response(JSON.stringify(value), { status })
function fixture({ missingColumn = false, reordered = false } = {}) {
  const writes = []
  const event = (item) => ['BEGIN:VEVENT', `UID:${item.uid}`, `DTSTART:${item.date.replaceAll('-', '')}T${item.time.replace(':', '')}00`, `SUMMARY:${item.title}`, `LOCATION:${item.location}`, 'END:VEVENT'].join('\r\n')
  globalThis.fetch = async (raw, options = {}) => {
    const url = new URL(raw), method = options.method || 'GET'
    if (url.hostname === 'calendar-fixture.invalid') return new Response(['BEGIN:VCALENDAR', ...(reordered ? [later, sharedActivity, { ...activity, title: 'Uppdaterad träning' }] : [activity, sharedActivity, later]).map(event), 'END:VCALENDAR'].join('\r\n'))
    assert.equal(url.hostname, 'planning-calendar.invalid')
    const table = url.pathname.split('/').at(-1)
    if (table === 'sportadmin_hidden_activities') return json([])
    if (method !== 'GET') writes.push({ table, method, body: JSON.parse(options.body) })
    if (table === 'app_settings') return json([{ setting_value: { sportAdminCalendars: [{ id: 'junior', url: 'https://calendar-fixture.invalid/feed', groups: ['junior'] }] } }])
    if (table === 'training_plans' && method !== 'GET') return missingColumn ? json({ code: 'PGRST204' }, 400) : json([{ id, ...JSON.parse(options.body) }])
    throw Error(`Unexpected request ${table}`)
  }
  return writes
}
const body = (extra = {}) => ({ action: 'save-plan', date, activityType: 'swim', title: 'F2 Spec', distanceMeters: 5000, durationMinutes: 120, targetGroups: ['junior'], calendarLink: calendarFormValues(activity).calendarLink, ...extra })
async function call(value, token = code) {
  const response = { setHeader() {}, status(value) { this.code = value; return this }, json(value) { this.data = value; return this } }
  await coachSessionFixture(handler)({ method: 'POST', query: {}, body: value, headers: { 'x-simkoll-code': token } }, response)
  return response
}

test('explicit match chooses 18:00 even when there is another PM activity', () => {
  const plan = { date, calendarLink: calendarFormValues(activity).calendarLink }
  assert.deepEqual(explicitCalendarMatches(plan, [activity, later]), [activity])
  assert.deepEqual(explicitCalendarMatches(plan, [{ ...activity, calendarItems: [activity] }, later]).length, 1)
  assert.deepEqual(explicitCalendarMatches({ date, calendarLink: { mode: 'none' } }, [activity]), [])
  assert.equal(explicitCalendarMatches({ date }, [activity]), null)
  assert.deepEqual(explicitCalendarMatches(plan, [later]), [])
})

test('one click switches 19:00 to 17:00 for this draft without changing the other workout', () => {
  const early = { ...activity, uid: 'early', time: '17:00' }
  const earlyBlack = { ...sharedActivity, uid: 'early-black', time: '17:00' }
  const late = { ...activity, uid: 'late', time: '19:00' }
  const lateBlack = { ...sharedActivity, uid: 'late-black', time: '19:00' }
  const choices = [early, earlyBlack, late, lateBlack]
  const first = { id: 'first', ...calendarFormValues([late, lateBlack]) }
  const second = { id: 'second', ...calendarFormValues([late, lateBlack]) }
  const before = structuredClone({ first, second })
  const update = selectPlanningCalendarActivity(first, calendarActivityKey(early), choices)
  assert.equal(update.calendarLink.time, '17:00')
  assert.deepEqual(calendarLinkKeys(update.calendarLink), [calendarActivityKey(early), calendarActivityKey(earlyBlack)])
  assert.deepEqual({ first, second }, before, 'switching a draft must never mutate sibling state')
  const back = selectPlanningCalendarActivity({ ...first, ...update }, calendarActivityKey(late), choices)
  assert.equal(back.calendarLink.time, '19:00')
  assert.deepEqual(calendarLinkKeys(back.calendarLink), [calendarActivityKey(late), calendarActivityKey(lateBlack)])
})

test('calendar checkboxes only group the same training type, even in a shared facility', () => {
  const gym = { ...activity, uid: 'weights', title: 'Träning styrka' }
  const sharedGym = { ...sharedActivity, uid: 'weights-black', title: 'Styrketräning - Ungdom Svart' }
  const choices = [activity, gym, sharedActivity, sharedGym]
  const update = selectPlanningCalendarActivity(calendarFormValues(activity), calendarActivityKey(gym), choices)
  assert.deepEqual(calendarLinkKeys(update.calendarLink), [calendarActivityKey(gym), calendarActivityKey(sharedGym)])
  const switched = selectPlanningCalendarActivity(update, calendarActivityKey(sharedActivity), choices)
  assert.deepEqual(calendarLinkKeys(switched.calendarLink), [calendarActivityKey(activity), calendarActivityKey(sharedActivity)])
})

test('group checkboxes can still be toggled within an occasion and stale links can be replaced', () => {
  const first = calendarFormValues(activity)
  const both = selectPlanningCalendarActivity(first, calendarActivityKey(sharedActivity), [activity, sharedActivity])
  assert.equal(calendarLinkKeys(both.calendarLink).length, 2)
  const one = selectPlanningCalendarActivity(both, calendarActivityKey(sharedActivity), [activity, sharedActivity])
  assert.deepEqual(calendarLinkKeys(one.calendarLink), [calendarActivityKey(activity)])
  const none = selectPlanningCalendarActivity(one, calendarActivityKey(activity), [activity, sharedActivity])
  assert.deepEqual(none.calendarLink, { mode: 'none' })
  assert.equal(none.location, '')
  const repaired = selectPlanningCalendarActivity({ ...first, calendarLink: { mode: 'linked', key: 'missing' } }, calendarActivityKey(activity), [activity])
  assert.equal(repaired.calendarLink.time, '18:00')
  assert.throws(() => selectPlanningCalendarActivity(first, 'missing', [activity]), /finns inte längre/)
})
test('several group calendar entries stay linked, including after filtering to a secondary group', () => {
  const values = calendarFormValues([activity, sharedActivity])
  assert.deepEqual(values.targetGroups, ['junior', 'ungdom_svart'])
  assert.equal(calendarLinkKeys(values.calendarLink).length, 2)
  assert.equal(values.calendarLink.key, calendarActivityKey(activity))
  assert.equal(validateCalendarLink(values.calendarLink), true)
  const plan = { date, calendarLink: values.calendarLink }
  assert.deepEqual(explicitCalendarMatches(plan, [activity, sharedActivity, later]), [activity, sharedActivity])
  assert.deepEqual(explicitCalendarMatches(plan, [sharedActivity]), [sharedActivity])
  assert.deepEqual(calendarLinkKeys({ mode: 'linked', key: 'legacy-key' }), ['legacy-key'])
  assert.equal(validateCalendarLink({ ...values.calendarLink, keys: [] }), false)
  assert.equal(validateCalendarLink({ ...values.calendarLink, keys: [123] }), false)
})
test('UID and fallback identities do not depend on feed order or display IDs', () => {
  assert.equal(calendarActivityKey(activity), calendarActivityKey({ ...activity, title: 'Nytt namn', time: '18:30', id: 'other-position' }))
  const fallback = { ...activity, uid: null }
  assert.equal(calendarActivityKey(fallback), calendarActivityKey({ ...fallback, id: 'another-index' }))
  assert.notEqual(calendarActivityKey(fallback), calendarActivityKey({ ...fallback, time: '22:00' }))
})
test('an explicit calendar link also determines the slot in check-in and diary', () => {
  const calendarLink = calendarFormValues(activity).calendarLink
  const [option] = swimWorkoutOptions([{ id, date, timeOfDay: '' }], [{ id: 'plan', sourceWorkoutId: id, calendarLink, timeOfDay: 'afternoon', activityType: 'swim' }])
  assert.equal(option.timeOfDay, 'afternoon')
  const [pass] = buildSwimmerPasses({ sessions: [{ session_date: date, activity_type: 'swim', session_slot: 'afternoon_swim' }], responses: [], workouts: [{ id, workout_date: date, time_of_day: 'morning', distance_meters: 5000 }], plans: [{ source_workout_id: id, calendar_link: calendarLink, time_of_day: 'afternoon' }] })
  assert.equal(pass.matchStatus, 'slot')
  assert.equal(pass.timeOfDay, 'afternoon')
  assert.equal(pass.distanceMeters, 5000)
})
test('saving derives canonical time and place and returns the persistent calendar link', async () => {
  const writes = fixture()
  const response = await call(body({ calendarLink: { ...calendarFormValues(activity).calendarLink, time: '22:00', location: 'Forged place' } }))
  assert.equal(response.code, 200)
  assert.equal(response.data.plan.time, '18:00')
  assert.equal(response.data.plan.location, 'Himlabadet')
  assert.equal(response.data.plan.timeOfDay, 'afternoon')
  assert.equal(response.data.plan.calendarLink.key, calendarActivityKey(activity))
  assert.equal(writes.find((item) => item.table === 'training_plans').body.calendar_link.time, '18:00')
})
test('saving multiple group links preserves every key and both participating groups', async () => {
  const writes = fixture()
  const response = await call(body({ calendarLink: calendarFormValues([activity, sharedActivity]).calendarLink, targetGroups: ['junior', 'ungdom_svart'] }))
  assert.equal(response.code, 200)
  assert.deepEqual(response.data.plan.targetGroups, ['junior', 'ungdom_svart'])
  assert.deepEqual(calendarLinkKeys(response.data.plan.calendarLink), [calendarActivityKey(activity), calendarActivityKey(sharedActivity)])
  assert.equal(response.data.plan.time, '18:00')
  assert.equal(writes.filter((item) => item.table === 'training_plans').length, 1, 'shared activity remains one training plan')
  assert.deepEqual(explicitCalendarMatches(response.data.plan, [sharedActivity]), [sharedActivity])
})
test('separate times and places cannot accidentally become one shared training plan', async () => {
  const writes = fixture()
  const response = await call(body({ calendarLink: calendarFormValues([activity, later]).calendarLink }))
  assert.equal(response.code, 400)
  assert.match(response.data.error, /samma datum, starttid och plats/)
  assert.equal(writes.length, 0)
})
test('saved key still resolves after feed reordering and event rename', async () => {
  fixture({ reordered: true })
  const response = await call(body({ id }))
  assert.equal(response.code, 200)
  assert.equal(response.data.plan.calendarLink.title, 'Uppdaterad träning')
})
test('none persists and legacy clients do not clear an existing explicit link', async () => {
  let writes = fixture()
  assert.equal((await call(body({ id, calendarLink: { mode: 'none' } }))).code, 200)
  assert.deepEqual(writes.find((item) => item.table === 'training_plans').body.calendar_link, { mode: 'none' })
  writes = fixture()
  const legacy = body(); delete legacy.calendarLink
  assert.equal((await call(legacy)).code, 200)
  assert.equal('calendar_link' in writes.find((item) => item.table === 'training_plans').body, false)
})
test('wrong date, missing event, invalid key and incompatible groups are rejected before writes', async () => {
  for (const extra of [{ date: '2026-10-30' }, { targetGroups: ['ungdom_orange'] }, { calendarLink: { mode: 'linked', key: 'gone' } }, { calendarLink: { mode: 'linked', key: 123 } }]) {
    const writes = fixture()
    assert.equal((await call(body(extra))).code, 400)
    assert.equal(writes.length, 0)
  }
})
test('unauthenticated writes are blocked and missing migration gets an actionable message', async () => {
  let writes = fixture()
  assert.equal((await call(body(), '')).code, 403)
  assert.equal(writes.length, 0)
  fixture({ missingColumn: true })
  const response = await call(body())
  assert.equal(response.code, 503)
  assert.match(response.data.error, /104_planning_calendar_link/)
})
