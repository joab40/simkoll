import { coachWeekAddDays } from './coach-week.js'
import { FLIGHT_TIME_BASELINE_DAYS } from './flight-line.js'
import { defaultFlightPbSettings, pbBoostFraction } from './flight-pb.js'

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

export function flightTaperPerformances(series, raceChecks, referenceFor, start, testChecks = new Map(), pbSettings = defaultFlightPbSettings()) {
  const performances = []
  for (const check of raceChecks) {
    if (check.date < start || !pbBoostFraction(check, pbSettings)) continue
    const { date, label, competition, centis, seriesKey, pbKind } = check
    const reference = { centis: check.reference, date: check.referenceDate }
    performances.push({
      key: `${seriesKey}:${date}`, date, label, competition, centis,
      kind: pbKind === 'faster' ? 'race-pb' : 'race-result',
      reference, pbReference: reference,
    })
  }
  for (const group of series) {
    if (group.kind === 'race') continue
    const showAll = group.kind === 'test' || group.kind === 'competition'
    for (let index = 0; index < group.points.length; index++) {
      const { date, centis } = group.points[index]
      if (date < start) continue
      const key = `${group.key}:${date}`
      const pb = referenceFor(group.raceReference, date)
      const testComparison = testChecks.get(key)
      const earliest = coachWeekAddDays(date, -FLIGHT_TIME_BASELINE_DAYS)
      let comparable = null
      if (!showAll) {
        for (let previous = index - 1; previous >= 0 && group.points[previous].date >= earliest; previous--) {
          const point = group.points[previous]
          if (!comparable || point.centis < comparable.centis) comparable = { date: point.date, centis: point.centis }
        }
      }
      const underPb = group.raceLikeTiming && pb && centis < pb.centis
      const improved = testComparison ? testComparison.strength > 0 : comparable && centis < comparable.centis
      if (!underPb && !improved && !showAll) continue
      performances.push({
        key, date, label: group.label, centis,
        kind: group.kind === 'competition' ? 'competition' : underPb ? 'under-pb' : improved ? 'improved' : 'test',
        reference: underPb ? pb : improved ? comparable : null,
        ...(showAll ? { pbReference: pb, pbComparable: Boolean(group.raceReference), testComparison } : {}),
      })
    }
  }
  return performances.sort((a, b) => b.date.localeCompare(a.date))
}
