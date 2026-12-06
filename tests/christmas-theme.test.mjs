import test from 'node:test'
import assert from 'node:assert/strict'
import { adventCandleCount } from '../src/christmas-advent.js'

const candlesAt = date => adventCandleCount(new Date(date.length === 10 ? `${date}T12:00:00Z` : date))

test('one additional candle lights on each Advent Sunday in Stockholm', () => {
  const days = ['2026-11-28', '2026-11-29', '2026-12-05', '2026-12-06', '2026-12-13', '2026-12-19', '2026-12-20', '2026-12-25']
  assert.deepEqual(days.map(candlesAt), [0, 1, 1, 2, 3, 3, 4, 4])
  assert.equal(candlesAt('2026-12-05T22:59:59Z'), 1)
  assert.equal(candlesAt('2026-12-05T23:00:00Z'), 2)
})

test('Advent adjusts to the calendar and the candles stay lit through Tjugondag Knut', () => {
  const days = ['2022-11-26', '2022-11-27', '2022-12-18', '2022-12-25', '2023-01-13', '2023-01-14', '2023-12-02', '2023-12-03']
  assert.deepEqual(days.map(candlesAt), [0, 1, 4, 4, 4, 0, 0, 1])
})
