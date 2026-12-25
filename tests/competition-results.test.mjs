import test from 'node:test'
import assert from 'node:assert/strict'
import { recentCompetitionResults } from '../src/competition-results.js'

test('Tempus keeps the latest 20 results per swimmer, event and pool in the original display order', () => {
  const results = []
  for (const profile_id of ['anna', 'ali']) {
    for (const event of ['50m bröstsim', '100m ryggsim']) {
      for (const pool of ['25', '50']) {
        for (let day = 1; day <= 25; day++) {
          results.push({ profile_id, event, pool, result_date: '2026-12-' + String(day).padStart(2, '0') })
        }
      }
    }
  }
  const expected = results.filter(result => result.result_date >= '2026-12-06')
  assert.equal(expected.length, 160)
  assert.deepEqual(recentCompetitionResults(Object.freeze(results)), expected)
})

test('Tempus handles ties, missing dates and equivalent empty pool values', () => {
  const first = { profile_id: 'a', event: '50m frisim', pool: '', result_date: null }
  const other = { ...first, pool: undefined }
  const dated = Array.from({ length: 19 }, () => ({ ...first, pool: null, result_date: '2026-12-01' }))
  assert.deepEqual(recentCompetitionResults([first, other, ...dated]), [first, ...dated])
  assert.deepEqual(recentCompetitionResults([]), [])
})
