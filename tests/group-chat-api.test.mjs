import assert from 'node:assert/strict'
import test from 'node:test'
import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'

process.env.SUPABASE_URL = 'https://group-chat-fixture.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
process.env.SIMKOLL_COACH_CODE = 'shared-coach'
const { default: handler } = await import('../api/community.js')
const { createCoachToken } = await import('../server/coach-auth.js')
const profile = '11111111-1111-4111-8111-111111111111'
const coach = '22222222-2222-4222-8222-222222222222'
const group = '33333333-3333-4333-8333-333333333333'
const messageId = '44444444-4444-4444-8444-444444444444'
const token = createCoachToken({ id: coach, role: 'coach', display_name: 'Tränare' })

async function call({ code = 'swimmer-fixture', query = {}, body, cookie = 'simkoll_session=fixture' }) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  await coachSessionFixture(handler)({ method: body ? 'POST' : 'GET', query, body, headers: { 'x-simkoll-code': code, cookie } }, response)
  return response
}

test('group chat requires a personal account and takes the sender identity from the session', async () => {
  globalThis.fetch = async (input, options) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/profile_sessions')) return Response.json([{ profile_id: profile }])
    if (url.pathname.endsWith('/profiles')) return Response.json([{ id: profile, display_name: 'Simmare' }])
    assert.equal(url.pathname, '/rest/v1/rpc/group_chat_send')
    assert.deepEqual(JSON.parse(options.body), { p_group: group, p_role: 'swimmer', p_actor: profile, p_id: messageId, p_content: 'Jag kommer' })
    return Response.json({ written: false, message: { id: messageId, seq: 1, content: 'Jag kommer' } })
  }
  assert.equal((await call({ code: 'shared-coach', query: { groupChat: 'list' } })).code, 403)
  assert.equal((await call({ query: { groupChat: 'list' }, cookie: '' })).code, 403)
  assert.equal((await call({ query: { groupChat: 'roster' } })).code, 403)
  assert.equal((await call({ body: { action: 'group-chat-delete', groupId: group, revision: 1 } })).code, 403)
  const sent = await call({ body: { action: 'group-chat-send', groupId: group, messageId, content: ' Jag kommer ', profileId: coach, senderRole: 'coach' } })
  assert.equal(sent.code, 200)
  assert.equal(sent.data.message.senderName, 'Simmare')
  assert.equal(sent.data.message.senderId, profile)
})

test('coach group management forwards the revision and reports membership conflicts', async () => {
  globalThis.fetch = async (input, options) => {
    const url = new URL(input)
    assert.equal(url.pathname, '/rest/v1/rpc/group_chat_manage')
    assert.deepEqual(JSON.parse(options.body), {
      p_group: group, p_coach: coach, p_action: 'update', p_revision: 3, p_name: 'SM', p_swimmers: [profile], p_coaches: [],
    })
    return Response.json({ code: 'PT409', message: 'Gruppen har uppdaterats.' }, { status: 409 })
  }
  const result = await call({ code: token, body: { action: 'group-chat-save', groupId: group, name: ' SM ', revision: 3, swimmerIds: [profile, profile], coachIds: [] } })
  assert.equal(result.code, 409)
  assert.equal(result.data.error, 'Gruppen har uppdaterats.')
})

test('coach top-menu shortcuts use the existing group list and include only link metadata', async () => {
  const paths = []
  globalThis.fetch = async (input, options) => {
    const path = new URL(input).pathname.split('/').at(-1)
    paths.push(path)
    if (path === 'app_settings') return Response.json([])
    if (path === 'private_messages') return Response.json([{ id: messageId }])
    assert.equal(path, 'group_chat_list')
    assert.deepEqual(JSON.parse(options.body), { p_role: 'coach', p_actor: coach })
    return Response.json([{ id: group, name: 'Läger', unread: 2, memberCount: 6, revision: 1, lastSequence: 11 }])
  }
  const result = await call({ code: token, query: { messageCount: 'true' } })
  assert.equal(result.code, 200)
  assert.deepEqual(result.data, { count: 3, inboxCount: 1, groups: [{ id: group, name: 'Läger', unread: 2 }] })
  assert.equal(paths.filter(path => path === 'group_chat_list').length, 1)
})
