import test from 'node:test'
import assert from 'node:assert/strict'
import { moduleAllowsGroup } from '../shared/club-modules.js'

process.env.SUPABASE_URL = 'https://club-modules-test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'club-modules-test-secret'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
process.env.SIMKOLL_COACH_CODE = 'shared-fixture'
const { default: goals } = await import('../api/goals.js')
const { createCoachToken } = await import('../server/coach-auth.js')
const { resolveClubModules } = await import('../server/club-modules.js')
const actor = '11111111-1111-4111-8111-111111111111'
const token = role => createCoachToken({ id: actor, role, display_name: role })
const moduleBody = (module, scope, groupIds = []) => ({ action: 'save-module', module, setting: { scope, groupIds } })

async function call(code, body, query = {}) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data } }
  await goals({ method: body ? 'POST' : 'GET', query, body, headers: { 'x-simkoll-code': code } }, response)
  return response
}

test('existing settings seed availability while an invalid saved scope stays closed', () => {
  const legacy = { setting_key: 'development_talks', setting_value: { enabled: false } }
  assert.deepEqual(resolveClubModules([legacy]), {
    talks: { scope: 'off', groupIds: [] }, 'flight-record': { scope: 'all', groupIds: [] },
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
  const snapshot = await call(token('head_coach'), null, { settings: 'true' })
  assert.deepEqual(snapshot.data.modules, {
    talks: { scope: 'all', groupIds: [] }, 'flight-record': { scope: 'groups', groupIds: ['junior'] },
  })
  assert.deepEqual(snapshot.data.settings.coach, { talks: false })
  assert.equal(settings.get('development_talks').enabled, false)
  assert.deepEqual(audits.map(item => [item.module, item.coachAccountId]), [['flight-record', actor], ['talks', actor]])
})
