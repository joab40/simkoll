import { REPLAY_FEEDS, REPLAY_ROUTES, ORBIT_FEEDS, ALL_ROUTES, ICE_INDEX, LEGACY_LOOPS, PREVIOUS_LOOPS, PREVIOUS_ROUTES, PINBALL_POP_BUMPERS, placeBallOnPinballLoop } from './pinball-loops.js'

export const PINBALL_KEY = 'norrland'
export const PINBALL_WIDTH = 560
export const PINBALL_HEIGHT = 810
export const PINBALL_STEP = 1 / 120
export const PINBALL_ROUND_SECONDS = 300
export const PINBALL_BALLS = 3
export const PINBALL_MAX_SCORE = 10_000_000
// Scores are stored in hundreds of points, including older records.
export const pinballPoints = score => score * 100
export const PINBALL_REPLAY_VERSION = 14
export const PINBALL_LEFT = 0
export const PINBALL_RIGHT = 1
export const PINBALL_LAUNCH = 2
export const PINBALL_NUDGE = 3

const ticks = seconds => Math.round(seconds / PINBALL_STEP)
const maxTicks = ticks(PINBALL_ROUND_SECONDS)
const maxInputs = 8000
const ballRadius = 9
const maxSpeed = 1700
const allDistances = 0b11111
const allBumpers = 0b111
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const length = (x, y) => Math.sqrt(x * x + y * y)

const legacyRails = [
  [[184, 808], [122, 797], [68, 760], [36, 704], [23, 620], [23, 250], [33, 176], [64, 106], [113, 56], [172, 28],
    [385, 28], [446, 53], [492, 88], [526, 135], [538, 184], [539, 795]],
  [[496, 797], [496, 270], [500, 207]],
  [[42, 599], [59, 654], [108, 694], [166, 718]],
  [[480, 599], [465, 654], [420, 693], [362, 718]],
  [[112, 316], [90, 296], [73, 264], [67, 222], [79, 181], [106, 138], [146, 104]],
  [[413, 315], [436, 295], [453, 261], [459, 218], [446, 176], [420, 138], [383, 103]],
  [[368, 807], [430, 791], [472, 754], [492, 711]],
]

const legacySlings = [
  [[72, 528], [145, 636], [88, 615], [72, 528]],
  [[454, 528], [382, 636], [440, 615], [454, 528]],
]

const versionThreeRails = [
  legacyRails[0], legacyRails[1],
  [[66, 565], [66, 620], [78, 652], [107, 684], [158, 719]],
  [[453, 565], [453, 620], [442, 652], [415, 684], [371, 719]],
  ...legacyRails.slice(4),
]

// Narrow the mouth only, keeping the full runout below it.
export const PINBALL_RAILS = versionThreeRails.map((rail, index) => {
  if (index === 2) return [[61, 565], [65, 596], ...rail.slice(1)]
  if (index === 3) return [[458, 565], [454, 596], ...rail.slice(1)]
  return rail
})

const straightSlings = [
  [[107, 532], [166, 652], [108, 614], [107, 532]],
  [[416, 532], [363, 652], [413, 614], [416, 532]],
]

// Safari and Node may round native trig differently. Tiny deviations grow
// with each bounce. From replay v14 use identical arithmetic on both sides.
// Reduce to [-pi/2, pi/2] before evaluating the sine series through x^15.
function replaySin(angle) {
  const halfTurns = Math.round(angle / Math.PI)
  const x = angle - halfTurns * Math.PI
  const square = x * x
  let sum = 1
  for (let n = 15; n >= 3; n -= 2) sum = 1 - square * sum / (n * (n - 1))
  return (halfTurns % 2 ? -x : x) * sum
}
const replayCos = angle => replaySin(angle + Math.PI / 2)

// Same rounded outline for the rubber contact surface and both renderers.
function slingOutline(side, compact, stable = false) {
  const rim = Array.from({ length: 36 }, (_, i) => {
    const angle = i * Math.PI / 18
    const along = stable ? replaySin(angle) : Math.sin(angle)
    const across = stable ? replayCos(angle) : Math.cos(angle)
    if (compact) return [264 + side * (-148 + 17 * across + 11 * along), 603 + 40 * along - 6 * across]
    return [264 + side * (-136 + 21 * across + 21 * along), 594 + 51 * along - 9 * across]
  })
  return [...rim, rim[0]]
}
export const PINBALL_SLINGS = [1, -1].map(side => slingOutline(side, true, true))
const wideSlings = [1, -1].map(side => slingOutline(side, false))

export const PINBALL_BUMPERS = [
  { x: 153, y: 233, radius: 32, label: 'START', color: '#67f5e0' },
  { x: 264, y: 181, radius: 35, label: 'VÄNDNING', color: '#ffd36f' },
  { x: 374, y: 236, radius: 32, label: 'UNDER', color: '#b7a3ff' },
]
export const PINBALL_JACKPOT = { x: 264, y: 95, radius: 25 }
export const PINBALL_TARGETS = [
  { x: 114, y: 373, slope: 8, label: '50 m' },
  { x: 189, y: 399, slope: 5, label: '100 m' },
  { x: 264, y: 415, slope: 0, label: '200 m' },
  { x: 339, y: 399, slope: -5, label: '400 m' },
  { x: 414, y: 373, slope: -8, label: '800 m' },
]
export const PINBALL_ORBITS = [{ x: 50, y: 211 }, { x: 476, y: 207 }]

