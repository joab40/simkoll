// Times in seconds use a single clock per clip (media timestamps or live sample times).
export function jumpMeasurement(frames, takeoff, landing) {
  if (!Number.isInteger(takeoff) || !Number.isInteger(landing) ||
      takeoff < 1 || landing <= takeoff || landing >= frames.length) return null
  const flight = frames[landing].time - frames[takeoff].time
  if (!(flight >= .12 && flight <= 1.1)) return null
  const gap = Math.max(frames[takeoff].time - frames[takeoff - 1].time,
    frames[landing].time - frames[landing - 1].time)
  if (!(gap > 0) || gap > .1) return null
  const height = t => 9.81 * t * t * 100 / 8
  return { ms: Math.round(flight * 1000), cm: height(flight), frameEffect: height(flight + gap) - height(flight) }
}

// Compare each column with the floor beneath the guide. Look for a contiguous
// patch (shoe/toes) rather than a single bright pixel or speck of noise.
function lowestEdge({ data, width, height }, guide, floor) {
  const x0 = Math.floor(width * .12), x1 = width - x0
  const run = Math.max(3, Math.round(width * .035))
  const limit = Math.max(0, guide - Math.round(height * .35))
  for (let y = floor - 2; y >= limit; y--) {
    let count = 0
    for (let x = x0; x < x1; x++) {
      const i = (width * y + x) * 4, j = (width * floor + x) * 4
      const diff = Math.abs(data[i] - data[j]) + Math.abs(data[i+1] - data[j+1]) + Math.abs(data[i+2] - data[j+2])
      count = diff > 110 ? count + 1 : 0
      if (count >= run) return y
    }
  }
  return limit
}

export function detectJump(frames, floor = .76) {
  if (frames.length < 8 || !(floor >= .2 && floor <= .93)) return null
  const { width, height } = frames[0].image
  const guide = Math.round(floor * height)
  for (const [i,{image,time}] of frames.entries()) {
    if (image.width !== width || image.height !== height || !Number.isFinite(time) ||
      (i && time <= frames[i-1].time)) return null
  }
  const sample = offset => {
    const row = Math.min(height-1,guide+Math.round(height*offset))
    return frames.map(({image})=>lowestEdge(image,guide,row))
  }
  let edges = sample(.11)
  // A fixed stripe or caption below the feet can obscure the floor reference.
  // Only retry near the guide when the original reference sees a low, static edge.
  if (edges.every(edge=>edge>guide+height*.08)) {
    edges = sample(.04)
    if (edges.slice(0,6).some(edge=>Math.abs(edge-guide)>height*.025)) return null
  }
  const baseline = edges.slice(0, 6).sort((a,b) => a-b)
  const ground = baseline[3]
  if (Math.abs(ground - guide) > height * .08 || baseline[5] - baseline[0] > height * .04) return null
  const threshold = ground - Math.max(1, Math.round(.012 * height))
  const candidates = []
  let start = null, peak = 0
  for (let i = 0; i < edges.length; i++) {
    if (edges[i] < threshold) {
      start ??= i
      peak = Math.max(peak, ground - edges[i])
      continue
    }
    if (start !== null) {
      if (start >= 6 && peak >= .07 * height && i + 2 < frames.length &&
          edges[i+1] >= threshold && edges[i+2] >= threshold &&
          jumpMeasurement(frames, start, i)) candidates.push([start, i])
      start = null
      peak = 0
    }
  }
  // An ambiguous clip needs human review. Never guess which of two jumps to score.
  return candidates.length === 1 ? candidates[0] : null
}
