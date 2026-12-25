import { historicalCheckinKey, alreadyReportedCheckin } from '../shared/checkin-history.js'
import { supabaseRequest } from './supabase.js'
import { calendarLinkKeys } from '../shared/planning-calendar.js'
import { loadWorkoutOccasions } from './workout-occasions.js'
import { loadPlanningWeekType } from './planning-week-types.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { analyticsRows } from './analytics-rows.js'
import { competitionScope, canReadCompetition } from './competition-participation.js'
import { readSportAdminCalendars, configuredSportAdminCalendars, planningLinkError } from './sportadmin-calendar.js'
import { publicPlan, publicWorkout, forSwimmer } from './workout-data.js'

export async function updatePlanningHiddenDate(date, hidden) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return
  const current = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
  if (!current.ok) return
  const settings = (await current.json())[0]?.setting_value || {}
  const dates = new Set(Array.isArray(settings.planningHiddenDates) ? settings.planningHiddenDates : [])
  if (hidden) dates.add(date); else dates.delete(date)
  await supabaseRequest('app_settings?on_conflict=setting_key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ setting_key: 'webapp', setting_value: { ...settings, planningHiddenDates: [...dates].slice(-120) }, updated_at: new Date().toISOString() }) })
}

export async function importWorkoutOccasions(date, includeCalendar = true) {
  const calendarActivities = includeCalendar ? await readSportAdminCalendars(await configuredSportAdminCalendars({ strict: true }), { strict: true, from: date, to: date }) : []
  return loadWorkoutOccasions(date, { calendarActivities })
}

