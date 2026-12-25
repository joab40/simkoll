import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import webpush from 'web-push'
import { quizTargetFromPushScreen, quizPushScreen } from '../shared/quiz.js'

process.env.SUPABASE_URL = 'https://simkoll-test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture-only'
process.env.SIMKOLL_COACH_CODE = 'shared-coach'
process.env.SIMKOLL_SWIMMER_CODE = 'shared-swimmer'
process.env.COACH_SESSION_SECRET = 'fixture-secret'
const keys = webpush.generateVAPIDKeys()
Object.assign(process.env, { WEB_PUSH_PUBLIC_KEY: keys.publicKey, WEB_PUSH_PRIVATE_KEY: keys.privateKey, WEB_PUSH_SUBJECT: 'mailto:fixture@example.org' })
const { cleanPushSubscription, validPushEndpoint, deliverMessagePush, deliverCategoryPush, deliverGroupChatPush, sendDevicePush } = await import('../server/web-push.js')
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: pushHandler } = await import('../server/push-api.js')
const subscription = { endpoint: 'https://web.push.apple.com/fixture', keys: { p256dh: keys.publicKey, auth: Buffer.alloc(16, 1).toString('base64url') } }
const reply = (body, ok = true) => ({ ok, json: async () => body, headers: new Headers({ 'content-range': '0-0/3' }) })
const row = (id, profile_id = null, coach_id = null) => ({ id, profile_id, coach_id, subscription })

test('subscription validator allows known HTTPS providers and rejects SSRF and malformed keys', () => {
  for (const endpoint of ['https://web.push.apple.com/a', 'https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/a', 'https://wns2.notify.windows.com/a']) assert(validPushEndpoint(endpoint))
  for (const endpoint of ['http://web.push.apple.com/a', 'https://127.0.0.1/a', 'https://web.push.apple.com.evil.invalid/a', 'https://user:pass@web.push.apple.com/a', 'https://web.push.apple.com:444/a', 'https://example.org/a']) assert.equal(validPushEndpoint(endpoint), false)
  assert.deepEqual(cleanPushSubscription({ ...subscription, forged: 'ignored' }), subscription)
  assert.equal(cleanPushSubscription({ ...subscription, keys: { ...subscription.keys, auth: 'invalid' } }), null)
  assert.equal(cleanPushSubscription({ ...subscription, keys: { ...subscription.keys, p256dh: 'a'.repeat(5000) } }), null)
})

test('private delivery scopes the database query to one recipient and sends no message content', async () => {
  const paths = [], delivered = []
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1]; paths.push(path)
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true } }])
    if (path.startsWith('push_subscriptions')) return reply([row('device-a', 'swimmer-a'), row('unexpected-other-device', 'swimmer-b')])
    if (path.startsWith('profiles')) return reply([{ id: 'swimmer-a' }, { id: 'swimmer-b' }])
    if (path.startsWith('coach_accounts')) return reply([])
    throw new Error(`Unexpected path: ${path}`)
  }
  await deliverMessagePush({ kind: 'private', id: 'message-a', profileId: 'swimmer-a', content: 'PRIVATE CONTENT' }, async (_sub, payload) => delivered.push(JSON.parse(payload)))
  assert(paths.some((path) => path.includes('private_messages=eq.true&profile_id=eq.swimmer-a')))
  assert.equal(delivered.length, 1)
  assert.equal(delivered[0].ownerKey, 'swimmer:swimmer-a')
  assert.equal(delivered[0].screen, 'private')
  assert(!JSON.stringify(delivered).includes('PRIVATE CONTENT'))
  const send = async (_sub, payload, options) => delivered.push({ ...JSON.parse(payload), urgency:options.urgency })
  const event = { kind:'trainer-private', id:'dm', content:'PRIVATE CONTENT', profileId:'swimmer-a', important:true }
  await deliverMessagePush(event, send)
  await deliverMessagePush({...event,important:false}, send)
  await deliverMessagePush({...event,profileId:undefined}, send)
  await deliverMessagePush({...event,toCoaches:true}, send)
  assert.equal(delivered.length,3)
  assert.equal(delivered[1].ownerKey,'swimmer:swimmer-a')
  assert.equal(delivered[1].screen,'coach-info')
  assert.equal(delivered[1].important,true)
  assert.equal(delivered[1].urgency,'high')
  assert.equal(delivered[2].important,undefined)
  assert.equal(delivered[2].urgency,'normal')
  assert(!JSON.stringify(delivered).includes('PRIVATE CONTENT'))
})

