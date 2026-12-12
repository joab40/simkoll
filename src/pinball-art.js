import {
  PINBALL_BUMPERS, PINBALL_HEIGHT, PINBALL_JACKPOT, PINBALL_ORBITS, PINBALL_RAILS, PINBALL_SLINGS,
  PINBALL_TARGETS, PINBALL_WIDTH, pinballCharge, pinballFlipperTip, pinballFrameFraction, pinballMode, pinballMultiplier,
} from './pinball-engine.js'
import { paintRaceDisplay, PINBALL_BUMPER_LIGHTS, PINBALL_RAMPS, samplePinballBall } from './pinball-playfield.js'

const PINBALL_ART = '/assets/norrland-pinball'
export const PINBALL_PLAYFIELD_ART = PINBALL_ART + '/pool-print-v2.jpg'
const number = new Intl.NumberFormat('sv-SE')
export const formatPinballScore = score => number.format((score || 0) * 100)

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
  ctx.lineWidth = 3
  ctx.strokeStyle = palette.line
  ctx.stroke()
  const left = points[0][0] < 264
  const x = left ? 99 : 427
  line(ctx, [[x - 11, 598], [x, 587], [x + 11, 598]], 3, left ? palette.accent : palette.highlight)
  line(ctx, [[x - 9, 606], [x, 597], [x + 9, 606]], 1.5, '#ffffff83')
}

function paintRamp(ctx, { sections, color }, palette, index) {
  const path = new Path2D()
  path.moveTo(...sections[0].slice(0, 2))
  for (let point = 1; point < sections.length - 1; point += 1) {
    const [x, y] = sections[point], [nextX, nextY] = sections[point + 1]
    path.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2)
  }
  path.lineTo(...sections.at(-1).slice(0, 2))
  const light = palette === palettes.aurora ? color : palette.line
  for (const [x, y] of sections.slice(3, -1)) {
    for (const side of [-1, 1]) {
      const mount = x + side * 16
      line(ctx, [[mount, y], [mount + 3, y + 13]], 5, '#28354d')
      circle(ctx, mount + 3, y + 12, 3.3, light)
    }
  }
  const flow = vertical(ctx, 67, 483, [[0, '#12233f'], [.3, light + 'a4'], [.57, '#162d4d'], [.81, light + '97'], [1, '#122340']])
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.translate(4, 9)
  ctx.lineWidth = 43
  ctx.strokeStyle = '#010918ba'
  ctx.stroke(path)
  ctx.translate(-4, -9)
  for (const [width, stroke] of [[41, '#101725'], [38, '#475b7a'], [32, light], [28, flow], [2, '#c6eaff64']]) {
    ctx.lineWidth = width
    ctx.strokeStyle = stroke
    ctx.stroke(path)
  }
  ctx.restore()
  for (let point = 2; point < sections.length - 1; point += 1) {
    const [x, y] = sections[point]
    line(ctx, [[x - 8, y + 6], [x, y - 2], [x + 8, y + 6]], 3, point <= 4 ? light : '#ddf9ffb9')
  }
  const [x, y] = sections[0]
  box(ctx, x - 49, y + 22, 98, 23, 6, '#06192c', light)
  text(ctx, index === 0 ? 'AURORA' : 'FJÄLLRUSH', x, y + 34, 12, '#edfaff', 900)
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

function paintBase(ctx, palette, image, dark) {
  const W = PINBALL_WIDTH, H = PINBALL_HEIGHT
  ctx.clearRect(0, 0, W, H)
  const shell = vertical(ctx, 0, H, [[0, '#394560'], [.04, palette.ink], [.4, '#243249'], [.86, palette.ink], [1, '#26334d']])
  box(ctx, 1, 1, W - 2, H - 2, 34, shell)
  box(ctx, 7, 7, W - 14, H - 14, 29, '#020812', palette.line + '70')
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
  ctx.save()
  ctx.translate(264, 590)
  ctx.scale(1, .53)
  for (let r = 38; r < 160; r += 25) {
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.lineWidth = 1.2
    ctx.strokeStyle = palette.line + '30'
    ctx.stroke()
  }
  ctx.restore()
  text(ctx, 'S I M K O L L', 264, 785, 17, '#e1f3ff70', 900)

  for (const index of [0, 1, 2, 3, 6]) {
    const rail = PINBALL_RAILS[index]
    line(ctx, rail, 13, '#020714')
    line(ctx, rail, 8, palette.steel)
    line(ctx, rail, 3.4, palette.line)
    line(ctx, rail, 1.1, '#e5faffc4')
    for (const [x, y] of rail.filter((_, point) => point % 2 === 0)) {
      circle(ctx, x, y, 4.1, palette.ink)
      circle(ctx, x - .5, y - .5, 1.6, palette.line)
    }
  }
  PINBALL_RAMPS.forEach((ramp, index) => paintRamp(ctx, ramp, palette, index))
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
  text(ctx, label, x, y + 3, label.length >= 7 ? 10 : 12, '#effbff', 900)
}

