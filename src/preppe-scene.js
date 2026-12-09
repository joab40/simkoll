import { PREPPE_ARENA, preppeBodyRadius } from './preppe-engine.js'

const TAU = Math.PI * 2
const WATER = '#0c2b38'
const SKINS = [
  { body: '#57c6b3', light: '#d3fff2', dark: '#185c63', accent: '#dcf98e' },
  { body: '#d3817d', light: '#ffe0c0', dark: '#803e64', accent: '#ffcba2' },
  { body: '#a394e3', light: '#eee1ff', dark: '#544584', accent: '#ffcbf0' },
  { body: '#60a4d5', light: '#b5effa', dark: '#315b90', accent: '#f1fbb1' },
  { body: '#d5a555', light: '#fff3ba', dark: '#865545', accent: '#fce394' },
]
const PEARL_COLORS = [['#a7ffeb', '#50e4c4'], ['#fff0af', '#edb752'], ['#efe0ff', '#ba8eef'], ['#ffd0bc', '#fc8b93']]

function dot(ctx, x, y, radius, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, TAU)
  ctx.fill()
}

function texture(context) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 288
  const ctx = tile.getContext('2d')
  ctx.fillStyle = WATER
  ctx.fillRect(0, 0, 288, 288)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = ['#103341', '#113643', '#0e303e', '#103542'][(row * 3 + col * 5 + row * col) % 4]
      ctx.fillRect(col * 72 + 1, row * 72 + 1, 70, 70)
    }
  }
  // Soft caustics are painted into the tile once, leaving the hot path free of blur.
  ctx.lineWidth = 3
  ctx.strokeStyle = '#80d8cf16'
  ctx.shadowColor = '#89eee577'
  ctx.shadowBlur = 12
  for (let index = 0; index < 5; index++) {
    const x = 33 + (index * 91) % 220
    const y = 31 + (index * 67) % 220
    ctx.beginPath()
    ctx.moveTo(x - 24, y + 9)
    ctx.bezierCurveTo(x - 5, y - 25, x + 7, y + 19, x + 35, y - 3)
    ctx.stroke()
  }
  return context.createPattern(tile, 'repeat') || WATER
}

function pearlSprite([light, tint]) {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 64
  const ctx = sprite.getContext('2d')
  const halo = ctx.createRadialGradient(32, 32, 4, 32, 32, 31)
  halo.addColorStop(0, tint + 'b8')
  halo.addColorStop(.4, tint + '54')
  halo.addColorStop(1, tint + '00')
  dot(ctx, 32, 32, 31, halo)
  const pearl = ctx.createRadialGradient(29, 28, 0, 32, 32, 13)
  pearl.addColorStop(0, '#fff')
  pearl.addColorStop(.46, light)
  pearl.addColorStop(1, tint)
  dot(ctx, 32, 32, 11, pearl)
  return sprite
}

function traceBody(ctx, eel, skin) {
  const points = [{ x: eel.x, y: eel.y, radius: eel.radius }]
  let nearer = eel
  for (let index = eel.trail.length - 1; index >= 0; index--) {
    const sample = eel.trail[index]
    const fromHead = eel.distance - sample.distance
    if (fromHead < .3) continue
    if (fromHead <= eel.length) {
      points.push({ x: sample.x, y: sample.y, radius: preppeBodyRadius(eel, fromHead) })
      nearer = sample
    } else {
      const endDistance = eel.distance - eel.length
      const fraction = (nearer.distance - endDistance) / (nearer.distance - sample.distance)
      points.push({ x: nearer.x + (sample.x - nearer.x) * fraction, y: nearer.y + (sample.y - nearer.y) * fraction, radius: preppeBodyRadius(eel, eel.length) })
      break
    }
  }
  points.forEach((point, index) => {
    const front = points[Math.max(0, index - 1)]
    const back = points[Math.min(points.length - 1, index + 1)]
    const dx = front.x - back.x
    const dy = front.y - back.y
    const length = Math.hypot(dx, dy) || 1
    point.nx = -dy / length * point.radius
    point.ny = dx / length * point.radius
  })
  ctx.beginPath()
  ctx.moveTo(points[0].x + points[0].nx, points[0].y + points[0].ny)
  for (const point of points.slice(1)) ctx.lineTo(point.x + point.nx, point.y + point.ny)
  for (let index = points.length - 1; index >= 0; index--) {
    const point = points[index]
    ctx.lineTo(point.x - point.nx, point.y - point.ny)
  }
  ctx.closePath()
  const paint = ctx.createLinearGradient(eel.x - eel.radius, eel.y - eel.radius * 1.6, eel.x + eel.radius, eel.y + eel.radius * 2)
  paint.addColorStop(0, skin.body)
  paint.addColorStop(.52, skin.body)
  paint.addColorStop(1, skin.dark)
  ctx.fillStyle = paint
  ctx.fill()
  ctx.strokeStyle = skin.dark
  ctx.lineWidth = 2.2
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (const point of points.slice(1)) ctx.lineTo(point.x + point.nx * .26, point.y + point.ny * .26)
  ctx.strokeStyle = skin.light + '83'
  ctx.lineWidth = Math.max(1.25, eel.radius * .21)
  ctx.lineCap = 'round'
  ctx.stroke()

  for (let index = 5; index < points.length - 2; index += 5) {
    const point = points[index]
    dot(ctx, point.x - point.nx * .45, point.y - point.ny * .45, point.radius * .11, skin.accent + '99')
  }
}

