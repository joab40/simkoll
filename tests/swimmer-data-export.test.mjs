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
  assert.ok(queries[3].startsWith(`swimmer_competition_licenses?profile_id=eq.${profileId}&select=profile_id,license_code,verified_at,updated_at&`))
  assert.ok(queries[4].startsWith(`swimmer_license_proposals?profile_id=eq.${profileId}&select=profile_id,license_code,updated_at&`))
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

test('exports published workout series through a saved plan without substituting planned measurements', async () => {
  const planId = 'adae75a2-f3cc-4cd7-9758-928f570ca4dd'
  const workoutId = 'ad960bf8-0ee1-4df5-b0dd-da3515c92744'
  const missingId = '83838383-0ee1-4df5-b0dd-da3515c92744'
  const series = '6×50 m fart från pall · start 2:00'
  const page = await readSwimmerExportPage(profileId, 'training', [0, 0], async path => {
    if (path.startsWith('profiles?')) return result([swimmer])
    if (path.startsWith('personal_training_sessions?')) return result([
      { id: 1, workout_reference: `plan:${planId}`, personal_details: { distanceMeters: 1400 } },
      { id: 2, workout_reference: `workout:${missingId}` },
    ])
    if (path.startsWith('training_plans?')) {
      assert.ok(path.startsWith(`training_plans?id=in.(${planId})&`))
      return result([{ id: planId, source_workout_id: workoutId, notes: 'Toppning', distance_meters: 1500 }])
    }
    if (path.startsWith('daily_workouts?') && path.includes(workoutId)) {
      assert.ok(path.startsWith(`daily_workouts?id=in.(${workoutId})&`))
      assert.match(path, /,content,note&/)
      return result([{ id: workoutId, content: series, note: 'Start från pall' }])
    }
    return result([])
  })
  const [linked, missing] = page.tables.personal_training_sessions
  assert.equal(linked.personal_details.distanceMeters, 1400)
  assert.equal(linked.linked_workout.distance_meters, 1500)
  assert.equal(linked.linked_workout.published_workout.content, series)
  assert.equal(missing.linked_workout, null)
})

test('links a swimmer’s taper goal to its competition without exporting the full roster', async () => {
  const meetId = '31be16a7-6faf-435f-9b41-79f8cf53fd70'
  const page = await readSwimmerExportPage(profileId, 'form', [0, 0], async path => {
    if (path.startsWith('profiles?')) return result([swimmer])
    if (path.startsWith('coach_taper_goals?')) {
      assert.ok(path.startsWith(`coach_taper_goals?profile_id=eq.${profileId}&`))
      return result([{ competition_id: meetId }])
    }
    if (path.startsWith('competition_calendar?')) {
      assert.ok(path.startsWith(`competition_calendar?id=in.(${meetId})&`))
      assert.ok(path.includes(`participant_override:participant_overrides->${profileId}&`))
      return result([{ id: meetId, title: 'USM Region', participant_override: true }])
    }
    return result([])
  })
  assert.equal(page.tables.coach_taper_goals[0].linked_competition.title, 'USM Region')
})

test('a date range selects by activity date and keeps its linked workout context', async () => {
  const response = inspectResponse()
  const queries = []
  const workoutId = 'adae75a2-f3cc-4cd7-9758-928f570ca4dd'
  await handleSwimmerExport({ ...request('training'), query: { profileId, section: 'training', from: '2026-03-29', to: '2026-03-29' } }, response, {
    actor: () => ({ sub: 'admin', role: 'superadmin' }),
    read: async path => {
      queries.push(decodeURIComponent(path))
      if (path.startsWith('profiles?')) return result([swimmer])
      if (path.startsWith('responses?')) return result([{ workout_reference: `workout:${workoutId}` }])
      if (path.startsWith('daily_workouts?')) return result([{ id: workoutId, content: '4×50 m' }])
      return result([])
    },
  })
  assert.equal(response.statusCode, 200)
  assert.equal(response.data.tables.responses[0].linked_workout.content, '4×50 m')
  assert.ok(queries.some(path => path.includes('activity_date.gte.2026-03-29,activity_date.lte.2026-03-29')))
  assert.ok(queries.some(path => path.includes('activity_date.is.null,created_at.gte.2026-03-29T00:00:00+01:00,created_at.lt.2026-03-30T00:00:00+02:00')))
  assert.ok(queries.some(path => path.startsWith(`personal_training_sessions?profile_id=eq.${profileId}&and=(session_date.gte.2026-03-29,session_date.lte.2026-03-29)&`)))
})

test('period export includes overlapping calendar weeks and scopes entries by meet date', async () => {
  const queries = []
  await readSwimmerExportPage(profileId, 'competitions', [0, 0], async path => {
    queries.push(path)
    return result(path.startsWith('profiles?') ? [swimmer] : [])
  }, { from: '2026-11-25', to: '2026-11-29' })
  assert.ok(queries.some(path => path.includes('&and=(week_start.gte.2026-11-19,week_start.lte.2026-11-29)')))
  assert.ok(queries.some(path => path.startsWith(`competition_entries?profile_id=eq.${profileId}&competition_calendar.and=`) && path.includes('competition_calendar!inner(')))
})

test('an invalid or reversed date range is rejected before database access', async () => {
  for (const [from, to] of [['2026-02-29', ''], ['2026-12-01', '2026-11-30'], [[], '']]) {
    const response = inspectResponse()
    const base = request('training')
    await handleSwimmerExport({ ...base, query: { ...base.query, from, to } }, response, {
      actor: () => ({ sub: 'admin', role: 'superadmin' }),
      read: () => assert.fail('database should not be read'),
    })
    assert.equal(response.statusCode, 400)
  }
})