const railSegments = (rails, radius) => rails.flatMap(path =>
  path.slice(1).map(([x2, y2], index) => {
    const [x1, y1] = path[index]
    return { x1, y1, x2, y2, radius }
  }),
)
const legacyWalls = railSegments(legacyRails, 4)
const legacySlingWalls = railSegments(legacySlings, 5)
const versionThreeWalls = railSegments(versionThreeRails, 4)
const walls = railSegments(PINBALL_RAILS, 4)
const oldSlings = railSegments(straightSlings, 5)
const slings = railSegments(PINBALL_SLINGS, 4)
const previousSlings = railSegments([1, -1].map(side => slingOutline(side, true)), 4)
const versionSixSlings = railSegments(wideSlings, 4)
const targetSegments = PINBALL_TARGETS.map(({ x, y, slope }) =>
  ({ x1: x - 22, y1: y - slope / 2, x2: x + 22, y2: y + slope / 2, radius: 6 }),
)

const newBall = (x, y, vx = 0, vy = 0, parked = false) => ({ x, y, vx, vy, spin: 0, angle: 0, parked, still: 0 })
const parkedBall = () => newBall(518, 749, 0, 0, true)
const newFlipper = (x, direction, version) => ({ x, y: 720, direction, stable: version >= 14, length: version >= 11 ? 82 : version === 10 ? 84 : version === 9 ? 86 : 79, lift: 0, delta: 0, triggerUntil: 0 })

export function createPinballGame({ record = true, practice = false, replayVersion = PINBALL_REPLAY_VERSION } = {}) {
  return {
    practice, tick: 0, remainder: 0, status: 'playing', score: 0, ballNumber: 1, balls: [parkedBall()],
    flippers: [newFlipper(replayVersion >= 3 ? 158 : 166, 1, replayVersion), newFlipper(replayVersion >= 3 ? 371 : 363, -1, replayVersion)], controls: [false, false, false, false],
    chargeAt: null, saveUntil: 0, saveUsed: false, tilt: 0, tiltedAt: null, lastNudge: -Infinity,
    bumperMask: 0, targetMask: 0, orbitMask: 0, multiballs: 0, midnightRuns: 0, diamondRuns: 0,
    liveTicks: 0, distanceMask: 0,
    boss: null, victories: 0, nextBoss: ticks(12), multiballReadyAt: ticks(20),
    rampTimes: ALL_ROUTES.map(() => null),
    snowHits: 0, iceUntil: 0, rushUntil: 0, iceRuns: 0,
    lastOrbit: null, replayVersion, loopCounts: ALL_ROUTES.map(() => 0),
    feeds: replayVersion >= 14 ? REPLAY_FEEDS : ORBIT_FEEDS,
    routes: replayVersion >= 14 ? REPLAY_ROUTES : replayVersion >= 8 ? ALL_ROUTES : replayVersion >= 6 ? PREVIOUS_ROUTES : replayVersion >= 3 ? PREVIOUS_LOOPS : LEGACY_LOOPS,
    midnightUntil: 0, diamondUntil: 0, streak: 0, maxMultiplier: 1, comboUntil: 0, slowUntil: 0,
    events: [], lastHit: new Map(), inputs: record ? [] : null,
  }
}

export const validPinballScore = score => Number.isSafeInteger(score) && score > 0 && score <= PINBALL_MAX_SCORE
export const pinballReady = game => game.status === 'playing' && game.balls.length === 1 && game.balls[0].parked
export const pinballCharge = game => game.chargeAt == null ? 0 : clamp((game.tick - game.chargeAt) / ticks(1.15), 0, 1)
export const GUARDIANS = [
  { name: 'Bjärven', goal: 5, reward: 2, color: '#ff5037', task: 'Tänd fem olika distanser' },
  { name: 'Frostjätten', goal: 3, reward: 3, color: '#47caff', task: 'Kör tre ramper' },
  { name: 'Storsjöodjuret', goal: 3, reward: 5, color: '#1bf7b8', task: 'Träffa det rörliga odjuret' },
  { name: 'Ragnarök', goal: 1000, reward: 10, color: '#ec74ff', task: 'Träffa draken eller kör ramper' },
]
export const pinballMultiplier = game => (GUARDIANS[game.victories - 1]?.reward ?? 1) *
  (game.tick < game.comboUntil ? Math.min(6, 1 + Math.floor(game.streak / 2)) : 1)

export function guardianPosition(game) {
  const boss = game.boss
  if (!boss) return null
  const age = (game.liveTicks - boss.start) * PINBALL_STEP
  if (boss.index < 2) {
    const fly = clamp((age - 1.4) / .95, 0, 1)
    return { x: 264, y: 482 - 387 * fly * fly * (3 - 2 * fly), radius: 34 }
  }
  const phase = boss.index === 2 ? boss.progress : 2
  const t = Math.max(0, age - 1.4)
  const sin = game.replayVersion >= 14 ? replaySin : Math.sin
  return { x: 264 + (78 + phase * 15) * sin(t * (1.45 + phase * .42)),
    y: 482 + 18 * sin(t * 3), radius: boss.index === 3 ? 36 : 32 - phase * 4 }
}

function startGuardian(game) {
  const index = game.victories
  game.boss = { index, start: game.liveTicks, progress: 0, mask: 0, immuneUntil: game.tick + ticks(.75) }
  if (index >= 2) activateMultiball(game, index === 3 ? 5 : 3)
  emit(game, 'guardian', 264, 482)
}

