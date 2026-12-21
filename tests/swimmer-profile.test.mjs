import test from 'node:test'
import assert from 'node:assert/strict'
import { profileRaceGroups } from '../shared/swimmer-profile.js'

const swim = (pool, time, event = '100 m frisim') => ({ event, pool, result_time: time })

test('profile separates short and long course bests and preserves API order', () => {
  const results = [swim('25m', 6010), swim('50 m', 6250), swim('kortbana', 5901), swim('25 m', 2800, '50 m frisim')]
  const [short, sprint, long] = profileRaceGroups(results)
  assert.equal(short.event, '50 m frisim')
  assert.equal(sprint.pool, '25 m')
  assert.equal(sprint.best, 5901)
  assert.deepEqual(sprint.items.map(item => item.label), ['1:00,10', '59,01'])
  assert.equal(long.pool, '50 m')
  assert.equal(long.best, 6250)
  assert.equal(results[0].label, undefined)
})

test('profile keeps older times and disqualifications visible without using invalid bests', () => {
  const results = Array.from({ length: 28 }, () => swim('långbana', '6500'))
  const [group] = profileRaceGroups([...results, { ...swim('50m', null), swim_time: '1:02.30' },
    { ...swim(50, 5), swim_time: 'DSQ' }, swim(50, 0), swim('50m', -1)])
  assert.equal(group.items.length, 32)
  assert.equal(group.items[29].label, 'DSQ')
  assert.equal(group.best, 6230)
  for (const result of [swim(null, 3000), swim(25, null), swim(25, 3000, '')]) {
    assert.equal(profileRaceGroups([result])[0].best, null)
  }
  assert.deepEqual(profileRaceGroups([]), [])
})
