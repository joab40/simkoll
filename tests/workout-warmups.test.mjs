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
      assert.match(options.headers.Prefer, /ignore-duplicates/)
      if (rows.has(row.setting_key)) return Response.json([], { status: 201 })
      rows.set(row.setting_key, row)
      return Response.json([row], { status: 201 })
    }
    const filter = url.searchParams.get('setting_key')
    if (filter.startsWith('eq.workout_warmup.')) {
      const key = filter.slice(3)
      if (options.method === 'DELETE') {
        rows.delete(key)
        return new Response(null, { status: 204 })
      }
      const row = rows.get(key)
      if (!row) return Response.json([])
      if (options.method === 'PATCH') Object.assign(row, JSON.parse(options.body))
      return Response.json([row])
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
  assert.equal((await request('POST', firstCoach, { content })).data.template.name, 'Före fart')
  const secondContent = 'Insim\n4 × 100 m lugnt frisim'
  const second = await request('POST', firstCoach, { content: secondContent })
  assert.equal(second.code, 200)
  assert.equal(second.data.template.name, 'Insim · 4 × 100 m lugnt frisim')
  assert.equal(second.data.template.meters, 400)
  assert.notEqual(second.data.template.id, first.data.template.id)
  assert.equal((await request('GET', firstCoach)).data.templates.length, 2)
  assert.deepEqual((await request('GET', secondCoach)).data.templates, [])
  assert.equal((await request('GET', 'swimmer-fixture')).code, 403)
  assert.equal((await request('POST', firstCoach, { name: 'Hela passet', content: content + '\nHuvudserie\n150 m' })).code, 400)
  const secondId = { id: second.data.template.id }
  assert.equal((await request('PATCH', secondCoach, { name: 'Fel konto' }, secondId)).code, 404)
  const renamed = await request('PATCH', firstCoach, { name: 'Lugnt' }, secondId)
  assert.deepEqual(renamed.data.template, { ...second.data.template, name: 'Lugnt' })
  assert.deepEqual((await request('POST', firstCoach, { content: secondContent })).data.template, renamed.data.template)
  assert.equal((await request('DELETE', secondCoach, null, { id: first.data.template.id })).code, 200)
  assert.equal((await request('GET', firstCoach)).data.templates.length, 2)
  assert.equal((await request('DELETE', firstCoach, null, { id: first.data.template.id })).code, 200)
  assert.deepEqual((await request('GET', firstCoach)).data.templates.map(item => item.name), ['Lugnt'])
  const edited = await request('PATCH', firstCoach, { name: 'Kort', content: 'Insim\n4x50 fr' }, secondId)
  assert.equal(edited.data.template.meters, 200)
  assert.equal(edited.data.template.id, secondId.id)
  assert.equal((await request('PATCH', firstCoach, { name: 'Fel', content: 'Ben\n100 fr' }, secondId)).code, 400)
  const restored = await request('POST', firstCoach, { content: secondContent })
  assert.notEqual(restored.data.template.id, secondId.id)
  assert.equal(restored.data.template.meters, 400)
})
