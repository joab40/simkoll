import { coachWeekAddDays } from './coach-week.js'
import { FLIGHT_TIME_BASELINE_DAYS } from './flight-line.js'
import { tempusResult } from './flight-pb.js'
import { TIME_STROKES } from './swim-times.js'

export const FLIGHT_TAPER_JOURNEY_DAYS = 14
export const flightTaperJourneyMetrics = [
  { key: 'rpe', label: 'Ansträngning', max: 10 },
  { key: 'body', label: 'Kroppskänsla', max: 5 },
  { key: 'speedFeeling', label: 'Fartkänsla', max: 5 },
]

export function flightTaperJourney(days, end) {
  const byDate = new Map(days.map(day => [day.date, day]))
  const dates = Array.from({ length: FLIGHT_TAPER_JOURNEY_DAYS }, (_, index) =>
    coachWeekAddDays(end, index + 1 - FLIGHT_TAPER_JOURNEY_DAYS))
  const metrics = flightTaperJourneyMetrics.map(metric => {
    const points = dates.map(date => {
      const value = byDate.get(date)?.[metric.key]
      const recent = [2, 1, 0].map(offset => byDate.get(coachWeekAddDays(date, -offset))?.[metric.key]).filter(Number.isFinite)
      const trend = Number.isFinite(value) && recent.length >= 2
        ? recent.reduce((sum, item) => sum + item, 0) / recent.length : null
      const competitionValue = metric.key === 'speedFeeling' ? byDate.get(date)?.competitionSpeedFeeling : null
      return { value, trend, competitionValue }
    })
    return { ...metric, points }
  })
  return { dates, metrics }
}

export function flightTaperPerformances(series, races, referenceFor, start, testChecks = new Map()) {
  const recorded = new Map()
  for (const row of races) {
    const result = tempusResult(row)
    if (!result || result.date < start) continue
    const { date, distance, stroke, pool, centis } = result
    const reference = referenceFor(result, date)
    if (!reference || centis >= reference.centis) continue
    const key = `tempus:${distance}:${stroke}:${pool}:${date}`
    if (centis >= (recorded.get(key)?.centis ?? Infinity)) continue
    recorded.set(key, {
      key, date, label: `${distance} m ${TIME_STROKES[stroke]} · ${pool} m bassäng`,
      competition: row.competition_name, kind: 'race-pb', centis, reference,
    })
  }
  for (const group of series) {
    if (group.kind === 'race') continue
    for (let index = 0; index < group.points.length; index++) {
      const { date, centis } = group.points[index]
      if (date < start) continue
      const key = `${group.key}:${date}`
      const pb = referenceFor(group.raceReference, date)
      const testComparison = testChecks.get(key)
      const earliest = coachWeekAddDays(date, -FLIGHT_TIME_BASELINE_DAYS)
      let comparable = null
      if (group.kind !== 'test') {
        for (let previous = index - 1; previous >= 0 && group.points[previous].date >= earliest; previous--) {
          const point = group.points[previous]
          if (!comparable || point.centis < comparable.centis) comparable = { date: point.date, centis: point.centis }
        }
      }
      const underPb = group.raceLikeTiming && pb && centis < pb.centis
      const improved = testComparison ? testComparison.strength > 0 : comparable && centis < comparable.centis
      if (!underPb && !improved && group.kind !== 'test') continue
      recorded.set(key, {
        key, date, label: group.label, centis,
        kind: underPb ? 'under-pb' : improved ? 'improved' : 'test',
        reference: underPb ? pb : improved ? comparable : null,
        ...(group.kind === 'test' ? { pbReference: pb, testComparison } : {}),
      })
    }
  }
  return [...recorded.values()].sort((a, b) => b.date.localeCompare(a.date))
}
