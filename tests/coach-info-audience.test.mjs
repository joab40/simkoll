import assert from 'node:assert/strict'
import test from 'node:test'

process.env.SIMKOLL_COACH_CODE = 'coach-fixture'
process.env.SUPABASE_URL = 'https://test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.OPENAI_API_KEY = 'fixture'

const { resolveInfoAudience, infoAudienceQuery } = await import('../server/coach-info-audience.js')
const { loadInfoChannel } = await import('../server/community-channels.js')
const { loadCommunityPreview } = await import('../server/community-preview.js')
const { assistantCoachMessages } = await import('../server/assistant-messages.js')

const settings = { openChat: { enabled: true } }
const reply = rows => ({ ok: true, json: async () => rows })
const profileId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const messages = [null, ['svart'], ['svart', 'junior'], ['orange']].map((target_groups, index) => ({
  id: '11111111-1111-4111-8111-11111111111' + index, sender_role: 'coach', visibility: 'group',
  target_groups, content: String(index), created_at: '2026-12-01T10:00:0' + index + 'Z',
}))

test('only an explicit valid group selection can restrict an announcement, invalid selections never broadcast', async () => {
  const read = async path => {
    assert.match(path, /^training_groups\?active=eq.true/)
    return reply([{ id: 'svart' }, { id: 'junior' }])
  }
  for (const input of [null, undefined]) assert.equal(await resolveInfoAudience(input, read), null)
  for (const input of [[], 'svart', [''], ['svart', 'inactive'], [null], ['svart,orange'], ['svart)']]) {
    assert.equal(await resolveInfoAudience(input, read), false)
  }
  assert.deepEqual(await resolveInfoAudience(['svart', 'junior', 'svart'], read), ['svart', 'junior'])
  await assert.rejects(resolveInfoAudience(['svart'], async () => ({ ok: false })))
  assert.equal(infoAudienceQuery('svart,orange'), '&target_groups=is.null')
})

for (const [trainingGroup, expected] of [['svart', ['0','1','2']], ['junior', ['0','2']], [null, ['0']]]) {
  test('chat, preview and assistant agree on coach info for ' + trainingGroup, async () => {
    const queries = []
    const read = async path => {
      if (path.startsWith('app_settings')) return reply([{ setting_value: settings }])
      if (path.startsWith('open_chat_messages?')) {
        queries.push(path)
        return reply(messages)
      }
      return reply([])
    }
    const channel = await loadInfoChannel(settings, 'swimmer', { id: profileId, training_group: trainingGroup }, read)
    const preview = await loadCommunityPreview(settings, {}, { profileId, trainingGroup, read })
    const assistant = await assistantCoachMessages(read, trainingGroup)
    for (const rows of [channel.openChat.messages, preview.openChat.messages, assistant.messages]) {
      assert.deepEqual(rows.map(row => row.content).sort(), expected)
      assert.ok(rows.every(row => !('targetGroups' in row)))
    }
    assert.equal(queries.length, 3)
    for (const path of queries) {
      const filter = trainingGroup ? 'or(target_groups.is.null,target_groups.cs.{' + trainingGroup + '})' : '&target_groups=is.null'
      assert.ok(path.split('&limit=')[0].includes(filter))
    }
  })
}

test('coaches see all announcements including recipient labels', async () => {
  const channel = await loadInfoChannel(settings, 'coach', null, async path => reply(path.startsWith('open_chat_messages?') ? messages : []))
  assert.deepEqual(channel.openChat.messages.map(message => message.targetGroups ?? null), messages.map(message => message.target_groups))
})

test('coach POST stores one announcement with the validated groups and rejects an unknown group', async t => {
  const { default: handler } = await import('../api/community.js')
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    if (String(url).includes('/v1/moderations')) return reply({ results: [{ flagged: false }] })
    const path = String(url).split('/rest/v1/')[1]
    if (path.startsWith('app_settings?')) return reply([{ setting_value: settings }])
    if (path.startsWith('training_groups?')) return reply([{ id: 'svart' }, { id: 'junior' }])
    if (path === 'open_chat_messages' && options.method === 'POST') {
      const row = JSON.parse(options.body)
      writes.push(row)
      return reply([{ ...row, id: messages[0].id, created_at: messages[0].created_at }])
    }
    return reply([])
  })
  const send = async targetGroups => {
    const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
    await handler({ method: 'POST', headers: { 'x-simkoll-code': 'coach-fixture' }, query: {},
      body: { action: 'open-chat-message', content: 'Träning idag', targetGroups } }, response)
    return response
  }
  assert.equal((await send(['unknown'])).code, 400)
  const result = await send(['svart', 'junior', 'svart'])
  assert.equal(result.code, 201)
  assert.deepEqual(result.data.message.targetGroups, ['svart', 'junior'])
  assert.deepEqual(writes, [{ sender_role: 'coach', visibility: 'group', content: 'Träning idag', target_groups: ['svart', 'junior'] }])
})
