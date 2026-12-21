import { activeProfileGoals, profileTrainingGoals } from './swimmer-profile-setup.js'
import { planningMonday, planningAddDays } from './weekly-planning.js'

// Use the same effective dates and targets as the coach's swimmer card.
export function swimmerGoalWeek(training, profileId, today) {
  const start = planningMonday(today)
  const { swimGoal } = activeProfileGoals(training, profileId, today)
  const sessions = (training.sessions || []).filter(session =>
    session.profileId === profileId && session.date >= start && session.date <= today)
  const goals = profileTrainingGoals(training, profileId, today)
    .filter(goal => goal.target !== null || goal.startsOn)
    .map(goal => ({
      ...goal,
      count: sessions.filter(session => session.type === goal.key).length,
    }))
  return { start, end: planningAddDays(start, 6), goals, swimGoal }
}

export function developmentGoalLists(goals) {
  const current = [], completed = []
  for (const goal of goals) {
    if (goal.archivedAt) continue
    if (goal.status === 'complete') completed.push(goal)
    else current.push(goal)
  }
  // Keep the API's most recently updated order within each group.
  const rank = goal => !goal.swimmerSeenAt ? 0 : goal.status === 'active' ? 1 : goal.status === 'paused' ? 3 : 2
  current.sort((a, b) => rank(a) - rank(b))
  return { current, completed }
}