export async function syncPlanningFromWorkout(workout, occasionPlan = null) {
  const date = workout.workout_date
  const existing = await supabaseRequest(`training_plans?plan_date=eq.${date}&activity_type=eq.swim&select=*&order=updated_at.asc&limit=200`)
  if (!existing.ok) { if (occasionPlan) throw planningLinkError('Kalenderkopplingen kunde inte bekräftas. Försök igen.'); return }
  const plans = await existing.json()
  if (occasionPlan && plans.length >= 200) throw planningLinkError('Dagens planering kunde inte läsas fullständigt. Försök igen.')
  // A coach can explicitly detach a published workout from its planning row.
  // Keep a small tombstone in calendar_link so the read-time backfill below
  // does not silently recreate that link after a page refresh.
  if (plans.some((item) => item.calendar_link?.detachedWorkoutId === workout.id)) return
  const distance = Number(workout.distance_meters || 0)
  const eligible = plans.filter((item) => !item.calendar_link?.detachedWorkoutId)
  const sameTime = eligible.filter((item) => item.time_of_day && workout.time_of_day && item.time_of_day === workout.time_of_day)
  const sameFocus = (item) => workout.focus && item.focus && item.focus === workout.focus
  const closeDistance = (item) => distance > 0 && Number(item.distance_meters || 0) > 0 && Math.abs(Number(item.distance_meters) - distance) <= Math.max(500, distance * 0.2)
  const sameGroup = (item) => (workout.target_groups || []).some((group) => (item.target_groups || []).includes(group))
  const unlinked = (item) => !item.source_workout_id && !item.calendar_link?.detachedWorkoutId
  // Prefer its own row. Each imported alternative needs a separate row and may
  // never overwrite another alternative merely because focus/groups match.
  const own = eligible.find((item) => item.source_workout_id === workout.id)
  const explicitPlans = occasionPlan?.planIds ? eligible.filter(item => occasionPlan.planIds.includes(item.id) && unlinked(item)) : []
  const automatic = sameTime.filter(item => unlinked(item) && !item.calendar_link && !item.alternative_group_id && sameGroup(item) && (!workout.focus || !item.focus || sameFocus(item)) && (!distance || !item.distance_meters || closeDistance(item)))
  const current = own || (occasionPlan ? explicitPlans[0] : automatic.length === 1 ? automatic[0] : null)
  const siblings = workout.alternative_group_id ? plans.filter(item => item.alternative_group_id === workout.alternative_group_id && item.calendar_link?.mode === 'linked') : []
  const siblingKeys = new Set(siblings.map(item => JSON.stringify([item.calendar_link.date, item.calendar_link.time, item.calendar_link.location, calendarLinkKeys(item.calendar_link).slice().sort()])))
  // An old import group may now span 17:00 and 19:00. Its first row is not
  // authority to move a different workout to either calendar training.
  const sibling = siblingKeys.size === 1 ? siblings[0] : null
  const calendar = occasionPlan ? { calendar_link: occasionPlan.calendar_link, location: occasionPlan.location } : (!current && sibling ? { calendar_link: sibling.calendar_link, location: sibling.location } : {})
  const payload = { title: workout.title || 'Simning', focus: workout.focus || null, distance_meters: workout.distance_meters || null, duration_minutes: workout.duration_minutes || null, time_of_day: workout.time_of_day || null, target_groups: workout.target_groups || [], ...(Object.hasOwn(workout, 'alternative_group_id') ? { alternative_group_id: workout.alternative_group_id || null } : {}), ...calendar, source_workout_id: workout.id, sync_status: 'linked', synced_at: new Date().toISOString(), updated_at: new Date().toISOString() }
  if (!own && explicitPlans.length) {
    for (const plan of explicitPlans) {
      const result = await supabaseRequest(`training_plans?id=eq.${plan.id}&source_workout_id=is.null`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload) })
      if (!result.ok || !(await result.json()).length) throw planningLinkError('Planeringen har ändrats. Hämta träningen igen innan du försöker på nytt.')
    }
    return
  }
  let result
  if (!current) result = await supabaseRequest('training_plans', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ plan_date: date, activity_type: 'swim', ...payload }) })
  else if (current.sync_status === 'linked' || current.source_workout_id === workout.id) result = await supabaseRequest(`training_plans?id=eq.${current.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(payload) })
  else if (!current.source_workout_id) result = await supabaseRequest(`training_plans?id=eq.${current.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...payload }) })
  else if (current.source_workout_id) result = await supabaseRequest(`training_plans?id=eq.${current.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sync_status: 'changed', synced_at: new Date().toISOString() }) })
  if (occasionPlan && !result?.ok) throw planningLinkError('Passet har publicerats men kalenderkopplingen kunde inte bekräftas. Försök igen med samma import.')
}

function orphanPlanningRows(plans, workouts) {
  // Raderade upplagda pass kan lämna kvar sin länk i training_plans. Dessa
  // rader ska inte fortsätta synas i vare sig tränar- eller simmarvyn.
  const activeWorkoutIds = new Set(workouts.map((item) => String(item.id)))
  const normalizeGroups = (value) => [...new Set((Array.isArray(value) ? value : []).map((group) => String(group).trim()).filter(Boolean))].sort().join(',')
  const isImportedPlaceholder = (item) => /^(image\.jpg|importerat träningspass)$/i.test(String(item.title || '').trim())
  const matchingWorkouts = (plan) => workouts.filter((workout) => workout.workout_date === plan.plan_date && Number(workout.distance_meters || 0) === Number(plan.distance_meters || 0) && Number(workout.duration_minutes || 0) === Number(plan.duration_minutes || 0) && (!plan.focus || !workout.focus || plan.focus === workout.focus) && (!plan.time_of_day || !workout.time_of_day || plan.time_of_day === workout.time_of_day) && (!normalizeGroups(plan.target_groups) || !normalizeGroups(workout.target_groups) || normalizeGroups(plan.target_groups) === normalizeGroups(workout.target_groups)))
  const hasMatchingWorkout = (plan) => matchingWorkouts(plan).length > 0
  const hasMeaningfulMatchingWorkout = (plan) => matchingWorkouts(plan).some((workout) => !isImportedPlaceholder({ title: workout.title }))
  return plans.filter((item) => (item.activity_type === 'swim' && item.source_workout_id && !activeWorkoutIds.has(String(item.source_workout_id))) || (item.activity_type === 'swim' && !item.source_workout_id && isImportedPlaceholder(item) && (!hasMatchingWorkout(item) || hasMeaningfulMatchingWorkout(item))))
}

export async function backfillPlanningFromWorkouts(plans, hiddenDates, planQuery) {
  const currentPlans = Array.isArray(plans) ? plans : []
  const hidden = new Set(Array.isArray(hiddenDates) ? hiddenDates : [])
  const workoutsResult = await analyticsRows('daily_workouts?select=*&order=workout_date.asc,id.asc')
  if (!workoutsResult.ok || workoutsResult.truncated) return currentPlans
  const workouts = await workoutsResult.json()
  const orphanPlans = orphanPlanningRows(currentPlans, workouts)
  if (orphanPlans.length) {
    await Promise.all(orphanPlans.map((item) => supabaseRequest(`training_plans?id=eq.${encodeURIComponent(item.id)}`, { method: 'DELETE' })))
  }
  const cleanPlans = currentPlans.filter((item) => !orphanPlans.some((orphan) => String(orphan.id) === String(item.id)))
  const linkedWorkoutIds = new Set(cleanPlans.filter((item) => item.activity_type === 'swim' && item.source_workout_id).map((item) => item.source_workout_id))
  // Kör kopplingen sekventiellt. Om flera pass sparas samtidigt kan parallella
  // matchningar annars välja samma planeringsrad och skriva över varandra.
  for (const workout of workouts.filter((item) => !hidden.has(item.workout_date) && !linkedWorkoutIds.has(item.id))) await syncPlanningFromWorkout(workout)
  // Calendar competitions are synchronized transactionally by migration 099.
  // Creating copies on reads would leave stale dates/groups and duplicate days.
  if (!workouts.length) return cleanPlans
  const refreshed = await analyticsRows(planQuery)
  return refreshed.ok && !refreshed.truncated ? await refreshed.json() : cleanPlans
}

export async function pendingWorkoutFollowUp(profile, today) {
  const yesterday = planningAddDays(today, -1)
  const result = await supabaseRequest(`responses?profile_id=eq.${profile.id}&activity_date=eq.${yesterday}&or=(competition.is.null,competition.eq.false)&day_type=in.(before,after,rest,sick)&select=day_type,activity_type,session_slot,personal_session_id&order=created_at.desc,id.desc`)
  if (!result.ok) throw planningLinkError('Gårdagens incheckning kunde inte kontrolleras. Försök igen.')
  const rows = await result.json()
  const last = rows[0]
  if (last?.day_type !== 'before') return null

  // A repeated "before" must not require a second report that the history
  // form would reject. Keep morning, afternoon and strength distinct.
  const expected = { type: 'after', activityType: last.activity_type, trainingSlot: last.session_slot }
  const key = historicalCheckinKey(expected)
  if (!key) return yesterday
  if (alreadyReportedCheckin(rows, expected)) return null

  // Signed-in swimmers can submit feedback anonymously. Check only their
  // existing feedback receipt for this slot, never the anonymous response.
  const receipt = await supabaseRequest(`point_events?profile_id=eq.${profile.id}&event_type=eq.training_feedback&source_key=eq.${encodeURIComponent(yesterday + ':' + key)}&select=id&limit=1`)
  if (!receipt.ok) throw planningLinkError('Gårdagens återkoppling kunde inte kontrolleras. Försök igen.')
  return (await receipt.json()).length ? null : yesterday
}

export async function loadCoachPlanningWeek(start, end) {
  const [planResult, workoutResult] = await Promise.all([
    analyticsRows(`training_plans?plan_date=gte.${start}&plan_date=lte.${end}&select=*&order=plan_date.asc,id.asc`),
    analyticsRows(`daily_workouts?workout_date=gte.${start}&workout_date=lte.${end}&select=*&order=workout_date.asc,created_at.asc,id.asc`),
  ])
  if ([planResult, workoutResult].some(result => !result.ok || result.truncated)) {
    throw planningLinkError('Veckoplaneringen kunde inte hämtas. Försök igen.')
  }
  const [plans, workouts] = await Promise.all([planResult.json(), workoutResult.json()])
  // Publishing already syncs the records. Display older published workouts
  // directly and omit orphan plans without writing anything on a page read.
  const orphanIds = new Set(orphanPlanningRows(plans, workouts).map(item => item.id))
  return {
    plans: plans.filter(item => !orphanIds.has(item.id) && !item.calendar_link?.detachedWorkoutId).map(publicPlan),
    workouts: workouts.map(item => publicWorkout(item)),
  }
}

export async function loadSwimmerPlanningWeek(profile, start, end, today) {
  const includesToday = start <= today && today <= end
  const [planResult, workoutResult, unlockResult, weekType, followUpDate] = await Promise.all([
    analyticsRows(`training_plans?plan_date=gte.${start}&plan_date=lte.${end}&select=*,competition_calendar(${competitionScope})&order=plan_date.asc,id.asc`),
    analyticsRows(`daily_workouts?workout_date=gte.${start}&workout_date=lte.${end}&select=id,workout_date,title,focus,distance_meters,duration_minutes,time_of_day,target_groups,alternative_group_id,updated_at&order=workout_date.asc,created_at.asc,id.asc`),
    includesToday ? supabaseRequest(`workout_unlocks?profile_id=eq.${profile.id}&workout_date=eq.${today}&select=profile_id&limit=1`).catch(() => null) : null,
    loadPlanningWeekType(profile.training_group, start).catch(() => null),
    includesToday ? pendingWorkoutFollowUp(profile, today) : null,
  ])
  if ([planResult, workoutResult].some(result => !result.ok || result.truncated)) throw planningLinkError('Veckoplaneringen kunde inte hämtas. Försök igen.')
  const [plans, workouts] = await Promise.all([planResult.json(), workoutResult.json()])
  const orphanIds = new Set(orphanPlanningRows(plans, workouts).map(item => item.id))
  const visibleWorkouts = workouts.map(item => publicWorkout(item, { includeDetails: false }))
    .filter(item => forSwimmer(item.targetGroups, profile))
  const locked = includesToday && visibleWorkouts.some(item => item.date === today) && (Boolean(followUpDate) || !unlockResult?.ok || !(await unlockResult.json()).length)
  const visiblePlans = plans.filter(item => !item.hidden_from_weekly_planning && !orphanIds.has(item.id) && !item.calendar_link?.detachedWorkoutId
    && (item.source_competition_id ? canReadCompetition(item.competition_calendar, 'swimmer', profile)
      : forSwimmer(item.target_groups, profile)))
    .map(item => publicPlan(locked && item.plan_date === today && item.activity_type === 'swim' && item.source_workout_id ? { ...item, notes: '' } : item))
  return { plans: visiblePlans, workouts: visibleWorkouts, locked, weekType, ...(followUpDate ? { followUpDate } : {}) }
}
