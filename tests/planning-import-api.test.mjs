import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import XLSX from 'xlsx'
import { defaultPlanningCalendars, unresolvedPlanningRows } from '../shared/planning-import.js'
process.env.SUPABASE_URL = 'https://planning-import.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'planning-import-fixture'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler, parseSportAdminIcs } = await import('../api/workouts.js')
const code = createCoachToken({ id: '22222222-2222-4222-8222-222222222222', role: 'coach', email: 'coach@example.invalid' })
const importId = '11111111-1111-4111-8111-111111111111'
const week = { monday: '2026-11-09', mode: 'add', groups: ['junior'], sessions: [{ date: '2026-11-09', title: 'Fart', activityType: 'swim', timeOfDay: 'afternoon', calendarKey: 'none' }] }
const json = (value, status = 200) => new Response(JSON.stringify(value), { status })
const groupRows = [{ id: 'junior', name: 'Junior' }, { id: 'ungdom_svart', name: 'Ungdom Svart' }, { id: 'ungdom_orange', name: 'Ungdom Orange' }, { id: 'junior_elit', name: 'Junior Elit' }]
async function call(body, token = code) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  await coachSessionFixture(handler)({ method: 'POST', headers: { 'x-simkoll-code': token }, body, query: {} }, response)
  return response
}
test('calendar parser converts UTC to Stockholm, retains end-time duration and filters before its limit', () => {
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:one', 'DTSTART:20261109T170000Z', 'DTEND:20261109T190000Z', 'SUMMARY:Träning', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const parsed = parseSportAdminIcs(ics, { strict: true, from: '2026-11-09', to: '2026-11-15' })
  assert.equal(parsed[0].time, '18:00'); assert.equal(parsed[0].durationMinutes, 120)
  assert.equal(parseSportAdminIcs(ics, { strict: true, from: '2026-11-10' }).length, 0)
})
test('API requires coach, explicit preview and overwrite approval; stale state never writes', async () => {
  const original = globalThis.fetch; const writes = []; let rows = []
  globalThis.fetch = async (raw, options = {}) => {
    const path = new URL(raw).pathname.split('/').at(-1)
    if (path === 'training_groups') return json(groupRows)
    if (path === 'app_settings') return json([{ setting_value: { sportAdminCalendars: [] } }])
    if (path === 'training_plans') return json(rows)
    if (path === 'planning_import_batches') return json([])
    if (path === 'apply_weekly_planning_import') { writes.push(JSON.parse(options.body)); return json({ added: 1 }) }
    throw Error(`Unexpected request: ${path}`)
  }
  try {
    assert.equal((await call({ action: 'planning-import-preview' }, '')).code, 403)
    const preview = await call({ action: 'planning-import-preview', importId, weeks: [week] })
    assert.equal(preview.code, 200); assert.equal(preview.data.summary.added, 1); assert.equal(writes.length, 0)
    assert.equal((await call({ action: 'planning-import-apply', importId, weeks: [week] })).code, 409)
    assert.equal((await call({ action: 'planning-import-apply', importId, weeks: [{ ...week, mode: 'replace' }], previewToken: preview.data.previewToken })).code, 400)
    rows = [{ id: '33333333-3333-4333-8333-333333333333', plan_date: '2026-11-09', target_groups: ['junior'], title: 'Newly changed', updated_at: '2026-11-04T00:00:00Z' }]
    assert.equal((await call({ action: 'planning-import-apply', importId, weeks: [week], previewToken: preview.data.previewToken })).code, 409)
    assert.equal(writes.length, 0)
    rows = []
    assert.equal((await call({ action: 'planning-import-apply', importId, weeks: [week], previewToken: preview.data.previewToken })).code, 200)
    assert.equal(writes.length, 1); assert.equal(writes[0].p_rows[0].target_groups[0], 'junior')
  } finally { globalThis.fetch = original }
})
test('analysis API uses explicit group/week scope and returns missing weeks without reading unrelated calendar or plans', async () => {
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Veckoplanering Junior-Ungdom Svart'], [null, 'Vecka', 'Datum'], [null, 46, '9-15 november'], [], ['Medel', 'Morgon', null, null, null, null, 'Eftermiddag'],
    ['Dag', 'Inriktning', 'Huvudserie', 'Längd', 'Banor', 'Tränare', 'Inriktning', 'Huvudserie', 'Längd', 'Banor', 'Tränare'],
    ['Måndag', null, null, null, null, null, 'Återhämtning', null, 3500],
  ]), 'Planering')
  const body = { action: 'planning-import-analyze', fileName: 'Planering.xlsx', fileData: `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' })}`, sheets: ['Planering'], groups: ['ungdom_svart'], mondays: ['2026-11-09'], useAi: false }
  const original = globalThis.fetch, reads = []
  globalThis.fetch = async raw => {
    const url = new URL(raw), table = url.pathname.split('/').at(-1)
    reads.push(table)
    if (table === 'training_groups') return json(groupRows)
    if (table === 'app_settings') return json([{ setting_value: { sportAdminCalendars: [] } }])
    if (table === 'training_plans') { assert.match(url.search, /2026-11-09/); assert.match(url.search, /2026-11-15/); return json([]) }
    throw Error(`Unexpected request: ${table}`)
  }
  try {
    const scoped = await call(body)
    assert.equal(scoped.code, 200); assert.equal(scoped.data.weeks.length, 1)
    assert.deepEqual(scoped.data.weeks[0].groups, ['ungdom_svart'])
    assert.equal(scoped.data.weeks[0].sessions[0].distanceMeters, 3500)
    assert.deepEqual(scoped.data.missing, [])
    const fourGroups = await call({ ...body, groups: groupRows.map(group => group.id) })
    assert.equal(fourGroups.code, 200)
    assert.deepEqual(fourGroups.data.weeks[0].groups, ['junior', 'ungdom_svart'])
    assert.ok(fourGroups.data.missing.some(item => item.group === 'junior_elit'))
    reads.length = 0
    const missing = await call({ ...body, mondays: ['2026-11-16'] })
    assert.equal(missing.code, 200); assert.deepEqual(missing.data.weeks, [])
    assert.deepEqual(missing.data.missing, [{ monday: '2026-11-16', group: 'ungdom_svart' }])
    assert.deepEqual(reads, ['training_groups'])
    assert.equal((await call({ ...body, groups: [] })).code, 400)
    assert.equal((await call({ ...body, mondays: ['2026-11-10'] })).code, 400)
  } finally { globalThis.fetch = original }
})
test('week 53 links morning strength and afternoon swimming per group from Excel through preview and apply', async () => {
  const groups = ['junior', 'ungdom_svart'], dates = ['2026-12-28', '2026-12-29', '2026-12-30']
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Veckoplanering Junior-Ungdom Svart'], [null, 'Vecka', 'Datum'], [null, 53, '28 dec–3 jan'], [], ['Uppstart', 'Morgon', null, null, null, null, 'Eftermiddag'],
    ['Dag', 'Inriktning', 'Huvudserie', 'Längd', 'Banor', 'Tränare', 'Inriktning', 'Huvudserie', 'Längd', 'Banor', 'Tränare'],
    ...['Måndag', 'Tisdag', 'Onsdag'].map(day => [day, 'Styrketräning', null, null, null, null, 'F2 Frisim', null, 3500]),
  ]), 'Planering')
  const feed = ['BEGIN:VCALENDAR', ...dates.flatMap(date => {
    const day = date.replaceAll('-', '')
    return [['Träning styrka', '0800', '0930'], ['Träning', '1600', '1800']].flatMap(([title, start, end]) =>
      ['BEGIN:VEVENT', `UID:${day}-${start}`, `DTSTART:${day}T${start}00Z`, `DTEND:${day}T${end}00Z`, `SUMMARY:${title}`, 'LOCATION:Himlabadet', 'END:VEVENT'])
  }), 'END:VCALENDAR'].join('\r\n')
  const calendars = groups.map(id => ({ id, url: `https://calendar.invalid/${id}`, groups: [id] }))
  const original = globalThis.fetch, writes = []
  globalThis.fetch = async (raw, options = {}) => {
    const url = new URL(raw), table = url.pathname.split('/').at(-1)
    if (url.hostname === 'calendar.invalid') return new Response(feed)
    if (table === 'training_groups') return json(groupRows)
    if (table === 'app_settings') return json([{ setting_value: { sportAdminCalendars: calendars } }])
    if (['training_plans', 'sportadmin_hidden_activities', 'planning_import_batches'].includes(table)) return json([])
    if (table === 'apply_weekly_planning_import') { writes.push(JSON.parse(options.body)); return json({ added: 6 }) }
    throw Error(`Unexpected request: ${table}`)
  }
  try {
    const fileData = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' })}`
    const analysis = await call({ action: 'planning-import-analyze', fileName: 'Veckoplanering.xlsx', fileData, sheets: ['Planering'], groups, mondays: [dates[0]], useAi: false })
    assert.equal(analysis.code, 200)
    const { weeks, calendarChoices } = analysis.data
    assert.equal(calendarChoices.length, 6)
    for (const item of weeks) {
      item.mode = 'add'
      item.selected = true
      for (const session of item.sessions) session.calendarByGroup = defaultPlanningCalendars(session, item.groups, calendarChoices)
    }
    assert.deepEqual(unresolvedPlanningRows(weeks), [])
    const preview = await call({ action: 'planning-import-preview', importId, weeks })
    assert.equal(preview.code, 200)
    assert.equal(preview.data.summary.added, 6)
    assert.equal(writes.length, 0)
    const result = await call({ action: 'planning-import-apply', importId, weeks, previewToken: preview.data.previewToken })
    assert.equal(result.code, 200)
    assert.equal(writes.length, 1)
    const rows = writes[0].p_rows
    for (const date of dates) {
      const daily = rows.filter(row => row.plan_date === date)
      assert.deepEqual(daily.map(row => [row.activity_type, row.calendar_link.time, row.duration_minutes, row.distance_meters]), [
        ['strength', '09:00', 90, null], ['swim', '17:00', 120, 3500],
      ])
      assert.equal(daily[0].alternative_group_id, null)
      for (const row of daily) {
        assert.deepEqual(row.target_groups, groups)
        assert.equal(row.calendar_link.keys.length, 2)
        assert.equal(row.location, 'Himlabadet')
      }
    }
  } finally { globalThis.fetch = original }
})
test('planning view loads beyond the former 200-row limit without treating later published workouts as deleted', async () => {
  const original = globalThis.fetch, reads = [], writes = []
  const ids = Array.from({ length: 507 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`)
  const plans = ids.map(id => ({ id, plan_date: '2026-11-09', title: 'Published', activity_type: 'swim', target_groups: ['junior'], source_workout_id: id }))
  const workouts = ids.map(id => ({ id, workout_date: '2026-11-09', title: 'Published', target_groups: ['junior'] }))
  globalThis.fetch = async (raw, options = {}) => {
    const url = new URL(raw), table = url.pathname.split('/').at(-1), offset = Number(url.searchParams.get('offset') || 0), limit = Number(url.searchParams.get('limit') || 1000)
    reads.push({ table, offset })
    if (options.method && options.method !== 'GET') writes.push(options.method)
    if (table === 'app_settings') return json([{ setting_value: { sportAdminCalendars: [] } }])
    if (table === 'training_plans') return json(plans.slice(offset, offset + limit))
    if (table === 'daily_workouts') return json(workouts.slice(offset, offset + limit))
    if (table === 'training_cycles') return json([])
    if (table === 'sportadmin_hidden_activities') return json([])
    throw Error(`Unexpected request: ${table}`)
  }
  try {
    const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
    await coachSessionFixture(handler)({ method: 'GET', headers: { 'x-simkoll-code': code }, query: { planning: 'true' } }, response)
    assert.equal(response.code, 200); assert.equal(response.data.plans.length, 507); assert.equal(response.data.workouts.length, 507)
    assert.equal(writes.length, 0)
    assert.ok(reads.some(read => read.table === 'training_plans' && read.offset === 500))
    assert.ok(reads.some(read => read.table === 'daily_workouts' && read.offset === 500))
  } finally { globalThis.fetch = original }
})

test('a coach can remove one planned or published pass without deleting by day', async t => {
  const deletes = []
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input)
    assert.equal(options.method, 'DELETE')
    deletes.push(url)
    return json([{ id: importId }])
  })
  async function remove(query, token = code) {
    const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
    await coachSessionFixture(handler)({ method: 'DELETE', headers: { 'x-simkoll-code': token }, query }, response)
    return response
  }
  assert.equal((await remove({ planning: 'true', id: importId }, '')).code, 403)
  assert.equal((await remove({ planning: 'true', id: 'invalid', date: '2026-11-23' })).code, 400)
  assert.equal(deletes.length, 0)
  assert.equal((await remove({ planning: 'true', id: importId })).code, 200)
  assert.equal(deletes[0].searchParams.get('id'), `eq.${importId}`)
  assert.equal(deletes[0].searchParams.get('source_workout_id'), 'is.null')
  assert.equal(deletes[0].searchParams.get('activity_type'), 'neq.competition')
  assert.equal(deletes[0].searchParams.has('plan_date'), false)
  assert.equal((await remove({ id: importId })).code, 200)
  assert(deletes[1].pathname.endsWith('/daily_workouts'))
  assert.equal(deletes[1].searchParams.get('id'), `eq.${importId}`)
  assert.equal(deletes[2].searchParams.get('source_workout_id'), `eq.${importId}`)
  assert.equal(deletes[2].searchParams.has('plan_date'), false)
})

test('saving SportAdmin settings reports a failed feed separately from an empty calendar', async () => {
  const admin = createCoachToken({ id: '44444444-4444-4444-8444-444444444444', role: 'superadmin' })
  const calendars = [
    { id: 'unavailable', url: 'https://portalweb.sportadmin.se/webcal?id=sample-unavailable' },
    { id: 'empty', url: 'https://portalweb.sportadmin.se/webcal?id=sample-empty' },
  ]
  const original = globalThis.fetch
  const saved = []
  globalThis.fetch = async (raw, options = {}) => {
    const url = new URL(raw)
    if (url.hostname === 'portalweb.sportadmin.se') {
      if (url.searchParams.get('id') === 'sample-unavailable') return json({ message: 'Planned maintenance' }, 503)
      return new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n')
    }
    if (url.pathname.endsWith('/app_settings')) {
      if (options.method === 'POST') saved.push(JSON.parse(options.body).setting_value.sportAdminCalendars)
      return json([])
    }
    throw Error(`Unexpected request: ${url.pathname}`)
  }
  try {
    const response = await call({ action: 'save-sportadmin-calendars', calendars }, admin)
    assert.equal(response.code, 200)
    assert.equal(saved[0].length, 2)
    assert.deepEqual(response.data.activities, [])
    assert.deepEqual(response.data.calendarFailures, ['unavailable'])
  } finally { globalThis.fetch = original }
})
