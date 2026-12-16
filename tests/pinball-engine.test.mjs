import test from 'node:test'
import assert from 'node:assert/strict'
import {
  guardianPosition, pinballMultiplier, pinballPoints, validPinballScore,
  advancePinball, createPinballGame, doubleChance, iceJackpotLit, iceRampOpen, pinballSight, rampProgress, PINBALL_BALLS, PINBALL_BUMPERS, PINBALL_JACKPOT, PINBALL_LAUNCH,
  PINBALL_LEFT, PINBALL_NUDGE, PINBALL_ORBITS, PINBALL_ROUND_SECONDS, PINBALL_STEP, PINBALL_TARGETS, pinballFrameFraction, pinballMode, pinballReady,
  pinballReplay, setPinballControl, verifyPinballReplay,
} from '../src/pinball-engine.js'
import { ICE_INDEX, ICE_ROUTE, PINBALL_LOOPS, PINBALL_POP_BUMPERS } from '../src/pinball-loops.js'
import { samplePinballBall } from '../src/pinball-playfield.js'

function launch(game) {
  setPinballControl(game, PINBALL_LAUNCH, true)
  setPinballControl(game, PINBALL_LAUNCH, false)
}

function advance(game, seconds) {
  for (let frame = 0; frame < Math.round(seconds * 120); frame += 1) advancePinball(game, PINBALL_STEP)
}

test('a full round uses three balls, and fixed-tick replay reproduces its exact score', () => {
  const game = createPinballGame()
  for (let frame = 0; frame < PINBALL_ROUND_SECONDS / PINBALL_STEP && game.status === 'playing'; frame += 1) {
    if (pinballReady(game)) launch(game)
    advancePinball(game, 1 / 30)
    game.events.length = 0
  }
  assert.equal(game.status, 'over')
  assert.equal(game.ballNumber, PINBALL_BALLS)
  assert.ok(game.score > 0)
  const replay = pinballReplay(game)
  assert.equal(verifyPinballReplay(replay), game.score)
  assert.equal(verifyPinballReplay({ ...replay, ticks: replay.ticks - 1 }), null)
  assert.equal(verifyPinballReplay({ ...replay, inputs: [[-1, PINBALL_LAUNCH, 1], ...replay.inputs] }), null)
  assert.equal(verifyPinballReplay({ ...replay, version: 0 }), null)
})

test('large displayed scores are validated in stored units', () => {
  assert.equal(pinballPoints(6_093_008), 609_300_800)
  assert.equal(validPinballScore(6_093_008), true)
  assert.equal(validPinballScore(609_300_800), false)
})

test('pre-update v1 replays keep their original final score', () => {
  const replay = {
    version: 1, ticks: 2190,
    inputs: [0, 730, 1460].flatMap(tick => [[tick, PINBALL_LAUNCH, 1], [tick, PINBALL_LAUNCH, 0]]),
  }
  assert.equal(verifyPinballReplay(replay), 492)
})

test('a controlled nudge can help, three quick nudges lock the flippers for the current ball', () => {
  const game = createPinballGame()
  launch(game)
  for (let index = 0; index < 3; index += 1) {
    setPinballControl(game, PINBALL_NUDGE, true)
    setPinballControl(game, PINBALL_NUDGE, false)
    advance(game, .22)
  }
  assert.notEqual(game.tiltedAt, null)
  assert.equal(game.tilt, 1)
  setPinballControl(game, PINBALL_LEFT, true)
  advance(game, .1)
  assert.equal(game.flippers[PINBALL_LEFT].lift, 0)
  setPinballControl(game, PINBALL_LEFT, false)
  advance(game, 4)
  assert.equal(game.ballNumber, 2)
  assert.equal(game.tiltedAt, null)
  setPinballControl(game, PINBALL_LEFT, true)
  advance(game, .1)
  assert.equal(game.flippers[PINBALL_LEFT].lift, 1)
})

test('drawing between ticks follows the fixed ball path in normal and slow motion', () => {
  for (const speed of [1, 2.45]) {
    const game = createPinballGame()
    launch(game)
    if (speed > 1) game.slowUntil = 12
    const ball = game.balls[0], start = ball.y
    const interval = PINBALL_STEP * speed
    advancePinball(game, interval)
    const end = ball.y
    assert.ok(end < start)
    const pose = {}
    assert.equal(samplePinballBall(ball, pinballFrameFraction(game), pose).y, start)
    advancePinball(game, interval / 2)
    assert.equal(game.tick, 1)
    assert.equal(ball.y, end)
    assert.ok(Math.abs(samplePinballBall(ball, pinballFrameFraction(game), pose).y - (start + end) / 2) < 1e-8)
  }
})

