import { paintGuardian, paintWeather } from './pinball-weather.js'
import {
  PINBALL_BUMPERS, PINBALL_HEIGHT, PINBALL_JACKPOT, PINBALL_ORBITS, PINBALL_RAILS, PINBALL_SLINGS,
  PINBALL_TARGETS, PINBALL_WIDTH, doubleChance, pinballPoints, pinballSight, rampProgress, iceJackpotLit, iceRampOpen, pinballCharge, pinballFlipperTip, pinballFrameFraction, pinballMode, pinballMultiplier,
} from './pinball-engine.js'
import { ORBIT_FEEDS, ALL_ROUTES, PINBALL_POP_BUMPERS } from './pinball-loops.js'
import { poolDecal, paintRaceDisplay, PINBALL_BUMPER_LIGHTS, PINBALL_RAMPS, samplePinballBall } from './pinball-playfield.js'

const PINBALL_ART = '/assets/norrland-pinball'
export const PINBALL_PLAYFIELD_ART = PINBALL_ART + '/pool-print-v2.jpg'
const number = new Intl.NumberFormat('sv-SE')
export const formatPinballScore = score => number.format(pinballPoints(score || 0))

const palettes = {
  aurora: { ink: '#080f1c', steel: '#526787', line: '#76dbfa', accent: '#7deeff', highlight: '#b7a3ff', tint: '#080d1b' },
  multiball: { ink: '#0b1027', steel: '#5465a8', line: '#b4b8ff', accent: '#a7f2ff', highlight: '#cfb4ff', tint: '#171332' },
  midnight: { ink: '#22220e', steel: '#8e6438', line: '#ffe5a7', accent: '#ffe466', highlight: '#ffc071', tint: '#322012' },
  diamond: { ink: '#0a061b', steel: '#49417c', line: '#c4afff', accent: '#fb89df', highlight: '#f1b6ff', tint: '#10071d' },
}

function box(ctx, x, y, w, h, r, color, border) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = color
  ctx.fill()
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.4; ctx.stroke() }
}

function circle(ctx, x, y, r, color) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

function line(ctx, points, width, color) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (const point of points.slice(1)) ctx.lineTo(...point)
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
}

function vertical(ctx, top, bottom, colors) {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom)
  for (const [stop, color] of colors) gradient.addColorStop(stop, color)
  return gradient
}

function text(ctx, label, x, y, size, color, weight = 750) {
  ctx.fillStyle = color
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x, y)
}

function cover(ctx, image, x, y, width, height) {
  if (!image.complete || !image.naturalWidth) return
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const sw = width / scale, sh = height / scale
  ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, width, height)
}

function paintSling(ctx, points, palette) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  points.slice(1).forEach(point => ctx.lineTo(...point))
  ctx.closePath()
  ctx.fillStyle = vertical(ctx, 528, 645, [[0, palette.steel], [.4, palette.ink], [1, '#071622']])
  ctx.fill()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 8
  ctx.strokeStyle = '#010711'
  ctx.stroke()
  ctx.lineWidth = 2.4
  ctx.strokeStyle = palette.steel
  ctx.stroke()
  const left = points[0][0] < 264
  const x = left ? 116 : 412
  line(ctx, [[x - 11, 598], [x, 587], [x + 11, 598]], 5, left ? palette.accent : palette.highlight)
}

function strokePath(ctx, path, width, color) {
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke(path)
}

function paintChannel(ctx, path, width, surface, bridge = false) {
  ctx.save()
  ctx.lineCap = bridge ? 'butt' : 'round'
  ctx.lineJoin = 'round'
  if (!bridge) {
    ctx.translate(3, 5)
    strokePath(ctx, path, width + 2, '#020613')
    ctx.translate(-3, -5)
  }
  strokePath(ctx, path, width, '#f3cd81')
  strokePath(ctx, path, width - 6, '#14243a')
  strokePath(ctx, path, width - 6, surface)
  ctx.restore()
}

