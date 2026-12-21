import assert from 'node:assert/strict'
import test from 'node:test'
import { favoriteStrokes } from '../shared/legends-player.js'
import { defaultEvent, isRelayRecord, markerAt, raceRecordKey, relaySplit, relayTarget, relayTime, strokeForLeg } from '../src/legends-relay.js'

test('Relay marker returns across the same target as it speeds up for each changeover', () => {
  for (let leg=0; leg<4; leg++) {
    for (const calm of [true,false]) {
      const travel=(calm ? 2100 : 1400)-125*leg
      assert.equal(markerAt(0,leg,calm),0)
      assert.equal(markerAt(travel,leg,calm),1)
      assert.equal(markerAt(1.5*travel,leg,calm),.5)
      assert.equal(markerAt(2*travel,leg,calm),0)
    }
  }
})

test('Green zone beats a minute and equal distances from the middle give equal splits', () => {
  assert.equal(4*relaySplit(.4),relayTarget-400)
  assert.equal(relaySplit(.15),relaySplit(.85))
  assert.equal(4*relaySplit(.3),relayTarget)
  assert.equal(relayTime(4*relaySplit(.5)), '52,00 s')
  assert.equal(relayTime(4*relaySplit(1)), '72,00 s')
})

test('The favorite changes only the player’s split and only in the selected event', () => {
  for (const event of favoriteStrokes) {
    for (const favorite of [...favoriteStrokes,undefined]) {
      for (let leg = 0; leg < 4; leg++) {
        const bonus = !leg && favorite === event ? 20 : 0
        assert.equal(relaySplit(.5, favorite, event, false, leg), 1300 - bonus)
      }
      if (event === 'medley') continue
      const practice = favorite === 'medley' ? 10 : favorite === event ? 20 : 0
      assert.equal(relaySplit(.3, favorite, event, true, 0), 1500 - practice)
    }
    assert.equal(defaultEvent(event, false), event)
    assert.equal(defaultEvent(event, true), event === 'medley' ? 'backstroke' : event)
  }
  assert.equal(defaultEvent(undefined, true), 'freestyle')
  assert.deepEqual([0,1,2,3].map(i => strokeForLeg('medley',i)), ['backstroke','breaststroke','butterfly','freestyle'])
  assert.equal(strokeForLeg('butterfly',2), 'butterfly')
})

test('Each event and tempo has its own resettable record while older freestyle keys still work', () => {
  const keys = new Set()
  const id = '10000000-0000-4000-8000-111111111111'
  for (const solo of [true,false]) for (const event of favoriteStrokes) for (const calm of [true,false]) {
    if (solo && event === 'medley') continue
    const key = raceRecordKey(id, solo, event, calm)
    assert.ok(isRelayRecord(key))
    assert.ok(isRelayRecord(key.slice(id.length+1)))
    keys.add(key)
  }
  assert.equal(keys.size, 18)
  assert.ok(keys.has(id + '-practice-easy'))
  assert.ok(keys.has(id + '-normal'))
  assert.equal(isRelayRecord('unrelated-normal'),false)
  assert.equal(raceRecordKey(null,true,'medley',false),null)
})
