import assert from 'node:assert/strict'
import test from 'node:test'
import { handleSwimmerExport, readSwimmerExportPage } from '../server/swimmer-data-export.js'

const profileId = 'c098ba39-87e0-4b54-a90d-089227877e81'
const swimmer = { id: profileId, training_group: 'junior' }
const result = rows => ({ ok: true, json: async () => rows })

function request(section, profile = profileId) {
  return { method: 'GET', query: { profileId: profile, section } }
}

function inspectResponse() {
  return {
    setHeader(name, value) { this[name] = value },
    status(code) { this.statusCode = code; return this },
    json(data) { this.data = data },
  }
}

test('swimmer export rejects a regular coach and invalid profile before reading', async () => {
  const response = inspectResponse()
  const read = () => assert.fail('database should not be read')
  await handleSwimmerExport(request('training'), response, { read, actor: () => ({ sub: 'coach', role: 'coach' }) })
  assert.equal(response.statusCode, 403)
  await handleSwimmerExport(request('training', 'bad&other=profile'), response, { read, actor: () => ({ sub: 'admin', role: 'superadmin' }) })
  assert.equal(response.statusCode, 400)
})

test('profile export selects safe fields, requests only own settings and logs the download request', async () => {
  const response = inspectResponse()
  const queries = [], events = []
  await handleSwimmerExport(request('profile'), response, {
    actor: () => ({ sub: 'admin', role: 'superadmin' }),
    read: async path => {
      queries.push(path)
      return result(path.startsWith('profiles?') ? [swimmer] : [])
    },
    audit: async (_request, event) => events.push(event),
  })
  assert.equal(response.statusCode, 200)
  assert.equal(response['Cache-Control'], 'no-store')
  assert.equal(response.data.tables.profiles[0].id, profileId)
  assert.match(queries[1], new RegExp(`id=eq[.]${profileId}&select=id,display_name`))
  assert.doesNotMatch(queries[1], /pin_|select=\*/)
  assert.match(queries[2], new RegExp(`setting_key=eq[.]game_beta%3A${profileId}&`))
  assert.equal(events[0].profileId, profileId)
})

test('large sections continue at the exact unread row and keep relation filters scoped', async () => {
  const messages = Array.from({ length: 101 }, (_, index) => ({ id: index, content: 'å'.repeat(16000) }))
  const queries = []
  const read = async path => {
    queries.push(path)
    if (path.startsWith('profiles?')) return result([swimmer])
    if (!path.startsWith('private_messages?')) return result([])
    const offset = Number(new URLSearchParams(path.split('?')[1]).get('offset'))
    return result(messages.slice(offset, offset + 100))
  }
  const first = await readSwimmerExportPage(profileId, 'messages', [0, 0], read)
  assert.equal(first.next, `0.${first.tables.private_messages.length}`)
  const second = await readSwimmerExportPage(profileId, 'messages', first.next.split('.').map(Number), read)
  assert.equal(second.next, null)
  assert.deepEqual([...first.tables.private_messages, ...second.tables.private_messages], messages)
  assert.ok(queries.some(path => path.startsWith(`private_messages?or=(sender_profile_id.eq.${profileId},recipient_profile_id.eq.${profileId})&`)))
  assert.ok(queries.some(path => path.startsWith(`app_feedback_messages?app_feedback.profile_id=eq.${profileId}&select=*,app_feedback!inner()`)))
})

test('a failed source yields a retriable error instead of a partial export', async () => {
  const response = inspectResponse()
  await handleSwimmerExport(request('training'), response, {
    actor: () => ({ sub: 'admin', role: 'superadmin' }),
    read: async path => path.startsWith('profiles?') ? result([swimmer]) : { ok: false },
  })
  assert.equal(response.statusCode, 503)
  assert.match(response.data.error, /responses/)
  assert.equal(response.data.tables, undefined)
})

test('planned meters and duration are attached only via references stored for the selected swimmer', async () => {
  const workoutId = 'adae75a2-f3cc-4cd7-9758-928f570ca4dd'
  const queries = []
  const page = await readSwimmerExportPage(profileId, 'training', [0, 0], async path => {
    queries.push(path)
    if (path.startsWith('profiles?')) return result([swimmer])
    if (path.startsWith('responses?')) return result([
      { id: 1, workout_reference: `workout:${workoutId}` },
      { id: 2, workout_reference: null },
    ])
    if (path.startsWith('daily_workouts?')) return result([{ id: workoutId, distance_meters: 3000, duration_minutes: 90 }])
    return result([])
  })
  assert.equal(page.tables.responses[0].linked_workout.distance_meters, 3000)
  assert.equal(page.tables.responses[1].linked_workout, undefined)
  assert.ok(queries.some(path => path.startsWith(`responses?profile_id=eq.${profileId}&`)))
  assert.ok(queries.some(path => path.startsWith(`daily_workouts?id=in.(${workoutId})&`)))
  assert.ok(!queries.some(path => path.startsWith('training_plans?')))
})