function rampPath(sections) {
  const path = new Path2D()
  path.moveTo(...sections[0].slice(0, 2))
  for (let point = 1; point < sections.length - 1; point += 1) {
    const [x, y] = sections[point], [nextX, nextY] = sections[point + 1]
    path.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2)
  }
  path.lineTo(...sections.at(-1).slice(0, 2))
  return path
}

function paintRamp(ctx, { sections, color, gate }, palette, index, loop) {
  const fork = sections.findIndex(([x, y]) => x === gate.x && y === gate.y)
  const approach = rampPath(ORBIT_FEEDS[index].points)
  const upper = new Path2D(approach)
  const lower = rampPath(sections.slice(fork))
  loop.points.slice(1).forEach(([x, y]) => upper.lineTo(x, y))
  const light = palette === palettes.aurora ? color : palette.line
  for (const [x, y] of sections.slice(3, fork).filter((_, index) => index % 2 === 0)) {
    for (const side of [-1, 1]) {
      const mount = x + side * 16
      line(ctx, [[mount, y], [mount + 3, y + 12]], 7, '#28354d')
      circle(ctx, mount + 3, y + 12, 3.3, light + 'a0')
    }
  }
  const flow = vertical(ctx, 67, 483, [
    [0, light + '94'], [.31, '#1d3552'], [.68, light + 'bc'], [1, light + '64'],
  ])
  paintChannel(ctx, lower, 26, flow)
  paintLoop(ctx, loop, { path: upper, width: 31, surface: flow })
  for (let point = 2; point < sections.length - 1; point += 3) {
    const [x, y] = sections[point]
    line(ctx, [[x - 8, y + 6], [x, y - 2], [x + 8, y + 6]], 4, '#e1fbffbc')
  }
  const [x, y] = sections[0]
  const signX = x + (index ? 44 : -44)
  box(ctx, signX - 41, y + 22, 82, 23, 6, '#06192c', light)
  text(ctx, index === 0 ? 'AURORA' : 'FJÄLLRUSH', signX, y + 34, 12, '#edfaff', 900)
}

function makeLoopArt(loop) {
  const { points } = loop
  const center = new Path2D()
  const bridge = new Path2D()
  const [[startX, startY]] = points
  center.moveTo(startX, startY)
  const supports = []
  const skip = Math.max(1, Math.round(points.length / 8))
  const bridgeHeight = Math.max(...points.map(point => point[2])) * .64
  let onBridge = false
  let minY = startY, maxY = startY
  for (const [index, [x, y, height]] of points.entries()) {
    center.lineTo(x, y)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
    if (index % skip === 0 && height >= 20) supports.push([x, y])
    if (height >= bridgeHeight) {
      if (onBridge) bridge.lineTo(x, y)
      else bridge.moveTo(x, y)
    }
    onBridge = height >= bridgeHeight
  }
  return { ...loop, center, bridge, supports, minY, maxY }
}

function paintLoop(ctx, loop, ramp) {
  const { center, bridge, supports, color, points, minY, maxY } = loop
  for (const [x, y] of supports) {
    box(ctx, x - 8, y, 16, 23, 4, '#263953')
    box(ctx, x - 4.5, y + 17, 9, 4, 2, color + '8a')
  }
  const surface = ramp?.surface ?? vertical(ctx, minY, maxY, [
    [0, color + '61'], [.38, color + '2f'], [.71, color + '72'], [1, color + '4a'],
  ])
  const width = ramp?.width ?? 23
  paintChannel(ctx, ramp?.path ?? center, width, surface)
  paintChannel(ctx, bridge, width, surface, true)
  const [x, y] = points[0]
  const [nextX, nextY] = points[Math.min(4, points.length - 1)]
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(nextY - y, nextX - x) + Math.PI / 2)
  line(ctx, [[-7, 3], [0, -4], [7, 3]], 4, '#f2fbff')
  ctx.restore()
}

function paintLoopActivity(ctx, loops, game, hits, time, motion) {
  for (const [index, loop] of loops.entries()) {
    const active = game.balls.find(ball => ball.loop?.id === index)
    const completion = motion && hits.findLast(event => event.type === 'loop' && event.loopId === loop.id)
    const brightness = completion ? Math.max(0, 1 - (time - completion.at) / 420) : 0
    if (!active && !brightness) continue
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalAlpha = active ? .54 : brightness
    strokePath(ctx, loop.center, 16, loop.color + '76')
    if (active && motion) {
      ctx.globalAlpha = .72
      glow(ctx, active.x, active.y, 26, loop.color + 'be')
    }
    ctx.restore()
  }
}

