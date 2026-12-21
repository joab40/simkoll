import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.SUPABASE_URL = 'https://goal-fixture.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture-only'
process.env.SIMKOLL_SWIMMER_CODE = 'fixture-swimmer'
process.env.COACH_SESSION_SECRET = 'fixture-only'
const { default: handler } = await import('../api/goals.js')
const { createCoachToken } = await import('../server/coach-auth.js')
const coach = createCoachToken({ id: '22222222-2222-4222-8222-222222222222', email: 'fixture@example.invalid', role: 'coach' })
const profileId = '11111111-1111-4111-8111-111111111111'
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGasAAAAASUVORK5CYII='
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
async function call(body, code = coach, options = {}) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(value) { this.data = value; return this } }
  await coachSessionFixture(handler)({ method: 'POST', headers: { 'x-simkoll-code': code, ...options.headers }, body, ...options }, response)
  return response
}
const goal = { action: 'create', profileId, title: 'Vändning', description: 'Arbeta med vändningen.', nextStep: '', startDate: '2026-10-15' }

test('swimmers cannot create goals or start goal AI, even with a supplied profile', async () => {
  globalThis.fetch = async () => { throw new Error('No external calls allowed') }
  for (const action of ['create', 'polish-goal']) assert.equal((await call({ ...goal, action }, 'fixture-swimmer')).code, 403)
})
test('ordinary signed-in coaches retain creation rights and text-only goals need no storage migration', async () => {
  globalThis.fetch = async (url, options) => {
    assert(String(url).endsWith('/development_goals'))
    const payload = JSON.parse(options.body)
    assert.equal(payload.profile_id, profileId)
    assert.equal(payload.image_path, undefined)
    return json([{ id: 'goal-one', ...payload }])
  }
  const result = await call({ ...goal, image_path: 'untrusted/client/path' })
  assert.equal(result.code, 201)
  assert.equal(result.data.goal.hasImage, false)
})
test('coach can correct goal text without replacing status, owner, image or history', async () => {
  let update
  globalThis.fetch = async (url, options) => {
    const path = String(url)
    assert(path.includes('/development_goals?id=eq.goal-one'))
    assert.equal(options.method, 'PATCH')
    update = JSON.parse(options.body)
    assert.deepEqual(Object.keys(update).sort(), ['description', 'next_step', 'title', 'updated_at'])
    return json([{ id: 'goal-one', profile_id: profileId, status: 'complete', image_path: `${profileId}/saved.png`, created_at: '2026-10-01T10:00:00Z', ...update }])
  }
  const result = await call({ action: 'edit', goalId: 'goal-one', title: 'Rättad rubrik', description: 'Rättad måltext.', nextStep: 'Fortsätt följa upp.' })
  assert.equal(result.code, 200)
  assert.equal(result.data.goal.title, 'Rättad rubrik')
  assert.equal(result.data.goal.status, 'complete')
  assert.equal(result.data.goal.hasImage, true)
  assert.equal(update.next_step, 'Fortsätt följa upp.')
})
test('goal edit rejects empty and overlong corrections before database access', async () => {
  let calls = 0
  globalThis.fetch = async () => { calls++; throw new Error('must not run') }
  assert.equal((await call({ action: 'edit', goalId: 'goal-one', title: '', description: 'Text' })).code, 400)
  assert.equal((await call({ action: 'edit', goalId: 'goal-one', title: 'Rubrik', description: 'a'.repeat(2001) })).code, 400)
  assert.equal(calls, 0)
})
test('global AI off blocks goal text improvement before any paid call', async () => {
  globalThis.fetch = async (url) => { assert(String(url).includes('app_settings')); return json([{ setting_value: { aiEnabled: false } }]) }
  assert.equal((await call({ action: 'polish-goal', description: 'Test' })).code, 403)
})
test('failed goal insert removes only its freshly uploaded image and makes no AI call', async () => {
  let deleted, uploaded
  globalThis.fetch = async (url, options) => {
    const path = String(url)
    assert(!path.includes('openai.com'))
    if (path.includes('/profiles?')) return json([{ id: profileId }])
    if (path.includes('/bucket/')) return json({ public: false })
    if (path.endsWith('/object/goal-analysis-images') && options.method === 'DELETE') { deleted = JSON.parse(options.body).prefixes[0]; return json({}) }
    if (path.includes('/object/goal-analysis-images/')) { uploaded = path.split('/object/goal-analysis-images/')[1]; return json({}) }
    if (path.endsWith('/development_goals')) return json({ code: 'PGRST204' }, 400)
    throw new Error(`Unexpected fixture route ${path}`)
  }
  const result = await call({ ...goal, imageData: png })
  assert.equal(result.code, 422)
  assert.match(result.data.error, /088/)
  assert.equal(deleted, uploaded)
})
test('goal image save returns a signed preview, never the storage path', async () => {
  let stored
  globalThis.fetch = async (url, options) => {
    const path = String(url)
    if (path.includes('/profiles?')) return json([{ id: profileId }])
    if (path.includes('/bucket/')) return json({ public: false })
    if (path.includes('/object/sign/')) return json({ signedURL: '/object/sign/goal-analysis-images/fixture?token=test' })
    if (path.includes('/object/goal-analysis-images/')) return json({})
    if (path.endsWith('/development_goals')) { stored = JSON.parse(options.body); return json([{ id: 'goal-one', ...stored }]) }
    throw new Error('Unexpected fixture route')
  }
  const result = await call({ ...goal, imageData: png })
  assert.equal(result.code, 201)
  assert.match(stored.image_path, new RegExp(`^${profileId}/`))
  assert.equal(result.data.goal.hasImage, true)
  assert.match(result.data.goal.imageUrl, /object\/sign/)
  assert.equal(result.data.goal.image_path, undefined)
})
test('a coach can request the name and emoji of the swimmer who owns each goal', async () => {
  globalThis.fetch = async (url) => {
    const request = new URL(url)
    if (request.pathname.endsWith('/development_goals')) {
      assert.equal(request.searchParams.get('select'), '*,owner:profiles!development_goals_profile_id_fkey(display_name,emoji)')
      return json([{ id: 'goal-one', profile_id: profileId, owner: { display_name: 'Kim', emoji: '🐬', active: false } }])
    }
    if (request.pathname.endsWith('/goal_updates')) return json([])
    throw new Error('Unexpected fixture route')
  }
  const result = await call(null, coach, { method: 'GET', query: { owners: 'true' } })
  assert.equal(result.code, 200)
  assert.equal(result.data.goals[0].profileId, profileId)
  assert.deepEqual(result.data.goals[0].owner, { displayName: 'Kim', emoji: '🐬' })
})
test('only coaches can archive and restore a goal, and repeated requests preserve its status', async () => {
  const goalId = '33333333-3333-4333-8333-333333333333'
  let record = { id: goalId, profile_id: profileId, title: 'Vändning', status: 'paused', archived_at: null }
  globalThis.fetch = async (url, options = {}) => {
    const request = new URL(url)
    assert.ok(request.pathname.endsWith('/development_goals'))
    assert.equal(request.searchParams.get('id'), `eq.${goalId}`)
    if (options.method !== 'PATCH') return json([record])
    const change = JSON.parse(options.body)
    assert.deepEqual(Object.keys(change), ['archived_at'])
    const archiving = change.archived_at !== null
    assert.equal(request.searchParams.get('archived_at'), archiving ? 'is.null' : 'not.is.null')
    if (archiving === Boolean(record.archived_at)) return json([])
    record = { ...record, ...change }
    return json([record])
  }
  const archive = { action: 'set-goal-archived', goalId, archived: true }
  assert.equal((await call(archive, 'fixture-swimmer')).code, 403)
  const archived = await call(archive)
  assert.equal(archived.code, 200)
  assert.ok(Number.isFinite(Date.parse(archived.data.archivedAt)))
  assert.equal((await call(archive)).data.archivedAt, archived.data.archivedAt)
  assert.deepEqual((await call({ ...archive, archived: false })).data, { archivedAt: null })
  assert.equal(record.status, 'paused')
  assert.equal(record.title, 'Vändning')
})
test('coach archive reads retain goal history and ordinary lists request current goals', async () => {
  const goalId = '33333333-3333-4333-8333-333333333333'
  const archiveDate = '2026-12-08T10:00:00Z'
  let filters = []
  globalThis.fetch = async (url) => {
    const request = new URL(url)
    if (request.pathname.endsWith('/development_goals')) {
      const filter = request.searchParams.get('archived_at')
      filters.push(filter)
      return json(filter ? [] : [{ id: goalId, profile_id: profileId, archived_at: archiveDate, status: 'complete' }])
    }
    if (request.pathname.endsWith('/goal_updates')) return json([{ id: 'reply', goal_id: goalId, content: 'Bra jobbat' }])
    throw new Error('Unexpected fixture route')
  }
  const archive = await call(null, coach, { method: 'GET', query: { includeArchived: 'true' } })
  assert.equal(archive.code, 200)
  assert.equal(archive.data.goals[0].archivedAt, archiveDate)
  assert.equal(archive.data.goals[0].updates[0].content, 'Bra jobbat')
  assert.deepEqual((await call(null, coach, { method: 'GET' })).data.goals, [])
  assert.deepEqual(filters, [null, 'is.null'])
})
test('swimmer GET ignores requested profile and signs images only for session profile goals', async () => {
  const image_path = `${profileId}/33333333-3333-4333-8333-333333333333.png`
  let signed = 0
  globalThis.fetch = async (url) => {
    const path = String(url)
    if (path.includes('/profile_sessions?')) return json([{ profile_id: profileId }])
    if (path.includes('/profiles?')) return json([{ id: profileId }])
    if (path.includes('/development_goals?')) {
      assert(path.includes(`profile_id=eq.${profileId}`))
      assert(!path.includes('someone-else'))
      assert.equal(new URL(url).searchParams.get('select'), '*')
      assert.equal(new URL(url).searchParams.get('archived_at'), 'is.null')
      return json([{ id: 'goal-one', profile_id: profileId, image_path }])
    }
    if (path.includes('/goal_updates?')) return json([])
    if (path.includes('/object/sign/')) { signed++; assert(path.includes(image_path)); return json({ signedURL: '/object/sign/goal-analysis-images/fixture?token=test' }) }
    throw new Error('Unexpected fixture route')
  }
  const result = await call(null, 'fixture-swimmer', { method: 'GET', query: { profileId: 'someone-else', owners: 'true', includeArchived: 'true' }, headers: { 'x-simkoll-code': 'fixture-swimmer', cookie: 'simkoll_session=fixture' } })
  assert.equal(result.code, 200)
  assert.equal(result.data.goals[0].profileId, profileId)
  assert.equal(result.data.goals[0].hasImage, true)
  assert.equal(result.data.goals[0].owner, undefined)
  assert.equal(signed, 1)
})