test('trainer info excludes inactive recipients and the sending coach', async () => {
  const delivered = []
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true } }])
    if (path.startsWith('push_subscriptions')) { assert(path.includes('coach_messages=eq.true')); return reply([row('a', 'active'), row('b', 'blocked'), row('c', null, 'sender'), row('d', null, 'coach'), row('e', null, 'blocked-coach')]) }
    if (path.startsWith('profiles')) { assert(path.includes('active=eq.true&approval_status=eq.approved')); return reply([{ id: 'active' }]) }
    if (path.startsWith('coach_accounts')) return reply([{ id: 'sender' }, { id: 'coach' }])
    throw new Error('Unexpected request')
  }
  await deliverMessagePush({ kind: 'coach-info', id: 'message', senderCoachId: 'sender' }, async (_sub, payload) => delivered.push(JSON.parse(payload)))
  assert.deepEqual(delivered.map((entry) => entry.ownerKey).sort(), ['coach:coach', 'swimmer:active'])
  assert(delivered.every((entry) => entry.screen === 'coach-info'))
  assert(delivered.every(entry => !entry.important))
})

test('swimmer questions only query coaches, and private events without a recipient never broadcast', async () => {
  let queries = 0
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true } }])
    assert(path.includes('private_messages=eq.true&coach_id=not.is.null'))
    queries++
    return reply([])
  }
  await deliverMessagePush({ kind: 'question', toCoaches: true })
  await deliverMessagePush({ kind: 'private' })
  assert.equal(queries, 1)
})

test('group chat push uses only the authorized devices and carries a generic deep link', async () => {
  const delivered = []
  globalThis.fetch = async (url, options) => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true, privateMessages: true } }])
    assert.equal(path, 'rpc/group_chat_push_devices')
    assert.deepEqual(JSON.parse(options.body), { p_group: 'group-a', p_message: 'message-a' })
    return reply([row('device-a', 'member-a'), row('device-b', null, 'coach-a')])
  }
  await deliverGroupChatPush('group-a', 'message-a', async (_sub, payload) => delivered.push(JSON.parse(payload)))
  assert.deepEqual(delivered.map(entry => entry.ownerKey).sort(), ['coach:coach-a', 'swimmer:member-a'])
  for (const entry of delivered) {
    assert.equal(entry.screen, 'group-chat')
    assert.equal(entry.groupId, 'group-a')
    assert.equal(entry.body, 'Du har fått ett nytt meddelande i en gruppchatt.')
  }
})

test('global and category switches prevent subscription lookup and delivery', async () => {
  for (const setting_value of [{ enabled: false }, { enabled: true, coachMessages: false }]) {
    globalThis.fetch = async (url) => { assert(String(url).includes('app_settings?')); return reply([{ setting_value }]) }
    await deliverMessagePush({ kind: 'coach-info', id: 'no-send' }, async () => assert.fail('Must not send'))
  }
})