function paintIceRim(ctx, palette) {
  const { x, y, radius } = PINBALL_JACKPOT
  circle(ctx, x, y, radius + 12, '#061928')
  circle(ctx, x, y, radius + 8, '#28769a')
  for (let index = 0; index < 11; index += 1) {
    const angle = Math.PI * (.87 + index * .124)
    const a = x + Math.cos(angle) * (radius + 10)
    const b = y + Math.sin(angle) * (radius + 10)
    const height = 11 + 12 * Math.sin(index * Math.PI / 10) + (index % 3) * 4
    line(ctx, [[a - 8, b + 5], [a - 2, b - height], [a + 9, b + 2], [a - 8, b + 5]], 1.3, '#90daee')
    ctx.fillStyle = vertical(ctx, b - height, b + 5, [[0, '#f0faff'], [.37, '#a3def2'], [.55, '#399bc1'], [1, '#10386a']])
    ctx.fill()
    line(ctx, [[a - 2, b - height], [a + 2, b + 1]], 1.8, '#c2f0fc')
  }
  box(ctx, x - 50, y + 33, 100, 34, 6, '#06192c', palette.line)
  text(ctx, 'KALLBADET', x, y + 44, 13, '#edfaff', 900)
  text(ctx, 'ISVAK JACKPOT', x, y + 57, 8.5, palette.accent, 900)
}

