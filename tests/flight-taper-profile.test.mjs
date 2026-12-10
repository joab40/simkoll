import test from 'node:test'
import assert from 'node:assert/strict'
import { flightTaperComparison, flightTaperProfile } from '../shared/flight-taper-profile.js'
import { flightTaperJourney, flightTaperPerformances } from '../shared/flight-taper-journey.js'
import { flightTimeSeries } from '../shared/flight-record.js'
import { validateFlightWeights } from '../shared/flight-line.js'
import { validateFlightBoostSettings } from '../shared/flight-boosts.js'
import { flightTempusPbChecks, tempusPbLookup, validateFlightPbSettings } from '../shared/flight-pb.js'

test('the taper preset uses settings accepted by the existing save route', () => {
  assert.doesNotThrow(() => validateFlightWeights(flightTaperProfile.weights))
  assert.doesNotThrow(() => validateFlightBoostSettings(flightTaperProfile.boosts))
  assert.doesNotThrow(() => validateFlightPbSettings(flightTaperProfile.pbBoosts))
  assert.equal(flightTaperProfile.boosts.taper.minusSteps, 0)
})

test('the taper comparison uses consecutive calendar weeks and omits missing and future values', () => {
  const values = flightTaperComparison([
    { date: '2026-11-14', rpe: 9 }, { date: '2026-11-15', rpe: 8 }, { date: '2026-11-21', rpe: 6 },
    { date: '2026-11-22', rpe: 2 }, { date: '2026-11-23', rpe: null }, { date: '2026-11-28', rpe: 4 },
    { date: '2026-11-29', rpe: 9 },
  ], '2026-11-28')
  assert.deepEqual(values[0].previous, { samples: 2, mean: 7 })
  assert.deepEqual(values[0].recent, { samples: 2, mean: 3 })
  assert.deepEqual(values[1].recent, { samples: 0, mean: null })
})

test('the short trend uses pre-existing check-ins and keeps race feedback separate', () => {
  const { dates, metrics } = flightTaperJourney([
    { date: '2026-11-24', speedFeeling: 2 },
    { date: '2026-11-26', speedFeeling: 4 },
    { date: '2026-11-28', competitionSpeedFeeling: 5 },
  ], '2026-11-28')
  assert.equal(dates[0], '2026-11-15')
  const speed = metrics.find(metric => metric.key === 'speedFeeling').points
  assert.deepEqual(speed.slice(-3), [
    { value: 4, trend: 3, competitionValue: undefined },
    { value: undefined, trend: null, competitionValue: undefined },
    { value: undefined, trend: null, competitionValue: 5 },
  ])
})

test('performance marks distinguish official PBs, electronic tests and comparable hand times', () => {
  const trial = { distance_meters: 200, stroke: 'breaststroke', pool_length: 25, kind: 'test',
    start_type: 'dive', exercise: 'full', timing_method: 'electronic' }
  const prior = { event: '200m Breaststroke', pool: '25 M', result_time: 16048, result_date: '2025-11-08', source: 'tempus' }
  const race = { ...prior, result_date: '2026-11-29', result_time: 15700 }
  const handTime = { ...trial, kind: 'training', timing_method: 'hand' }
  const series = flightTimeSeries([
    { ...handTime, result_date: '2026-11-20', result_time: 16047 },
    { ...handTime, result_date: '2026-11-21', result_time: 16027 },
    { ...handTime, result_date: '2026-11-21', result_time: 16037 },
    { ...trial, result_date: '2026-11-28', result_time: 15848 },
  ], [race])
  const referenceFor = tempusPbLookup([prior, race])
  const raceChecks = flightTempusPbChecks([race, { ...race, result_time: 15750 }], referenceFor, '2026-11-15')
  const events = flightTaperPerformances(series, raceChecks, referenceFor, '2026-11-15')
  assert.deepEqual(events.map(({ kind, centis, reference }) => [kind, centis, reference.centis]), [
    ['race-pb', 15700, 16048],
    ['under-pb', 15848, 16048],
    ['improved', 16027, 16047],
  ])
})
