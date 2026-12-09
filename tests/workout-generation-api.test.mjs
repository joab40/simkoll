import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeWorkoutDraft } from '../shared/workout-writer.js'

process.env.SUPABASE_URL = 'https://workout-generation.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'fixture-secret'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
process.env.OPENAI_API_KEY = 'fixture-not-a-real-key'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/workouts.js')
const code = createCoachToken({ id: '22222222-2222-4222-8222-222222222222', role: 'coach', email: 'coach@example.invalid' })
const body = () => ({ action: 'generate-from-library', focus: 'fart', distanceMeters: 4000, durationMinutes: 90, rpe: '6–7', groups: ['junior'], innovationLevel: 4, library: [{ title: 'Ett riktigt bibliotekspass', content: '400 m insim' }] })
const json = (data) => new Response(JSON.stringify(data))
async function call(input = body(), token = code) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  await coachSessionFixture(handler)({ method: 'POST', query: {}, headers: { 'x-simkoll-code': token }, body: input }, response)
  return response
}
function fixture(settings = {}, generated = {}) {
  const writes = [], aiCalls = []
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).startsWith('https://api.openai.com/')) {
      aiCalls.push(JSON.parse(init.body))
      const blocks = [
        { title: 'Insim', lines: ['400 m @ 8:00', '> RPE 3–4.'] },
        { title: 'Ben och kroppslinje', lines: ['4 × 50 m · 25 m ben + 25 m helsim @ 1:15'] },
        { title: 'Överför tekniken', lines: ['4 × [', '  8 × 100 m frisim @ 2:00', ']'] },
        { title: 'Avsim', lines: ['200 m @ 5:00'] },
      ]
      return json({ status: 'completed', output_text: JSON.stringify({ title: 'Förslag', blocks, focus: 'fart', distanceMeters: 4000, durationMinutes: 90, sourceNumbers: [1], changes: 'Ny huvudserie.', limitation: '', ...generated }), usage: { input_tokens: 100, output_tokens: 100 } })
    }
    const table = new URL(url).pathname.split('/').at(-1)
    if (init.method === 'POST') { writes.push(table); return json([]) }
    if (table === 'app_settings') return json([{ setting_value: settings }])
    if (table === 'ai_usage_logs') return json([{ total_tokens: 100 }])
    throw new Error(`Unexpected read: ${table}`)
  }
  return { writes, aiCalls }
}
test('coach generation returns editable draft and provenance but publishes nothing', async () => {
  const state = fixture()
  const input = body()
  const feedback = { responses: 8, pass: 4.5, passResponses: 6, setup: 4, setupResponses: 5, rpe: 6.5, rpeResponses: 7 }
  Object.assign(input.library[0], { date: '2026-11-06', feedback })
  const response = await call(input)
  assert.equal(response.code, 200)
  assert.equal(response.data.provenance.mode, 'Nytänkande')
  assert.equal(response.data.draft.distanceMeters, 4000)
  assert.equal(response.data.model, 'gpt-6.1-sol')
  assert.match(response.data.draft.content, /\n\n## Överför tekniken:\n4 × \[/)
  const report = analyzeWorkoutDraft(response.data.draft.content)
  assert.equal(report.unparsed, 0)
  assert.deepEqual(report.blocks.map(block => block.meters), [400, 200, 3200, 200])
  assert.deepEqual(state.writes, ['ai_usage_logs'])
  assert.equal(state.aiCalls.length, 1)
  const [source] = JSON.parse(state.aiCalls[0].input[1].content).library
  assert.equal(source.passRating, feedback.pass)
  assert.equal(source.setupRating, feedback.setup)
  assert.equal(source.reportedRpe, feedback.rpe)
  assert.equal(source.afterReportCount, feedback.responses)
  assert.equal(source.reportedRpeCount, feedback.rpeResponses)
  assert.deepEqual(response.data.provenance.sources[0], { number: 1, title: source.title, date: '2026-11-06', feedback })
})
test('unauthenticated users and swimmers cannot generate', async () => {
  globalThis.fetch = async () => { throw new Error('No external request expected') }
  for (const token of ['', 'swimmer-fixture']) assert.equal((await call(body(), token)).code, 403)
})
test('AI off, quota reached and invalid input all stop before provider call', async () => {
  for (const settings of [{ aiEnabled: false }, { aiMonthlyTokenLimit: 100 }]) {
    const state = fixture(settings)
    assert.equal((await call()).code, 403)
    assert.equal(state.aiCalls.length, 0)
  }
  const state = fixture()
  assert.equal((await call({ ...body(), innovationLevel: 9 })).code, 400)
  assert.equal((await call({ ...body(), groups: [] })).code, 400)
  assert.equal(state.aiCalls.length, 0)
})
test('provider constraint mismatch is an error, not a successful empty draft', async () => {
  const state = fixture({}, { distanceMeters: 5000 })
  const response = await call()
  assert.equal(response.code, 422)
  assert.ok(response.data.error)
  assert.equal(response.data.draft, undefined)
  assert.deepEqual(state.writes, ['ai_usage_logs'])
})