function shootAt(game, x, y, speed = -720) {
  const ball = { x, y, vx: 0, vy: speed, parked: false, spin: 0, angle: 0, still: 0 }
  game.balls = [ball]
  advancePinball(game, .08)
}

test('all routes guide the ball uphill, award their bonus on exit and feed back into play', () => {
  for (const [index, loop] of PINBALL_LOOPS.entries()) {
    const game = createPinballGame(index === 0 ? { replayVersion: 12 } : {})
    game.liveTicks = 35 * 120
    for (const target of PINBALL_TARGETS) shootAt(game, target.x, target.y + 17, -180)
    game.tick += 240
    game.slowUntil = 0
    const ball = { x: loop.entry.x, y: loop.entry.y + 27, vx: 0, vy: -780, parked: false, spin: 0, angle: 0, still: 0 }
    game.balls = [ball]
    let peak = 0
    for (let tick = 0; tick < 280 && !game.loopCounts[index]; tick += 1) {
      advancePinball(game, PINBALL_STEP)
      if (ball.loop) {
        assert.equal(ball.loop.id, index)
        peak = Math.max(peak, ball.loopHeight)
        assert.equal(game.loopCounts[index], 0)
      }
    }
    if (loop.jackpot) assert.equal(game.events.filter(event => event.type === 'jackpot').length, 1)
    assert.ok(peak >= 90)
    assert.equal(game.loopCounts[index], 1)
    assert.equal(ball.loop, null)
    assert.equal(ball.loopHeight, 8)
    assert.ok(ball.vy > 0)
    assert.equal(game.events.filter(event => event.type === 'loop' && event.loopId === loop.id).length, 1)
  }
})

test('a snowflake bumper scores and bounces the ball without lighting a multiball target', () => {
  const game = createPinballGame()
  const bumper = PINBALL_POP_BUMPERS[1]
  shootAt(game, bumper.x, bumper.y + bumper.radius + 11)
  assert.ok(game.events.some(event => event.type === 'pop' && event.points > 0))
  assert.ok(game.balls[0].vy > 0)
  assert.equal(game.bumperMask, 0)
})

test('legacy multiball, midnight and diamond modes retain their replay rules', () => {
  const multiball = createPinballGame({ replayVersion: 11 })
  for (const bumper of PINBALL_BUMPERS) shootAt(multiball, bumper.x, bumper.y + bumper.radius + 11)
  assert.equal(multiball.balls.length, 3)
  assert.equal(pinballMode(multiball), 'multiball')
  assert.ok(multiball.slowUntil > multiball.tick)

  const summer = createPinballGame()
  for (const target of PINBALL_TARGETS) shootAt(summer, target.x, target.y + 17)
  assert.equal(summer.midnightRuns, 1)
  assert.equal(pinballMode(summer), 'midnight')
  assert.ok(summer.slowUntil > summer.tick)

  const diamond = createPinballGame()
  for (const orbit of PINBALL_ORBITS) shootAt(diamond, orbit.x, orbit.y + 23)
  assert.equal(diamond.orbitMask, 3)
  shootAt(diamond, PINBALL_JACKPOT.x, PINBALL_JACKPOT.y + PINBALL_JACKPOT.radius + 11)
  assert.equal(diamond.diamondRuns, 1)
  assert.equal(pinballMode(diamond), 'diamond')
  assert.ok(diamond.slowUntil > diamond.tick)
})

function hitSnowflakes(game) {
  for (const bumper of PINBALL_POP_BUMPERS) shootAt(game, bumper.x, bumper.y + bumper.radius + 11)
}

test('snowflakes light only the upper well and one hit grants a timed Isrush', () => {
  const game = createPinballGame()
  hitSnowflakes(game)
  game.tick += 240
  assert.ok(iceJackpotLit(game))
  assert.equal(rampProgress(game, ICE_INDEX), 0)
  assert.equal(rampProgress(game, 0), 0)
  shootAt(game, ICE_ROUTE.entry.x, ICE_ROUTE.entry.y + 23)
  assert.ok(!game.balls[0].loop)
  shootAt(game, PINBALL_JACKPOT.x, PINBALL_JACKPOT.y + PINBALL_JACKPOT.radius + 11)
  assert.equal(game.iceRuns, 1)
  assert.ok(game.rushUntil > game.tick)
  assert.ok(!iceJackpotLit(game))
  const expired = createPinballGame()
  hitSnowflakes(expired)
  expired.tick = expired.iceUntil
  shootAt(expired, PINBALL_JACKPOT.x, PINBALL_JACKPOT.y + PINBALL_JACKPOT.radius + 11)
  assert.equal(expired.iceRuns, 0)
})