function damageGuardian(game, damage, x, y) {
  const boss = game.boss
  boss.progress += damage
  if (boss.progress < GUARDIANS[boss.index].goal) {
    emit(game, 'wound', x, y)
    return
  }
  game.boss = null
  game.victories++
  game.nextBoss = game.liveTicks + ticks(8)
  const bonus = [500, 1000, 10000, 25000][boss.index]
  scoreHit(game, 'victory' + boss.index, 'victory', x, y, bonus)
  game.slowUntil = game.tick + ticks(.65)
}

function rampCleared(game, ball) {
  if (game.replayVersion < 12) return
  if (game.boss?.index === 1) damageGuardian(game, 1, ball.x, ball.y)
  else if (game.boss?.index === 3) damageGuardian(game, 100, ball.x, ball.y)
  if (game.bumperMask === allBumpers && game.liveTicks >= game.multiballReadyAt && game.balls.length === 1) activateMultiball(game)
}
// An occupied ramp always stays on the table until its ball exits.
export const iceJackpotLit = game => game.replayVersion >= 13 && game.tick < game.iceUntil

export function iceRampOpen(game) {
  if (game.replayVersion >= 13) return false
  const riding = game.balls.find(ball => ball.loop?.id === 0 || ball.loop?.id === ICE_INDEX)
  return riding ? riding.loop.id === ICE_INDEX : game.tick < game.iceUntil
}

export function doubleChance(game) {
  if (!game.lastOrbit) return null
  const remaining = ticks(12) - (game.tick - game.lastOrbit.tick)
  return remaining >= 0 ? { next: 3 - game.lastOrbit.id, seconds: Math.ceil(remaining * PINBALL_STEP) } : null
}

export const pinballMode = game => game.tick < game.diamondUntil ? 'diamond' : game.tick < game.midnightUntil ? 'midnight'
  : game.balls.length > 1 ? 'multiball' : 'aurora'

export function pinballFlipperTip(flipper) {
  const y = 27 - flipper.lift * 69
  const x = Math.sqrt(flipper.length ** 2 - y * y) * flipper.direction
  return { x: flipper.x + x, y: flipper.y + y }
}

function emit(game, type, x, y, points = 0, loopId) {
  if (!game.inputs) return
  const event = { type, x, y, points }
  if (loopId) event.loopId = loopId
  game.events.push(event)
}

function launch(game) {
  const charge = pinballCharge(game)
  game.chargeAt = null
  const ball = game.balls[0]
  ball.parked = false
  ball.inChute = true
  ball.launchPower = charge
  ball.vy = -(1060 + charge * 485)
  ball.vx = 0
  if (!game.saveUsed) game.saveUntil = game.tick + ticks(game.replayVersion >= 3 ? 2.5 : 6)
  emit(game, 'launch', ball.x, ball.y)
}

function nudge(game) {
  if (pinballReady(game) || game.tiltedAt !== null || game.tick - game.lastNudge < ticks(.2)) return
  game.lastNudge = game.tick
  game.tilt += .41
  if (game.tilt >= 1) {
    game.tiltedAt = game.tick
    game.tilt = 1
    game.comboUntil = game.tick
    emit(game, 'tilt', PINBALL_WIDTH / 2, PINBALL_HEIGHT / 2)
    return
  }
  for (const ball of game.balls) {
    ball.vy -= 160
    ball.vx += ball.x < 264 ? 52 : -52
  }
  emit(game, 'nudge', 264, 700)
}

export function setPinballControl(game, control, down) {
  if (game.status !== 'playing' || game.controls[control] === down) return
  if (!game.practice && game.inputs && game.inputs.length <= maxInputs) game.inputs.push([game.tick, control, Number(down)])
  game.controls[control] = down
  if (control < PINBALL_LAUNCH && down) game.flippers[control].triggerUntil = game.tick + ticks(.065)
  if (control === PINBALL_NUDGE && down) nudge(game)
  if (control === PINBALL_LAUNCH && pinballReady(game)) {
    if (down) game.chargeAt = game.tick
    else if (game.chargeAt !== null) launch(game)
  }
}

function scoreHit(game, id, type, x, y, points, loopId) {
  if (game.tiltedAt !== null || game.tick - (game.lastHit.get(id) ?? -Infinity) < ticks(.36)) return false
  game.lastHit.set(id, game.tick)
  game.streak = game.tick < game.comboUntil ? game.streak + 1 : 1
  game.comboUntil = game.tick + ticks(4)
  const multiplier = pinballMultiplier(game)
  game.maxMultiplier = Math.max(game.maxMultiplier, multiplier)
  const modeBonus = game.tick < game.rushUntil ? 4 : game.tick < game.diamondUntil ? 3 : game.tick < game.midnightUntil ? 2 : 1
  const earned = Math.min(points * multiplier * modeBonus, (game.replayVersion >= 12 ? PINBALL_MAX_SCORE : 100000) - game.score)
  game.score += earned
  emit(game, type, x, y, earned, loopId)
  if (game.streak === 10) {
    game.slowUntil = game.tick + ticks(.42)
    emit(game, 'combo', x, y)
  }
  return true
}

function activateMultiball(game, count = 3) {
  game.bumperMask = 0
  if (game.balls.length >= count) return
  const extra = [newBall(207, 296, -260, -390), newBall(319, 296, 260, -390),
    newBall(127, 411, 205, -470), newBall(401, 411, -205, -470)]
  game.balls.push(...extra.slice(0, count - game.balls.length))
  game.multiballReadyAt = game.liveTicks + ticks(25)
  game.multiballs += 1
  game.slowUntil = game.tick + ticks(.62)
  emit(game, 'multiball', 264, 281)
}

