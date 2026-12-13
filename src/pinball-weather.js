import { guardianPosition, GUARDIANS } from './pinball-engine.js'

export function paintWeather(ctx, game, width, height, motion) {
  const index = game.boss?.index
  if (index !== 1 && index !== 3) return
  const t = motion ? game.liveTicks / 120 : 0
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let n = 0; n < 2; n++) {
    const glow = ctx.createLinearGradient(0, 0, 0, height * .48)
    glow.addColorStop(0, n ? '#1afdb946' : '#9d4cff65')
    glow.addColorStop(1, '#158bff00')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.moveTo(0, 0)
    for (let x = 0; x <= 100; x++) ctx.lineTo(x * width / 100, height * (.26 + .1 * Math.sin(x / 14 + n * 2 + t) + .035 * Math.sin(x / 6 - t)))
    ctx.lineTo(width, 0)
    ctx.fill()
  }
  ctx.fillStyle = '#d1f6ffad'
  if (index === 1) for (let i = 0; i < 85; i++) {
    ctx.fillRect((i * 73 + t * 88) % width, (i * 173 + t * (70 + i)) % height, 1 + i % 2, 2 + i % 3)
  }
  ctx.restore()
}

// Canvas fallback for devices without WebGL.
export function paintGuardian(ctx, game, motion, portraits) {
  if (!game.boss) return
  const { x, y, radius } = guardianPosition(game)
  const { index } = game.boss
  const color = GUARDIANS[index].color
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(radius / 32, radius / 32)
  ctx.shadowColor = color
  ctx.shadowBlur = 12
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.fillStyle = '#06172b'
  ctx.beginPath()
  ctx.arc(0, 0, 31, 0, 2 * Math.PI)
  ctx.fill()
  ctx.stroke()
  const image = portraits[Number(index === 3)]
  if (image.naturalWidth) {
    ctx.clip()
    ctx.shadowBlur = 0
    const size = image.naturalWidth / (index === 3 ? 1 : 3)
    const offset = motion ? 2 * Math.sin(game.tick / 30) : 0
    ctx.drawImage(image, index === 3 ? 0 : size * index, index === 3 ? 0 : size * .32, size, size, -34, -34 + offset, 68, 68)
  }
  ctx.restore()
}