test('quiz push resolves scoped devices and carries the quiz or reminder route', async t => {
  const quizId = '11111111-1111-4111-8111-111111111111'
  const reminder = '22222222-2222-4222-8222-222222222222'
  const delivered = []
  let pushSettings = { enabled: true }
  let moduleSetting = { scope: 'groups', groupIds: ['junior', 'ungdom_svart'] }
  const queriedDevices = []
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input)
    const table = url.pathname.split('/').at(-1)
    const query = url.searchParams
    if (table === 'app_settings' && query.get('setting_key') === 'eq.web_push') return reply([{ setting_value: pushSettings }])
    if (table === 'app_settings') return reply([{ setting_key: 'module_quiz', setting_value: moduleSetting }])
    if (table === 'club_quiz_push_devices') {
      queriedDevices.push(JSON.parse(options.body))
      return reply([row('a', 'allowed')])
    }
    throw new Error(`Unexpected fixture table ${table}`)
  })
  const deliver = reminderId => deliverCategoryPush({ category: 'quizzes', id: quizId, reminderId, title: 'Private fixture title' },
    async (_sub, payload) => delivered.push(JSON.parse(payload)))
  await deliver()
  assert.deepEqual(delivered.map(item => item.ownerKey), ['swimmer:allowed'])
  assert.deepEqual(quizTargetFromPushScreen(delivered[0].screen), { id: quizId, reminderId: undefined })
  await deliver(reminder)
  assert.deepEqual(quizTargetFromPushScreen(delivered[1].screen), { id: quizId, reminderId: reminder })
  assert.match(delivered[1].title, /Quizpåminnelse/)
  assert.equal(quizTargetFromPushScreen('quiz/an-invalid-id'), null)
  assert.equal(quizTargetFromPushScreen(`quiz/${quizId}/`), null)
  assert.equal(quizTargetFromPushScreen('group-chat'), null)
  assert(!JSON.stringify(delivered).includes('Private fixture title'))
  moduleSetting = { scope: 'off' }
  await deliver()
  pushSettings = { enabled: true, coachMessages: false }
  await deliver()
  assert.deepEqual(queriedDevices, [null, reminder].map(p_reminder => ({ p_quiz: quizId, p_groups: ['junior', 'ungdom_svart'], p_reminder })))
  assert.equal(delivered.length, 2)
})

test('competition push is limited to active swimmers in the selected groups', async () => {
  const delivered = []
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true, competitionEntries: true } }])
    if (path.startsWith('push_subscriptions')) {
      assert(path.includes('competition_entries=eq.true'))
      assert(path.includes('profile_id=not.is.null'))
      return reply([row('orange-device', 'orange'), row('black-device', 'black'), row('inactive-device', 'inactive')])
    }
    if (path.startsWith('profiles')) return reply([{ id: 'orange', training_group: 'ungdom_orange' }, { id: 'black', training_group: 'ungdom_svart' }])
    throw new Error(`Unexpected path: ${path}`)
  }
  await deliverCategoryPush({ category: 'competitionEntries', id: 'competition-1', targetGroups: ['ungdom_orange'] }, async (_sub, payload) => delivered.push(JSON.parse(payload)))
  assert.equal(delivered.length, 1)
  assert.equal(delivered[0].ownerKey, 'swimmer:orange')
  assert.equal(delivered[0].screen, 'competition-entries')
  assert(!`${delivered[0].title} ${delivered[0].body}`.includes('competition-1'))
})

test('development talk push targets only the intended swimmer and stays generic', async () => {
  const delivered = []
  let moduleSetting
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.includes('module_development_talks')) return reply(moduleSetting ? [{ setting_key: 'module_development_talks', setting_value: moduleSetting }] : [])
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true, developmentTalks: true } }])
    if (path.startsWith('push_subscriptions')) { assert(path.includes('development_talks=eq.true&profile_id=eq.swimmer-a')); return reply([row('device-a', 'swimmer-a')]) }
    if (path.startsWith('profiles')) return reply([{ id: 'swimmer-a', training_group: 'junior' }])
    throw new Error(`Unexpected path: ${path}`)
  }
  const deliver = () => deliverCategoryPush({ category: 'developmentTalks', id: 'talk-a', profileId: 'swimmer-a' }, async (_sub, payload) => delivered.push(JSON.parse(payload)))
  moduleSetting = { scope: 'groups', groupIds: ['ungdom_svart'] }
  await deliver()
  moduleSetting = { scope: 'off' }
  await deliver()
  assert.equal(delivered.length, 0)
  moduleSetting = { scope: 'groups', groupIds: ['junior'] }
  await deliver()
  assert.equal(delivered.length, 1)
  assert.equal(delivered[0].screen, 'talks')
  assert.equal(delivered[0].talkId, 'talk-a')
  assert(!`${delivered[0].title} ${delivered[0].body}`.includes('swimmer-a'))
})

