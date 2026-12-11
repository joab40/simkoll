import { insertPointEvents } from './profile-auth.js'
import { supabaseRequest } from './supabase.js'
import { activityStreak, validActivityDay } from '../shared/activity-streak.js'
import { formatTrainingTime, TIME_STROKES } from '../shared/swim-times.js'

export async function awardStreakMilestones(profileId, dates, today) {
  const streak = activityStreak(dates, today)
  if (streak < 10) return false

  const days = [10]
  for (let milestone = 50; milestone <= streak; milestone += 50) days.push(milestone)
  return insertPointEvents(days.map(day => ({
    profile_id: profileId, event_type: 'streak_milestone', source_key: `streak:${day}`, points: day,
  })), { reportAward: true })
}

export async function loadSwimmerMilestones(profileId, since, { includePersonalBests = true } = {}) {
  const eventFilter = includePersonalBests ? 'in.(personal_best,streak_milestone)' : 'eq.streak_milestone'
  const result = await supabaseRequest(`point_events?profile_id=eq.${encodeURIComponent(profileId)}&event_type=${eventFilter}&created_at=gte.${encodeURIComponent(since)}&select=id,event_type,source_key,points,created_at&order=created_at.desc,id.desc&limit=30`)
  if (!result.ok) throw new Error(`Swimmer milestones lookup failed: ${result.status}`)

  const milestones = []
  for (const row of await result.json()) {
    const award = { points: row.points, createdAt: row.created_at }
    if (row.event_type === 'streak_milestone') {
      const days = Number(/^streak:(\d+)$/.exec(row.source_key)?.[1])
      if (Number.isSafeInteger(days) && days >= 10) milestones.push({ ...award, id: `streak-${row.id}`, type: 'streak', days })
    }
    if (row.event_type === 'personal_best') {
      const match = /^pb_competition:(\d{4}-\d{2}-\d{2}):(.+)$/.exec(row.source_key)
      if (match && validActivityDay(match[1])) milestones.push({ ...award, id: `personal-best-${row.id}`, type: 'personal-best', date: match[1], competition: match[2] })
    }
  }
  return milestones.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || (b.days || 0) - (a.days || 0))
}

export async function loadNewTestRaces(profileId, since) {
  const result = await supabaseRequest(`training_swim_times?profile_id=eq.${encodeURIComponent(profileId)}&kind=eq.test&created_at=gte.${encodeURIComponent(since)}&select=id,result_date,distance_meters,stroke,pool_length,result_time,created_at&order=created_at.desc,id.desc&limit=5`)
  if (!result.ok) throw new Error(`Recent test races lookup failed: ${result.status}`)
  return (await result.json()).map(row => ({
    id: `test-race-${row.id}`,
    type: 'test-race',
    event: `${row.distance_meters} m ${TIME_STROKES[row.stroke]?.toLocaleLowerCase('sv-SE') || ''}`.trim(),
    time: formatTrainingTime(row.result_time),
    pool: row.pool_length,
    date: row.result_date,
    createdAt: row.created_at,
  }))
}
