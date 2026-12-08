import { indexRowsBy } from '../shared/index-rows.js'
import { analyticsRows } from './analytics-rows.js'

const feedbackFields = { pass: 'pass_rating', setup: 'setup_rating', rpe: 'rpe' }
const slotPeriod = { morning_swim: 'morning', afternoon_swim: 'afternoon' }
const dateKey = (date, competition) => `${date}:${competition ? 'competition' : 'swim'}`

function summarize(reports = []) {
  const summary = { responses: reports.length }
  for (const [metric, field] of Object.entries(feedbackFields)) {
    const values = reports.map(row => row[field]).filter(Number.isFinite)
    summary[metric] = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
    summary[`${metric}Responses`] = values.length
  }
  return summary
}

function matchFeedback(workouts, reports, plans, oldestPartialDate) {
  const byDay = indexRowsBy(workouts, workout => dateKey(workout.date, workout.focus === 'tavling'))
  const linkedPlans = plans.filter(plan => !plan.calendar_link?.detachedWorkoutId)
  const byPlan = new Map(linkedPlans.map(plan => [`plan:${plan.id}`, plan]))
  const byWorkout = indexRowsBy(linkedPlans, plan => plan.source_workout_id)
  const byFeedback = indexRowsBy(reports, report => {
    const day = dateKey(report.activity_date, report.competition === true)
    const candidates = byDay.get(day) || []
    if (report.workout_reference) {
      const plan = byPlan.get(report.workout_reference)
      const id = report.workout_reference.startsWith('workout:')
        ? report.workout_reference.slice('workout:'.length)
        : plan?.plan_date === report.activity_date ? plan.source_workout_id : null
      return candidates.some(workout => workout.id === id) ? id : day
    }

    // Older answers can have a time of day but lack an explicit workout ID.
    // Keep an ambiguous answer on the day, never assign it to several workouts.
    if (report.activity_date === oldestPartialDate) return day
    const period = slotPeriod[report.session_slot]
    const possible = period ? candidates.filter(workout => {
      const periods = (byWorkout.get(workout.id) || [])
        .filter(plan => plan.plan_date === workout.date && plan.calendar_link?.mode === 'linked' && plan.time_of_day)
        .map(plan => plan.time_of_day)
      return periods.length ? periods.includes(period) : !workout.timeOfDay || workout.timeOfDay === period
    }) : candidates
    return possible.length === 1 ? possible[0].id : day
  })

  const daySummaries = new Map()
  return Object.fromEntries(workouts.map(workout => {
    const day = dateKey(workout.date, workout.focus === 'tavling')
    if (!daySummaries.has(day)) daySummaries.set(day, summarize(byFeedback.get(day)))
    return [workout.id, { workout: summarize(byFeedback.get(workout.id)), day: daySummaries.get(day) }]
  }))
}

async function feedbackRows(query) {
  const result = await analyticsRows(query)
  if (!result.ok || result.truncated) throw new Error('Passomdömena kunde inte läsas fullständigt.')
  return result.json()
}

export async function loadWorkoutLibraryFeedback(workouts, { oldestPartialDate } = {}) {
  const dates = [...new Set(workouts.map(workout => workout.date))]
  if (!dates.length) return {}
  const profileRead = feedbackRows('profiles?is_test_profile=eq.true&select=id&order=id.asc')
  const reportReads = [], planReads = []
  // Bound the URL and read the complete after-report history for the selected dates.
  for (let offset = 0; offset < dates.length; offset += 100) {
    const dateList = dates.slice(offset, offset + 100).join(',')
    reportReads.push(feedbackRows(`responses?activity_date=in.(${dateList})&day_type=eq.after&personal_session_id=is.null&select=activity_date,profile_id,activity_type,competition,session_slot,workout_reference,planned_completion,pass_rating,setup_rating,rpe&order=activity_date.asc,id.asc`))
    planReads.push(feedbackRows(`training_plans?plan_date=in.(${dateList})&source_workout_id=not.is.null&activity_type=eq.swim&select=id,plan_date,source_workout_id,time_of_day,calendar_link&order=plan_date.asc,id.asc`))
  }
  const [profiles, reportPages, planPages] = await Promise.all([profileRead, Promise.all(reportReads), Promise.all(planReads)])
  const testIds = new Set(profiles.map(profile => profile.id))
  const reports = reportPages.flat().filter(row =>
    !testIds.has(row.profile_id) && row.planned_completion !== 'no'
    && (row.competition === true || !row.activity_type || row.activity_type === 'swim')
  )
  return matchFeedback(workouts, reports, planPages.flat(), oldestPartialDate)
}
