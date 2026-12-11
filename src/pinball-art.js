import {
  PINBALL_BUMPERS, PINBALL_HEIGHT, PINBALL_JACKPOT, PINBALL_ORBITS, PINBALL_RAILS, PINBALL_SLINGS,
  PINBALL_TARGETS, PINBALL_WIDTH, pinballCharge, pinballFlipperTip, pinballMode, pinballMultiplier,
} from './pinball-engine.js'

export const PINBALL_ART = '/assets/norrland-pinball'
const number = new Intl.NumberFormat('sv-SE')
export const formatPinballScore = score => number.format((score || 0) * 100)

const palettes = {
  aurora: { ink: '#031021', steel: '#326f91', line: '#76e5fa', accent: '#6affd7', gold: '#ffce67', tint: '#040d24' },
  multiball: { ink: '#031327', steel: '#426ea1', line: '#a5beff', accent: '#9bfcff', gold: '#ffe486', tint: '#031537' },
  midnight: { ink: '#22220e', steel: '#8e6438', line: '#ffe5a7', accent: '#ffe466', gold: '#ffc071', tint: '#322012' },
  diamond: { ink: '#0a061b', steel: '#49417c', line: '#c4afff', accent: '#fb89df', gold: '#f1b6ff', tint: '#10071d' },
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
  line(ctx, [[x - 11, 598], [x, 587], [x + 11, 598]], 3, palette.gold)
  line(ctx, [[x - 9, 606], [x, 597], [x + 9, 606]], 1.5, '#ffffff83')
}

function paintBase(ctx, palette, image, dark) {
  const W = PINBALL_WIDTH, H = PINBALL_HEIGHT
  ctx.clearRect(0, 0, W, H)
  const shell = vertical(ctx, 0, H, [[0, '#cfe9f3'], [.03, palette.steel], [.16, palette.ink], [.4, palette.steel],
    [.72, '#162c43'], [.96, '#9abcce'], [1, '#18253a']])
  box(ctx, 1, 1, W - 2, H - 2, 34, shell)
  box(ctx, 7, 7, W - 14, H - 14, 29, '#020812', palette.line + '70')
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(16, 16, W - 32, H - 32, 24)
  ctx.clip()
  ctx.fillStyle = vertical(ctx, 12, H, [[0, palette.steel], [.5, palette.ink], [1, '#030711']])
  ctx.fillRect(16, 16, W - 32, H - 32)
  ctx.globalAlpha = dark ? .2 : .8
  cover(ctx, image, 16, 16, W - 32, H - 32)
  ctx.globalAlpha = 1
  ctx.fillStyle = vertical(ctx, 16, H, [[0, palette.tint + '55'], [.31, palette.tint + '69'], [.7, palette.ink + 'bc'], [1, '#020812ed']])
  ctx.fillRect(16, 16, W - 32, H - 32)
  for (let x = 164; x <= 364; x += 50) {
    line(ctx, [[x + (264 - x) * .28, 457], [x, 697]], 10, palette.line + '13')
    line(ctx, [[x + (264 - x) * .28, 457], [x, 697]], 2, palette.line + '39')
    for (let mark = 0; mark < 9; mark += 1) {
      const progress = mark / 8
      const laneX = x + (264 - x) * .28 * (1 - progress)
      line(ctx, [[laneX, 463 + mark * 25], [laneX, 473 + mark * 25]], 2.8, (mark % 3 === 0 ? palette.gold : palette.line) + '65')
    }
  }
  const ice = ctx.createRadialGradient(264, 543, 8, 264, 543, 200)
  ice.addColorStop(0, palette.line + '27')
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
  text(ctx, 'FINALHEAT', 264, 626, 20, palette.line + 'bc', 900)
  text(ctx, 'S I M K O L L', 264, 785, 17, '#e1f3ff70', 900)

  for (let index = 0; index < PINBALL_RAILS.length; index += 1) {
    const rail = PINBALL_RAILS[index]
    line(ctx, rail, 13, '#020714')
    line(ctx, rail, 8, palette.steel)
    line(ctx, rail, 3.4, index > 3 && index < 6 ? palette.accent : palette.line)
    line(ctx, rail, 1.1, '#e5faffc4')
    for (const [x, y] of rail.filter((_, point) => point % 2 === 0)) {
      circle(ctx, x, y, 4.1, palette.ink)
      circle(ctx, x - .5, y - .5, 1.6, palette.line)
    }
  }
  PINBALL_SLINGS.forEach(points => paintSling(ctx, points, palette))
  text(ctx, 'FJÄLLRUSH', 56, 332, 11, palette.line)
  text(ctx, 'FJÄLLRUSH', 473, 332, 11, palette.line)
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
  if (lit) glow(ctx, 0, 0, 43, palette.gold + '64')
  box(ctx, -28, -13, 56, 27, 7, '#04111d', palette.steel)
  box(ctx, -26, -13, 52, 23, 6, lit ? palette.gold : '#17344c', lit ? '#fff1bb' : palette.line)
  text(ctx, target.label, 0, -1, 14, lit ? '#24133b' : '#e8f7ff', 850)
  ctx.restore()
}

