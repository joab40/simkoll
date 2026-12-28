import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { coachSessionFixture } from './helpers/coach-session-fixture.mjs'
import { checkinClubChoices, validWorkoutOption, scheduleCheckinTarget, resolveScheduleCheckin } from '../shared/swim-workout-options.js'
import { checkinTraining, validCheckinActivity } from '../shared/checkin-activity.js'
import { buildDiaryEntries, attendanceSession, summarizeDiary } from '../shared/training-diary.js'
import { buildCoachWeek } from '../shared/coach-week.js'
import { attendanceFromCheckins } from '../src/attendance.js'
import { checkinFollowUp, clubCheckinStatuses } from '../src/checkin-status.js'

process.env.SUPABASE_URL = 'https://club-checkin.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'club-checkin'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: checkins, fromDatabase } = await import('../api/responses.js')
const { default: workouts } = await import('../api/workouts.js')
const { default: profiles } = await import('../api/profiles.js')
const { calendarCheckinOptions } = await import('../server/workout-choice.js')
const coach = createCoachToken({ id: randomUUID(), role: 'coach', email: 'coach@example.invalid' })
const date = '2026-12-28', id = randomUUID(), group = 'junior'
const plan = (activity_type, time, duration_minutes, title, target_groups = [group, 'ungdom_svart']) => ({
  id: randomUUID(), plan_date: date, activity_type, title, time_of_day: time < '12:00' ? 'morning' : 'afternoon',
  duration_minutes, target_groups, calendar_link: { mode: 'linked', time, location: 'Himlabadet' },
})
const gym = plan('strength', '09:00', 90, 'Styrketräning')
const pool = { ...plan('swim', '17:00', 120, 'F2 Frisim'), distance_meters: 3500 }
const other = plan('strength', '08:00', 45, 'Annan grupp', ['ungdom_orange'])
const before = { activityDate: date, type: 'before', identified: true, registerTraining: false, feeling: 4 }
const strength = { ...before, activityType: 'strength', trainingSlot: 'strength', workoutReference: 'plan:' + gym.id }
const swim = { ...before, activityType: 'swim', trainingSlot: 'afternoon_swim', workoutReference: 'plan:' + pool.id }
const after = (form, comment) => ({ ...form, type: 'after', registerTraining: true, comment, plannedCompletion: 'full', rpe: 6 })
const call = async (handler, body, query = {}, code = 'club-checkin') => {
  const res = { setHeader() {}, status(status) { this.code = status; return this }, json(data) { this.data = data; return this } }
  await coachSessionFixture(handler)({ method: body ? 'POST' : 'GET', body, query, headers: { 'x-simkoll-code': code, cookie: 'simkoll_session=fixture' } }, res)
  return res
}
function fixture(t, plans = [pool, other, gym]) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(date + 'T08:00:00Z') })
  const responses = [], sessions = [], marks = []
  const json = data => new Response(JSON.stringify(data))
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const url = new URL(input), table = url.pathname.split('/').at(-1)
    assert.equal(url.hostname, 'club-checkin.invalid')
    const row = init.body && JSON.parse(init.body)
    if (table === 'profile_sessions') return json([{ profile_id: id }])
    if (table === 'profiles') return json([{ id, training_group: group }])
    if (table === 'training_plans') {
      assert.equal(url.searchParams.get('plan_date'), 'eq.' + date)
      assert.equal(url.searchParams.get('activity_type'), 'in.(swim,strength)')
      return json(plans)
    }
    if (table === 'responses') {
      const entry = { ...row, id: randomUUID(), created_at: new Date().toISOString() }
      responses.push(entry)
      return json([entry])
    }
    if (table === 'session_attendance') {
      if (row) marks.push(row)
      else assert.equal(url.searchParams.get('session_slot'), 'eq.strength')
      return json(marks)
    }
    if (table === 'personal_training_sessions') {
      if (!row) return json(sessions.filter(s => url.searchParams.get('session_slot') === 'eq.' + s.session_slot))
      if (sessions.some(s => s.session_slot === row.session_slot)) return new Response('', { status: 409 })
      sessions.push(row)
      return json([row])
    }
    if (['daily_workouts','app_settings','point_events','artifact_catalog','profile_daily_activity','workout_unlocks'].includes(table)) return json([])
    throw Error('Unexpected request ' + table)
  })
  return { responses, sessions, marks }
}

