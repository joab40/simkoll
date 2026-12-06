import { stockholmActivityDay } from '../shared/activity-streak.js'

const weekMs = 7 * 86400000

export function adventCandleCount(now = new Date()) {
  const day = stockholmActivityDay(now)
  // Keep the four candles lit through Tjugondag Knut.
  if (day.slice(5) <= '01-13') return 4
  const firstAdvent = new Date(`${day.slice(0, 4)}-12-25T00:00:00Z`)
  // Fourth Advent is the Sunday strictly before Christmas Day.
  firstAdvent.setUTCDate(25 - (firstAdvent.getUTCDay() || 7) - 21)
  const weeks = Math.floor((Date.parse(day) - firstAdvent.getTime()) / weekMs)
  return Math.min(4, Math.max(0, weeks + 1))
}
