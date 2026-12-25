import test from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, weekStart } from '../src/local-dates.js'
import { currentStarState, currentWeekSwims } from '../src/training-week.js'

test('start of a local week can cross a year boundary without changing the supplied date', () => {
  const sunday = new Date(2027, 0, 3, 23, 55)
  const monday = weekStart(sunday)
  assert.equal(dateKey(monday), '2026-12-28')
  assert.equal(monday.getHours(), 0)
  assert.equal(dateKey(sunday), '2027-01-03')
  assert.equal(sunday.getHours(), 23)
})

function day(offset) {
  const date = weekStart()
  date.setDate(date.getDate() + offset)
  return dateKey(date)
}

test('weekly swims count Monday through Sunday for both planned dates and logged times', () => {
  const sessions = [-1, 0, 6, 7].flatMap(offset => [
    { type: 'swim', date: day(offset) },
    { type: 'swim', completedAt: day(offset) + 'T12:00:00' },
    { type: 'strength', date: day(offset) },
  ])
  assert.equal(currentWeekSwims({ sessions }), 4)
  assert.equal(currentWeekSwims(null), 0)
})

test('stars count distinct planned days and four full previous weeks for one swimmer', () => {
  const training = {
    seasonGoals: [{ profileId: 'A', startDate: day(-35), endDate: day(7), target: 1, active: true }],
    sessions: [-29, -28, -21, -14, -1, 0].map(offset => ({ type: 'swim', date: day(offset), profileId: 'A' })),
    plannedSessions: [0, 0, 1, 2].map(offset => ({
      date: day(offset), weekStart: day(0), profileId: offset === 2 ? 'B' : 'A',
    })),
  }
  const stars = currentStarState(training, 'A')
  assert.equal(stars.fourWeeksCompleted, 4)
  assert.equal(stars.monthlySwim, true)
  assert.equal(stars.weeklyPlan, false)
  assert.equal(currentStarState(training, 'B').fourWeeksCompleted, 0)
  training.plannedSessions.push({ date: day(3), weekStart: day(0), profileId: 'A' })
  assert.equal(currentStarState(training, 'A').weeklyPlan, true)
})
