import test from 'node:test'
import assert from 'node:assert/strict'
import { flightTaperComparison, flightTaperProfile } from '../shared/flight-taper-profile.js'
import { validateFlightWeights } from '../shared/flight-line.js'
import { validateFlightBoostSettings } from '../shared/flight-boosts.js'
import { validateFlightPbSettings } from '../shared/flight-pb.js'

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
