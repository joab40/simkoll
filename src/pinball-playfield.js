import { PINBALL_ORBITS, PINBALL_RAILS, PINBALL_TARGETS } from './pinball-engine.js'

export const PINBALL_BUMPER_LIGHTS = ['#ff2546', '#ffb21a', '#ff2546']
export const PINBALL_MODE_NAMES = { aurora: 'Norrsken', multiball: 'Aurora Multiball', midnight: 'Midnight Sun', diamond: 'Black Diamond' }

export function samplePinballBall(ball, fraction, pose) {
  pose.x = ball.x + ((ball.previousX ?? ball.x) - ball.x) * (1 - fraction)
  pose.y = ball.y + ((ball.previousY ?? ball.y) - ball.y) * (1 - fraction)
  pose.angle = ball.angle + ((ball.previousAngle ?? ball.angle) - ball.angle) * (1 - fraction)
  return pose
}

const displayColors = { aurora: '#83eeff', multiball: '#c4afff', midnight: '#ffe698', diamond: '#edb9ff' }

export function paintRaceDisplay(ctx, mode, targetMask) {
  const accent = displayColors[mode]
  ctx.beginPath()
  ctx.roundRect(2, 2, 420, 91, 13)
  ctx.fillStyle = '#0a1424'
  ctx.fill()
  ctx.lineWidth = 2.8
  ctx.strokeStyle = accent + '91'
  ctx.stroke()
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f3f8ff'
  ctx.font = '800 31px system-ui, sans-serif'
  ctx.fillText(PINBALL_MODE_NAMES[mode].toUpperCase(), 16, 29, 259)
  const lit = PINBALL_TARGETS.map((_, index) => mode === 'midnight' || Boolean(targetMask & (1 << index)))
  ctx.font = '750 18px system-ui, sans-serif'
  ctx.fillStyle = '#becde4'
  ctx.textAlign = 'right'
  ctx.fillText(lit.filter(Boolean).length + '/' + lit.length + ' DISTANSER', 407, 29)
  const step = 400 / lit.length
  for (const [index, on] of lit.entries()) {
    ctx.beginPath()
    ctx.roundRect(16 + step * index, 58, step - 10, 14, 4)
    ctx.fillStyle = on ? accent : '#28364f'
    ctx.fill()
  }
}

// Each ramp runs along the outside of its collision rail and through the scoring gate.
export const PINBALL_RAMPS = [-1, 1].map((side, index) => {
  const rail = PINBALL_RAILS[4 + index]
  const gate = PINBALL_ORBITS[index]
  const [entrance] = rail
  const exit = rail.at(-1)
  return {
    gate,
    color: index === 0 ? '#01cfff' : '#159fff',
    sections: [
      [gate.x - side * 37, 483, 8],
      [gate.x - side * 11, 419, 8.5],
      [gate.x + side * 3, 363, 13],
      [entrance[0] + side * 17, entrance[1], 26],
      [rail[1][0] + side * 17, rail[1][1], 44],
      [rail[2][0] + side * 17, rail[2][1], 65],
      [gate.x, gate.y, 91],
      [rail[4][0] + side * 17, rail[4][1], 105],
      [rail[5][0] + side * 17, rail[5][1], 87],
      [exit[0] + side * 17, exit[1], 61],
      [exit[0] - side * 23, 76, 27],
      [exit[0] - side * 55, 67, 8],
    ],
  }
})


// The swimmer is printed on the playfield, below every rail and moving ball.
export function poolDecal(onReady) {
  const canvas = document.createElement('canvas')
  canvas.width = 560
  canvas.height = 440
  const ctx = canvas.getContext('2d')
  const art = new Image()
  art.onload = () => {
    ctx.drawImage(art, 455, 532, 375, 164, 40, 60, 480, 314)
    ctx.globalCompositeOperation = 'destination-in'
    for (const fade of [ctx.createLinearGradient(40, 0, 520, 0), ctx.createLinearGradient(0, 60, 0, 374)]) {
      fade.addColorStop(0, 'transparent')
      fade.addColorStop(.14, '#fff')
      fade.addColorStop(.86, '#fff')
      fade.addColorStop(1, 'transparent')
      ctx.fillStyle = fade
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.globalCompositeOperation = 'source-over'
    for (const x of [54, 506]) {
      for (let i = 0; i < 31; i++) {
        const y = 18 + i * 13.5
        const base = i % 12 < 4 ? '#ffb822' : i % 12 < 8 ? '#cee6ff' : '#00c6ed'
        const float = ctx.createLinearGradient(x - 9, 0, x + 9, 0)
        for (const [t, c] of [[0, '#03152e'], [.26, base], [.43, '#fff'], [.61, base], [1, '#03152e']]) float.addColorStop(t, c)
        ctx.beginPath()
        ctx.roundRect(x - 9, y - 7, 18, 14, 5)
        ctx.fillStyle = float
        ctx.fill()
        ctx.strokeStyle = '#081a35'
        ctx.stroke()
      }
    }
    onReady()
  }
  art.src = '/assets/norrland-pinball/nm-table.png'
  return canvas
}