function paintColdWater(ctx, palette, time, motion, flash) {
  const { x, y, radius } = PINBALL_JACKPOT
  if (flash) glow(ctx, x, y, 56, palette.line + 'aa')
  circle(ctx, x, y, radius + 2, '#c2edff')
  circle(ctx, x, y, radius - 1, palette.line)
  const water = ctx.createRadialGradient(x, y, 4, x, y, radius)
  water.addColorStop(0, '#061d37')
  water.addColorStop(.64, '#127496')
  water.addColorStop(1, '#69cfeb')
  circle(ctx, x, y, radius - 3, water)
  for (let index = 0; index < 3; index += 1) {
    const progress = (index / 3 + (motion ? (time % 1450) / 1450 : .15)) % 1
    ctx.beginPath()
    ctx.ellipse(x, y, 3 + progress * 18, 2 + progress * 11, -.15, 0, Math.PI * 2)
    ctx.lineWidth = flash ? 2.4 : 1.5
    ctx.strokeStyle = '#d1faff'
    ctx.globalAlpha = (1 - progress) * (flash ? .97 : .53)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function paintCabinetFrame(ctx, width, height, palette) {
  const chrome = ctx.createLinearGradient(0, 0, width * .8, height * .63)
  chrome.addColorStop(0, '#f4fcff')
  chrome.addColorStop(.15, '#8faac5')
  chrome.addColorStop(.29, '#263b58')
  chrome.addColorStop(.44, '#daeaf9')
  chrome.addColorStop(.55, '#6d8dad')
  chrome.addColorStop(.72, '#21314e')
  chrome.addColorStop(.88, '#b8cced')
  chrome.addColorStop(1, '#f1f8ff')
  box(ctx, 1, 1, width - 2, height - 2, 34, chrome, '#cfe9ffb5')
  const bevel = vertical(ctx, 4, height - 4, [
    [0, '#527095'], [.1, '#0f1a2e'], [.45, '#263c57'], [.83, '#14243b'], [1, '#839dba'],
  ])
  box(ctx, 4.6, 4.6, width - 9.2, height - 9.2, 30, bevel, '#aac6e37a')
  box(ctx, 8, 8, width - 16, height - 16, 27, '#080d18', '#020612')
  box(ctx, 13.5, 13.5, width - 27, height - 27, 24, '#111e30', '#82a5cb66')

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(2, 2, width - 4, height - 4, 33)
  ctx.clip()
  const apron = vertical(ctx, height - 16, height - 1, [
    [0, '#b0c9e6'], [.12, '#5e7c9a'], [.23, '#0a1422'], [.67, '#162843'], [.82, '#85a4c5'], [1, '#20344e'],
  ])
  ctx.fillStyle = apron
  ctx.fillRect(2, height - 15, width - 4, 14)

  for (const [x, color] of [[11, palette.accent], [width - 11, palette.highlight]]) {
    for (const y of [63, 209, 364, 519, 674]) {
      glow(ctx, x, y, 14, color + 'b5')
      box(ctx, x - 2.1, y - 5.2, 4.2, 10.4, 2.1, color)
      line(ctx, [[x, y - 2.1], [x, y + 2.1]], 1.4, '#fff')
    }
  }
  for (const [x, color] of [[83, palette.accent], [width / 2, palette.accent], [width - 83, palette.highlight]]) {
    const y = height - 8
    glow(ctx, x, y, 16, color + 'c7')
    line(ctx, [[x - 4.6, y], [x + 4.6, y]], 2.5, color)
    line(ctx, [[x - 2, y], [x + 2, y]], .9, '#fff')
  }
  ctx.restore()
}

function paintPlayfieldRails(ctx, palette) {
  const [outside, divider, leftGuide, rightGuide, , , rightReturn] = PINBALL_RAILS
  const rails = new Path2D()
  // The return shares the launch divider's side wall at its lower junction.
  const joinedReturn = [...rightReturn.slice(0, -1), [divider[0][0], rightReturn.at(-1)[1]]]
  for (const [first, ...rest] of [outside, divider, leftGuide, rightGuide, joinedReturn]) {
    rails.moveTo(...first)
    for (const point of rest) rails.lineTo(...point)
  }

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.translate(1, 2.5)
  strokePath(ctx, rails, 16, '#050b17')
  ctx.translate(-1, -2.5)
  strokePath(ctx, rails, 13, vertical(ctx, 28, PINBALL_HEIGHT, [
    [0, '#2b3f5b'], [.44, '#153050'], [.76, '#263954'], [1, '#121e33'],
  ]))
  strokePath(ctx, rails, 8, vertical(ctx, 28, PINBALL_HEIGHT, [
    [0, '#8da6bf'], [.25, palette.steel], [.54, '#56718d'], [.79, palette.steel], [1, '#8ca4bc'],
  ]))
  ctx.restore()
}

function paintBase(ctx, palette, image, dark, loops, open, game, decal) {
  const W = PINBALL_WIDTH, H = PINBALL_HEIGHT
  ctx.clearRect(0, 0, W, H)
  paintCabinetFrame(ctx, W, H, palette)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(16, 16, W - 32, H - 32, 24)
  ctx.clip()
  ctx.fillStyle = vertical(ctx, 12, H, [[0, palette.steel], [.5, palette.ink], [1, '#030711']])
  ctx.fillRect(16, 16, W - 32, H - 32)
  ctx.globalAlpha = dark ? .24 : .96
  cover(ctx, image, 16, 16, W - 32, H - 32)
  ctx.globalAlpha = 1
  ctx.fillStyle = vertical(ctx, 16, H, [[0, palette.tint + '36'], [.36, palette.tint + '36'], [.7, palette.ink + '3b'], [1, '#030611b0']])
  ctx.fillRect(16, 16, W - 32, H - 32)
  const ice = ctx.createRadialGradient(264, 543, 8, 264, 543, 200)
  ice.addColorStop(0, palette.line + '12')
  ice.addColorStop(1, palette.line + '00')
  ctx.fillStyle = ice
  ctx.fillRect(48, 398, 432, 330)
  text(ctx, 'S I M K O L L', 264, 785, 17, '#e1f3ff70', 900)

  for (const x of [45, 475]) {
    box(ctx, x - 13, 548, 26, 155, 10, '#031021')
    for (const y of [584, 616, 648]) line(ctx, [[x - 7, y - 4], [x, y + 3], [x + 7, y - 4]], 4, '#ffbd33')
  }
  paintPlayfieldRails(ctx, palette)
  for (const x of [25, 495]) {
    for (const y of [147, 253, 361, 459, 552, 615, 680]) {
      glow(ctx, x, y, 25, '#ffab3788')
      circle(ctx, x, y, 6, '#d78015')
      circle(ctx, x, y, 4, '#fff3bb')
    }
  }
  PINBALL_RAMPS.forEach((ramp, index) => paintRamp(ctx, ramp, palette, index, loops[index + 1]))
  if (!open && !rampProgress(game, 0)) {
    ctx.globalAlpha = dark ? .2 : 1
    ctx.drawImage(decal, 124, 426, 280, 220)
    ctx.globalAlpha = 1
  }
  for (const [index, loop] of loops.entries()) {
    if (index !== 1 && index !== 2 && rampProgress(game, index) === 1) paintLoop(ctx, loop)
  }
  if (open) {
    glow(ctx, 264, 465, 53, '#52fffba8')
    circle(ctx, 264, 465, 32, '#76ffff')
    circle(ctx, 264, 465, 27, '#073a58')
    text(ctx, 'ISVAK', 264, 465, 13, '#f0ffff')
    text(ctx, 'ISFALLET', 224, 595, 16, '#9effff')
  }
  paintIceRim(ctx, palette)
  PINBALL_SLINGS.forEach(points => paintSling(ctx, points, palette))
  box(ctx, 507, 634, 22, 85, 10, '#020915b8', palette.steel)
  ctx.restore()
}

function glow(ctx, x, y, radius, color) {
  const aura = ctx.createRadialGradient(x, y, 0, x, y, radius)
  aura.addColorStop(0, color)
  aura.addColorStop(1, color.slice(0, 7) + '00')
  circle(ctx, x, y, radius, aura)
}

function paintAurora(ctx, time, game, palette, effects) {
  const multiplier = pinballMultiplier(game)
  const mode = pinballMode(game)
  const color = mode === 'aurora' && multiplier >= 4 ? '#b798ff' : palette.accent
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(17, 17, PINBALL_WIDTH - 34, PINBALL_HEIGHT - 34, 24)
  ctx.clip()
  const drift = effects ? time * .0008 : 0
  ctx.globalAlpha = .23 + multiplier * .072
  const curtain = vertical(ctx, 20, 198, [[0, color + '02'], [.42, color + '95'], [.71, color + '18'], [1, color + '00']])
  ctx.beginPath()
  ctx.moveTo(20, 8)
  ctx.lineTo(541, 8)
  ctx.lineTo(541, 99 + Math.sin(drift + 2.5) * 23)
  for (let x = 537; x > 20; x -= 9) ctx.lineTo(x, 115 + Math.sin(x / 92 + drift) * 28 + Math.cos(x / 40 - drift) * 7)
  ctx.closePath()
  ctx.fillStyle = curtain
  ctx.fill()
  ctx.restore()
}

function paintBumper(ctx, x, y, radius, label, color, lit, flash) {
  if (lit || flash) glow(ctx, x, y, radius * 2, color + (flash ? '85' : '48'))
  circle(ctx, x, y + 4, radius + 3, '#010711')
  circle(ctx, x, y, radius, vertical(ctx, y - radius, y + radius, [[0, '#eff8ff'], [.26, '#4d83a6'], [.65, '#0f263c'], [1, color]]))
  circle(ctx, x, y, radius - 4, color)
  circle(ctx, x, y - 1, radius - 8, lit ? '#11394a' : '#0a2238')
  circle(ctx, x - radius * .22, y - radius * .28, radius * .16, '#ffffff73')
  if (label) text(ctx, label, x, y + 3, label.length >= 7 ? 10 : 12, '#effbff', 900)
  else {
    ctx.save()
    ctx.translate(x, y)
    for (let arm = 0; arm < 6; arm += 1) {
      line(ctx, [[0, 0], [0, -radius * .55]], 1.4, '#e4faff')
      line(ctx, [[-3.1, -radius * .43], [0, -radius * .33], [3.1, -radius * .43]], 1.2, '#e4faff')
      ctx.rotate(Math.PI / 3)
    }
    ctx.restore()
  }
}

function paintTarget(ctx, target, lit, palette) {
  ctx.save()
  ctx.translate(target.x, target.y)
  ctx.rotate(target.slope * .024)
  if (lit) glow(ctx, 0, 0, 43, palette.accent + '64')
  ctx.scale(1, .58)
  circle(ctx, 0, 0, 30, '#071427')
  circle(ctx, 0, 0, 27, lit ? '#ffc527' : target.x === 264 ? '#ffdc88' : '#9eefff')
  ctx.scale(1, 1 / .58)
  text(ctx, target.label.split(' ')[0], 0, 0, 15, '#06172b', 900)
  ctx.restore()
}

function paintFlipper(ctx, flipper, palette) {
  const { x, y } = flipper, tip = pinballFlipperTip(flipper)
  const color = '#ffbd1e'
  const length = Math.hypot(tip.x - x, tip.y - y)
  const paddle = new Path2D()
  paddle.moveTo(0, -12)
  paddle.lineTo(length - 4, -7)
  paddle.quadraticCurveTo(length + 8, 0, length - 4, 7)
  paddle.lineTo(0, 12)
  paddle.quadraticCurveTo(-14, 12, -14, 0)
  paddle.quadraticCurveTo(-14, -12, 0, -12)
  paddle.closePath()
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(tip.y - y, tip.x - x))
  ctx.shadowColor = '#010612cc'
  ctx.shadowBlur = 7
  ctx.shadowOffsetY = 3
  ctx.strokeStyle = '#192c47'
  ctx.lineWidth = 4
  ctx.stroke(paddle)
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#162640'
  ctx.fill(paddle)
  ctx.fillStyle = vertical(ctx, -12, 12, [[0, color], [.24, color + 'ae'], [.8, color + '68'], [1, color + '2e']])
  ctx.fill(paddle)
  circle(ctx, 0, 0, 6.5, '#203752')
  circle(ctx, -1, -1, 3.5, '#a7c3dd')
  ctx.restore()
}

function paintBall(ctx, ball, palette, effects, { x, y, angle }) {
  if (effects) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy)
    if (speed > 440) line(ctx, [[x - ball.vx * .021, y - ball.vy * .021], [x, y]], 7, palette.line + '48')
    glow(ctx, x, y, 17, palette.line + '65')
  }
  circle(ctx, x + 2, y + 4, 10, '#000b')
  const chrome = ctx.createRadialGradient(x - 3.6, y - 4.5, 1, x, y, 10)
  chrome.addColorStop(0, '#ffffff')
  chrome.addColorStop(.33, '#dcfaff')
  chrome.addColorStop(.53, '#507a9a')
  chrome.addColorStop(.77, '#122943')
  chrome.addColorStop(1, '#e7f9ff')
  circle(ctx, x, y, 9, chrome)
  ctx.beginPath()
  ctx.arc(x, y, 6, angle, angle + 1.6)
  ctx.strokeStyle = '#ffffff73'
  ctx.lineWidth = 1
  ctx.stroke()
}

