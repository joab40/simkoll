import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { salsimmet } from './fixtures/salsimmet.mjs'
import { norrlandsLayout, norrlandsEvents } from './fixtures/norrlandsmasterskapen-2026.mjs'
process.env.SUPABASE_URL = 'https://simkoll-test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture-only'
process.env.SIMKOLL_COACH_CODE = 'fixture-coach'
process.env.OPENAI_API_KEY = 'fixture-only'
const { default: handler } = await import('../api/workouts.js')
const { createCoachToken } = await import('../server/coach-auth.js')
const headCoachCode = createCoachToken({ id: 'fixture-head-coach', email: 'fixture@example.invalid', role: 'head_coach' })
async function post(body, code = headCoachCode) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  await coachSessionFixture(handler)({ method: 'POST', headers: { 'x-simkoll-code': code }, body }, response)
  return response
}
const publish = { action: 'publish-competition-program', competitionId: 'fixture-competition', programSnapshot: [], draft: salsimmet, reviewed: true }
test('analysis endpoint never replaces saved events', async () => {
  const writes = []
  const replies = [{ sessions: salsimmet.sessions, ageClasses: 'A–F', warnings: [] }, { events: salsimmet.events, warnings: [] }]
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://api.openai.com/')) return { ok: true, json: async () => ({ status: 'completed', output_text: JSON.stringify(replies.shift()) }) }
    if (String(url).includes('/competition_calendar?')) return { ok: true, json: async () => [{ id: 'fixture-competition', title: 'Sälsimmet', start_date: '2026-10-17', end_date: '2026-10-18' }] }
    if (init?.method === 'POST' || init?.method === 'DELETE') writes.push(url)
    return { ok: true, json: async () => [] }
  }
  const response = await post({ action: 'import-competition-program', competitionId: 'fixture-competition', fileData: 'data:image/jpeg;base64,dGVzdA==', mimeType: 'image/jpeg' })
  assert.equal(response.code, 200)
  assert.equal(response.data.draft.events.length, 55)
  assert(writes.every((url) => String(url).endsWith('/ai_usage_logs')))
})
test('publishing validates review, role and rows before any write', async () => {
  globalThis.fetch = async () => { throw new Error('No database or AI call expected') }
  assert.equal((await post({ ...publish, reviewed: false })).code, 400)
  assert.equal((await post({ ...publish, draft: { ...salsimmet, events: [] } })).code, 422)
  assert.equal((await post(publish, 'invalid-code')).code, 403)
  assert.equal((await post(publish, 'fixture-coach')).code, 403)
})
test('publishing uses one atomic RPC and reports conflicts without a destructive fallback', async () => {
  let count = 0
  globalThis.fetch = async (url, init) => {
    count++
    assert(String(url).endsWith('/rpc/publish_competition_program'))
    assert.equal(init.method, 'POST')
    const payload = JSON.parse(init.body)
    assert.equal(payload.p_events.length, 55)
    return { ok: false, json: async () => ({ message: 'ENTRIES_PROTECTED' }) }
  }
  const response = await post(publish)
  assert.equal(response.code, 409)
  assert.match(response.data.error, /redan anmälningar/)
  assert.equal(count, 1)
})

test('publishing a reordered draft passes the new order to storage and returns it', async () => {
  const reordered = { ...salsimmet, events: [salsimmet.events[1], salsimmet.events[0], ...salsimmet.events.slice(2)] }
  globalThis.fetch = async (url, init) => {
    assert(String(url).endsWith('/rpc/publish_competition_program'))
    const { p_events } = JSON.parse(init.body)
    assert.deepEqual(p_events.slice(0, 2).map((event) => event.eventNumber), reordered.events.slice(0, 2).map((event) => event.eventNumber))
    assert.deepEqual(p_events.map((event) => event.eventOrder), Array.from({ length: 55 }, (_, index) => index + 1))
    return { ok: true, json: async () => p_events.map((event, index) => ({ id: `race-${index}`, event_order: event.eventOrder, event_number: event.eventNumber, label: event.label, item_type: event.itemType })) }
  }
  const response = await post({ ...publish, draft: reordered })
  assert.equal(response.code, 200)
  assert.deepEqual(response.data.events.slice(0, 2).map((event) => event.eventNumber), reordered.events.slice(0, 2).map((event) => event.eventNumber))
})