test('09:00 gym and 17:00 swim have separate intentions, feedback, attendance, time and metres', async t => {
  const { sessions, responses } = fixture(t)
  const result = await call(workouts, null, { checkinChoices: 'true', date })
  assert.equal(result.code, 200)
  const choices = checkinClubChoices(result.data.options)
  assert.deepEqual(choices.map(c => [c.time, c.slot, c.options.length]), [['09:00','strength',1],['17:00','afternoon_swim',1]])
  assert.match(choices[0].description, /Himlabadet · 90 min/)
  assert.match(choices[1].description, /F2 Frisim/)
  const reports = []
  for (const form of [strength, swim, after(strength, 'Gym'), after(swim, 'Bassäng')]) {
    const res = await call(checkins, { ...form, scheduledSession: { durationMinutes: 1 } })
    assert.equal(res.code, 201, JSON.stringify(res.data))
    reports.push(res.data.response)
    t.mock.timers.tick(1000)
    if (form.type === 'before') assert.equal(sessions.length, 0)
    const hasGym = reports.length >= 3, hasPool = reports.length === 4
    assert.equal(Boolean(attendanceFromCheckins([], reports, 'strength')[id]), hasGym)
    assert.equal(Boolean(attendanceFromCheckins([], reports, 'afternoon_swim')[id]), hasPool)
    assert.equal(Boolean(attendanceFromCheckins([], reports, 'morning_swim')[id]), false)
    assert.equal(checkinFollowUp(reports, date).followUp, !hasPool)
  }
  assert.equal(clubCheckinStatuses(reports, date).get('strength').comment, 'Gym')
  assert.equal(clubCheckinStatuses(reports, date).get('afternoon_swim').comment, 'Bassäng')
  assert.deepEqual(sessions.map(s => [s.activity_type, s.session_slot]), [['strength','strength'],['swim','afternoon_swim']])
  const entries = buildDiaryEntries({ sessions, responses, plans: [gym,pool], today: date, trainingGroup: group })
  assert.equal(entries.length, 2)
  const [a,b] = ['strength','swim'].map(type => entries.find(e => e.type === type))
  assert.deepEqual([a.title, a.time, a.estimatedMinutes, a.estimatedMeters, a.comments[0].text], ['Styrketräning','09:00',90,null,'Gym'])
  assert.deepEqual([b.title, b.estimatedMinutes, b.estimatedMeters, b.comments[0].text], ['F2 Frisim',120,3500,'Bassäng'])
  assert.equal(summarizeDiary(entries, [], date, date).sessions, 2)
  const week = buildCoachWeek([{ id, displayName: 'Test' }], { responses: reports.map(r => ({ ...r, date, slot: r.trainingSlot })) }, date)
  assert.deepEqual(week.cells.filter(c => c.completed).map(c => c.slot), ['strength', 'afternoon_swim'])
  const repeat = await call(checkins, { ...after(strength, 'Anpassat'), activityMinutes: 65 })
  assert.equal(repeat.data.checkin.added, false)
  assert.equal(sessions.length, 2)
  const adjusted = buildDiaryEntries({ sessions, responses, today: date }).find(e => e.type === 'strength')
  assert.deepEqual([adjusted.reportedMinutes, adjusted.estimatedMinutes], [65, null])
})