function paintTarget(ctx, target, lit, palette) {
  ctx.save()
  ctx.translate(target.x, target.y)
  ctx.rotate(target.slope * .024)
  if (lit) glow(ctx, 0, 0, 43, palette.accent + '64')
  box(ctx, -28, -13, 56, 27, 6, '#0b1528', palette.steel)
  box(ctx, -26, -12, 52, 23, 5, lit ? '#2b426a' : '#162339', lit ? palette.accent : '#5485ac')
  text(ctx, target.label, 0, -1, 14, lit ? '#f5ffff' : '#dfeeff', 850)
  ctx.restore()
}

function paintFlipper(ctx, flipper, palette) {
  const { x, y } = flipper, tip = pinballFlipperTip(flipper)
  const path = [[x, y], [tip.x, tip.y]]
  line(ctx, [[x, y + 7], [tip.x, tip.y + 7]], 27, '#010612')
  line(ctx, path, 24, '#243651')
  line(ctx, path, 19, flipper.direction > 0 ? palette.accent : palette.highlight)
  line(ctx, path, 15, '#1d314d')
  line(ctx, [[x + flipper.direction * 10, y - 5], [tip.x, tip.y - 4]], 2, '#daefff')
  circle(ctx, x, y, 9.5, '#274764')
  circle(ctx, x - 1, y - 1, 5, '#dbefff')
  circle(ctx, x + 2, y + 1, 2.7, '#88a4b9')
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
  const images = { aurora: new Image(), midnight: new Image() }
  const pose = { x: 0, y: 0, angle: 0 }
  images.aurora.src = PINBALL_PLAYFIELD_ART
  images.midnight.src = PINBALL_ART + '/midnight-sun.jpg'
  let baseMode = '', baseImageReady = false, ratio = 0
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
      if (events.some(event => ['combo', 'multiball', 'midnight', 'diamond', 'tilt', 'nudge'].includes(event.type))) shakeAt = time
    },
    reset() { hits = []; shakeAt = -Infinity },
    draw(game, time, effects) {
      if (!ratio || !ctx || !baseContext) return
      const mode = pinballMode(game), palette = palettes[mode]
      const image = images[mode === 'midnight' ? 'midnight' : 'aurora']
      const ready = Boolean(image.complete && image.naturalWidth)
      if (baseMode !== mode || baseImageReady !== ready) {
        baseContext.setTransform(ratio, 0, 0, ratio, 0, 0)
        paintBase(baseContext, palette, image, mode === 'diamond')
        baseMode = mode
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
      for (const [index, bumper] of PINBALL_BUMPERS.entries()) {
        const flashed = hits.some(event => event.type === 'ice' && event.x === bumper.x && time - event.at < 165)
        paintBumper(ctx, bumper.x, bumper.y, bumper.radius, bumper.label, PINBALL_BUMPER_LIGHTS[index],
          Boolean(game.bumperMask & (1 << index)), effects && flashed)
      }
      const jackpot = effects && hits.some(event => event.type === 'jackpot' && time - event.at < 440)
      paintColdWater(ctx, palette, time, effects, jackpot)
      PINBALL_TARGETS.forEach((target, index) => paintTarget(ctx, target, Boolean(game.targetMask & (1 << index)), palette))
      ctx.save()
      ctx.translate(164, 627)
      ctx.scale(.472, .51)
      paintRaceDisplay(ctx, mode, game.targetMask)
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
      game.balls.forEach(ball => paintBall(ctx, ball, palette, effects, samplePinballBall(ball, fraction, pose)))
      hits = hits.filter(event => time - event.at < 800)
      hits.forEach(event => paintHit(ctx, event, time, palette, effects))
      ctx.restore()
    },
  }
}
