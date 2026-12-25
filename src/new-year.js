import { stockholmActivityDay } from '../shared/activity-streak.js'

// A December preview and the following January must celebrate the same year.
export function celebrationYear(now = new Date()) {
  const day = stockholmActivityDay(now)
  return Number(day.slice(0, 4)) + (day.slice(5, 7) === '12' ? 1 : 0)
}
