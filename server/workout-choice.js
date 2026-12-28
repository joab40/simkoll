import { createHash } from 'node:crypto'
import { supabaseRequest } from './supabase.js'
import { swimWorkoutOptions, workoutPeriod } from '../shared/swim-workout-options.js'
import { calendarActivityKey, calendarTrainingType } from '../shared/planning-calendar.js'
import { configuredSportAdminCalendars, readSportAdminCalendars } from './sportadmin-calendar.js'

const inGroup = (groups, group) => !groups?.length || Boolean(group && groups.includes(group))

export async function loadWorkoutChoices(date, trainingGroup) {
  const results = await Promise.all([
    supabaseRequest(`daily_workouts?workout_date=eq.${date}&select=id,workout_date,title,focus,distance_meters,duration_minutes,time_of_day,target_groups,alternative_group_id&limit=200`),
    supabaseRequest(`training_plans?plan_date=eq.${date}&activity_type=in.(swim,strength)&hidden_from_weekly_planning=eq.false&select=id,plan_date,activity_type,title,focus,distance_meters,duration_minutes,time_of_day,target_groups,source_workout_id,calendar_link,location,alternative_group_id&limit=200`),
  ])
  if (results.some(result => !result.ok)) throw new Error('Passalternativen kunde inte hämtas. Försök igen.')
  const [workouts, plans] = await Promise.all(results.map(result => result.json()))
  const map = row => ({
    id: row.id, date: row.workout_date || row.plan_date, title: row.title, focus: row.focus || '',
    distanceMeters: row.activity_type === 'strength' ? null : row.distance_meters, durationMinutes: row.duration_minutes,
    timeOfDay: row.time_of_day || '', targetGroups: row.target_groups || [], alternativeGroupId: row.alternative_group_id || null,
    time: row.calendar_link?.mode === 'linked' ? row.calendar_link.time || '' : '',
    location: (row.calendar_link?.mode === 'linked' && row.calendar_link.location) || row.location || '',
  })
  const ownPlans = plans.filter(row => inGroup(row.target_groups, trainingGroup) && !row.calendar_link?.detachedWorkoutId)
  const swims = swimWorkoutOptions(workouts.map(map), ownPlans.filter(row => row.activity_type === 'swim').map(row => ({
    ...map(row), activityType: 'swim', sourceWorkoutId: row.source_workout_id, calendarLink: row.calendar_link,
  }))).filter(item => inGroup(item.targetGroups, trainingGroup))
  const strength = ownPlans.filter(row => row.activity_type === 'strength').map(row => ({
    ...map(row), activityType: 'strength', workoutReference: `plan:${row.id}`,
  }))
  // The selection only needs the public time and location from calendar_link.
  return [...swims.map(({ calendarLink, ...option }) => option), ...strength]
}

// Offer a calendar-only occasion when the coach hasn't yet added a plan.
// No calendar notes, feed URLs or raw SportAdmin identifiers go to check-in.
export function calendarCheckinOptions(planned, events, date, trainingGroup) {
  const options = [...planned]
  for (const event of events) {
    if (event.date !== date || !inGroup(event.targetGroups, trainingGroup)) continue
    const activityType = calendarTrainingType(event.title)
    const timeOfDay = workoutPeriod(event)
    if (!activityType || !timeOfDay) continue
    if (options.some(item => item.activityType === activityType && (activityType === 'strength' || !workoutPeriod(item) || workoutPeriod(item) === timeOfDay))) continue
    const id = createHash('sha256').update(calendarActivityKey(event)).digest('hex')
    options.push({
      date, activityType, timeOfDay, time: event.time, title: event.title, location: event.location || '',
      durationMinutes: event.durationMinutes || null, workoutReference: `calendar:${id}`,
    })
  }
  return options
}

export async function loadCheckinChoices(date, trainingGroup) {
  const planned = await loadWorkoutChoices(date, trainingGroup)
  if (planned.some(item => item.activityType === 'strength') && planned.some(item => item.activityType === 'swim')) return { options: planned }
  let incomplete = false
  try {
    const calendars = await configuredSportAdminCalendars({ strict: true })
    const events = await readSportAdminCalendars(calendars, { from: date, to: date, timeoutMs: 3500, onFailure: () => { incomplete = true } })
    return { options: calendarCheckinOptions(planned, events, date, trainingGroup), incomplete }
  } catch {
    return { options: planned, incomplete: true }
  }
}
