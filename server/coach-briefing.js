import { analyticsRows } from './analytics-rows.js'
import { supabaseRequest } from './supabase.js'
import { loadClubSettings } from './club-modules.js'
import { deduplicatePlannedActivities } from './planned-activities.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { coachWeekAddDays as shift } from '../shared/coach-week.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { painSummary, validPain } from '../shared/checkin-pain.js'
import { TIME_STROKES, formatTrainingTime } from '../shared/swim-times.js'

const shortDate = date => Number(date.slice(8)) + '/' + Number(date.slice(5, 7))
const mean = values => values.reduce((sum, n) => sum + n, 0) / values.length
const decimal = n => n.toFixed(1).replace('.', ',')
const signals = { speed_feeling: 'fartkänsla', body: 'kropp' }

// Equal weight per day, even for double sessions. Compare like-for-like swim days.
export function formSignals(rows, today) {
  const days = new Map()
  for (const row of rows) {
    if (row.day_type !== 'after' || row.competition || (row.activity_type && row.activity_type !== 'swim')
      || row.activity_date < shift(today, -13) || row.activity_date > today) continue
    if (!days.has(row.activity_date)) days.set(row.activity_date, [])
    days.get(row.activity_date).push(row)
  }
  const split = shift(today, -6)
  const changes = []
  for (const [field, label] of Object.entries(signals)) {
    const now = [], then = []
    for (const [date, entries] of days) {
      const values = entries.map(row => row[field]).filter(n => Number.isInteger(n) && n >= 1 && n <= 5)
      if (values.length) (date >= split ? now : then).push(mean(values))
    }
    if (now.length < 3 || then.length < 3) continue
    const a = mean(then), b = mean(now)
    changes.push({ delta: b - a, current: b, text: label + ' ' + decimal(a) + ' → ' + decimal(b) })
  }
  if (changes.length < 2) return null
  const up = changes.filter(c => c.current >= 4 && c.delta >= 0.5)
  const down = changes.filter(c => c.current <= 3 && c.delta <= -0.5)
  const topic = up.length >= 2 && !changes.some(c => c.delta <= -0.5) ? 'form'
    : down.length >= 2 && !changes.some(c => c.delta >= 0.5) ? 'fatigue' : 'stable'
  return { topic, text: changes.map(c => c.text).join(' · ') }
}