function paintPlunger(ctx, game, palette) {
  const charge = pinballCharge(game)
  box(ctx, 509, 636, 18, 82, 8, '#021020')
  if (charge > 0) box(ctx, 511, 716 - charge * 78, 14, charge * 78, 6, palette.accent)
  for (let index = 0; index < 3; index += 1) {
    line(ctx, [[512, 665 - index * 13], [518, 658 - index * 13], [524, 665 - index * 13]], 2, palette.line)
  }
  const springY = 766 + charge * 12
  line(ctx, [[518, 791], [518, springY]], 5, palette.steel)
  circle(ctx, 518, springY, 8, palette.accent)
}

function paintHit(ctx, event, time, palette, effects) {
  const age = (time - event.at) / 800
  if (age >= 1) return
  ctx.save()
  ctx.globalAlpha = 1 - age
  if (effects && event.points) {
    ctx.beginPath()
    ctx.arc(event.x, event.y, 13 + age * 49, 0, Math.PI * 2)
    ctx.strokeStyle = palette.accent
    ctx.lineWidth = 2
    ctx.stroke()
    for (let bit = 0; bit < 6; bit += 1) {
      const angle = bit * 1.05 + event.x
      const radius = 15 + age * (42 + (bit % 3) * 12)
      circle(ctx, event.x + Math.cos(angle) * radius, event.y + Math.sin(angle) * radius, 2.4 - age, palette.line)
    }
  }
  if (event.points) {
    const x = Math.max(61, Math.min(484, event.x))
    const y = Math.max(66, event.y - 21 - age * 34)
    const amount = '+' + formatPinballScore(event.points)
    box(ctx, x - 36, y - 10, 72, 21, 7, '#031026e0')
    text(ctx, amount, x, y, 14, event.type === 'jackpot' ? palette.accent : '#f0f9ff', 850)
  }
  ctx.restore()
}

