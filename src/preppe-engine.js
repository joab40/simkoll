export const PREPPE_ARENA = { x: 1150, y: 860 }

const STEP = 1 / 60
const TRAIL_SPACING = 7
const START_MASS = 22
const MIN_MASS = 11
const MAX_MASS = 225
const CRUISE_SPEED = 122
const BOOST_SPEED = 214
const PEARL_COUNT = 330
const TAU = Math.PI * 2
const RIVALS = ['Virvel', 'Nori', 'Korall', 'Skimmer', 'Bris', 'Tångis', 'Svalla', 'Pärla', 'Ström', 'Glitt', 'Laguna']
const NEARBY_STARTS = [[280, 145, 2.86, 33], [-250, -150, -.16, 53], [185, -240, -.12, 30]]

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const angleDelta = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))
const lengthFor = (mass) => 37 + mass * 3.25
const radiusFor = (mass) => 8.6 + Math.sqrt(mass) * .85
const distanceSquared = (x, y, point) => (x - point.x) ** 2 + (y - point.y) ** 2

function inPool(x, y, margin = 0) {
  return (x / (PREPPE_ARENA.x - margin)) ** 2 + (y / (PREPPE_ARENA.y - margin)) ** 2 < 1
}

function poolPoint(random) {
  const angle = random() * TAU
  const radius = Math.sqrt(random()) * .95
  return { x: Math.cos(angle) * radius * PREPPE_ARENA.x, y: Math.sin(angle) * radius * PREPPE_ARENA.y }
}

function pearlAt(round, point) {
  const large = round.random() < .18
  return { ...point, kind: 'pearl', radius: large ? 5.2 : 3.5, value: large ? 2 : 1, color: Math.floor(round.random() * 4) }
}

function eel(id, name, x, y, heading, mass) {
  const length = lengthFor(mass)
  const trail = []
  for (let distance = -Math.ceil(length / TRAIL_SPACING + 3) * TRAIL_SPACING; distance <= 0; distance += TRAIL_SPACING) {
    trail.push({ x: x + Math.cos(heading) * distance, y: y + Math.sin(heading) * distance, distance })
  }
  return {
    id, name, x, y, heading, aim: heading, mass, length, radius: radiusFor(mass), trail, distance: 0,
    speed: CRUISE_SPEED, score: 0, alive: true, boosting: false, wantsBoost: false,
    thinkAt: 0, wakeAt: 0, respawnAt: 0,
  }
}

function spawnRival(round, index) {
  const initial = round.time === 0 && NEARBY_STARTS[index]
  if (initial) return eel(index + 1, RIVALS[index], ...initial)

  for (let attempt = 0; attempt < 18; attempt++) {
    const point = poolPoint(round.random)
    if (inPool(point.x, point.y, 135) && distanceSquared(point.x, point.y, round.player) > 360 ** 2 &&
      round.rivals.every(other => !other.alive || distanceSquared(point.x, point.y, other) > 195 ** 2) &&
      !hitsEel(point.x, point.y, 30, round.player)) {
      const heading = Math.atan2(-point.y, -point.x) + (round.random() - .5) * 1.25
      return eel(index + 1, RIVALS[index], point.x, point.y, heading, 21 + round.random() * 38)
    }
  }
  return { alive: false, respawnAt: round.time + .75 }
}

export function createPreppeRound(random = Math.random) {
  const round = {
    random, time: 0, stepRemainder: 0, player: eel(0, 'Preppe', -35, 18, -.21, START_MASS),
    rivals: [], pearls: [], loose: [], gold: null, nextGold: 8, over: null, bonus: null,
  }
  for (let index = 0; index < RIVALS.length; index++) round.rivals.push(spawnRival(round, index))
  round.pearls = Array.from({ length: PEARL_COUNT }, () => pearlAt(round, poolPoint(random)))
  // Soft opening into a short trail of pearls so the first turn has a clear target.
  for (let index = 0; index < 7; index++) {
    const x = 25 + index * 36
    round.pearls[index] = pearlAt(round, { x, y: -Math.sin(index * .47) * 43 + (random() - .5) * 12 })
  }
  return round
}

export function preppeBodyRadius(eel, fromHead) {
  const taper = clamp((eel.length - fromHead) / (eel.radius * 2.45), 0, 1)
  return eel.radius * (.23 + .77 * Math.sqrt(taper))
}

