import { defaultFlightWeights } from './flight-line.js'
import { coachWeekAddDays } from './coach-week.js'

// Starting values for a coach to try prospectively. Training and race boosts
// are applied separately from the 100% allocation of check-in signals.
export const flightTaperProfile = {
  weights: {
    ...defaultFlightWeights, body: 40, speedFeeling: 15, energy: 15,
    sleepQuality: 20, feeling: 10, times: 100, taper: 60,
  },
  boosts: {
    times: { maxSteps: 7, fullDays: 1, fadeDays: 6 },
    taper: { maxSteps: 5, minusSteps: 0, fullDays: 14, fadeDays: 6 },
  },
  pbBoosts: {
    near: { maxSteps: 3, fullDays: 1, fadeDays: 2 },
    faster: { maxSteps: 5, fullDays: 1, fadeDays: 4 },
    progress: { maxSteps: 3, fullDays: 1, fadeDays: 3 },
    margins: { 50: 50, 100: 100, 200: 300 },
  },
}

const metrics = [
  ['rpe', 'Ansträngning', '/10'],
  ['body', 'Kroppskänsla', '/5'],
  ['speedFeeling', 'Fartkänsla', '/5'],
  ['sleepQuality', 'Sömnkvalitet', '/5'],
]

export function flightTaperComparison(days, end) {
  const recentStart = coachWeekAddDays(end, -6)
  const previousStart = coachWeekAddDays(end, -13)
  const recent = days.filter(day => day.date >= recentStart && day.date <= end)
  const previous = days.filter(day => day.date >= previousStart && day.date < recentStart)

  return metrics.map(([key, label, unit]) => {
    const summarize = rows => {
      const values = rows.map(row => row[key]).filter(Number.isFinite)
      return { samples: values.length, mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null }
    }
    return { key, label, unit, recent: summarize(recent), previous: summarize(previous) }
  })
}
