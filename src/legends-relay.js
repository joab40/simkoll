// Game time is simulated in hundredths. The same displayed marker determines the result.
export const relayTarget = 6000
export const legDuration = 2400

export function markerAt(elapsed, leg, calm) {
  const phase = (elapsed / ((calm ? 2100 : 1400) - 125 * leg)) % 2
  return 1 - Math.abs(phase - 1)
}

export function relaySplit(marker) {
  return 1300 + Math.round(1000 * Math.abs(marker - .5))
}

export function relayTime(value) {
  return (value / 100).toFixed(2).replace('.', ',') + ' s'
}