function hitsEel(x, y, radius, other) {
  const reach = other.length + radius + other.radius
  if (Math.abs(other.x - x) > reach || Math.abs(other.y - y) > reach) return false
  if (distanceSquared(x, y, other) < (radius + other.radius * .84) ** 2) return true
  for (let index = other.trail.length - 1; index >= 0; index--) {
    const point = other.trail[index]
    const fromHead = other.distance - point.distance
    if (fromHead > other.length) break
    if (distanceSquared(x, y, point) < (radius + preppeBodyRadius(other, fromHead) * .84) ** 2) return true
  }
  return false
}

function steerRival(round, rival, eels) {
  rival.thinkAt = round.time + .16 + round.random() * .15
  const nearWall = !inPool(rival.x, rival.y, 142)
  const distanceToPlayer = distanceSquared(rival.x, rival.y, round.player)
  const canCut = round.time > 4 && rival.id % 3 === 1 && distanceToPlayer > 120 ** 2 && distanceToPlayer < 330 ** 2
  let aim = rival.aim + (round.random() - .5) * .74
  if (nearWall) aim = Math.atan2(-rival.y, -rival.x)
  else if (canCut) {
    const player = round.player
    aim = Math.atan2(player.y + Math.sin(player.heading) * 74 - rival.y, player.x + Math.cos(player.heading) * 74 - rival.x)
  } else {
    let best = 400 ** 2
    const food = round.gold ? [...round.pearls, ...round.loose, round.gold] : [...round.pearls, ...round.loose]
    for (const pearl of food) {
      if (pearl.from === rival.id) continue
      const distance = distanceSquared(rival.x, rival.y, pearl)
      if (distance > 400 ** 2 || distance < 8 ** 2) continue
      const heading = Math.atan2(pearl.y - rival.y, pearl.x - rival.x)
      const cost = distance * (1 + Math.abs(angleDelta(heading - rival.heading))) / Math.sqrt(pearl.value)
      if (cost < best) { best = cost; aim = heading }
    }
  }
  const turn = clamp(angleDelta(aim - rival.heading), -1.6, 1.6)
  let lowestRisk = Infinity
  for (const offset of [turn, 0, -.54, .54, -1.08, 1.08, -1.63, 1.63]) {
    const direction = rival.heading + offset
    let risk = Math.abs(turn - offset) + Math.abs(offset) * .12
    for (const ahead of [48, 96]) {
      const x = rival.x + Math.cos(direction) * ahead
      const y = rival.y + Math.sin(direction) * ahead
      if (!inPool(x, y, rival.radius + 22)) risk += 9
      if (eels.some(other => other !== rival && hitsEel(x, y, rival.radius * .8 + 5, other))) risk += 5
    }
    if (risk < lowestRisk) { lowestRisk = risk; rival.aim = direction }
  }
  rival.wantsBoost = canCut && lowestRisk < .78 && Math.abs(turn) < .7
}

function dropPearl(round, point, value, color, from) {
  if (!inPool(point.x, point.y, 14)) return
  if (round.loose.length >= 180) round.loose.shift()
  round.loose.push({
    x: point.x, y: point.y, kind: 'wake', value, color, from,
    radius: value > 1 ? 5.4 : 3, expires: round.time + 16,
  })
}

function moveEel(round, eel) {
  eel.boosting = eel.wantsBoost && eel.mass > MIN_MASS
  if (eel.boosting) {
    eel.mass = Math.max(MIN_MASS, eel.mass - 4.5 * STEP)
    if (round.time >= eel.wakeAt) {
      dropPearl(round, eel.trail[0], 1, eel.id % 4, eel.id)
      eel.wakeAt = round.time + .46
    }
  }
  eel.length += (lengthFor(eel.mass) - eel.length) * .13
  eel.radius += (radiusFor(eel.mass) - eel.radius) * .1
  const speed = eel.boosting ? BOOST_SPEED : CRUISE_SPEED - (eel.id ? 13 : 0)
  eel.speed += (speed - eel.speed) * (eel.boosting ? .17 : .13)
  const limit = (5.0 - (eel.radius - 8) * .10 - (eel.speed - 108) * .009) * STEP
  eel.heading = angleDelta(eel.heading + clamp(angleDelta(eel.aim - eel.heading), -limit, limit))
  const move = eel.speed * STEP
  const x = eel.x + Math.cos(eel.heading) * move
  const y = eel.y + Math.sin(eel.heading) * move
  const distance = eel.distance + move
  const sampleDistance = eel.trail.at(-1).distance + TRAIL_SPACING
  if (distance >= sampleDistance) {
    const fraction = (sampleDistance - eel.distance) / move
    eel.trail.push({ x: eel.x + (x - eel.x) * fraction, y: eel.y + (y - eel.y) * fraction, distance: sampleDistance })
  }
  eel.x = x
  eel.y = y
  eel.distance = distance
  while (eel.trail[1].distance < distance - eel.length - 28) eel.trail.shift()
}