function drawEel(ctx, eel, zoom) {
  const skin = SKINS[eel.id === 0 ? 0 : 1 + (eel.id - 1) % (SKINS.length - 1)]
  const radius = eel.radius
  traceBody(ctx, eel, skin)
  ctx.save()
  ctx.translate(eel.x, eel.y)
  ctx.rotate(eel.heading)
  ctx.scale(radius, radius)
  if (eel.boosting) {
    ctx.strokeStyle = skin.light + '7a'
    ctx.lineWidth = .12
    ctx.beginPath()
    ctx.ellipse(-.23, 0, 1.63, 1.22, 0, -.76, .76)
    ctx.stroke()
  }
  const paint = ctx.createLinearGradient(-.7, -1, .2, 1)
  paint.addColorStop(0, skin.light)
  paint.addColorStop(.52, skin.body)
  paint.addColorStop(1, skin.dark)
  ctx.beginPath()
  ctx.ellipse(.03, 0, 1.13, .97, 0, 0, TAU)
  ctx.fillStyle = paint
  ctx.fill()
  ctx.strokeStyle = skin.dark
  ctx.lineWidth = .11
  ctx.stroke()
  ctx.fillStyle = skin.accent
  ctx.fillRect(.43, -.57, .16, 1.14)
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(.46, side * .43, .32, .25, side * -.16, 0, TAU)
    ctx.fillStyle = '#092330'
    ctx.fill()
    ctx.lineWidth = .085
    ctx.strokeStyle = skin.light
    ctx.stroke()
    dot(ctx, .53, side * .43 - .06, .086, '#f5ffff')
  }
  ctx.restore()

  if (eel.id) {
    ctx.fillStyle = '#d4ecea'
    ctx.font = `600 ${11 / zoom}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.fillText(eel.name, eel.x, eel.y - radius - 7 / zoom)
  }
}

function drawMap(ctx, round, width, height) {
  const x = width - 49
  const y = height - 33
  ctx.beginPath()
  ctx.ellipse(x, y, 35, 22, 0, 0, TAU)
  ctx.fillStyle = '#082630e8'
  ctx.fill()
  ctx.strokeStyle = '#81b6b376'
  ctx.lineWidth = 1
  ctx.stroke()
  const mapX = world => x + world / PREPPE_ARENA.x * 31
  const mapY = world => y + world / PREPPE_ARENA.y * 19
  for (const rival of round.rivals) if (rival.alive) dot(ctx, mapX(rival.x), mapY(rival.y), 1.4, '#a4cecd8c')
  dot(ctx, mapX(round.player.x), mapY(round.player.y), 3, '#defc9c')
}

export function createPreppeScene(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const floor = texture(ctx)
  const sprites = PEARL_COLORS.map(pearlSprite)
  let width = 0, height = 0, scale = 1, zoom = 1, shade, lastRound

  function resize(nextWidth, nextHeight, dpr) {
    width = Math.max(1, nextWidth)
    height = Math.max(1, nextHeight)
    scale = Math.min(dpr, 1.75, Math.sqrt(3200000 / (width * height)))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    lastRound = null
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    shade = ctx.createRadialGradient(width * .36, height * .32, height * .13, width / 2, height / 2, Math.hypot(width, height) * .54)
    shade.addColorStop(0, '#60c6ce15')
    shade.addColorStop(.55, '#06283400')
    shade.addColorStop(1, '#03131b6d')
  }

  function draw(round, seconds = 0, reducedMotion = false) {
    if (!width || !height) return
    const player = round.player
    const baseZoom = Math.min(1.35, Math.max(.68, Math.min(width / 565, height / 492)))
    const targetZoom = baseZoom / (1 + Math.max(0, player.radius - 12) * .027 + (player.boosting && !reducedMotion ? .044 : 0))
    zoom = lastRound === round ? zoom + (targetZoom - zoom) * (1 - Math.exp(-seconds * 4.8)) : targetZoom
    lastRound = round
    const halfWidth = width / (2 * zoom), halfHeight = height / (2 * zoom)
    const visible = (point, margin) => Math.abs(point.x - player.x) < halfWidth + margin && Math.abs(point.y - player.y) < halfHeight + margin
    ctx.fillStyle = '#061923'
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.scale(zoom, zoom)
    ctx.translate(-player.x, -player.y)

    ctx.beginPath()
    ctx.ellipse(0, 0, PREPPE_ARENA.x, PREPPE_ARENA.y, 0, 0, TAU)
    ctx.fillStyle = floor
    ctx.fill()
    ctx.lineWidth = 14
    ctx.strokeStyle = '#19394a'
    ctx.stroke()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#f2b590b7'
    ctx.stroke()

    function drawPearl(pearl) {
      if (!visible(pearl, 32)) return
      const pulse = reducedMotion ? 1 : 1 + Math.sin(round.time * 2.6 + pearl.x * .04) * .08
      const radius = pearl.radius * pulse
      const glow = radius * 2.85
      ctx.drawImage(sprites[pearl.color], pearl.x - glow, pearl.y - glow, glow * 2, glow * 2)
      if (pearl.kind === 'gold') {
        ctx.beginPath()
        ctx.ellipse(pearl.x, pearl.y, radius * 1.55, radius * 1.16, -.55, 0, TAU)
        ctx.lineWidth = 1.35
        ctx.strokeStyle = '#fff2ad'
        ctx.stroke()
      }
    }
    for (const pearl of round.pearls) drawPearl(pearl)
    for (const pearl of round.loose) drawPearl(pearl)
    if (round.gold) drawPearl(round.gold)
    for (const eel of round.rivals) if (eel.alive && visible(eel, eel.length + 36)) drawEel(ctx, eel, zoom)
    drawEel(ctx, player, zoom)
    ctx.restore()

    ctx.fillStyle = shade
    ctx.fillRect(0, 0, width, height)
    drawMap(ctx, round, width, height)
  }

  return { resize, draw }
}
