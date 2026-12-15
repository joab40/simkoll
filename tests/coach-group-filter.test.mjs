import test from 'node:test'
import assert from 'node:assert/strict'
import { coachGroupFilter, UNASSIGNED } from '../shared/coach-group-filter.js'

const options = [['junior', 'Junior'], ['ungdom_svart', 'Ungdom Svart']]
const profiles = [{ id: 'a', trainingGroup: 'junior' }, { id: 'b', trainingGroup: 'ungdom_svart' }, { id: 'new', trainingGroup: null }]
const activities = [['junior'], ['junior', 'ungdom_svart'], ['ungdom_svart'], []].map(targetGroups => ({ targetGroups }))

test('one coach group includes shared and own workouts once, and only its swimmers and checkins', () => {
  const view = coachGroupFilter(options, ['ungdom_svart'], profiles)
  assert.deepEqual(view.profiles, [profiles[1]])
  assert.deepEqual(activities.filter(view.matchesActivity), activities.slice(1))
  assert.deepEqual(['a', 'b', 'new', null].filter(profileId => view.matchesResponse({ profileId })), ['b'])
  const both = coachGroupFilter(options, ['junior', 'ungdom_svart'], profiles)
  assert.deepEqual(activities.filter(both.matchesActivity), activities)
  assert.deepEqual(both.profiles, profiles.slice(0, 2))
})

test('all swimmers, no group and a single available group are distinct', () => {
  const only = options.slice(0, 1)
  const filter = selection => coachGroupFilter(only, selection, profiles)
  assert.deepEqual(filter(['junior']).profiles, [profiles[0]])
  assert.deepEqual(filter(null).profiles, profiles)
  assert.ok(filter(null).matchesResponse({ profileId: null }))
  assert.deepEqual(filter(UNASSIGNED).profiles, [profiles[2]])
  for (const selection of [UNASSIGNED, ['retired'], []]) {
    assert.equal(filter(selection).all, false)
    assert.deepEqual(filter(selection).groups, [])
    assert.deepEqual(activities.filter(filter(selection).matchesActivity), [])
  }
  assert.deepEqual(filter(['retired']).profiles, [])
})

test('a regular coach can only save their own group defaults through the dedicated action', async t => {
  process.env.SUPABASE_URL = 'https://groups.invalid'
  process.env.SUPABASE_SECRET_KEY = 'fixture'
  process.env.COACH_SESSION_SECRET = 'group-defaults-fixture'
  const { createCoachToken } = await import('../server/coach-auth.js')
  const { default: handler } = await import('../api/auth.js')
  const id = '11111111-1111-4111-8111-111111111111'
  const code = createCoachToken({ id, role: 'coach' })
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).searchParams.get('id'), 'eq.' + id)
    if (options.method === 'PATCH') writes.push(JSON.parse(options.body))
    return new Response(JSON.stringify([{ id }]))
  })
  async function save(managedGroups, token = code) {
    const res = { setHeader() {}, status(code) { this.code = code; return this }, json() {} }
    await handler({ method: 'POST', headers: { 'x-simkoll-code': token },
      body: { action: 'coach-group-defaults', managedGroups, id: 'other', personalSettingsEnabled: true } }, res)
    return res.code
  }
  assert.equal(await save(['junior', 'junior']), 200)
  assert.equal(await save([]), 200)
  assert.equal(await save([UNASSIGNED]), 200)
  assert.equal(await save([UNASSIGNED, 'junior']), 400)
  assert.equal(await save(['bad id']), 400)
  assert.equal(await save(['junior'], ''), 403)
  assert.deepEqual(writes, [{ managed_groups: ['junior'] }, { managed_groups: [] }, { managed_groups: [UNASSIGNED] }])
})