test('new goal push uses the existing talk opt-in and targets only its swimmer', async () => {
  const delivered = []
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true, developmentTalks: true } }])
    if (path.startsWith('push_subscriptions')) { assert(path.includes('development_talks=eq.true&profile_id=eq.swimmer-a')); return reply([row('device-a', 'swimmer-a'), row('device-b', 'swimmer-b')]) }
    if (path.startsWith('profiles')) return reply([{ id: 'swimmer-a', training_group: 'junior' }, { id: 'swimmer-b', training_group: 'junior' }])
    throw new Error(`Unexpected path: ${path}`)
  }
  await deliverCategoryPush({ category: 'developmentGoals', id: 'goal-a', profileId: 'swimmer-a' }, async (_sub, payload) => delivered.push(JSON.parse(payload)))
  assert.equal(delivered.length, 1)
  assert.equal(delivered[0].ownerKey, 'swimmer:swimmer-a')
  assert.equal(delivered[0].screen, 'goals')
  assert(!`${delivered[0].title} ${delivered[0].body}`.includes('goal-a'))
})

test('swimmer goal replies notify active coaches without revealing the reply', async () => {
  const delivered = []
  globalThis.fetch = async (url) => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true, privateMessages: true } }])
    if (path.startsWith('push_subscriptions')) { assert(path.includes('private_messages=eq.true&coach_id=not.is.null')); return reply([row('coach-device', null, 'coach-a'), row('inactive-device', null, 'coach-b')]) }
    if (path.startsWith('profiles')) return reply([])
    if (path.startsWith('coach_accounts')) return reply([{ id: 'coach-a' }])
    throw new Error(`Unexpected path: ${path}`)
  }
  await deliverMessagePush({ kind: 'goal-reflection', id: 'update-a', toCoaches: true, content: 'private swimmer text' }, async (_sub, payload) => delivered.push(JSON.parse(payload)))
  assert.equal(delivered.length, 1)
  assert.equal(delivered[0].ownerKey, 'coach:coach-a')
  assert.equal(delivered[0].screen, 'goals')
  assert(!JSON.stringify(delivered).includes('private swimmer text'))
})

test('expired subscriptions are removed with an owner guard, transient errors retain the device', async (t) => {
  const deletes = []
  globalThis.fetch = async (url, options) => { assert.equal(options.method, 'DELETE'); deletes.push(String(url)); return reply([]) }
  for (const statusCode of [404, 410]) assert.equal(await sendDevicePush(row('device', 'owner'), {}, async () => { throw { statusCode } }), false)
  assert.equal(deletes.length, 2)
  assert(deletes.every((url) => url.includes('id=eq.device&profile_id=eq.owner')))
  t.mock.method(console, 'error', () => {})
  assert.equal(await sendDevicePush(row('device', 'owner'), {}, async () => { throw { statusCode: 503 } }), false)
  assert.equal(deletes.length, 2)
})

async function request(body, { role = 'superadmin', actualRole = role, shared = false, swimmer = false, cookie = true } = {}) {
  const writes = [], paths = []
  globalThis.fetch = async (url, options = {}) => {
    const path = String(url).split('/rest/v1/')[1]; paths.push(path)
    if (options.method === 'POST' || options.method === 'DELETE') { writes.push({ path, options }); return reply([]) }
    if (path.startsWith('coach_accounts')) return reply([{ id: 'coach-id', role: actualRole }])
    if (path.startsWith('profile_sessions')) return reply([{ profile_id: 'own-profile', expires_at: '2099-01-01' }])
    if (path.startsWith('profiles')) return reply([{ id: 'own-profile', active: true, approval_status: 'approved' }])
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true } }])
    if (path.startsWith('push_subscriptions')) return reply([])
    throw new Error(`Unexpected path: ${path}`)
  }
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  const code = swimmer ? 'shared-swimmer' : shared ? 'shared-coach' : createCoachToken({ id: 'coach-id', role })
  await pushHandler({ method: body ? 'POST' : 'GET', headers: { 'x-simkoll-code': code, ...(cookie ? { cookie: 'simkoll_session=fixture-token' } : {}) }, body }, response)
  return { ...response, writes, paths }
}