function onTarget(target, x, y) {
  return ((x - target.x) / 28) ** 2 + ((y - target.y) / 16) ** 2 <= 1
}

const versionSevenSteps = [
  { index: 3, distances: 2 },
  { index: 4, distances: 3 },
  { index: 0, distances: 5 },
]

export const RAMP_STEPS = [
  { index: 3, distances: 3, seconds: 15 },
  { index: 4, distances: 5, seconds: 35 },
]

function unlockPasses(game) {
  const count = PINBALL_TARGETS.filter((_, n) => game.distanceMask & (1 << n)).length
  for (const { index, distances, seconds } of RAMP_STEPS) {
    if (game.rampTimes[index] !== null || count < distances || game.liveTicks < ticks(seconds)) continue
    const route = game.routes[index]
    game.rampTimes[index] = game.tick
    emit(game, 'ramp', route.entry.x, route.entry.y, 0, route.id)
  }
}

export function rampProgress(game, index) {
  // Keep the old centre routes only for score verification of earlier games.
  if (game.replayVersion >= 13 && (index === 0 || index === ICE_INDEX)) return 0
  if (game.replayVersion >= 8) {
    if (index === 1 || index === 2 || game.balls.some(ball => ball.loop?.id === index)) return 1
    if (game.boss && (index === 0 || index === ICE_INDEX) && game.liveTicks - game.boss.start < ticks(2.4)) return 0
    if (index === ICE_INDEX) return iceRampOpen(game) ? clamp((game.tick - game.iceUntil + ticks(20)) / ticks(1), 0, 1) : 0
    if (index === 0) {
      if (iceRampOpen(game) || game.tick >= game.midnightUntil) return 0
      return clamp((game.tick - game.midnightUntil + ticks(24)) / ticks(1.5), 0, 1)
    }
    const start = game.rampTimes[index]
    return start == null ? 0 : clamp((game.tick - start) / ticks(1.8), 0, 1)
  }
  if (index === ICE_INDEX) return Number(iceRampOpen(game))
  if (index === 0 && iceRampOpen(game)) return 0
  if (game.replayVersion < 7 || index === 1 || index === 2) return 1
  const start = game.rampTimes[index]
  return start == null ? 0 : Math.min(1, (game.tick - start) / ticks(.65))
}

function hitTarget(game, index) {
  const { x, y } = PINBALL_TARGETS[index]
  if (!scoreHit(game, 'target' + index, 'target', x, y, 9 + index * 2)) return
  if (game.boss?.index === 0 && !(game.boss.mask & (1 << index))) {
    game.boss.mask |= 1 << index
    damageGuardian(game, 1, x, y)
  }
  game.targetMask |= 1 << index
  if (game.replayVersion >= 8) {
    game.distanceMask |= 1 << index
    unlockPasses(game)
  } else if (game.replayVersion === 7) {
    const count = PINBALL_TARGETS.filter((_, n) => game.targetMask & (1 << n)).length
    for (const step of versionSevenSteps) {
      if (count < step.distances || game.rampTimes[step.index] !== null) continue
      game.rampTimes[step.index] = game.tick
      const route = game.routes[step.index]
      emit(game, 'ramp', route.entry.x, route.entry.y, 0, route.id)
    }
  }
  if (game.targetMask !== allDistances) return
  game.midnightRuns += 1
  game.midnightUntil = game.tick + ticks(24)
  game.slowUntil = game.tick + ticks(.65)
  game.targetMask = 0
  emit(game, 'midnight', x, y)
}

function hitJackpot(game) {
  if (!scoreHit(game, 'jackpot', 'jackpot', PINBALL_JACKPOT.x, PINBALL_JACKPOT.y, game.balls.length > 1 ? 140 : 44)) return
  if (iceJackpotLit(game)) {
    game.iceUntil = 0
    game.iceRuns++
    game.rushUntil = game.tick + ticks(12)
    game.slowUntil = game.tick + ticks(.5)
    emit(game, 'isfall', PINBALL_JACKPOT.x, PINBALL_JACKPOT.y)
  }
  if (game.orbitMask !== 0b11) return
  game.orbitMask = 0
  game.diamondRuns += 1
  game.diamondUntil = game.tick + ticks(19)
  game.slowUntil = game.tick + ticks(.72)
  emit(game, 'diamond', PINBALL_JACKPOT.x, PINBALL_JACKPOT.y)
}

function bounce(ball, nx, ny, restitution, boost, surfaceX = 0, surfaceY = 0) {
  const relativeX = ball.vx - surfaceX
  const relativeY = ball.vy - surfaceY
  const normalSpeed = relativeX * nx + relativeY * ny
  if (normalSpeed >= 0) return false
  const impulse = Math.max(-normalSpeed * (1 + restitution), boost - normalSpeed)
  const tangent = (-relativeX * ny + relativeY * nx) * .06
  ball.vx += nx * impulse + ny * tangent
  ball.vy += ny * impulse - nx * tangent
  ball.spin = clamp(ball.spin + tangent / ballRadius, -45, 45)
  return true
}

// Contact near the heel shoots across the table. The tip sends the ball up the near lane.
function shotAngle(along, longBat) {
  // A wider timing window near the pivot lets the player aim across the table.
  if (longBat && along < .48) {
    if (along <= .30) return .746 - .18 * along
    return .692 + (.93 - 1.42 * .48 - .692) * (along - .30) / .18
  }
  return .93 - 1.42 * along
}

