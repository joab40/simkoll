import assert from 'node:assert/strict'
import test from 'node:test'
import { PREPPE_ARENA, advancePreppe, createPreppeRound, preppeRoundView } from '../src/preppe-engine.js'

function seededRound() {
  let seed = 42
  const round = createPreppeRound(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  })
  round.rivals = []
  round.pearls = []
  round.nextGold = Infinity
  return round
}

function drive(round, seconds, hz, input) {
  for (let frame = 0; frame < seconds * hz; frame++) advancePreppe(round, 1 / hz, input)
}

test('one aim keeps turning between pointer events and produces the same path at 30 and 120 Hz', () => {
  const low = seededRound()
  const high = seededRound()
  const aim = Math.PI
  advancePreppe(low, 1 / 30, { angle: aim })
  advancePreppe(high, 1 / 30, { angle: aim })
  assert.ok(Math.abs(low.player.heading) < .5, 'The first update turns progressively')
  drive(low, 1, 30)
  drive(high, 1, 120)
  assert.ok(Math.abs(Math.cos(low.player.heading) + 1) < 1e-8, 'The aim remains active without more input events')
  assert.equal(low.player.x, high.player.x)
  assert.equal(low.player.y, high.player.y)
  assert.deepEqual(low.player.trail, high.player.trail)
})

test('holding turbo trades length for speed and leaves collectable bubbles without spending score', () => {
  const round = seededRound()
  const { player } = round
  const original = { length: player.length, speed: player.speed }
  player.score = 12
  drive(round, 1, 60, { boost: true })
  assert.ok(player.speed > original.speed * 1.5)
  assert.ok(player.length < original.length)
  assert.equal(player.score, 12)
  assert.ok(round.loose.length > 0)
  assert.ok(preppeRoundView(round).energy < 74)

  drive(round, 2, 60, { boost: true })
  assert.equal(player.boosting, false)
  assert.equal(preppeRoundView(round).energy, 0)
  assert.ok(player.speed <= original.speed + 3)
})

test('crossing your own trail is safe, but striking the wall ends the round', () => {
  const round = seededRound()
  for (let frame = 0; frame < 360; frame++) advancePreppe(round, 1 / 60, { angle: round.player.heading + .8 })
  assert.equal(round.over, null)
  round.player.x = PREPPE_ARENA.x - 12
  round.player.y = 0
  round.player.heading = 0
  drive(round, .2, 60, { angle: 0 })
  assert.equal(round.over?.cause, 'edge')
  const time = round.time
  advancePreppe(round, .1)
  assert.equal(round.time, time)
})

test('a rival hitting Preppe’s trail leaves bubbles and can respawn', () => {
  const round = createPreppeRound()
  const player = round.player
  const rival = round.rivals[0]
  round.rivals = [rival]
  round.pearls = []
  round.nextGold = Infinity
  Object.assign(player, { x: 100, y: 0, heading: 0, aim: 0 })
  player.trail = player.trail.map(point => ({ ...point, x: player.x + point.distance, y: 0 }))
  Object.assign(rival, { x: 58, y: -22, heading: Math.PI / 2, aim: Math.PI / 2, thinkAt: Infinity })
  rival.trail = rival.trail.map(point => ({ ...point, x: 58, y: rival.y + point.distance }))
  drive(round, .1, 60)
  assert.equal(round.over, null)
  assert.equal(rival.alive, false)
  assert.equal(player.score, 5)
  assert.equal(preppeRoundView(round).bonus, 'cutoff')
  assert.ok(round.loose.length >= 5)
  drive(round, 4, 60)
  assert.ok(round.rivals[0].alive)
  assert.notEqual(round.rivals[0], rival)
})