test('only current database superadmin can change global settings, not shared coach codes', async () => {
  const body = { action: 'push-settings', settings: { enabled: true } }
  for (const role of ['coach', 'head_coach']) {
    const result = await request(body, { role }); assert.equal(result.code, 403); assert.equal(result.writes.length, 0)
  }
  assert.equal((await request(body, { role: 'superadmin', actualRole: 'coach' })).code, 403)
  assert.equal((await request(body, { shared: true })).code, 403)
  const result = await request(body)
  assert.equal(result.code, 200); assert.equal(result.writes.length, 1)
})

test('swimmer subscription ownership comes from session, not submitted profile identifiers', async () => {
  const body = { action: 'push-subscribe', subscription, profileId: 'victim', coach_id: 'victim', preferences: { privateMessages: false } }
  assert.equal((await request(body, { swimmer: true, cookie: false })).code, 403)
  const result = await request(body, { swimmer: true })
  assert.equal(result.code, 200)
  const stored = JSON.parse(result.writes[0].options.body)
  assert.equal(stored.profile_id, 'own-profile'); assert.equal(stored.coach_id, null)
  assert.equal(stored.private_messages, false)
  assert.equal(stored.development_talks, true); assert.equal(stored.competition_entries, true)
  for (const action of ['push-status', 'push-unsubscribe']) {
    const scoped = await request({ action, endpoint: subscription.endpoint }, { swimmer: true })
    assert.equal(scoped.code, 200)
    assert(scoped.paths.some((path) => path.includes('endpoint_hash=eq.') && path.includes('&profile_id=eq.own-profile')))
  }
})

test('GET exposes the public VAPID key only and limits device counts to superadmin', async () => {
  const admin = await request()
  assert.equal(admin.data.publicKey, keys.publicKey); assert.equal(admin.data.deviceCount, 3)
  assert(!JSON.stringify(admin.data).includes(keys.privateKey))
  assert.equal((await request(null, { role: 'coach' })).data.deviceCount, undefined)
})