// Only show a short sight line when a controlled ball is rolling along a lowered bat.
export function pinballSight(game, ball) {
  if (game.tiltedAt !== null || ball.parked || ball.loop || ball.y < 680 || length(ball.vx, ball.vy) > 245) return null
  const bat = game.flippers[ball.x < 264 ? 0 : 1]
  if (bat.lift > 0) return null
  const x = (ball.x - bat.x) * bat.direction, y = ball.y - bat.y
  const along = x / 74
  const reach = Math.sqrt(bat.length ** 2 - 27 ** 2)
  if (along < .06 || x > reach || Math.abs(y - x * 27 / reach + 19) > 6) return null
  const angle = bat.direction * shotAngle(Math.min(1, along), bat.length > 79)
  return { dx: replaySin(angle) + ball.vx * .09 / (740 + 195 * along), dy: -replayCos(angle) }
}

function collideSegment(ball, { x1, y1, x2, y2, radius }, restitution, boost = 0, flipper = null, controlled = false) {
  const dx = x2 - x1
  const dy = y2 - y1
  const along = clamp(((ball.x - x1) * dx + (ball.y - y1) * dy) / (dx * dx + dy * dy), 0, 1)
  const offsetX = ball.x - x1 - dx * along
  const offsetY = ball.y - y1 - dy * along
  const combined = ballRadius + radius
  const squared = offsetX * offsetX + offsetY * offsetY
  if (squared >= combined * combined || squared < 1e-8) return false
  const distance = Math.sqrt(squared)
  const nx = offsetX / distance
  const ny = offsetY / distance
  ball.x += nx * (combined - distance)
  ball.y += ny * (combined - distance)
  if (!flipper) return bounce(ball, nx, ny, restitution, boost)
  const movingUp = flipper.delta > 0
  if (controlled && ny < -.35) {
    // A rising bat can overlap the departing ball for several simulation ticks.
    if (movingUp && ball.vy <= -380) return false
    if (movingUp && along > .06) {
      const contact = clamp((ball.previousX - flipper.x) * flipper.direction / 74, 0, 1)
      const angle = flipper.direction * shotAngle(contact, flipper.length > 79)
      const speed = (740 + 195 * along) * (flipper.length > 79 ? .92 : 1)
      ball.vx = (flipper.stable ? replaySin(angle) : Math.sin(angle)) * speed + clamp(ball.vx * .09, -45, 45)
      ball.vy = -(flipper.stable ? replayCos(angle) : Math.cos(angle)) * speed
      ball.spin = flipper.direction * (along - .5) * 32
      return true
    }
    if (!movingUp && flipper.lift === 1) {
      // Absorb a return on a held bat. Gravity feeds it into the pocket by the pivot.
      const hit = bounce(ball, nx, ny, .16, 0)
      if (hit) { ball.vx *= .79; ball.vy *= .79 }
      ball.still = 0
      return hit
    }
    if (!movingUp) {
      const hit = bounce(ball, nx, ny, .35, 0)
      if (hit && flipper.lift === 0 && along > .02 && along < .98 && Math.abs(ball.vx) < 145) {
        // Rolling resistance is lower than friction during a hard impact.
        ball.vx += flipper.direction * 3.8
      }
      return hit
    }
  }
  const surfaceY = -flipper.delta * 69 * along / PINBALL_STEP
  const hit = bounce(ball, nx, ny, restitution, movingUp && ny < -.1 ? 490 + 390 * along : 0, 0, surfaceY)
  if (hit && movingUp && ny < 0) ball.vy = Math.min(ball.vy, -350 - along * 420)
  return hit
}

function collideCircle(ball, { x, y, radius }, boost) {
  const dx = ball.x - x
  const dy = ball.y - y
  const combined = ballRadius + radius
  const squared = dx * dx + dy * dy
  if (squared >= combined * combined || squared < 1e-8) return false
  const distance = Math.sqrt(squared)
  const nx = dx / distance
  const ny = dy / distance
  ball.x = x + nx * combined
  ball.y = y + ny * combined
  return bounce(ball, nx, ny, .82, boost)
}

function enterLoop(game, ball, id) {
  if (game.balls.some(other => other.loop?.id === id)) return false
  ball.loop = { id, distance: 0, speed: clamp(length(ball.vx, ball.vy) * .79, 430, 920) }
  ball.still = 0
  placeBallOnPinballLoop(ball, game.routes[id], 0)
  return true
}

function enterFeed(game, ball, side, crossingX) {
  const id = side + 1
  if (game.balls.some(other => other.loop?.id === id)) return false
  const feed = game.feeds[side]
  ball.loop = {
    id, distance: -feed.length, offset: crossingX - feed.entry.x,
    speed: clamp(length(ball.vx, ball.vy) * .89, 590, 840),
  }
  ball.still = 0
  ball.loopHeight = 8
  emit(game, 'rampShot', crossingX, feed.entry.y, 0, game.routes[id].id)
  return true
}