test('club strength requires a valid reference, group and activity. Own strength and competitions never grant club attendance', async t => {
  const { sessions, responses } = fixture(t)
  for (const patch of [{ workoutReference: null }, { workoutReference: swim.workoutReference }, { workoutReference: 'plan:' + other.id }, { trainingSlot: 'morning_swim' }, { activityType: 'swim' }, { activityDistanceMeters: 100 }, { competition: true }]) {
    assert.equal((await call(checkins, { ...strength, ...patch })).code, 400, JSON.stringify(patch))
  }
  assert.equal((await call(checkins, { ...swim, workoutReference: strength.workoutReference })).code, 400)
  assert.equal(responses.length, 0)
  assert.equal(sessions.length, 0)
  for (const patch of [{trainingSlot: null}, {trainingSlot: 'extra_' + id}, {competition: true}, {registerTraining: false}, {profileId: null}]) {
    const entry = { ...after(strength), profileId: id, ...patch }
    assert.ok(!attendanceFromCheckins([], [entry], 'strength')[id])
  }
  assert.equal((await call(checkins, strength)).code, 201)
  const feedback = { ...after(strength), registerTraining: false }
  assert.equal((await call(checkins, feedback)).code, 201)
  assert.equal(checkinTraining(feedback), null)
  assert.equal(sessions.length, 0)
  const entries = buildDiaryEntries({ responses, sessions, today: date })
  assert.equal(entries[0].state, 'feedback')
  assert.equal(summarizeDiary(entries, responses, date, date).sessions, 0)
  const anon = await call(checkins, { ...after(strength), identified: false })
  assert.equal(anon.data.response.profileId, null)
  assert.equal(fromDatabase(responses.at(-1), false).scheduledSession, undefined)
  assert.equal(sessions[0].activity_type, 'strength')
})

test('direct check-in from the weekly schedule rechecks the exact pass and keeps swim alternatives separate', async t => {
  const alternative = plan('swim', '17:00', 120, 'F2 Spec')
  fixture(t, [gym, pool, alternative])
  const { options } = (await call(workouts, null, { checkinChoices: 'true', date })).data
  for (const option of options) {
    const target = scheduleCheckinTarget({ id: option.id, date, time: option.time, activityType: option.activityType })
    assert.equal(resolveScheduleCheckin(options, target), option)
    assert.equal(resolveScheduleCheckin(options.filter(item => item !== option), target), null)
    assert.equal(resolveScheduleCheckin(options, { ...target, date: '2026-12-29' }), null)
    assert.equal(resolveScheduleCheckin(options, { ...target, slot: 'morning_swim' }), null)
  }
  assert.equal(scheduleCheckinTarget({ activityType: 'competition', date, time:'09:00' }), null)
  assert.equal(scheduleCheckinTarget({ activityType: 'sportadmin', date, time:'09:00', title:'Inställd träning' }), null)
})

test('real calendar reader supplies unplanned strength from SportAdmin and rejects hidden or removed training', async t => {
  const { responses, sessions } = fixture(t, [pool])
  const db = globalThis.fetch
  let hidden = false, removed = false
  const calendar = { id: 'one', url: 'https://club-checkin.invalid/feed.ics', groups: ['Junior'] }
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const table = new URL(input).pathname.split('/').at(-1)
    if (table === 'app_settings') return Response.json([{ setting_value: { sportAdminCalendars: [calendar] } }])
    if (table === 'sportadmin_hidden_activities') return Response.json(hidden ? [{ calendar_key: JSON.stringify(['one','private-uid',date]) }] : [])
    if (input === calendar.url) return new Response([
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:private-uid', 'SUMMARY:Träning styrka', 'DESCRIPTION:Privat',
      'LOCATION:Himlabadet', removed ? 'DTSTART:20261229T080000Z' : 'DTSTART:20261228T080000Z',
      'DTEND:20261228T093000Z', 'END:VEVENT', 'BEGIN:VEVENT', 'SUMMARY:Träning ungdom orange',
      'DTSTART:20261228T060000Z', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n'))
    return db(input, init)
  })
  const { options, incomplete } = (await call(workouts, null, { checkinChoices: 'true', date })).data
  assert.equal(incomplete, false)
  assert.equal(options.length, 2)
  assert.doesNotMatch(JSON.stringify(options), /private-uid|Privat|feed\.ics/)
  const target = scheduleCheckinTarget({ date, time: '09:00', activityType: 'sportadmin', title: 'Träning styrka' })
  const option = resolveScheduleCheckin(options, target)
  assert.equal(option.durationMinutes, 90)
  const form = { ...strength, workoutReference: option.workoutReference }
  assert.equal((await call(checkins, form)).code, 201)
  assert.equal((await call(checkins, after(form, 'Klar'))).code, 201)
  assert.equal(sessions[0].session_slot, 'strength')
  assert.equal(responses[1].scheduled_session.durationMinutes, 90)
  hidden = true
  assert.equal((await call(checkins, form)).code, 400)
  hidden = false
  removed = true
  assert.equal((await call(checkins, form)).code, 400)
  assert.equal(responses.length, 2)
})

