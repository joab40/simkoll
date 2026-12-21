import test from 'node:test'
import assert from 'node:assert/strict'
import { swimmerGoalWeek, developmentGoalLists } from '../shared/swimmer-goals.js'

test('weekly progress uses current targets and only the swimmer’s completed sessions up to today', () => {
  const { start, end, goals, swimGoal } = swimmerGoalWeek({
    seasonGoals: [
      { profileId: 'a', active: true, startDate: '2026-09-01', endDate: '2026-12-20', target: 4 },
      { profileId: 'a', active: true, startDate: '2027-01-04', endDate: '2027-06-15', target: 5 },
      { profileId: 'b', active: true, startDate: '2026-12-01', endDate: '2027-01-31', target: 7 },
    ],
    crossGoals: [
      { profileId: 'a', startDate: '2026-12-01', drylandTarget: 0, strengthTarget: 1 },
      { profileId: 'a', startDate: '2027-01-04', drylandTarget: 1, strengthTarget: 2 },
    ],
    sessions: [
      { profileId: 'a', date: '2026-12-28', type: 'strength' },
      { profileId: 'a', date: '2027-01-01', type: 'strength' },
      { profileId: 'a', date: '2027-01-02', type: 'strength' },
      { profileId: 'a', date: '2026-12-27', type: 'strength' },
      { profileId: 'b', date: '2026-12-31', type: 'strength' },
    ],
    plannedSessions: [{ profileId: 'a', date: '2026-12-30', type: 'strength' }],
  }, 'a', '2027-01-01')
  assert.equal(start, '2026-12-28')
  assert.equal(end, '2027-01-03')
  assert.equal(swimGoal, undefined)
  assert.deepEqual(goals.map(goal => [goal.key, goal.count, goal.target, goal.pendingTarget]), [
    ['swim', 0, null, 5], ['dryland', 0, 0, 1], ['strength', 2, 1, 2],
  ])
})

test('the last day of the season counts and two swims the same day both count', () => {
  const season = { profileId: 'a', active: true, startDate: '2026-08-01', endDate: '2026-12-20', target: 4 }
  const training = { seasonGoals: [season], sessions: ['morning_swim', 'afternoon_swim'].map(slot =>
    ({ profileId: 'a', date: season.endDate, type: 'swim', slot })) }
  const week = swimmerGoalWeek(training, 'a', season.endDate)
  assert.equal(week.swimGoal, season)
  assert.deepEqual(week.goals.map(goal => [goal.count, goal.target]), [[2, 4]])
  assert.deepEqual(swimmerGoalWeek(training, 'a', '2026-12-21').goals, [])
})

test('new development goals come first, completed goals remain separate and archived ones are excluded', () => {
  const goals = ['paused', 'active', 'complete', 'planned', 'active', 'active'].map((status, id) =>
    ({ id, status, swimmerSeenAt: id === 3 ? null : '2026-12-20', archivedAt: id === 5 ? '2026-12-20' : null }))
  const lists = developmentGoalLists(goals)
  assert.deepEqual(lists.current.map(goal => goal.id), [3, 1, 4, 0])
  assert.deepEqual(lists.completed.map(goal => goal.id), [2])
  assert.equal(goals[0].id, 0)
})
