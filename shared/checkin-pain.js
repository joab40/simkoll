const paired = {
  shoulder: 'axel', arm: 'överarm', elbow: 'armbåge', forearm: 'underarm',
  wrist: 'handled', hand: 'hand', hip: 'höft', thigh: 'lår', knee: 'knä',
  ankle: 'vrist / fotled', foot: 'fot',
}

export const painLabels = {}
for (const view of ['front', 'back']) {
  const front = view === 'front'
  const suffix = front ? ' · fram' : ' · bak'
  const center = front
    ? { head: 'Huvud', neck: 'Hals', chest: 'Bröstkorg', belly: 'Mage' }
    : { head: 'Huvud', neck: 'Nacke', upper: 'Övre rygg', lower: 'Ländrygg' }
  for (const [part, label] of Object.entries(center)) painLabels[view + '-' + part] = label + suffix
  const parts = { ...paired, ...(front ? { groin: 'ljumske', shin: 'underben' } : { glute: 'säte', calf: 'vad', blade: 'skulderblad', heel: 'häl' }) }
  for (const [part, label] of Object.entries(parts)) {
    for (const side of ['left', 'right']) {
      painLabels[[view, side, part].join('-')] = (side === 'left' ? 'Vänster ' : 'Höger ') + label + suffix
    }
  }
}

// An empty object means an explicit no. Missing answers stay missing.
export function validPain(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, score]) => Object.hasOwn(painLabels, key) &&
      Number.isInteger(score) && score >= 1 && score <= 10)
}

export function painSummary(value) {
  if (!validPain(value)) return ''
  return Object.entries(value).map(([key, score]) => painLabels[key] + ' ' + score + '/10').join(' • ') || 'Ingen smärta'
}