test('service worker displays push and opens or focuses only same-origin Simkoll', async () => {
  const handlers = {}, notifications = [], opened = [], messages = []
  let windows = []
  const self = { addEventListener(name, callback) { handlers[name] = callback }, location: { origin: 'https://simkoll.example' }, registration: { showNotification: async (...args) => notifications.push(args) }, clients: { matchAll: async () => windows, openWindow: async (url) => opened.push(url) } }
  vm.runInNewContext(await readFile(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, URL, URLSearchParams })
  let work
  handlers.push({ data: { json: () => ({ title: 'New', ownerKey: 'swimmer:a', screen: 'talks', talkId: 'talk-a' }) }, waitUntil: (promise) => { work = promise } })
  await work
  assert.equal(notifications[0][1].data.ownerKey, 'swimmer:a'); assert.equal(notifications[0][1].data.talkId, 'talk-a')
  assert.equal(notifications[0][1].vibrate, undefined)
  for (const [important, ownerKey, screen, expected] of [
    [true, 'swimmer:a', 'coach-info', [180,110,180]],
    [false, 'swimmer:a', 'coach-info', []],
    [true, 'coach:a', 'coach-info', []],
    [true, 'swimmer:a', 'private', []],
  ]) {
    handlers.push({data:{json:()=>({important, ownerKey, screen})}, waitUntil:promise=>{work=promise}})
    await work
    assert.deepEqual(Array.from(notifications.pop()[1].vibrate || []), expected)
  }
  const event = { notification: { close() {}, data: { screen: 'talks', ownerKey: 'swimmer:a', talkId: 'talk-a' } }, waitUntil: (promise) => { work = promise } }
  windows = [{ url: 'https://unrelated.example/', postMessage: () => assert.fail('Wrong origin') }]
  handlers.notificationclick(event); await work
  assert.equal(opened[0], 'https://simkoll.example/?push=talks&pushOwner=swimmer%3Aa&pushTalkId=talk-a')
  windows = [{ url: 'https://simkoll.example/', postMessage: (message) => messages.push(message), focus: async () => {} }]
  handlers.notificationclick(event); await work
  assert.equal(messages[0].screen, 'talks'); assert.equal(messages[0].talkId, 'talk-a'); assert.equal(opened.length, 1)
  handlers.push({ data: { json: () => ({ ownerKey: 'swimmer:a', screen: 'group-chat', groupId: 'group-a' }) }, waitUntil: (promise) => { work = promise } })
  await work
  event.notification.data = notifications[1][1].data
  handlers.notificationclick(event); await work
  assert.equal(messages[1].screen, 'group-chat'); assert.equal(messages[1].groupId, 'group-a')
  windows = []
  handlers.notificationclick(event); await work
  assert.equal(opened[1], 'https://simkoll.example/?push=group-chat&pushOwner=swimmer%3Aa&pushGroupId=group-a')
  const quizId = '11111111-1111-4111-8111-111111111111'
  handlers.push({ data: { json: () => ({ ownerKey: 'swimmer:a', screen: quizPushScreen(quizId) }) }, waitUntil: (promise) => { work = promise } })
  await work
  event.notification.data = notifications[2][1].data
  handlers.notificationclick(event); await work
  assert.equal(new URL(opened[2]).searchParams.get('pushOwner'), 'swimmer:a')
  assert.equal(quizTargetFromPushScreen(new URL(opened[2]).searchParams.get('push')).id, quizId)
  windows = [{ url: 'https://simkoll.example/', postMessage: (message) => messages.push(message), focus: async () => {} }]
  handlers.notificationclick(event); await work
  assert.equal(messages[2].ownerKey, 'swimmer:a')
  assert.equal(quizTargetFromPushScreen(messages[2].screen).id, quizId)
  assert.equal(handlers.fetch, undefined, 'Never cache signed-in responses')
})

test('targeted trainer info notifies only swimmers from the selected groups', async () => {
  globalThis.fetch = async url => {
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings')) return reply([{ setting_value: { enabled: true } }])
    if (path.startsWith('push_subscriptions')) {
      assert(path.includes('coach_messages=eq.true&profile_id=not.is.null'))
      return reply([row('a', 'one'), row('b', 'two'), row('c', 'three'), row('d', 'four'), row('e', null, 'coach')])
    }
    if (path.startsWith('profiles')) {
      assert(path.includes('active=eq.true&approval_status=eq.approved'))
      return reply([{ id: 'one', training_group: 'svart' }, { id: 'two', training_group: 'junior' }, { id: 'three', training_group: 'orange' }, { id: 'four', training_group: null }])
    }
    throw new Error('Unexpected request')
  }
  for (const [targetGroups, expected] of [[['svart'], ['swimmer:one']], [['svart','junior'], ['swimmer:one', 'swimmer:two']], [[], []]]) {
    const delivered = []
    await deliverMessagePush({ kind: 'coach-info', id: 'message', targetGroups, important:true, content:'privat text' }, async (_sub, payload, options) => {
      const notice = JSON.parse(payload)
      assert.equal(options.urgency,'high')
      assert.equal(notice.important,true)
      assert.match(notice.title,/Viktigt från tränarna/)
      assert.doesNotMatch(payload,/privat text|svart|junior/)
      delivered.push(notice.ownerKey)
    })
    assert.deepEqual(delivered.sort(), expected)
  }
})