function collect(eel, pearl, round) {
  eel.score = Math.min(100000, eel.score + pearl.value)
  eel.mass = Math.min(MAX_MASS, eel.mass + pearl.value * (pearl.kind === 'gold' ? 1.9 : 1.25))
  if (eel === round.player && pearl.kind === 'gold') round.bonus = { type: 'gold', until: round.time + 1.65 }
}

function collectNearby(round, eel) {
  const touches = (pearl) => pearl.from !== eel.id && distanceSquared(eel.x, eel.y, pearl) <= (eel.radius + pearl.radius + 3) ** 2
  for (let index = 0; index < round.pearls.length; index++) {
    const pearl = round.pearls[index]
    if (touches(pearl)) {
      collect(eel, pearl, round)
      round.pearls[index] = pearlAt(round, poolPoint(round.random))
    }
  }
  for (let index = round.loose.length - 1; index >= 0; index--) {
    const pearl = round.loose[index]
    if (pearl.expires > round.time && touches(pearl)) {
      collect(eel, pearl, round)
      round.loose.splice(index, 1)
    }
  }
  if (round.gold && touches(round.gold)) {
    collect(eel, round.gold, round)
    round.gold = null
    round.nextGold = round.time + 9 + round.random() * 7
  }
}

function step(round, input) {
  round.time += STEP
  for (let index = 0; index < round.rivals.length; index++) {
    const rival = round.rivals[index]
    if (!rival.alive && rival.respawnAt <= round.time) round.rivals[index] = spawnRival(round, index)
  }
  const eels = [round.player, ...round.rivals.filter(rival => rival.alive)]
  if (!round.gold && round.time >= round.nextGold) {
    const angle = round.player.heading + (round.random() - .5) * 2.4
    const x = round.player.x + Math.cos(angle) * 245
    const y = round.player.y + Math.sin(angle) * 245
    const point = inPool(x, y, 80) ? { x, y } : poolPoint(round.random)
    round.gold = { ...point, kind: 'gold', radius: 8.5, value: 5, color: 1 }
  }
  while (round.loose[0]?.expires <= round.time) round.loose.shift()

  const player = round.player
  if (Number.isFinite(input.angle)) player.aim = input.angle
  player.wantsBoost = Boolean(input.boost)
  for (const rival of eels.slice(1)) if (rival.thinkAt <= round.time) steerRival(round, rival, eels)
  for (const eel of eels) moveEel(round, eel)

  // Evaluate heads together so the result of a head-on encounter is independent of actor order.
  const crashes = new Map()
  for (const eel of eels) {
    if (!inPool(eel.x, eel.y, eel.radius * .75)) { crashes.set(eel, null); continue }
    const obstacle = eels.find(other => other !== eel && hitsEel(eel.x, eel.y, eel.radius * .78, other))
    if (obstacle) crashes.set(eel, obstacle)
  }
  for (const [eel, obstacle] of crashes) {
    eel.alive = false
    eel.boosting = false
    if (eel === player) {
      round.over = obstacle ? { cause: 'rival', rival: obstacle.name } : { cause: 'edge' }
      continue
    }
    eel.respawnAt = round.time + 2.6 + round.random() * 1.4
    dropPearl(round, eel, 2, eel.id % 4)
    for (let index = eel.trail.length - 3; index >= 0; index -= 3) {
      const point = eel.trail[index]
      if (eel.distance - point.distance > eel.length) break
      dropPearl(round, point, 2, eel.id % 4)
    }
    if (obstacle && !crashes.has(obstacle)) {
      collect(obstacle, { value: 5, kind: 'cutoff' }, round)
      if (obstacle === player) round.bonus = { type: 'cutoff', until: round.time + 1.65 }
    }
  }
  for (const eel of eels) if (eel.alive) collectNearby(round, eel)
}

export function advancePreppe(round, seconds, input = {}) {
  if (round.over) return
  round.stepRemainder += clamp(seconds, 0, .1)
  while (round.stepRemainder + 1e-9 >= STEP && !round.over) {
    step(round, input)
    round.stepRemainder -= STEP
  }
}

export function preppeRoundView(round) {
  const player = round.player
  const rivals = round.rivals.filter(eel => eel.alive)
  return {
    score: player.score, place: 1 + rivals.filter(eel => eel.mass > player.mass).length, entrants: rivals.length + 1,
    energy: Math.round(clamp((player.mass - MIN_MASS) / 15, 0, 1) * 100),
    boosting: player.boosting, nearEdge: !inPool(player.x, player.y, 120), result: round.over,
    bonus: round.bonus?.until > round.time ? round.bonus.type : null,
  }
}
