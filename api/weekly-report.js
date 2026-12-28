import { loadClubSettings, requireModule } from '../server/club-modules.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { coachFollowup } from '../server/coach-followup.js'
import { clubReport } from '../server/club-reports.js'
import { analyticsRows } from '../server/analytics-rows.js'
import { coachBriefing } from '../server/coach-briefing.js'
import { getRole, sendJson, supabaseRequest } from '../server/supabase.js'
import { estimateAverageSwimMeters } from '../server/weekly-report-metrics.js'
import { deduplicatePlannedActivities } from '../server/planned-activities.js'

const average = (items, key) => {
  const values = items.map((item) => item[key]).filter((value) => typeof value === 'number')
  return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : null
}

const findPersonalBests = (rows, startDay, endDay) => {
  const groups = new Map()
  rows.forEach((row) => {
    if (!row.result_date || row.result_time == null) return
    const key = `${row.profile_id}|${row.event}|${row.pool || ''}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  })
  const bests = []
  groups.forEach((items) => {
    let best = null
    items.sort((a, b) => String(a.result_date).localeCompare(String(b.result_date)) || Number(a.result_time) - Number(b.result_time)).forEach((item) => {
      const time = Number(item.result_time)
      if (best == null || time < best) {
        if (item.result_date >= startDay && item.result_date < endDay) bests.push(item)
        best = time
      }
    })
  })
  return bests
}

export default async function handler(request, response) {
  if (!await guardCoachSession(request, response)) return
  if (request.query?.report === 'followup') return coachFollowup(request, response)
  if (request.query?.report === 'club') return clubReport(request, response)
  if (request.method !== 'GET') return sendJson(response, 405, { error: 'Method not allowed' })
  if (getRole(String(request.headers['x-simkoll-code'] || '')) !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan se veckorapporten.' })
  if (request.query?.briefing === 'true') return coachBriefing(request, response, sendJson)
  const start = String(request.query?.start || '')
  const end = String(request.query?.end || '')
  const startDay = String(request.query?.startDay || '')
  const endDay = String(request.query?.endDay || '')
  const requestedProfileIds = new Set(String(request.query?.profileIds || '').split(',').map((value) => value.trim()).filter(Boolean))
  if (!start || !end || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end)) || end <= start || !/^\d{4}-\d{2}-\d{2}$/.test(startDay) || !/^\d{4}-\d{2}-\d{2}$/.test(endDay)) return sendJson(response, 400, { error: 'Ogiltig vecka.' })
  const range = `&created_at=gte.${encodeURIComponent(start)}&created_at=lt.${encodeURIComponent(end)}`
  try {
    const { modules: { meeting } } = await loadClubSettings()
    requireModule('meeting', meeting)
    const [responsesResult, activityResult, kudosResult, sessionsResult, programGoalsResult, goalUpdatesResult, personalBestResult, plansResult, workoutsResult, swimGoalsResult, profilesResult] = await Promise.all([
      supabaseRequest(`responses?select=profile_id,created_at,feeling,body,rpe,pass_rating,setup_rating,day_type${range}&limit=5000`),
      supabaseRequest(`profile_daily_activity?select=profile_id,activity_date&activity_date=gte.${startDay}&activity_date=lt.${endDay}&limit=5000`),
      supabaseRequest(`kudos?select=id,sender_profile_id,recipient_profile_id${range}&limit=5000`),
      supabaseRequest(`personal_training_sessions?select=profile_id,activity_type,session_date,session_slot&session_date=gte.${startDay}&session_date=lt.${endDay}&limit=5000`),
      supabaseRequest(`program_goals?select=id,reward_points,program_assignments(profile_id)&approved_at=gte.${encodeURIComponent(start)}&approved_at=lt.${encodeURIComponent(end)}&limit=1000`),
      supabaseRequest(`goal_updates?select=id,points,feedback_type,development_goals(profile_id)${range}&author_role=eq.coach&limit=1000`),
      analyticsRows(`competition_results?select=profile_id,event,pool,result_date,result_time,swim_time&source=eq.tempus&result_date=lt.${endDay}&order=result_date.asc,id.asc`, supabaseRequest, { maxRows: 50000 }),
      supabaseRequest(`training_plans?select=id,source_workout_id,calendar_link,plan_date,activity_type,title,focus,distance_meters,duration_minutes,time_of_day,target_groups&plan_date=gte.${startDay}&plan_date=lt.${endDay}&limit=1000`),
      supabaseRequest(`daily_workouts?select=id,workout_date,title,content,focus,distance_meters,duration_minutes,time_of_day,target_groups&workout_date=gte.${startDay}&workout_date=lt.${endDay}&limit=1000`),
      supabaseRequest(`season_swim_goals?select=profile_id,target_sessions_per_week,start_date,end_date,active&start_date=lte.${endDay}&end_date=gte.${startDay}&limit=5000`),
      supabaseRequest('profiles?select=id,display_name,emoji,is_test_profile,training_group&order=display_name.asc&limit=5000'),
    ])
    const results = [responsesResult, activityResult, kudosResult, sessionsResult, programGoalsResult, goalUpdatesResult, personalBestResult, plansResult, workoutsResult, swimGoalsResult, profilesResult]
    if (!results.every((result) => result.ok) || personalBestResult.truncated) throw new Error('Weekly report lookup failed')
    const reportProfiles = (await profilesResult.json()).filter(profile =>
      !profile.is_test_profile && moduleAllowsGroup(meeting, profile.training_group)
      && (request.query?.profileIds == null || requestedProfileIds.has(profile.id)))
    const allowedIds = new Set(reportProfiles.map(profile => profile.id))
    const inSelectedGroups = profileId => allowedIds.has(profileId)
    let checkins = await responsesResult.json()
    let activities = await activityResult.json()
    const kudos = (await kudosResult.json()).filter((item) => inSelectedGroups(item.sender_profile_id) || inSelectedGroups(item.recipient_profile_id))
    let sessions = await sessionsResult.json()
    checkins = checkins.filter((item) => inSelectedGroups(item.profile_id))
    activities = activities.filter((item) => inSelectedGroups(item.profile_id))
    sessions = sessions.filter((item) => inSelectedGroups(item.profile_id))
    const programGoals = (await programGoalsResult.json()).filter((item) => inSelectedGroups(item.program_assignments?.profile_id))
    const goalUpdates = (await goalUpdatesResult.json()).filter((item) => inSelectedGroups(item.development_goals?.profile_id))
    const personalBestRows = (await personalBestResult.json()).filter((item) => inSelectedGroups(item.profile_id))
    const personalBests = findPersonalBests(personalBestRows, startDay, endDay)
    const plans = await plansResult.json()
    const workouts = await workoutsResult.json()
    const swimGoals = (await swimGoalsResult.json()).filter((item) => inSelectedGroups(item.profile_id))
    const selectedGroups = new Set(reportProfiles.map(item => trainingGroupId(item.training_group)).filter(Boolean))
    const plannedActivities = !selectedGroups.size ? [] : deduplicatePlannedActivities({ plans, workouts, from: startDay, to: endDay, selectedGroups })
    const plannedSwimPlans = plannedActivities.filter((item) => item.activityType === 'swim' && Number(item.distanceMeters) > 0)
    const offeredMeters = plannedSwimPlans.reduce((sum, item) => sum + Number(item.distanceMeters || 0), 0)
    const periodStart = new Date(`${startDay}T12:00:00Z`)
    const periodEnd = new Date(`${endDay}T12:00:00Z`)
    const stockholmDay = (value) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(value))
    const swimSessions = sessions.filter((item) => item.activity_type === 'swim')
    const sessionDays = new Set(swimSessions.map((item) => `${item.profile_id}|${item.session_date}`))
    const completedSwims = swimSessions.map((item) => ({ profile_id: item.profile_id, session_date: item.session_date, session_slot: item.session_slot }))
    checkins.filter((item) => item.day_type === 'after' && item.profile_id && item.created_at).forEach((item) => {
      const sessionDate = stockholmDay(item.created_at)
      const key = `${item.profile_id}|${sessionDate}`
      if (!sessionDays.has(key)) {
        completedSwims.push({ profile_id: item.profile_id, session_date: sessionDate, session_slot: 'afternoon_swim' })
        sessionDays.add(key)
      }
    })
    const attendanceProfiles = reportProfiles.map((profile) => {
      let expected = 0
      let completed = 0
      for (let cursor = new Date(periodStart); cursor < periodEnd; cursor.setUTCDate(cursor.getUTCDate() + 7)) {
        const weekStart = cursor.toISOString().slice(0, 10)
        const weekEndDate = new Date(cursor); weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 7)
        const weekEnd = weekEndDate.toISOString().slice(0, 10)
        const goal = swimGoals.find((item) => item.profile_id === profile.id && item.start_date <= weekStart && item.end_date >= weekEnd)
          || swimGoals.find((item) => item.profile_id === profile.id && item.start_date < weekEnd && item.end_date >= weekStart)
        if (goal) expected += Number(goal.target_sessions_per_week || 0)
        completed += completedSwims.filter((item) => item.profile_id === profile.id && item.session_date >= weekStart && item.session_date < weekEnd).length
      }
      return { profileId: profile.id, displayName: profile.display_name, emoji: profile.emoji || '🏊', completed, expected, percentage: expected ? Math.round((completed / expected) * 100) : null }
    })
    // Compare only profiles with an agreed swim target. Completed sessions from
    // profiles without a target must not inflate the group's percentage.
    const goalProfiles = attendanceProfiles.filter((item) => item.expected > 0)
    const expectedSwimPasses = goalProfiles.reduce((sum, item) => sum + item.expected, 0)
    const completedSwimPasses = goalProfiles.reduce((sum, item) => sum + item.completed, 0)
    const attendancePercentage = expectedSwimPasses ? Math.round((completedSwimPasses / expectedSwimPasses) * 100) : null
    const completedPassKeys = new Set(completedSwims.map((item) => `${item.profile_id}|${item.session_date}|${item.session_slot || 'legacy'}`))
    const completedPassesPerSwimmer = reportProfiles.length ? completedPassKeys.size / reportProfiles.length : null
    const offeredSwimPasses = plannedSwimPlans.length
    const estimatedMeters = estimateAverageSwimMeters({ offeredMeters, offeredPasses: offeredSwimPasses, completedPasses: completedPassKeys.size, swimmerCount: reportProfiles.length })
    const after = checkins.filter((item) => item.day_type === 'after')
    const activeProfiles = new Set(activities.map((item) => item.profile_id)).size
    const activeDays = new Set(activities.map((item) => item.activity_date)).size
    const lowBody = checkins.filter((item) => item.body != null && item.body <= 2).length
    const highRpe = after.filter((item) => item.rpe != null && item.rpe >= 9).length
    const lowPass = after.filter((item) => item.pass_rating != null && item.pass_rating <= 1).length
    const approvedGoals = programGoals.length + goalUpdates.filter((item) => item.feedback_type === 'goal_complete').length
    return sendJson(response, 200, {
      checkins: checkins.length, afterSessions: after.length, activeProfiles, activeDays, kudos: kudos.length,
      swims: sessions.filter((item) => item.activity_type === 'swim').length,
      strength: sessions.filter((item) => item.activity_type === 'strength').length,
      dryland: sessions.filter((item) => item.activity_type === 'dryland').length,
      approvedGoals, personalBests: personalBests.length, feeling: average(checkins, 'feeling'), body: average(checkins, 'body'), rpe: average(after, 'rpe'), passRating: average(after, 'pass_rating'), setupRating: average(after, 'setup_rating'),
      offeredMeters, offeredSwimPasses, estimatedMeters, completedPassesPerSwimmer, expectedSwimPasses, completedSwimPasses, attendancePercentage, attendanceProfiles, swimmersWithSwimGoal: new Set(swimGoals.map((item) => item.profile_id)).size,
      signals: { lowBody, highRpe, lowPass },
    })
  } catch (error) {
    if (error.status === 403 || error.status === 503) return sendJson(response, error.status, { error: error.message })
    console.error(error)
    return sendJson(response, 500, { error: 'Kunde inte skapa veckorapporten.' })
  }
}
import { guardCoachSession } from '../server/coach-session.js'