function paintFlipper(ctx, flipper, palette) {
  const { x, y } = flipper, tip = pinballFlipperTip(flipper)
  const path = [[x, y], [tip.x, tip.y]]
  line(ctx, [[x, y + 7], [tip.x, tip.y + 7]], 27, '#010612')
  line(ctx, path, 24, '#183a60')
  line(ctx, path, 19, palette.gold)
  line(ctx, [[x, y - 2], [tip.x, tip.y - 2]], 11, '#fff0b9')
  line(ctx, [[x + flipper.direction * 10, y - 5], [tip.x, tip.y - 4]], 2, '#fffefa')
  circle(ctx, x, y, 9.5, '#274764')
  circle(ctx, x - 1, y - 1, 5, '#dbefff')
  circle(ctx, x + 2, y + 1, 2.7, '#88a4b9')
}

function paintBall(ctx, ball, palette, effects) {
  const { x, y } = ball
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
  ctx.arc(x, y, 6, ball.angle, ball.angle + 1.6)
  ctx.strokeStyle = '#ffffff73'
  ctx.lineWidth = 1
  ctx.stroke()
}

function paintPlunger(ctx, game, palette) {
  const charge = pinballCharge(game)
  box(ctx, 509, 636, 18, 82, 8, '#021020')
  if (charge > 0) box(ctx, 511, 716 - charge * 78, 14, charge * 78, 6, palette.gold)
  for (let index = 0; index < 3; index += 1) {
    line(ctx, [[512, 665 - index * 13], [518, 658 - index * 13], [524, 665 - index * 13]], 2, palette.line)
  }
  const springY = 766 + charge * 12
  line(ctx, [[518, 791], [518, springY]], 5, palette.steel)
  circle(ctx, 518, springY, 8, palette.gold)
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
    text(ctx, amount, x, y, 14, '#fff3d4', 850)
  }
  ctx.restore()
}

export function createPinballRenderer(canvas) {
  const ctx = canvas.getContext('2d')
  const base = document.createElement('canvas')
  const baseContext = base.getContext('2d')
  const images = { aurora: new Image(), midnight: new Image() }
  images.aurora.src = PINBALL_ART + '/pool-print.jpg'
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
        paintBumper(ctx, bumper.x, bumper.y, bumper.radius, bumper.label, bumper.color, Boolean(game.bumperMask & (1 << index)), flashed)
      }
      paintBumper(ctx, PINBALL_JACKPOT.x, PINBALL_JACKPOT.y, PINBALL_JACKPOT.radius, 'ISVAK', palette.accent, game.orbitMask === 3 || mode === 'multiball', false)
      text(ctx, 'JACKPOT', PINBALL_JACKPOT.x, 130, 10, palette.gold, 900)
      PINBALL_TARGETS.forEach((target, index) => paintTarget(ctx, target, Boolean(game.targetMask & (1 << index)), palette))
      for (const [index, { x, y }] of PINBALL_ORBITS.entries()) {
        const lit = Boolean(game.orbitMask & (1 << index))
        if (lit) glow(ctx, x, y, 29, palette.accent + '99')
        line(ctx, [[x - 6, y + 5], [x, y - 3], [x + 6, y + 5]], 3, lit ? palette.accent : palette.gold + '9c')
      }
      if (mode === 'diamond' && effects) for (const ball of game.balls) glow(ctx, ball.x, ball.y, 77, '#daccff37')
      paintPlunger(ctx, game, palette)
      game.flippers.forEach(flipper => paintFlipper(ctx, flipper, palette))
      game.balls.forEach(ball => paintBall(ctx, ball, palette, effects))
      hits = hits.filter(event => time - event.at < 800)
      hits.forEach(event => paintHit(ctx, event, time, palette, effects))
      ctx.restore()
    },
  }
}