function swimmerList(read) {
  globalThis.fetch = async url => {
    const { pathname, searchParams } = new URL(url)
    if (pathname.endsWith('/profile_sessions')) return json([{ profile_id: profileId }])
    if (pathname.endsWith('/profiles')) return json([{ id: profileId }])
    return read(pathname.split('/').at(-1), searchParams)
  }
  return call(null, 'fixture-swimmer', { method: 'GET', headers: {
    'x-simkoll-code': 'fixture-swimmer', cookie: 'simkoll_session=fixture',
  } })
}

test('swimmer can still read their own current goals if the archive column is unavailable', async () => {
  const calls = []
  const result = await swimmerList((table, query) => {
    calls.push(table)
    if (table === 'development_goals') {
      assert.equal(query.get('profile_id'), 'eq.' + profileId)
      if (query.has('archived_at')) return json({ code: '42703', message: 'column development_goals.archived_at does not exist' }, 400)
      return json([{ id: 'hidden', profile_id: profileId, archived_at: '2026-10-12' },
        { id: 'current', profile_id: profileId }, { id: 'other', profile_id: 'another' }])
    }
    assert.equal(query.get('goal_id'), 'in.(current)')
    return json([{ id: 'reply', goal_id: 'current', content: 'Bra jobbat' }])
  })
  assert.equal(result.code, 200)
  assert.deepEqual(calls, ['development_goals', 'development_goals', 'goal_updates'])
  assert.deepEqual(result.data.goals.map(goal => goal.id), ['current'])
  assert.equal(result.data.goals[0].updates[0].content, 'Bra jobbat')
})