test('v12 replay: three snowflake hits swap the middle ramp and a last-second entry still awards Isrush', () => {
  const game = createPinballGame({ replayVersion: 12 })
  hitSnowflakes(game)
  assert.ok(iceRampOpen(game))
  assert.equal(game.events.filter(event => event.type === 'iceOpen').length, 1)
  game.tick = game.iceUntil - 6
  shootAt(game, ICE_ROUTE.entry.x, ICE_ROUTE.entry.y + 23)
  assert.ok(iceRampOpen(game))
  assert.equal(game.balls[0].loop.id, ICE_INDEX)
  while (game.balls[0].loop && game.tick < game.iceUntil + 200) advancePinball(game, PINBALL_STEP)
  assert.equal(game.iceRuns, 1)
  assert.equal(game.loopCounts[0], 0)
  assert.equal(iceRampOpen(game), false)
  assert.equal(game.rushUntil - game.tick, 12 / PINBALL_STEP)
  game.comboUntil = 0
  game.slowUntil = 0
  shootAt(game, 264, 388)
  assert.equal(game.events.findLast(e => e.type === 'pop').points, 24)
  assert.equal(game.snowHits, 0)
  game.tick = game.rushUntil
  shootAt(game, 264, 388)
  assert.equal(game.events.findLast(e => e.type === 'pop').points, 6)
  assert.equal(game.snowHits, 1)
})

test('Isfallet expires without a shot and old replays retain the original table', () => {
  for (const replayVersion of [5, 6]) {
    const game = createPinballGame({ replayVersion })
    hitSnowflakes(game)
    assert.equal(iceRampOpen(game), replayVersion === 6)
    game.tick += 20 / PINBALL_STEP
    assert.equal(iceRampOpen(game), false)
    shootAt(game, 245, 640)
    assert.equal(game.balls[0].loop.id, 0)
  }
})

test('v7 replays keep the original permanent ramp order', () => {
  const game = createPinballGame({ replayVersion: 7 })
  const stages = () => PINBALL_LOOPS.map((_, i) => rampProgress(game, i))
  assert.deepEqual(stages(), [0, 1, 1, 0, 0])
  shootAt(game, 245, 640)
  assert.ok(!game.balls[0].loop)
  const hit = index => {
    const target = PINBALL_TARGETS[index]
    shootAt(game, target.x, target.y + 17, -180)
  }
  hit(0)
  game.tick += 120
  hit(0)
  assert.deepEqual(stages(), [0, 1, 1, 0, 0])
  hit(1)
  assert.ok(rampProgress(game, 3) > 0 && rampProgress(game, 3) < 1)
  shootAt(game, 171, 581)
  assert.ok(!game.balls[0].loop)
  game.tick += 120
  assert.deepEqual(stages(), [0, 1, 1, 1, 0])
  hit(2)
  game.tick += 120
  assert.deepEqual(stages(), [0, 1, 1, 1, 1])
  hit(3)
  hit(4)
  game.tick += 120
  assert.deepEqual(stages(), [1, 1, 1, 1, 1])
  assert.equal(game.targetMask, 0)
  assert.deepEqual(game.events.filter(e => e.type === 'ramp').map(e => e.loopId), ['vastpasset', 'ostpasset', 'isvarvet'])
  hitSnowflakes(game)
  assert.equal(rampProgress(game, 0), 0)
  assert.equal(rampProgress(game, ICE_INDEX), 1)
  game.tick += 20 / PINBALL_STEP
  assert.equal(rampProgress(game, 0), 1)
})

test('v12 replay: temporary ice bonus leaves the center locked outside bonus time', () => {
  const game = createPinballGame({ replayVersion: 12 })
  hitSnowflakes(game)
  game.tick += 120
  assert.equal(rampProgress(game, ICE_INDEX), 1)
  game.tick += 20 / PINBALL_STEP
  assert.equal(rampProgress(game, 0), 0)
  assert.equal(rampProgress(createPinballGame({ replayVersion: 6 }), 0), 1)
})