test('publication refuses an old schema and retains same-number rows with separate eligibility', async () => {
  const draft = { sessions: norrlandsLayout.sessions, events: norrlandsEvents }
  for (const migrated of [false, true]) {
    let writes = 0
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('select=race_round')) return { ok: migrated }
      assert(String(url).endsWith('/rpc/publish_competition_program'))
      writes++
      const payload = JSON.parse(init.body)
      assert.deepEqual(payload.p_metadata.sessions.map(session => session.finalsOnly), [false, false, true, false, true])
      assert.equal(payload.p_events.filter(event => event.entryAllowed).length, 35)
      return { ok: true, json: async () => payload.p_events.map(event => ({
        id: `event-${event.eventOrder}`, event_order: event.eventOrder,
        event_number: event.eventNumber, session_label: event.sessionLabel, label: event.label,
        race_round: event.raceRound, item_type: event.itemType, entry_allowed: event.entryAllowed,
      })) }
    }
    const response = await post({ ...publish, draft })
    assert.equal(writes, migrated ? 1 : 0)
    if (!migrated) {
      assert.equal(response.code, 503)
      assert.match(response.data.error, /154/)
    } else {
      assert.equal(response.code, 200)
      const events = response.data.events.filter(event => event.eventNumber === '22')
      assert.deepEqual(events.map(event => [event.raceRound, event.selectable]), [['direct_final', true], ['direct_final_heat', false]])
      assert.notEqual(events[0].id, events[1].id)
    }
  }
})

test('publishing allows missing classes and free text session times', async () => {
  const draft = structuredClone(salsimmet)
  draft.events[7].ageClass = ''
  draft.sessions[0].start = 'Efter föregående pass'
  globalThis.fetch = async (url, init) => {
    assert(String(url).endsWith('/rpc/publish_competition_program'))
    const payload = JSON.parse(init.body)
    assert.equal(payload.p_events[7].ageClass, '')
    assert.equal(payload.p_metadata.sessions[0].start, 'Efter föregående pass')
    return { ok: true, json: async () => [] }
  }
  assert.equal((await post({ ...publish, draft })).code, 200)
})

test('import uses saved competition context, not caller-supplied dates, and fails before AI when unavailable', async () => {
  const replies = [{ sessions: salsimmet.sessions, warnings: [] }, { events: salsimmet.events, warnings: [] }]
  let aiCalls = 0
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/competition_calendar?')) return { ok: true, json: async () => [{ title: 'Sparad tävling', start_date: '2026-10-17', end_date: '2026-10-18' }] }
    if (String(url).startsWith('https://api.openai.com/')) {
      aiCalls++
      const prompt = JSON.parse(init.body).input[1].content[0].text
      assert.match(prompt, /Sparad tävling/); assert.doesNotMatch(prompt, /1999-01-01/)
      return { ok: true, json: async () => ({ status: 'completed', output_text: JSON.stringify(replies.shift()) }) }
    }
    return { ok: true, json: async () => [] }
  }
  const body = { action: 'import-competition-program', competitionId: 'fixture-competition', competition: { startDate: '1999-01-01' }, fileData: 'data:image/jpeg;base64,dGVzdA==' }
  assert.equal((await post(body)).code, 200); assert.equal(aiCalls, 2)
  for (const available of [false, true]) {
    globalThis.fetch = async url => {
      assert(!String(url).startsWith('https://api.openai.com/'), 'no AI charge if competition context is missing')
      return { ok: String(url).includes('/competition_calendar?') ? available : true, json: async () => [] }
    }
    assert.equal((await post(body)).code, available ? 404 : 502)
  }
})