export function buildBriefing(today, groups, modules, data) {
  const profiles = data.profiles.filter(p => groups.has(trainingGroupId(p.training_group)))
  const byId = new Map(profiles.map(p => [p.id, p]))
  const name = id => byId.get(id).display_name
  const scoped = key => (data[key] || []).filter(r => byId.has(r.profile_id))
  const allowed = (key, id) => moduleAllowsGroup(modules?.[key], byId.get(id).training_group)
  const enabled = key => [...groups].some(g => moduleAllowsGroup(modules?.[key], g))
  // Local indexes allow follow-ups across topics without matching display names.
  const positions = new Map(profiles.map((profile, index) => [profile.id, index]))
  const people = {}
  const index = (key, ids) => { people[key] = ids.map(id => positions.get(id)) }
  const sections = {}
  const alerts = []
  function add(key, headline, lines, note = '', priority = lines.length > 0) {
    sections[key] = { headline, lines, note, priority }
  }
  function recent(key, label, rows, note = '') {
    const lines = rows.map(r => shortDate(r.date) + ' · ' + r.text)
    index(key, rows.map(r => r.id))
    index(key + 'Today', rows.filter(r => r.date === today).map(r => r.id))
    add(key, lines.length + ' ' + label + ' senaste 7 dagarna', lines, note)
    const current = rows.filter(r => r.date === today).map(r => r.text)
    add(key + 'Today', current.length + ' ' + label + ' idag', current, note)
  }
  const week = shift(today, -6)
  const responses = scoped('responses')
  const current = responses.filter(r => r.activity_date === today)
  const unique = rows => [...new Set(rows.map(r => r.profile_id))]
  const checked = new Set(unique(current))
  const done = unique(current.filter(r => r.day_type === 'after' && !r.competition && (!r.activity_type || r.activity_type === 'swim')))
  const missing = profiles.filter(p => !checked.has(p.id))
  const summary = data.responses ? checked.size + ' av ' + profiles.length + ' incheckade · ' + done.length + ' har rapporterat träning' : 'Incheckningar kunde inte hämtas.'
  if (data.activity) {
    const dates = new Map(scoped('activity').map(r => [r.profile_id,r.last_active]))
    const inactive = profiles.filter(p => dates.get(p.id) && dates.get(p.id) <= shift(today,-7))
      .sort((a,b) => dates.get(a.id).localeCompare(dates.get(b.id)))
    const unknown = profiles.filter(p => !dates.get(p.id))
    const days = p => (Date.parse(today) - Date.parse(dates.get(p.id))) / 86400000
    const milestone = inactive.some(p => [7,14,28].includes(days(p)))
    if (milestone) alerts.push('inactive')
    index('inactive', inactive.map(p => p.id))
    add('inactive', inactive.length + ' utan aktivitet i Simkoll på minst 7 dagar',
      inactive.map(p => p.display_name + ' · ' + days(p) + ' dagar · senast ' + shortDate(dates.get(p.id))),
      'Appaktivitet, inte träningsfrånvaro.' + (unknown.length ? ' Historik saknas för ' + unknown.length + ' profiler.' : ''), milestone)
  }
  if (data.responses) {
    const planned = new Map()
    for (const row of current) {
      if (row.session_slot !== 'afternoon_swim' || row.competition) continue
      planned.set(row.profile_id, row.day_type)
    }
    const evening = [...planned].filter(([,type]) => type === 'before').map(([id]) => id)
    index('evening', evening)
    index('done', done)
    index('missing', missing.map(p => p.id))
    add('evening', evening.length + ' planerar simning i eftermiddag eller kväll', evening.map(name), 'Utifrån incheckning för eftermiddags- och kvällspasset.', false)
    add('missing', missing.length + ' utan incheckning idag', missing.map(p => p.display_name), 'En saknad incheckning betyder inte frånvaro.', false)
    add('done', done.length + ' har rapporterat träning idag', done.map(name), '', false)
  }
  if (data.illness && data.responses) {
    // Match Pass och incheckningar. A sick check-in overrides mild symptoms.
    const daily = new Map()
    for (const r of scoped('illness')) {
      if (!r.skipped && r.status) daily.set(r.profile_id + '|' + r.activity_date, r)
    }
    for (const r of responses) {
      if (r.day_type === 'sick') daily.set(r.profile_id + '|' + r.activity_date, { ...r, status: 'sick' })
    }
    const answers = [...daily.values()]
    const reported = answers.filter(r => r.activity_date === today)
    for (const [key, label] of [['sick', 'sjuka'], ['mild', 'med känningar']]) {
      const ids = unique(reported.filter(r => r.status === key))
      index(key, ids)
      add(key, ids.length + (ids.length === 1 && key === 'sick' ? ' sjuk' : ' ' + label) + ' idag', ids.map(name), reported.length + ' har lämnat sjukdomssvar eller checkat in som sjuka.')
    }
    if (sections.sick.lines.length >= 3) alerts.push('sick')
    const ratio = rows => unique(rows.filter(r => r.status === 'sick')).length + ' av ' + unique(rows).length + ' svarande'
    add('illnessTrend', 'Sjukdom · unika simmare per vecka', ['Senaste 7 dagarna · ' + ratio(answers.filter(r => r.activity_date >= week)), 'Föregående 7 dagar · ' + ratio(answers.filter(r => r.activity_date < week))], '', false)
  }
  if (data.responses) {
    const pain = current.filter(r => !r.competition && ['before','after'].includes(r.day_type) && validPain(r.pain))
    const ids = unique(pain.filter(r => Object.keys(r.pain).length))
    index('pain', ids)
    add('pain', ids.length + ' har rapporterat smärta idag', ids.map(id => name(id) + ' · ' + pain.filter(r => r.profile_id === id)
      .map(r => (r.day_type === 'before' ? 'före ' : 'efter ') + painSummary(r.pain)).join(' / ')), 'Simmarnas egna svar. Skador kan inte fastställas här.')
    const areas = new Map()
    for (const r of responses) {
      if (r.activity_date < week || r.competition || !validPain(r.pain) || !['before','after'].includes(r.day_type)) continue
      for (const area of Object.keys(r.pain)) {
        const key = r.profile_id + '|' + area
        if (!areas.has(key)) areas.set(key, new Set())
        areas.get(key).add(r.activity_date)
      }
    }
    const repeat = pain.filter(r => Object.keys(r.pain).some(area => areas.get(r.profile_id + '|' + area)?.size >= 2))
    const recurring = unique(repeat)
    index('recurring', recurring)
    add('recurring', recurring.length + ' med återkommande smärta idag', recurring.map(id => sections.pain.lines[ids.indexOf(id)]), 'Samma område på minst två dagar senaste veckan, inklusive idag.')
    if (recurring.length) alerts.push('recurring')
    if (enabled('trends')) {
      const bySwimmer = new Map()
      for (const r of responses) {
        if (!bySwimmer.has(r.profile_id)) bySwimmer.set(r.profile_id, [])
        bySwimmer.get(r.profile_id).push(r)
      }
      const results = profiles.filter(p => allowed('trends', p.id)).map(p => {
        const change = formSignals(bySwimmer.get(p.id) || [], today)
        return change && { ...change, id: p.id, name: p.display_name }
      }).filter(Boolean)
      for (const [key, label] of [['fatigue','med sjunkande skattningar'], ['form','med starkare formtecken']]) {
        const matches = results.filter(r => r.topic === key)
        index(key, matches.map(r => r.id))
        const lines = matches.map(r => r.name + ' · ' + r.text)
        add(key, lines.length + ' ' + label, lines, results.length + ' har jämförbara svar efter simpass. Föregående 7 dagar → senaste 7. Minst tre dagar per mått i båda. Båda snitten ska ' + (key === 'fatigue' ? 'sjunka minst 0,5 till högst 3/5.' : 'stiga minst 0,5 till minst 4/5.') + ' ' +
          (key === 'fatigue' ? 'Följ upp med simmaren. Det går inte att avgöra om någon är nedtränad.' : 'Skattningarna visar upplevelse, inte tävlingsform.'))
      }
    }
  }
  if (data.attendance) {
    const absent = scoped('attendance').filter(r => r.present === false)
    const ids = unique(absent)
    index('absence', ids)
    add('absence', ids.length + ' med registrerad frånvaro idag', ids.map(id => name(id) + ' · ' + absent.filter(r => r.profile_id === id).length + ' pass'))
  }
  if (data.goals) {
    const goals = data.goals.filter(r => byId.has(r.development_goals?.profile_id) && stockholmActivityDay(new Date(r.created_at)) >= week && stockholmActivityDay(new Date(r.created_at)) <= today)
    recent('goals', 'klara mål', goals.map(r => ({
      id: r.development_goals.profile_id, date: stockholmActivityDay(new Date(r.created_at)),
      text: name(r.development_goals.profile_id) + ' · ' + r.development_goals.title,
    })))
  }
  const times = scoped('times')
  function swimLine(r) {
    const event = r.event || r.distance_meters + ' m ' + TIME_STROKES[r.stroke]
    const pool = String(r.pool || r.pool_length || '').match(/25|50/)?.[0]
    return {
      id: r.profile_id, date: r.result_date,
      text: [name(r.profile_id), event, r.swim_time || formatTrainingTime(r.result_time), pool && pool + ' m bassäng'].filter(Boolean).join(' · '),
    }
  }
  if (data.times) {
    for (const [kind, label] of [['test','testlopp'], ['training','träningstider']]) {
      recent(kind, label, times.filter(r => r.kind === kind).map(swimLine))
    }
  }
  if (enabled('competition') && data.results && data.times) {
    const races = [...scoped('results'), ...times.filter(r => r.kind === 'competition')]
      .filter(r => allowed('competition', r.profile_id) && (r.swim_time || r.result_time))
      .sort((a,b) => b.result_date.localeCompare(a.result_date))
    const distinct = new Map()
    for (const r of races) {
      const line = swimLine(r)
      distinct.set([r.profile_id, line.date, line.text].join('|'), line)
    }
    recent('races', 'tävlingsresultat', [...distinct.values()], 'Registrerade tider och importerade resultat.')
  }
  if (data.plans && data.workouts) {
    const activities = deduplicatePlannedActivities({ plans: data.plans, workouts: data.workouts, from: today, to: shift(today, 2), selectedGroups: groups })
    const gaps = activities.filter(a => a.activityType === 'swim' && !a.linkedWorkout)
    add('plan', gaps.length + ' simpass utan kopplat pass idag eller imorgon', gaps.map(a => shortDate(a.date) + ' · ' + (a.title || 'Simpass') + ' ' + (a.timeOfDay || '')), activities.length ? 'Kontrollera kopplingen före publicering.' : 'Inga aktiviteter hittades i planeringen.')
  }
  return { today, summary, sections, people, alerts, size: profiles.length, partial: Object.values(data).some(v => !v) || !modules }
}

