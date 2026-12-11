import test from 'node:test'
import assert from 'node:assert/strict'

process.env.SUPABASE_URL = 'https://trainer-notices.invalid'
process.env.SUPABASE_SECRET_KEY = 'test-only'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
const { default: handler } = await import('../api/notifications.js')
const { readSeenNotifications, rememberSeenNotifications } = await import('../src/swimmer-notification-state.js')
const { stockholmActivityDay, shiftActivityDay } = await import('../shared/activity-streak.js')

const ownId = '11111111-1111-4111-8111-111111111111'
const otherId = '22222222-2222-4222-8222-222222222222'
const questionId = '33333333-3333-4333-8333-333333333333'
const json = rows => new Response(JSON.stringify(rows))

test('trainer notices contain a direct route to the dialogue and never expose other swimmers’ messages', async t => {
  t.mock.method(globalThis, 'fetch', async raw => {
    const { pathname, searchParams } = new URL(raw)
    if (pathname.endsWith('/profile_sessions')) return json([{ profile_id: ownId }])
    if (pathname.endsWith('/profiles')) return json([{ id: ownId, display_name: 'Simmaren' }])
    if (pathname.endsWith('/private_messages')) {
      assert.equal(searchParams.get('recipient_profile_id'), `eq.${ownId}`)
      assert.equal(searchParams.get('sender_role'), 'eq.coach')
      const row = { sender_role: 'coach', recipient_role: 'swimmer', recipient_profile_id: ownId, created_at: '2026-11-25T12:00:00Z' }
      return json([
        { ...row, id: 'reminder', content: 'Dina grenval saknas' },
        { ...row, id: 'reply', content: 'Så kan du göra', reply_to_open_chat_id: questionId },
        { ...row, id: 'foreign', content: 'Privat för en annan simmare', recipient_profile_id: otherId },
        { ...row, id: 'kudos', content: 'Pepp', sender_role: 'swimmer' },
      ])
    }
    return json([])
  })
  const response = { setHeader(name, value) { if (name === 'Cache-Control') this.cache = value }, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  await handler({ method: 'GET', headers: { 'x-simkoll-code': 'swimmer-fixture', cookie: 'simkoll_session=fixture' } }, response)
  assert.equal(response.code, 200)
  assert.equal(response.cache, 'no-store')
  const { notifications } = response.data
  assert.deepEqual(notifications.map(item => [item.id, item.type, item.thread]), [
    ['message-reminder', 'message', { kind: 'direct', id: ownId }],
    ['message-reply', 'message', { kind: 'question', id: questionId }],
  ])
})

test('marking notifications as seen preserves per-profile read history', t => {
  const values = new Map()
  globalThis.window = { localStorage: { getItem: key => values.get(key), setItem: (key, item) => values.set(key, item) } }
  t.after(() => { delete globalThis.window })
  rememberSeenNotifications(ownId, ['message-1'])
  rememberSeenNotifications(ownId, ['message-2', 'message-3'])
  rememberSeenNotifications(otherId, ['message-4'])
  assert.deepEqual([...readSeenNotifications(ownId)], ['message-1', 'message-2', 'message-3'])
  assert.deepEqual([...readSeenNotifications(otherId)], ['message-4'])
})

test('an unanswered quiz appears in the swimmer inbox only for an enabled group', async t => {
  const created_at = new Date().toISOString()
  let group = 'Junior'
  let quizSetting = { scope: 'groups', groupIds: ['junior'] }
  let quizzes = [
    { id: questionId, title: 'Inför tävling', question_count: 2, published_at: created_at },
    { id: 'completed', title: 'Inskickat', published_at: created_at, submitted_at: created_at },
    { id: 'closed', title: 'Avslutat', published_at: created_at, closed_at: created_at },
    { id: 'old', title: 'Tidigare quiz', published_at: new Date(Date.now() - 15 * 86400000).toISOString() },
  ]
  let quizReads = 0
  t.mock.method(globalThis, 'fetch', async (raw, options = {}) => {
    const { pathname, searchParams } = new URL(raw)
    if (pathname.endsWith('/profile_sessions')) return json([{ profile_id: ownId }])
    if (pathname.endsWith('/profiles')) return json([{ id: ownId, training_group: group, terms_accepted_at: created_at }])
    if (pathname.endsWith('/app_settings') && searchParams.get('setting_key').startsWith('in.(')) {
      return json([{ setting_key: 'module_quiz', setting_value: quizSetting }])
    }
    if (pathname.endsWith('/club_quiz_cards')) {
      quizReads++
      assert.deepEqual(JSON.parse(options.body), { p_profile: ownId, p_group: 'junior' })
      return json(quizzes)
    }
    return json([])
  })
  const load = async () => {
    const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
    await handler({ method: 'GET', headers: { 'x-simkoll-code': 'swimmer-fixture', cookie: 'simkoll_session=fixture' } }, response)
    assert.equal(response.code, 200)
    return response.data.notifications
  }
  assert.deepEqual(await load(), [{ id: `quiz-${questionId}`, type: 'quiz', icon: '❔', title: 'Nytt quiz från tränarna',
    text: 'Inför tävling', quizId: questionId, createdAt: created_at }])
  const reminderId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  quizzes[3] = { ...quizzes[3], id: questionId, title: 'Inför tävling', reminder_id: reminderId, reminder_at: created_at }
  quizzes.shift()
  assert.deepEqual(await load(), [{ id: `quiz-${questionId}-${reminderId}`, type: 'quiz', icon: '❔', title: 'Påminnelse om quiz',
    text: 'Inför tävling', quizId: questionId, createdAt: created_at, reminderId }])
  quizzes = quizzes.map(quiz => ({ ...quiz, submitted_at: created_at }))
  assert.deepEqual(await load(), [])
  group = 'ungdom_svart'
  assert.deepEqual(await load(), [])
  group = 'junior'
  quizSetting = { scope: 'off' }
  assert.deepEqual(await load(), [])
  assert.equal(quizReads, 3)
})

test('swimmer highlights include only own results and the currently featured game publication', async t => {
  const today = stockholmActivityDay(), yesterday = shiftActivityDay(today, -1), tomorrow = shiftActivityDay(today, 1)
  let schedule = [
    { id: 'expired', gameKey: 'bobsled', startDate: yesterday, endDate: yesterday },
    { id: 'older', gameKey: 'dino', startDate: yesterday, endDate: tomorrow },
    { id: 'draft', gameKey: 'rally', startDate: today, endDate: tomorrow, published: false },
    { id: 'new', gameKey: 'simpaus', startDate: today, endDate: tomorrow },
    { id: 'upcoming', gameKey: 'vanda', startDate: tomorrow, endDate: tomorrow },
  ]
  const created_at = new Date().toISOString()
  t.mock.method(globalThis, 'fetch', async raw => {
    const { pathname, searchParams } = new URL(raw)
    if (pathname.endsWith('/profile_sessions')) return json([{ profile_id: ownId }])
    if (pathname.endsWith('/profiles')) return json([{ id: ownId }])
    if (pathname.endsWith('/app_settings')) {
      if (searchParams.get('setting_key').startsWith('in.(')) return json([])
      assert.equal(searchParams.get('setting_key'), 'eq.game_schedule')
      return json(schedule ? [{ setting_value: { schedule } }] : [])
    }
    if (pathname.endsWith('/point_events')) {
      assert.equal(searchParams.get('profile_id'), `eq.${ownId}`)
      return json([
        { id: 'award1', event_type: 'streak_milestone', source_key: 'streak:50', points: 50, created_at },
        { id: 'award2', event_type: 'personal_best', source_key: `pb_competition:${yesterday}:Klubbens sprintcup`, points: 3, created_at },
      ])
    }
    if (pathname.endsWith('/training_swim_times')) {
      assert.equal(searchParams.get('profile_id'), `eq.${ownId}`)
      assert.equal(searchParams.get('kind'), 'eq.test')
      assert.doesNotMatch(searchParams.get('select'), /note|conditions/)
      return json([{ id: 'race', result_date: yesterday, distance_meters: 100, stroke: 'freestyle', pool_length: 25, result_time: 5880, created_at }])
    }
    return json([])
  })
  const load = async () => {
    const result = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
    await handler({ method: 'GET', headers: { 'x-simkoll-code': 'swimmer-fixture', cookie: 'simkoll_session=fixture' } }, result)
    assert.equal(result.code, 200)
    assert.deepEqual(result.data.notifications, [])
    return Object.fromEntries(result.data.highlights.map(item => [item.type, item]))
  }
  const first = await load()
  assert.equal(first.streak.points, 50)
  assert.equal(first['personal-best'].competition, 'Klubbens sprintcup')
  assert.equal(first['test-race'].time, '58,80')
  assert.equal(first['test-race'].event, '100 m frisim')
  assert.equal(first['game-release'].id, 'game-release-new-simpaus')
  assert.equal(first['game-release'].game.route, 'game')
  assert.equal((await load())['game-release'].id, first['game-release'].id)
  schedule = null
  assert.equal((await load())['game-release'], undefined)
})
