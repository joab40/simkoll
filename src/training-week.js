import { todayKey, weekStart, dateKey } from './local-dates.js'

export function currentStarState(training, profileId) {
  const today = todayKey(), start = weekStart(), week = dateKey(start)
  const plans = (training?.plannedSessions || []).filter((item) => !profileId || item.profileId === profileId), sessions = (training?.sessions || []).filter((item) => !profileId || item.profileId === profileId)
  const plannedWeek = plans.filter((item) => item.weekStart === week)
  const goal = (training?.seasonGoals || []).find((item) => (!profileId || item.profileId === profileId) && item.active && item.startDate <= today && item.endDate >= today) || (training?.seasonGoals || []).find((item) => (!profileId || item.profileId === profileId) && item.active)
  const cross = (training?.crossGoals || []).find((item) => (!profileId || item.profileId === profileId) && item.startDate <= today && (!item.endDate || item.endDate >= today))
  const fourWeeksStart = new Date(start); fourWeeksStart.setDate(fourWeeksStart.getDate() - 28)
  const fourWeeksStartKey = dateKey(fourWeeksStart)
  const completedFourWeeks = sessions.filter((item) => item.type === 'swim' && item.date >= fourWeeksStartKey && item.date < week).length
  const expectedFourWeeks = goal?.target ? goal.target * 4 : 0
  const monthlySwim = expectedFourWeeks > 0 && completedFourWeeks >= expectedFourWeeks
  return { weeklyPlan: new Set(plannedWeek.map((item) => item.date)).size >= 3, crossGoals: Boolean(cross?.strengthTarget > 0 && cross?.drylandTarget > 0), swimGoal: Boolean(goal?.target), monthlySwim, fourWeeksCompleted: completedFourWeeks, fourWeeksExpected: expectedFourWeeks, fourWeeksPercentage: expectedFourWeeks ? Math.round((completedFourWeeks / expectedFourWeeks) * 100) : null, weekStart: week, goalKey: goal?.startDate || cross?.startDate || 'current', month: week }
}

export function currentWeekSwims(training) {
  const start = weekStart()
  const end = new Date(start); end.setDate(end.getDate() + 7)
  const startKey = dateKey(start), endKey = dateKey(end)
  return training?.sessions?.filter((item) => item.type === 'swim' && (item.date ? item.date >= startKey && item.date < endKey : new Date(item.completedAt) >= start && new Date(item.completedAt) < end)).length || 0
}
