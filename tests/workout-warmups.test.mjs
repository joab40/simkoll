import assert from 'node:assert/strict'
import test from 'node:test'
import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'

process.env.SUPABASE_URL = 'https://workout-warmups.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/workouts.js')
const call = coachSessionFixture(handler)
const token = id => createCoachToken({ id, role: 'coach', email: 'coach@example.invalid' })
const firstCoach = token('11111111-1111-4111-8111-111111111111')
const secondCoach = token('22222222-2222-4222-8222-222222222222')

async function request(method, code, body, query = {}) {
  const response = { setHeader() {}, status(status) { this.code = status; return this }, json(data) { this.data = data; return this } }
  await call({ method, headers: { 'x-simkoll-code': code }, query: { warmupTemplates: 'true', ...query }, body }, response)
  return response
}

test('save and reuse several full insim blocks within the coach account', async (t) => {
  const rows = new Map()
  const originalFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (input, options) => {
    const url = new URL(input)
    assert.equal(url.pathname, '/rest/v1/app_settings')
    if (options.method === 'POST') {
      const row = JSON.parse(options.body)
      rows.set(row.setting_key, row)
      return new Response(null, { status: 201 })
    }
    const filter = url.searchParams.get('setting_key')
    if (options.method === 'DELETE') {
      assert.ok(filter.startsWith('eq.workout_warmup.'))
      rows.delete(filter.slice(3))
      return new Response(null, { status: 204 })
    }
    assert.ok(filter.startsWith('like.workout_warmup.'))
    return Response.json([...rows.values()].filter(row => row.setting_key.startsWith(filter.slice(5, -1))))
  }

  const content = '## Insim:\n2 × [\n  150 m frisim\n  50 m ryggsim\n] · Start 4:00'
  const first = await request('POST', firstCoach, { name: 'Före fart', content })
  assert.equal(first.code, 200)
  assert.equal(first.data.template.meters, 400)
  assert.equal(first.data.template.content, content)
  assert.equal((await request('POST', firstCoach, { name: 'Före fart', content })).data.template.id, first.data.template.id)
  assert.equal((await request('POST', firstCoach, { name: 'Lugnt', content: 'Insim\n300 m lugnt' })).code, 200)
  assert.equal((await request('GET', firstCoach)).data.templates.length, 2)
  assert.deepEqual((await request('GET', secondCoach)).data.templates, [])
  assert.equal((await request('GET', 'swimmer-fixture')).code, 403)
  assert.equal((await request('POST', firstCoach, { name: 'Hela passet', content: content + '\nHuvudserie\n150 m' })).code, 400)
  assert.equal((await request('DELETE', secondCoach, null, { id: first.data.template.id })).code, 200)
  assert.equal((await request('GET', firstCoach)).data.templates.length, 2)
  assert.equal((await request('DELETE', firstCoach, null, { id: first.data.template.id })).code, 200)
  assert.deepEqual((await request('GET', firstCoach)).data.templates.map(item => item.name), ['Lugnt'])
})
