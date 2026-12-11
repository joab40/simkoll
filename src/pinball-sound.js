// Short, synthesized effects keep the table responsive even on a slow connection.
export function createPinballSound() {
  let context = null, noise = null, master = null, lastSmallHit = -Infinity

  function tone(start, from, to, duration, level, type = 'sine') {
    const oscillator = context.createOscillator(), envelope = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration)
    envelope.gain.setValueAtTime(.001, start)
    envelope.gain.linearRampToValueAtTime(level, start + .009)
    envelope.gain.exponentialRampToValueAtTime(.001, start + duration)
    oscillator.connect(envelope).connect(master)
    oscillator.start(start)
    oscillator.stop(start + duration)
  }

  function texture(start, frequency, duration, level, rise = .012) {
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), envelope = context.createGain()
    source.buffer = noise
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(frequency, start)
    filter.frequency.exponentialRampToValueAtTime(frequency * .55, start + duration)
    filter.Q.value = .8
    envelope.gain.setValueAtTime(.001, start)
    envelope.gain.linearRampToValueAtTime(level, start + rise)
    envelope.gain.exponentialRampToValueAtTime(.001, start + duration)
    source.connect(filter).connect(envelope).connect(master)
    source.start(start)
    source.stop(start + duration)
  }

  function fanfare(start, notes) {
    notes.forEach((note, index) => {
      tone(start + index * .085, note, note * .995, .26, .12, 'triangle')
    })
  }

  return {
    unlock() {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return
      try {
        if (!context) {
          context = new Audio()
          master = context.createGain()
          master.gain.value = .57
          master.connect(context.destination)
          noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
          const samples = noise.getChannelData(0)
          for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1
        }
        if (context.state === 'suspended') void context.resume().catch(() => {})
      } catch { /* Audio availability varies by device. */ }
    },
    play(type) {
      if (context?.state !== 'running') return
      const now = context.currentTime
      if (type === 'launch') {
        texture(now, 1550, .28, .17)
        fanfare(now, [392, 523.25, 784])
      } else if (type === 'ice' || type === 'jackpot') {
        if (now - lastSmallHit < .07) return
        lastSmallHit = now
        texture(now, type === 'jackpot' ? 2700 : 4500, .17, .27)
        tone(now, type === 'jackpot' ? 870 : 630, 368, .14, .16, 'triangle')
        tone(now + .025, 1661, 980, .13, .065)
      } else if (type === 'drain') {
        texture(now, 580, .49, .24, .045)
        tone(now, 255, 87, .26, .09)
      } else if (['multiball', 'midnight', 'diamond', 'combo', 'record'].includes(type)) {
        texture(now, 740, 1.24, .88, .18)
        for (let clap = 0; clap < 5; clap += 1) texture(now + .15 + clap * .097, 1950 + clap * 110, .16, .15)
        fanfare(now, type === 'diamond' ? [466, 622, 740, 932] : [392, 493.88, 587.33, 783.99])
        tone(now, 170, 72, .36, .15)
      } else if (type === 'tilt') {
        tone(now, 136, 72, .46, .22, 'triangle')
        texture(now, 670, .3, .18)
      } else if (type === 'orbit' || type === 'saved') {
        fanfare(now, [523.25, 659.25, 783.99])
      } else if (now - lastSmallHit > .045) {
        lastSmallHit = now
        texture(now, 1350, .085, .16)
        tone(now, 320, 192, .077, .105, 'triangle')
      }
    },
    dispose() {
      if (context && context.state !== 'closed') void context.close().catch(() => {})
      context = null
      noise = null
      master = null
    },
  }
}