test('swimmer can read goals and retry missing replies without marking them read', async () => {
  const result = await swimmerList(table => table === 'development_goals'
    ? json([{ id: 'current', profile_id: profileId }])
    : json({ message: 'private error text' }, 503))
  assert.equal(result.code, 200)
  assert.equal(result.data.goals[0].id, 'current')
  assert.equal(result.data.updatesUnavailable, true)
  assert.equal(JSON.stringify(result.data).includes('private error text'), false)
})

test('swimmer goal read failure is distinct from an empty goal list and does not expose database details', async () => {
  let total = 0
  const result = await swimmerList(() => {
    total++
    return json({ code: '42501', message: 'private error text' }, 403)
  })
  assert.equal(result.code, 502)
  assert.equal(total, 1)
  assert.equal(result.data.goals, undefined)
  assert.equal(JSON.stringify(result.data).includes('private error text'), false)
})

test('swimmer with a long goal history gets replies in bounded, profile-filtered requests', async () => {
  const rows = Array.from({ length: 225 }, (_, index) => ({ id: 'goal-' + index, profile_id: profileId }))
  const requested = []
  const result = await swimmerList((table, query) => {
    if (table === 'development_goals') return json(rows)
    const ids = query.get('goal_id').slice(4, -1).split(',')
    requested.push(...ids)
    assert.ok(ids.length <= 80)
    return json(ids.map(goal_id => ({ id: goal_id + '-reply', goal_id })))
  })
  assert.equal(result.code, 200)
  assert.deepEqual(requested, rows.map(row => row.id))
  assert.equal(result.data.goals.at(-1).updates[0].id, 'goal-224-reply')
})