test('relay changes only alert outgoing, incoming and moved swimmers with competition push enabled', async () => {
  const { relayChanges, relayPushTarget } = await import('../shared/relay-changes.js')
  const ids = Array.from({length:8},(_,i)=>'12345678-0000-4000-8000-11111111111'+i)
  const slot = (index,leg,no=12,team='1')=>({profileId:ids[index],no,team,leg})
  const previous = [slot(0,1),slot(1,2),slot(2,3),slot(3,4),slot(4,1,12,'2'),slot(0,1,14)]
  const next = [slot(5,1),slot(2,2),slot(1,3),slot(3,4),slot(6,1,14)]
  assert.equal(relayChanges(previous,previous.slice(0,4)).size,0)
  const changes = relayChanges(previous,next)
  assert.deepEqual([...changes.keys()].sort(),[0,1,2,5,6].map(i=>ids[i]))
  assert.deepEqual([...changes.get(ids[0])],[12,14])
  const sent = []
  let enabled=true
  globalThis.fetch = async url=>{
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings?setting_key=eq.web_push')) return reply([{setting_value:{enabled:true,competitionEntries:enabled}}])
    if (path.startsWith('app_settings?setting_key=in.')) return reply([{setting_key:'module_meets',setting_value:{scope:'groups',groupIds:['junior']}}])
    if (path.startsWith('profiles?')) {
      assert.match(path,/active=eq.true&approval_status=eq.approved&is_test_profile=eq.false/)
      return reply(ids.map((id,i)=>({id,training_group:i===6?'other':'junior'})))
    }
    if (path.startsWith('push_subscriptions?')) {
      assert.match(path,/competition_entries=eq.true&profile_id=in\./)
      assert.ok(!path.includes(ids[3]))
      return reply(ids.map((id,i)=>row('device-'+i,id)))
    }
    throw new Error('Unexpected request')
  }
  const send = async (_sub,payload)=>sent.push(JSON.parse(payload))
  const event={category:'relayChanges',id:ids[7],changes}
  await deliverCategoryPush(event,send)
  assert.deepEqual(sent.map(s=>s.ownerKey).sort(),[0,1,2,5].map(i=>'swimmer:'+ids[i]))
  assert.deepEqual(relayPushTarget(sent[0].screen),{meetId:ids[7],events:[12,14]})
  assert.deepEqual(relayPushTarget(sent.at(-1).screen),{meetId:ids[7],events:[12]})
  assert.equal(relayPushTarget('relay:invalid:12'),null)
  enabled=false
  await deliverCategoryPush(event,send)
  await deliverCategoryPush({...event,changes:new Map()},send)
  assert.equal(sent.length,4)
})

test('Swim Legends push targets only eligible non-voters on the still-published revision',async t=>{
  let published=true, push=true, allowed=true
  const target='12345678-1000-4000-8000-111111111111'
  let personalPush=false, notified=[]
  const sent=[]
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input),query=url.searchParams
    const table=url.pathname.split('/').at(-1)
    if(table==='app_settings'){
      const key=query.get('setting_key')
      if(key==='eq.web_push')return reply([{setting_value:{enabled:true,coachMessages:allowed}}])
      if(key.startsWith('like.swim_legends_invite_'))return reply(notified)
      if(key==='eq.swim_legends_invite_4-'+target)return reply([{setting_value:{push:personalPush}}])
      if(key.includes('swim_legends_invite_4-'))return reply([])
      if(key.startsWith('eq.swim_legends_invite_'))return reply([{setting_value:{push}}])
      return reply([{setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior','orange','inactive']}}])
    }
    if(table==='swim_legends_preview')return reply([{published,revision:4,group_ids:['junior','inactive','outside']}])
    if(table==='profiles'){
      assert.equal(query.get('approval_status'),'eq.approved')
      assert.equal(query.get('is_test_profile'),'eq.false')
      assert.equal(query.get('terms_accepted_at'),'not.is.null')
      assert.equal(query.get('active'),'eq.true')
      return reply([{id:target,training_group:'orange'},...['junior','junior','orange','inactive','outside'].map((training_group,i)=>({id:'s'+i,training_group}))])
    }
    if(table==='training_groups')return reply(['junior','orange','outside'].map(id=>({id})))
    if(table==='swim_legends_votes')return reply([{profile_id:'s1'}])
    if(table==='push_subscriptions'){
      assert.equal(query.get('coach_messages'),'eq.true')
      return reply([row('personal',target),...Array.from({length:6},(_,i)=>row('device'+i,'s'+i))])
    }
    throw new Error(table)
  })
  const deliver=id=>deliverCategoryPush({category:'legends',id,targetGroups:['orange'],body:'private text'},
    async (_,data)=>sent.push(JSON.parse(data)))
  await deliver(4)
  assert.deepEqual(sent.map(r=>r.ownerKey),['swimmer:s0'])
  assert.equal(sent[0].screen,'legends/4')
  assert.ok(!sent[0].body.includes('private text'))
  await deliver(3)
  published=false;await deliver(4)
  published=true;push=false;await deliver(4)
  push=true;allowed=false;await deliver(4)
  assert.equal(sent.length,1)
  const direct=profileId=>deliverCategoryPush({category:'legends',id:4,profileId},async (_,data)=>sent.push(JSON.parse(data)))
  allowed=true
  await direct(target)
  personalPush=true
  await direct('other')
  await direct('12345678-1000-4000-8000-222222222222')
  allowed=false;await direct(target)
  allowed=true;published=false;await direct(target)
  assert.equal(sent.length,1)
  published=true;push=false
  await direct(target)
  assert.deepEqual(sent.slice(1).map(p=>p.ownerKey),['swimmer:'+target])
  assert.equal(sent[1].screen,'legends/4')
  push=true
  notified=[{setting_key:'swim_legends_invite_4-s0',setting_value:{push:true}}]
  await deliver(4)
  assert.equal(sent.length,2)
})