function rollThroughLoop(game, ball) {
  const travel = ball.loop, loop = game.routes[travel.id]
  const oldX = ball.x, oldY = ball.y
  const distance = Math.min(loop.length, travel.distance + travel.speed * PINBALL_STEP)
  if (distance < 0) {
    const feed = game.feeds[travel.id - 1]
    const run = feed.length + distance
    placeBallOnPinballLoop(ball, feed, run)
    ball.x += travel.offset * Math.max(0, 1 - run / 54) ** 2
  } else {
    if (travel.distance < 0) {
      const gate = PINBALL_ORBITS[travel.id - 1]
      if (scoreHit(game, 'orbit' + (travel.id - 1), 'orbit', gate.x, gate.y, 28)) game.orbitMask |= 1 << (travel.id - 1)
    }
    placeBallOnPinballLoop(ball, loop, distance)
  }
  // The climb and return feed into the same ball momentum at the outlet.
  travel.speed = clamp(travel.speed + (ball.previousLoopHeight - ball.loopHeight) * 2.4, 360, 960)
  ball.vx = (ball.x - oldX) / PINBALL_STEP
  ball.vy = (ball.y - oldY) / PINBALL_STEP
  ball.angle += (distance - travel.distance) / ballRadius
  travel.distance = distance
  if (distance < loop.length) return
  const releaseSpeed = game.replayVersion >= 8 ? clamp(travel.speed * .64, 250, 440) : clamp(travel.speed * .77, 300, 555)
  ball.vx = loop.exitX * releaseSpeed
  ball.vy = loop.exitY * releaseSpeed
  ball.loop = null
  if (travel.id === ICE_INDEX) {
    game.iceUntil = 0
    if (scoreHit(game, 'isfall', 'isfall', ball.x, ball.y, loop.bonus)) {
      rampCleared(game, ball)
      game.loopCounts[ICE_INDEX]++
      game.iceRuns++
      game.rushUntil = game.tick + ticks(12)
      game.slowUntil = game.tick + ticks(.5)
    }
    ball.vx = 180
    ball.vy = 360
    return
  }
  if (scoreHit(game, 'loop-' + loop.id, 'loop', ball.x, ball.y, loop.bonus, loop.id)) {
    rampCleared(game, ball)
    game.loopCounts[travel.id] += 1
    if (travel.offset != null) {
      if (doubleChance(game)?.next === travel.id) {
        scoreHit(game, 'auroraDouble', 'auroraDouble', 264, 450, 120)
        game.slowUntil = game.tick + ticks(.36)
        game.lastOrbit = null
      } else game.lastOrbit = { id: travel.id, tick: game.tick }
    }
  }
  if (loop.jackpot) {
    hitJackpot(game)
    ball.vx = ball.x < PINBALL_JACKPOT.x ? -310 : 310
    ball.vy = 350
  }
}