test('manual club strength attendance uses the strength log and cannot override swimming', async t => {
  const { sessions } = fixture(t)
  const result = await call(profiles, { action: 'set-attendance', profileId: id, date, slot: 'strength', present: true }, {}, coach)
  assert.equal(result.code, 200, JSON.stringify(result.data))
  assert.equal(sessions[0].activity_type, 'strength')
  const rows = (await call(profiles, null, { attendance: 'true', date, slot: 'strength' }, coach)).data.attendance
  assert.equal(attendanceSession(rows[0]).activity_type, 'strength')
  assert.ok(attendanceFromCheckins(rows, [], 'strength')[id])
  assert.ok(!attendanceFromCheckins(rows, [], 'morning_swim')[id])
  const absence = { ...rows[0], present: false, marked_at: date + 'T15:00:00Z' }
  const feedback = [strength, swim].map(form => ({ ...after(form), profileId: id, createdAt: date + 'T12:00:00Z' }))
  assert.equal(attendanceFromCheckins([absence], feedback, 'strength')[id], false)
  assert.equal(attendanceFromCheckins([absence], feedback, 'afternoon_swim')[id], true)
})

test('calendar-only training fills missing choices without exposing notes, repeating linked plans or crossing groups', () => {
  const event = { date, time: '09:00', title: 'Träning styrka', durationMinutes: 90, targetGroups: [group], notes: 'Privat' }
  const events = [event, event, { ...event, title: 'Träning', time: '17:00' }, { ...event, title: 'Träning', targetGroups: ['other'] }, { ...event, date: '2026-12-29' }, { ...event, title: 'Inställd träning' }]
  const options = calendarCheckinOptions([], events, date, group)
  assert.deepEqual(options.map(o => o.activityType), ['strength','swim'])
  assert.equal(JSON.stringify(options).includes('Privat'), false)
  assert.equal(validCheckinActivity({ ...strength, workoutReference: options[0].workoutReference }), true)
  assert.equal(validWorkoutOption(options[0], { date, slot: 'morning_swim' }), false)
  assert.equal(validWorkoutOption(options[1], { date, slot: 'morning_swim' }), false)
  assert.deepEqual(calendarCheckinOptions(options, events, date, group), options)
})

test('SQL 210 keeps historical responses and separates strength from both swim slots', { skip: !process.env.SIMKOLL_PGLITE_MODULE }, async () => {
  const { PGlite } = await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db = new PGlite()
  try {
    await db.exec(`create table responses(session_slot text, personal_session_id uuid, activity_type text, day_type text, competition boolean, workout_reference text);
      create table session_attendance(profile_id uuid, attendance_date date, session_slot text, unique(profile_id,attendance_date,session_slot));
      insert into responses values (null,null,'strength','after',false,null),('morning_swim',null,'swim','after',false,null),
        ('extra_${id}','${id}','strength','after',false,null);`)
    const sql = await readFile(new URL('../supabase/migrations/210_scheduled_strength_checkin.sql', import.meta.url), 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    await db.exec(`insert into responses values('strength',null,'strength','before',false,'plan:${gym.id}','{}'),
      ('strength',null,'strength','after',false,'calendar:${'a'.repeat(64)}','{}');
      insert into session_attendance values ('${id}','${date}','strength'),('${id}','${date}','morning_swim'),('${id}','${date}','afternoon_swim');`)
    await assert.rejects(db.exec("insert into responses values('strength',null,'swim','after',false,null,null)"))
    await assert.rejects(db.exec(`insert into session_attendance values ('${id}','${date}','strength')`))
    assert.equal((await db.query('select * from responses')).rows.length, 5)
  } finally { await db.close() }
})
