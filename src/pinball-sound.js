// Short mechanical transients, resonating steel and water. One audio graph per table.
export function createPinballSound() {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return null
  const ctx = new Audio({ latencyHint: 'interactive' })
  const bus = ctx.createGain()
  bus.gain.value = .55
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -13
  limiter.ratio.value = 6
  bus.connect(limiter).connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  // A low continuous rumble follows the steel ball, brighter on raised tracks.
  const roll = ctx.createBufferSource()
  roll.buffer = noise
  roll.loop = true
  const body = ctx.createBiquadFilter()
  body.type = 'bandpass'
  body.Q.value = 2.4
  const level = ctx.createGain()
  level.gain.value = 0
  roll.connect(body).connect(level).connect(bus)
  roll.start()
  let beat = -1
  function rolling(game) {
    if (game.boss && game.balls.some(ball => !ball.parked)) {
      const index = game.boss.index
      const step = Math.floor((game.liveTicks - game.boss.start) / [60, 48, 36, 24][index])
      if (step !== beat) {
        beat = step
        const base = [55, 73.42, 65.41, 49][index]
        const note = base * [1, 1.5, 2, 1.2, 1, 2.4, 1.5, 1.125][step % 8]
        voice('triangle', note, note, .42, .16)
        if (index === 3) voice('sine', note * 4, note * 4.01, .28, .09, .09, step % 2 ? -.4 : .4)
        if (step % 4 === 0) voice('sine', 132, 32, .29, .45)
      }
    }
    let speed = 0, raised = false
    for (const ball of game.balls) {
      if (ball.parked) continue
      speed = Math.max(speed, Math.hypot(ball.vx, ball.vy))
      if (ball.loop) raised = true
    }
    const intensity = game.status === 'playing' ? Math.min(speed / 900, 1) : 0
    const t = ctx.currentTime
    body.frequency.setTargetAtTime((raised ? 560 : 125) + intensity * 290, t, .045)
    level.gain.setTargetAtTime(intensity * (raised ? .19 : .09), t, .035)
  }

  function voice(kind, from, to, length, volume, delay = 0, pan = 0) {
    const t = ctx.currentTime + delay
    const hiss = kind === 'noise'
    const source = hiss ? ctx.createBufferSource() : ctx.createOscillator()
    const filter = hiss ? ctx.createBiquadFilter() : source
    if (hiss) {
      source.buffer = noise
      filter.type = 'bandpass'
      source.connect(filter)
    } else source.type = kind
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const envelope = ctx.createGain()
    const gain = envelope.gain
    gain.setValueAtTime(0, t)
    gain.linearRampToValueAtTime(volume, t + .002)
    gain.exponentialRampToValueAtTime(.0001, t + length)
    filter.connect(envelope)
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      envelope.connect(stereo).connect(bus)
    } else envelope.connect(bus)
    source.start(t)
    source.stop(t + length)
  }

  function bell(hz, pan, delay = 0) {
    voice('sine', hz, hz * .998, .38, .16, delay, pan)
    voice('sine', hz * 2.71, hz * 2.71, .12, .05, delay, pan)
    voice('noise', 4300, 1300, .04, .2, delay, pan)
  }
  function paddle(right, down) {
    const pan = right ? .55 : -.55
    voice('triangle', down ? 240 : 165, 64, .09, down ? .47 : .21, 0, pan)
    voice('noise', right ? 3400 : 2750, 550, .063, down ? .58 : .25, 0, pan)
    voice('sine', right ? 774 : 685, 480, .055, .09, .018, pan)
  }
  function hit({ type, x }) {
    const pan = Math.max(-.8, Math.min(.8, (x - 264) / 310))
    if (type === 'guardian') {
      voice('noise', 820, 85, 1.15, .55)
      voice('sawtooth', 115, 32, .85, .19)
    } else if (type === 'strike' || type === 'wound') {
      voice('noise', 2400, 90, .32, .5)
      voice('sine', 220, 48, .24, .45)
    } else if (type === 'launch' || type === 'return') {
      voice('noise', 350, 4200, .55, .55, 0, .7)
      voice('triangle', 520, 80, .24, .3, 0, .7)
    } else if (type === 'flip' || type === 'sling' || type === 'nudge') {
      voice('noise', 3800, 260, .09, .45, 0, pan)
      voice('sine', 560, 110, .1, .32, 0, pan)
    } else if (type === 'ice' || type === 'pop') {
      voice('triangle', 245, 70, .12, .37, 0, pan)
      bell((type === 'pop' ? 1.5 : 1) * (x < 240 ? 523 : x > 290 ? 784 : 659), pan)
    } else if (type === 'target') {
      bell([523, 587, 659, 784, 880][Math.round((x - 114) / 75)], pan)
    } else if (type === 'jackpot' || type === 'isfall') {
      voice('noise', 6800, 380, .78, .68)
      for (let i = 0; i < 6; i++) voice('sine', 360 + i * 87, 1180 + i * 132, .105, .13, i * .041, Math.sin(i) * .55)
      bell(1046, 0, .16)
    } else if (type === 'drain' || type === 'tilt') {
      voice('triangle', type === 'drain' ? 195 : 340, 48, .54, .38)
      voice('noise', 1900, 150, .28, .4)
    } else if (type === 'rampShot') {
      voice('noise', 480, 5200, .68, .47, 0, pan)
      voice('sine', 175, 880, .52, .13, 0, pan)
    } else if (type === 'auroraDouble' || type === 'victory') {
      const notes = [392, 494, 587, 784, 988, 1175, 1568]
      notes.forEach((hz, i) => bell(hz, (i - 3) / 5, i * .065))
      voice('triangle', 196, 98, .86, .36)
    } else if (type === 'orbit' || type === 'loop') {
      voice('noise', 420, 4700, .42, .3, 0, pan)
      bell(988, pan)
    } else if (['ramp', 'iceOpen', 'multiball', 'diamond', 'midnight', 'combo'].includes(type)) {
      voice('noise', 220, 5500, .88, .33)
      const notes = [523, 659, 784, 1046]
      notes.forEach((hz, i) => bell(hz, pan, .09 * i))
    }
  }
  return {
    paddle, hit, rolling,
    resume() { if (ctx.state !== 'running') ctx.resume().catch(() => {}) },
    close() { roll.stop(); bus.disconnect(); ctx.close().catch(() => {}) },
  }
}