function playBall(game, ball, flipperSegments) {
  if (ball.parked) return
  if (ball.loop) {
    rollThroughLoop(game, ball)
    return
  }
  ball.loopHeight = null
  const controlled = game.replayVersion >= 8
  const relaxed = game.replayVersion >= 9
  ball.vy += (relaxed ? 385 : controlled ? 460 : 590) * PINBALL_STEP
  ball.vx *= .9993
  ball.vy *= .9995
  const speed = length(ball.vx, ball.vy)
  const limit = controlled && !ball.inChute ? (relaxed ? 885 : 980) : maxSpeed
  if (speed > limit) {
    ball.vx *= limit / speed
    ball.vy *= limit / speed
  }
  ball.x += ball.vx * PINBALL_STEP
  ball.y += ball.vy * PINBALL_STEP
  ball.spin *= .997
  ball.angle += (ball.spin + ball.vx / ballRadius) * PINBALL_STEP
  if (ball.inChute && ball.y < 180) {
    ball.inChute = false
    ball.vx = -430 - ball.launchPower * 350
    ball.vy = -320 - ball.launchPower * 360
  }
  const powered = game.tiltedAt === null
  const loopsEnabled = game.replayVersion >= 2
  const modern = game.replayVersion >= 3
  if (loopsEnabled && powered && ball.vy < (relaxed ? -270 : -380)) {
    if (controlled) {
      for (const [side, feed] of game.feeds.entries()) {
        const { x, y } = feed.entry
        if (ball.previousY <= y || ball.y > y) continue
        const crossingX = ball.previousX + (ball.x - ball.previousX) * ((ball.previousY - y) / (ball.previousY - ball.y))
        if (Math.abs(crossingX - x) <= 23 && enterFeed(game, ball, side, crossingX)) return
      }
    }
    for (let index = 0; index < game.routes.length; index++) {
      const { entry, jackpot } = game.routes[index]
      if (index !== 0 && index !== ICE_INDEX && !(jackpot && game.replayVersion >= 5)) continue
      if (ball.previousY <= entry.y || ball.y > entry.y) continue
      // Cross-table shots pass under the raised centre ramp.
      if (relaxed && !jackpot && Math.abs(ball.vx) > -ball.vy * .89) continue
      if (rampProgress(game, index) < 1) continue
      const crossingX = ball.previousX + (ball.x - ball.previousX) * ((ball.previousY - entry.y) / (ball.previousY - ball.y))
      if (Math.abs(crossingX - entry.x) < (jackpot ? 14 : relaxed ? 29 : index === ICE_INDEX ? 28 : 23) && enterLoop(game, ball, index)) return
    }
  }
  const activeWalls = game.replayVersion >= 4 ? walls : modern ? versionThreeWalls : legacyWalls
  for (const wall of activeWalls) collideSegment(ball, wall, .71)
  for (const sling of game.replayVersion >= 14 ? slings : controlled ? previousSlings : game.replayVersion >= 6 ? versionSixSlings : modern ? oldSlings : legacySlingWalls) {
    if (collideSegment(ball, sling, .74, powered ? (controlled ? 225 : 280) : 0) && powered
      && scoreHit(game, ball.x < 264 ? 'sling-left' : 'sling-right', 'sling', ball.x, ball.y, 4)) {
      ball.vy = Math.min(ball.vy, controlled ? -290 : -340)
    }
  }
  for (let index = 0; index < PINBALL_BUMPERS.length; index += 1) {
    const bumper = PINBALL_BUMPERS[index]
    if (collideCircle(ball, bumper, powered ? (relaxed ? 450 : controlled ? 490 : 600) : 0) && scoreHit(game, 'bumper' + index, 'ice', bumper.x, bumper.y, 11)) {
      if (game.replayVersion < 12 || game.balls.length === 1) game.bumperMask |= 1 << index
      if (game.replayVersion < 12 && game.bumperMask === allBumpers) activateMultiball(game)
    }
  }
  if (loopsEnabled) for (const [index, bumper] of PINBALL_POP_BUMPERS.entries()) {
    if (game.boss?.index === 1) {
      collideCircle(ball, bumper, 0)
      continue
    }
    if (!collideCircle(ball, bumper, powered ? (relaxed ? 360 : controlled ? 395 : 495) : 0)) continue
    if (!scoreHit(game, 'pop-' + index, 'pop', bumper.x, bumper.y, 6)) continue
    if (game.replayVersion < 6 || game.tick < game.rushUntil || game.tick < game.iceUntil || iceRampOpen(game)) continue
    if (++game.snowHits === 3) {
      game.snowHits = 0
      game.iceUntil = game.tick + ticks(20)
      emit(game, 'iceOpen', PINBALL_JACKPOT.x, PINBALL_JACKPOT.y)
    }
  }
  if (game.boss?.index >= 2 && game.tick >= game.boss.immuneUntil && powered) {
    const enemy = guardianPosition(game)
    if (collideCircle(ball, enemy, 380) && scoreHit(game, 'guardian', 'strike', enemy.x, enemy.y, 100)) {
      game.boss.immuneUntil = game.tick + ticks(.65)
      damageGuardian(game, game.boss.index === 3 ? 200 : 1, enemy.x, enemy.y)
    }
  }
  if (collideCircle(ball, PINBALL_JACKPOT, powered ? 360 : 0)) hitJackpot(game)
  for (let index = 0; index < targetSegments.length; index += 1) {
    if (!modern) {
      if (collideSegment(ball, targetSegments[index], .68)) hitTarget(game, index)
      continue
    }
    const target = PINBALL_TARGETS[index]
    if (onTarget(target, ball.x, ball.y) && !onTarget(target, ball.previousX, ball.previousY)) hitTarget(game, index)
  }
  for (let index = 0; index < PINBALL_ORBITS.length; index += 1) {
    const orbit = PINBALL_ORBITS[index]
    if (ball.vy < -100 && Math.abs(ball.x - orbit.x) < 16 && Math.abs(ball.y - orbit.y) < 22
      && scoreHit(game, 'orbit' + index, 'orbit', orbit.x, orbit.y, 28)) {
      game.orbitMask |= 1 << index
      if (loopsEnabled && ball.vy < -400 && enterLoop(game, ball, index + 1)) return
      ball.vy -= 170
    }
  }
  for (let index = 0; index < 2; index += 1) {
    if (collideSegment(ball, flipperSegments[index], .79, 0, game.flippers[index], controlled)
      && game.flippers[index].delta > 0 && powered) emit(game, 'flip', ball.x, ball.y)
  }
  ball.still = length(ball.vx, ball.vy) < 19 ? ball.still + 1 : 0
  if (ball.still >= ticks(2)) {
    ball.still = 0
    ball.vx = ball.x < 264 ? 110 : -110
    ball.vy = -218
  }
}

function collideBalls(first, second) {
  const dx = second.x - first.x
  const dy = second.y - first.y
  const distance = length(dx, dy)
  if (distance < .001 || distance >= ballRadius * 2) return
  const nx = dx / distance
  const ny = dy / distance
  const shift = (ballRadius * 2 - distance) / 2
  first.x -= nx * shift
  first.y -= ny * shift
  second.x += nx * shift
  second.y += ny * shift
  const impact = ((first.vx - second.vx) * nx + (first.vy - second.vy) * ny) * .92
  if (impact <= 0) return
  first.vx -= nx * impact
  first.vy -= ny * impact
  second.vx += nx * impact
  second.vy += ny * impact
}

function drain(game) {
  game.lastOrbit = null
  emit(game, 'drain', 264, 780)
  if (game.tick < game.saveUntil && game.tiltedAt === null && !game.saveUsed) {
    game.saveUsed = true
    game.balls = [parkedBall()]
    emit(game, 'saved', 264, 748)
    return
  }
  if (!game.practice && game.ballNumber === PINBALL_BALLS) {
    game.status = 'over'
    return
  }
  game.ballNumber += 1
  game.balls = [parkedBall()]
  game.comboUntil = game.tick
  game.iceUntil = game.rushUntil = game.snowHits = 0
  game.midnightUntil = game.tick
  game.diamondUntil = game.tick
  game.orbitMask = 0
  game.tilt = 0
  game.tiltedAt = null
  game.saveUsed = false
  game.saveUntil = 0
}