export function createPinballRenderer(canvas) {
  const ctx = canvas.getContext('2d')
  const base = document.createElement('canvas')
  const baseContext = base.getContext('2d')
  const loops = ALL_ROUTES.map(makeLoopArt)
  const images = { aurora: new Image(), midnight: new Image() }
  const pose = { x: 0, y: 0, angle: 0 }
  const portraits = [new Image(), new Image()]
  portraits[0].src = PINBALL_ART + '/guardians.jpg'
  portraits[1].src = PINBALL_ART + '/ragnarok.jpg'
  const logo = new Image()
  logo.src = PINBALL_ART + '/norrland.png'
  images.aurora.src = PINBALL_PLAYFIELD_ART
  images.midnight.src = PINBALL_ART + '/midnight-sun.jpg'
  let baseMode = '', baseImageReady = false, ratio = 0
  const decal = poolDecal(() => { baseMode = '' })
  let hits = [], shakeAt = -Infinity
  return {
    resize() {
      const next = Math.min(1.85, Math.max(.6, canvas.clientWidth * (window.devicePixelRatio || 1) / PINBALL_WIDTH))
      if (Math.abs(next - ratio) < .02) return
      ratio = next
      canvas.width = base.width = Math.round(PINBALL_WIDTH * ratio)
      canvas.height = base.height = Math.round(PINBALL_HEIGHT * ratio)
      baseMode = ''
    },
    effects(events, time) {
      hits = hits.concat(events.filter(event => event.points || ['combo', 'multiball', 'diamond', 'midnight', 'tilt'].includes(event.type))
        .map(event => ({ ...event, at: time }))).slice(-18)
      if (events.some(event => ['guardian', 'victory', 'strike', 'combo', 'multiball', 'midnight', 'diamond', 'tilt', 'nudge'].includes(event.type))) shakeAt = time
    },
    reset() { hits = []; shakeAt = -Infinity },
    draw(game, time, effects) {
      if (!ratio || !ctx || !baseContext) return
      const mode = game.boss?.index === 3 ? 'diamond' : pinballMode(game), palette = palettes[mode]
      const image = images[mode === 'midnight' ? 'midnight' : 'aurora']
      const ready = Boolean(image.complete && image.naturalWidth)
      const open = iceRampOpen(game)
      const cacheKey = mode + loops.map((_, i) => Math.floor(rampProgress(game, i))).join('')
      if (baseMode !== cacheKey || baseImageReady !== ready) {
        baseContext.setTransform(ratio, 0, 0, ratio, 0, 0)
        paintBase(baseContext, palette, image, mode === 'diamond', loops, open, game, decal)
        baseMode = cacheKey
        baseImageReady = ready
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, PINBALL_WIDTH, PINBALL_HEIGHT)
      ctx.save()
      if (effects && time - shakeAt < 168) {
        const strength = (1 - (time - shakeAt) / 168) * 3.2
        ctx.translate(Math.sin(time * .135) * strength, Math.cos(time * .12) * strength)
      }
      ctx.drawImage(base, 0, 0, PINBALL_WIDTH, PINBALL_HEIGHT)
      paintAurora(ctx, time, game, palette, effects)
      for (const [index, loop] of loops.entries()) {
        const progress = rampProgress(game, index)
        if (progress <= 0 || progress >= 1) continue
        ctx.save()
        ctx.globalAlpha = effects ? progress : 1
        if (effects) {
          ctx.translate(0, loop.entry.y * (1 - progress))
          ctx.scale(1, progress)
        }
        paintLoop(ctx, loop)
        ctx.restore()
      }
      const chance = doubleChance(game)
      const double = effects && hits.some(event => event.type === 'auroraDouble' && time - event.at < 440)
      for (const [i, feed] of ORBIT_FEEDS.entries()) {
        if (chance?.next === i + 1 || double) {
          glow(ctx, feed.entry.x, feed.entry.y, 47, '#ffb523bc')
          if (effects) glow(ctx, ...feed.points[Math.floor(time / 22) % feed.points.length].slice(0, 2), 25, '#ffe095c0')
        }
      }
      paintLoopActivity(ctx, loops, game, hits, time, effects)
      for (const [index, bumper] of PINBALL_BUMPERS.entries()) {
        const flashed = hits.some(event => event.type === 'ice' && event.x === bumper.x && time - event.at < 165)
        paintBumper(ctx, bumper.x, bumper.y, bumper.radius, bumper.label, PINBALL_BUMPER_LIGHTS[index],
          Boolean(game.bumperMask & (1 << index)), effects && flashed)
      }
      for (const bumper of PINBALL_POP_BUMPERS) {
        const flashed = effects && hits.some(event => event.type === 'pop' && event.x === bumper.x
          && event.y === bumper.y && time - event.at < 165)
        paintBumper(ctx, bumper.x, bumper.y, bumper.radius, '', game.boss?.index === 0 ? '#ff3823' : game.boss?.index === 1 ? '#a4faff' : bumper.color, false, flashed)
      }
      const jackpot = effects && hits.some(event => event.type === 'jackpot' && time - event.at < 440)
      paintColdWater(ctx, palette, time, effects, jackpot)
      if (iceJackpotLit(game)) {
        ctx.save()
        ctx.strokeStyle = '#ffcf54'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.arc(PINBALL_JACKPOT.x, PINBALL_JACKPOT.y, PINBALL_JACKPOT.radius + 4, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }
      const targetMask = game.boss?.index === 0 ? game.boss.mask : game.targetMask
      PINBALL_TARGETS.forEach((target, index) => paintTarget(ctx, target, Boolean(targetMask & (1 << index)), palette))
      ctx.save()
      ctx.translate(189, 642)
      ctx.scale(.354, .34)
      paintRaceDisplay(ctx, mode, targetMask)
      if (logo.naturalWidth) ctx.drawImage(logo, 68, 96, 288, 200)
      ctx.restore()
      for (const [index, { x, y }] of PINBALL_ORBITS.entries()) {
        const lit = Boolean(game.orbitMask & (1 << index))
        if (lit) glow(ctx, x, y, 29, palette.accent + '99')
        line(ctx, [[x - 6, y + 5], [x, y - 3], [x + 6, y + 5]], 3, lit ? palette.accent : palette.highlight + '9c')
      }
      if (mode === 'diamond' && effects) for (const ball of game.balls) glow(ctx, ball.x, ball.y, 77, '#daccff37')
      paintPlunger(ctx, game, palette)
      game.flippers.forEach(flipper => paintFlipper(ctx, flipper, palette))
      const fraction = pinballFrameFraction(game)
      for (const ball of game.balls) {
        const sight = pinballSight(game, ball)
        if (!sight) continue
        for (let i = 1; i <= 7; i++) {
          const d = 13 + 13 * i
          circle(ctx, ball.x + sight.dx * d, ball.y + sight.dy * d, 2.5, i === 7 ? '#ffda65' : '#efffff')
        }
      }
      paintWeather(ctx, game, PINBALL_WIDTH, PINBALL_HEIGHT, effects)
      paintGuardian(ctx, game, effects, portraits)
      game.balls.forEach(ball => paintBall(ctx, ball, palette, effects, samplePinballBall(ball, fraction, pose)))
      hits = hits.filter(event => time - event.at < 800)
      hits.forEach(event => paintHit(ctx, event, time, palette, effects))
      ctx.restore()
    },
  }
}