export async function coachBriefing(request, response, sendJson) {
  response.setHeader('Cache-Control', 'private, no-store')
  const groups = new Set(String(request.query.groups || '').split(',').map(trainingGroupId).filter(Boolean))
  if (!groups.size) return sendJson(response, 400, { error: 'Välj en träningsgrupp först.' })
  const today = stockholmActivityDay()
  const { settings, data } = await loadBriefing(today)
  if (settings?.webapp.aiEnabled === false) return sendJson(response, 403, { error: 'Assistenten är avstängd.' })
  if (!data.profiles) return sendJson(response, 503, { error: 'Kunde inte hämta gruppen. Försök igen.' })
  return sendJson(response, 200, buildBriefing(today, groups, settings?.modules, data))
}

export async function loadBriefing(today, digest = false) {
  const range = (field, days) => '&' + field + '=gte.' + shift(today, -days) + '&' + field + '=lte.' + today
  const queries = {
    activity: 'coach_last_activity?select=profile_id,last_active&order=profile_id',
    profiles: 'profiles?select=id,display_name,training_group&active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&order=id',
    responses: 'responses?select=profile_id,activity_date,day_type,activity_type,session_slot,competition,speed_feeling,body,pain&profile_id=not.is.null' + range('activity_date',13) + '&order=activity_date.desc,created_at,id',
    illness: 'profile_daily_illness?select=profile_id,activity_date,status&skipped=eq.false' + range('activity_date',13) + '&order=activity_date,profile_id',
    ...(digest ? {} : {
    attendance: 'session_attendance?select=profile_id,present&present=eq.false&attendance_date=eq.' + today + '&order=id',
    goals: 'goal_updates?select=created_at,development_goals!inner(profile_id,title,status)&feedback_type=eq.goal_complete&development_goals.status=eq.complete&created_at=gte.' + shift(today,-7) + '&order=created_at.desc,id',
    times: 'training_swim_times?select=profile_id,result_date,distance_meters,stroke,result_time,kind,pool_length' + range('result_date',6) + '&order=result_date.desc,id',
    results: 'competition_results?select=profile_id,event,pool,swim_time,result_time,result_date' + range('result_date',6) + '&order=result_date.desc,id',
    plans: 'training_plans?select=id,plan_date,activity_type,title,time_of_day,target_groups,source_workout_id,calendar_link,distance_meters,duration_minutes,focus&hidden_from_weekly_planning=not.is.true&plan_date=gte.' + today + '&plan_date=lte.' + shift(today,1) + '&order=plan_date,id',
    workouts: 'daily_workouts?select=id,workout_date,title,time_of_day,target_groups,distance_meters,duration_minutes,focus&workout_date=gte.' + today + '&workout_date=lte.' + shift(today,1) + '&order=workout_date,id',
    }),
  }
  const signal = AbortSignal.timeout(3500)
  const read = path => supabaseRequest(path, { signal })
  const [settings, entries] = await Promise.all([
    loadClubSettings({ includeWebapp: true }).catch(() => null),
    Promise.all(Object.entries(queries).map(async ([key, query]) => {
      try {
        const result = await analyticsRows(query, read)
        if (result.ok && !result.truncated) return [key, await result.json()]
      } catch { /* Missing sources must not become zero counts. */ }
      return [key, null]
    })),
  ])
  return { settings, data: Object.fromEntries(entries) }
}