function step(game) {
  game.tick += 1
  if (!game.practice && game.tick >= maxTicks) {
    game.status = 'over'
    return
  }
  if (game.tiltedAt === null) game.tilt = Math.max(0, game.tilt - .19 * PINBALL_STEP)
  for (const [index, flipper] of game.flippers.entries()) {
    const raised = game.tiltedAt === null && (game.controls[index] || game.tick <= flipper.triggerUntil)
    const next = clamp(flipper.lift + (raised ? 19 : -15) * PINBALL_STEP, 0, 1)
    if (game.replayVersion >= 8 && flipper.lift === 1 && !raised && game.tiltedAt === null) {
      for (const ball of game.balls) {
        if (Math.abs(ball.x - flipper.x) < 12 && Math.abs(ball.y - (flipper.y - 19)) < 6
          && length(ball.vx, ball.vy) < 55) ball.vx = 104 * flipper.direction
      }
    }
    flipper.delta = next - flipper.lift
    flipper.lift = next
  }
  if (pinballReady(game)) return
  if (game.replayVersion >= 8) {
    game.liveTicks++
    if (game.replayVersion >= 12 && !game.boss && game.victories < GUARDIANS.length &&
        game.liveTicks >= game.nextBoss && game.tiltedAt === null &&
        !game.balls.some(ball => ball.loop?.id === 0 || ball.loop?.id === ICE_INDEX)) startGuardian(game)
    if (RAMP_STEPS.some(step => game.liveTicks === ticks(step.seconds))) unlockPasses(game)
  }
  const segments = game.flippers.map(flipper => {
    const tip = pinballFlipperTip(flipper)
    return { x1: flipper.x, y1: flipper.y, x2: tip.x, y2: tip.y, radius: 9 }
  })
  const ballCount = game.balls.length
  for (let index = 0; index < ballCount; index += 1) {
    const ball = game.balls[index]
    ball.previousX = ball.x
    ball.previousY = ball.y
    ball.previousAngle = ball.angle
    ball.previousLoopHeight = ball.loopHeight
    playBall(game, ball, segments)
  }
  for (let a = 0; a < game.balls.length; a += 1) {
    for (let b = a + 1; b < game.balls.length; b += 1) {
      if (!game.balls[a].loop && !game.balls[b].loop) collideBalls(game.balls[a], game.balls[b])
    }
  }
  for (let index = game.balls.length - 1; index >= 0; index -= 1) {
    const ball = game.balls[index]
    const outlane = game.replayVersion >= 3 && ball.y > 690 && (ball.x < 81 || (ball.x > 443 && ball.x < 496))
    if (outlane || ball.y > PINBALL_HEIGHT + 22 || ball.x < -25 || ball.x > PINBALL_WIDTH + 25) game.balls.splice(index, 1)
    else if (ball.x > 507 && ball.y >= 749 && ball.vy > 0) {
      if (game.replayVersion >= 9 && game.tiltedAt === null) {
        // The launch lane returns the same ball, without renewing the initial ball save.
        Object.assign(ball, { x: 518, y: 749, vx: 0, vy: -1210, launchPower: .4, inChute: true, still: 0 })
        emit(game, 'return', ball.x, ball.y)
      } else if (ball.inChute && game.balls.length === 1) game.balls[index] = parkedBall()
      else game.balls.splice(index, 1)
    }
  }
  if (game.tiltedAt !== null && game.tick - game.tiltedAt >= ticks(4)) game.balls.length = 0
  if (!game.balls.length) drain(game)
}

function pinballStepDuration(game) {
  return PINBALL_STEP * (game.tick < game.slowUntil ? 2.45 : 1)
}

export function pinballFrameFraction(game) {
  return clamp(game.remainder / pinballStepDuration(game), 0, 1)
}

export function advancePinball(game, seconds) {
  let time = game.remainder + clamp(seconds, 0, .1)
  while (game.status === 'playing') {
    const cost = pinballStepDuration(game)
    if (time < cost) break
    time -= cost
    step(game)
  }
  game.remainder = time
}

export function pinballReplay(game) {
  if (game.practice) return null
  return { version: game.replayVersion, ticks: game.tick, inputs: game.inputs }
}

// Scores are recomputed from input changes, in fixed ticks independent of device frame rate.
export function verifyPinballReplay(replay) {
  return verifyPinballResult(replay)?.score ?? null
}

export function verifyPinballResult(replay) {
  if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, PINBALL_REPLAY_VERSION].includes(replay?.version) || !Number.isSafeInteger(replay.ticks)
    || replay.ticks < 1 || replay.ticks > maxTicks || !Array.isArray(replay.inputs)
    || replay.inputs.length < 2 || replay.inputs.length > maxInputs) return null
  let previousTick = -1
  for (const event of replay.inputs) {
    if (!Array.isArray(event) || event.length !== 3 || !event.every(Number.isSafeInteger)) return null
    const [tick, key, state] = event
    if (tick < 0 || tick < previousTick || tick >= replay.ticks || key < 0 || key > 3 || state < 0 || state > 1) return null
    previousTick = tick
  }
  const game = createPinballGame({ record: false, replayVersion: replay.version })
  let next = 0
  while (game.tick < replay.ticks && game.status === 'playing') {
    while (replay.inputs[next]?.[0] === game.tick) {
      const [, key, state] = replay.inputs[next]
      setPinballControl(game, key, Boolean(state))
      next += 1
    }
    step(game)
  }
  return game.tick === replay.ticks && game.status === 'over' && validPinballScore(game.score) ? { score: game.score, victories: game.victories } : null
}