test('side ramps require live time and distance, and the center stays clear during Midnight Sun', () => {
  const game = createPinballGame()
  advance(game, 20)
  assert.equal(game.liveTicks, 0)
  for (const target of PINBALL_TARGETS) shootAt(game, target.x, target.y + 17, -180)
  assert.equal(rampProgress(game, 3), 0)
  assert.equal(rampProgress(game, 4), 0)
  game.liveTicks = 15 * 120 - 1
  game.slowUntil = 0
  advancePinball(game, PINBALL_STEP)
  game.tick += 120
  assert.ok(rampProgress(game, 3) > 0 && rampProgress(game, 3) < 1)
  game.tick += 120
  assert.equal(rampProgress(game, 3), 1)
  assert.equal(rampProgress(game, 0), 0) // The guardian is surfacing.
  game.liveTicks += 3 * 120
  assert.equal(rampProgress(game, 0), 0)
  game.tick = game.midnightUntil - 6
  shootAt(game, 245, 640)
  assert.ok(!game.balls[0].loop)
  assert.equal(rampProgress(game, 0), 0)
  advance(game, 1.8)
  assert.equal(rampProgress(game, 0), 0)
  game.liveTicks = 35 * 120 - 1
  advancePinball(game, PINBALL_STEP)
  game.tick += 240
  assert.equal(rampProgress(game, 4), 1)
  assert.equal(rampProgress(game, 0), 0)
})

test('a held flipper traps the return and shot timing controls direction on both sides', () => {
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1
    for (const delay of [30, 67, 100]) {
      const game = createPinballGame()
      const ball = { x: side ? 329 : 200, y: 640, vx: 0, vy: 350, angle: 0, spin: 0, still: 0 }
      game.balls = [ball]
      setPinballControl(game, side, true)
      advance(game, 3)
      assert.ok(Math.hypot(ball.vx, ball.vy) < 10)
      setPinballControl(game, side, false)
      advance(game, delay / 120)
      const sight = pinballSight(game, ball)
      assert.ok(sight)
      setPinballControl(game, side, true)
      advance(game, 9 / 120)
      const speed = Math.hypot(ball.vx, ball.vy)
      assert.ok(speed > 650 && speed < 885 && ball.vy < -450)
      assert.ok(Math.abs(ball.vx / Math.hypot(ball.vx, ball.vy) - sight.dx) < .06)
      if (delay === 30) assert.ok(ball.vx * sign > 300)
      if (delay === 67) assert.ok(Math.abs(ball.vx) < 60)
      if (delay === 100) assert.ok(ball.vx * sign < -200)
    }
  }
})

test('both flippers can shoot across the table and up their own side during Midnight Sun', () => {
  for (const side of [0, 1]) {
    for (const [delay, route] of [[16, 2 - side], [24, 2 - side], [85, 3 + side], [105, 1 + side]]) {
      const game = createPinballGame()
      game.rampTimes.fill(0)
      game.midnightUntil = 24 * 120
      const ball = { x: side ? 329 : 200, y: 640, vx: 0, vy: 350, angle: 0, spin: 0, still: 0 }
      game.balls = [ball]
      setPinballControl(game, side, true)
      advance(game, 3)
      setPinballControl(game, side, false)
      advance(game, delay / 120)
      game.events.length = 0
      setPinballControl(game, side, true)
      for (let i = 0; i < 100 && !ball.loop; i++) advancePinball(game, PINBALL_STEP)
      assert.equal(ball.loop?.id, route)
      assert.ok(!game.events.some(e => ['sling', 'ice', 'pop'].includes(e.type)))
      for (let i = 0; i < 320 && ball.loop; i++) advancePinball(game, PINBALL_STEP)
      assert.equal(game.loopCounts[route], 1)
      if (route === 1 || route === 2) assert.equal(doubleChance(game).next, 3 - route)
    }
  }
})

test('Norrskensdubbel rewards alternating ramp shots within the time window only', () => {
  for (const expired of [false, true]) {
    const game = createPinballGame()
    for (const x of [118, 408]) {
      shootAt(game, x, 500)
      for (let i = 0; i < 320 && game.balls[0].loop; i++) advancePinball(game, PINBALL_STEP)
      if (expired && x === 118) game.tick += 12 * 120
    }
    assert.equal(game.events.filter(e => e.type === 'auroraDouble').length, expired ? 0 : 1)
  }
})

