import assert from 'node:assert/strict'
import test from 'node:test'
import { markerAt, relaySplit, relayTarget, relayTime } from '../src/legends-relay.js'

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