test('duel and result pushes follow the game keys, both opt-ins and current group, with neutral text',async t=>{
  const id=crypto.randomUUID(),sender=crypto.randomUUID(),recipient=crypto.randomUUID()
  const {initial,presets}=await import('../shared/legends-player.js')
  const players=[sender,recipient].map((club_key,i)=>({club_key,profile_id:crypto.randomUUID(),duel_push:true,
    club_group:'junior',club_duels:true,profiles:{training_group:'Junior'},model:{...initial,...presets[i]}}))
  const messages=[]
  let enabled=true
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input),q=url.searchParams
    if(url.pathname.endsWith('/app_settings')){
      return reply(q.has('setting_key')&&q.get('setting_key')==='eq.web_push'?[{setting_value:{enabled:true,privateMessages:enabled}}]:[
        {setting_key:'module_swim_legends',setting_value:{scope:'all'}},
        {setting_key:'swim_legends_beta',setting_value:{groupId:'junior'}},
      ])
    }
    if(url.pathname.endsWith('/training_groups'))return reply([{id:'junior'}])
    if(url.pathname.endsWith('/swim_legends_challenges')){
      assert.equal(q.get('seen'),'eq.false')
      assert.equal(q.get('id'),'eq.'+id)
      return reply([{sender,recipient,club_group:'junior'}])
    }
    if(url.pathname.endsWith('/swim_legends_players'))return reply(players)
    assert.equal(q.get('private_messages'),'eq.true')
    return reply(players.map((p,i)=>row('device-'+i,p.profile_id)))
  })
  const push=category=>deliverCategoryPush({category,id,profileId:'wrong',name:'Lia',time:3592},
    async(_,payload)=>messages.push(JSON.parse(payload)))
  await push('legendsChallenge')
  await push('legendsResult')
  assert.deepEqual(messages.map(m=>m.ownerKey),[1,0].map(i=>'swimmer:'+players[i].profile_id))
  for(const payload of messages){
    assert.equal(payload.screen,'legends/duels/'+id)
    assert.doesNotMatch(payload.body,/Lia|3592|wrong/)
  }
  players[1].duel_push=false
  await push('legendsChallenge')
  players[1].club_duels=false
  await push('legendsResult')
  players[1].club_duels=true
  players[1].profiles.training_group='Senior'
  await push('legendsResult')
  players[1].profiles.training_group='Junior'
  enabled=false
  await push('legendsResult')
  assert.equal(messages.length,2)
})