test('the launch lane returns the same ball even during multiball without renewing ball save', () => {
  for (const count of [1, 2]) {
    const game = createPinballGame()
    game.saveUsed = true
    const ball = { ...game.balls[0], y: 748, vy: 200, parked: false, inChute: false }
    game.balls = [ball]
    if (count === 2) game.balls.push({ ...ball, x: 264, y: 450, vy: 0 })
    advancePinball(game, PINBALL_STEP)
    assert.equal(game.balls.length, count)
    assert.equal(game.balls[0], ball)
    assert.ok(ball.inChute && ball.vy < 0)
    assert.equal(game.score, 0)
    assert.equal(game.saveUsed, true)
    assert.equal(game.saveUntil, 0)
    advance(game, .65)
    assert.equal(ball.inChute, false)
    assert.ok(ball.x < 496)
    assert.equal(game.ballNumber, 1)
  }
})

test('both tips can rescue near misses but a straight centre drain still costs a ball', () => {
  for (const [replayVersion, edge] of [[10, 259], [undefined, 257]]) {
    for (const x of [edge - 1, edge, 264.5, 529 - edge, 530 - edge]) {
      const game = createPinballGame({ replayVersion })
      const ball = game.balls[0]
      Object.assign(ball, { x, y: 712, vy: 350, parked: false })
      setPinballControl(game, x < 264 ? 0 : 1, true)
      advance(game, .4)
      if (x >= edge && x <= 529 - edge) assert.equal(game.ballNumber, 2)
      else assert.ok(game.ballNumber === 1 && ball.vy < 0 && ball.y < 550)
    }
  }
})

function finishRamp(game, id = 1) {
  game.tick += 120
  game.slowUntil = 0
  game.balls = [{ x: 150, y: 200, angle: 0, loopHeight: 8, loop: { id, distance: game.routes[id].length - 1, speed: 500 } }]
  advancePinball(game, PINBALL_STEP)
}

test('multiball requires all lights, live time and a subsequent completed ramp', () => {
  const game = createPinballGame()
  for (const bumper of PINBALL_BUMPERS) shootAt(game, bumper.x, bumper.y + bumper.radius + 11)
  assert.equal(game.bumperMask, 7)
  assert.equal(game.balls.length, 1)
  finishRamp(game)
  assert.equal(game.balls.length, 1)
  game.liveTicks = 20 * 120
  finishRamp(game)
  assert.equal(game.balls.length, 3)
  assert.equal(game.bumperMask, 0)
})

test('practice keeps serving after three drains and 300 seconds without a replay', () => {
  const game = createPinballGame({ practice: true })
  game.tick = 300 * 120
  for (let n = 0; n < 8; n++) shootAt(game, 50, 704)
  assert.equal(game.ballNumber, 9)
  assert.equal(game.status, 'playing')
  assert.equal(pinballReplay(game), null)
  assert.equal(validPinballScore(10_000_000), true)
  assert.equal(validPinballScore(10_000_001), false)
})

test('guardian chain uses unique distances, three ramps, three phases and a five-ball final', () => {
  const game = createPinballGame()
  const wake = () => {
    game.liveTicks = game.nextBoss
    game.slowUntil = 0
    shootAt(game, 260, 590)
    assert.equal(game.boss.index, game.victories)
    assert.equal(guardianPosition(game).y, 482)
  }
  const strike = () => {
    game.tick += 120
    game.slowUntil = 0
    const { x, y, radius } = guardianPosition(game)
    shootAt(game, x, y + radius + 10)
  }
  wake()
  for (const target of [PINBALL_TARGETS[0], ...PINBALL_TARGETS]) {
    game.tick += 120
    shootAt(game, target.x, target.y + 17)
  }
  assert.equal(game.victories, 1)
  assert.equal(game.boss, null)
  wake()
  for (let i = 0; i < 3; i++) finishRamp(game)
  assert.equal(game.victories, 2)
  wake()
  assert.equal(game.balls.length, 3)
  for (let i = 0; i < 3; i++) strike()
  assert.equal(game.victories, 3)
  wake()
  assert.equal(game.balls.length, 5)
  finishRamp(game)
  assert.equal(game.boss.progress, 100)
  for (let i = 0; i < 4; i++) strike()
  assert.equal(game.boss.progress, 900)
  finishRamp(game)
  assert.equal(game.victories, 4)
  assert.equal(game.boss, null)
  game.comboUntil = 0
  assert.equal(pinballMultiplier(game), 10)
})
