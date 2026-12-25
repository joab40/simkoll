// Art direction for the illustrated studio swimmers. These are bounded drawing weights, never
// measurements or predictions about the swimmer. Distance is a preview input.
// Start with the former default distance preview. This is purely a drawing
// reference, so a new avatar still has zero Gainz.
const distanceShape = [-.63, -.65, -.59, -.54]
const startingShape = distanceShape.map(limit => limit * -Math.expm1(-800/400))

const influences = {
  //      shoulders, arms, thighs, calves
  bench:   [1, 1, .1, 0],
  pullup:  [1, 1, 0, 0],
  deadlift:[.5, .42, .85, .4],
  squat:   [.22, .1, 1, .65],
  jump:    [.15, .12, 1, 1],
  rope:    [.1, .16, .5, 1],
  launch:  [.6, .35, 1, 1],
  fifteen: [.85, .7, .83, .67],
  distance:distanceShape,
}

export function novaBuild(gainz = {}) {
  const sums = [0,0,0,0]
  let total = 0
  for (const [mode,weights] of Object.entries(influences)) {
    const value = gainz[mode]
    if (!Number.isFinite(value) || value <= 0) continue
    const amount = Math.min(value, Number.MAX_SAFE_INTEGER)
    total += amount
    weights.forEach((weight,i) => {
      // Only move the contours used by this exercise. Distance eases toward
      // its original limit instead of shrinking the new base a second time.
      const start = startingShape[i]
      const change = mode === 'distance' ? weight-start : weight*(1-start)
      sums[i] += change*amount
    })
  }
  // The mix sets the silhouette. Total effort gradually approaches its limit.
  const scale = total ? -Math.expm1(-total/400)/total : 0
  const [shoulders,arms,thighs,calves] = startingShape.map((start,i) => start+sums[i]*scale)
  return {shoulders,arms,thighs,calves,total}
}

export const baseBuild = novaBuild()
export const programs = {
  gym: { label:'Gym', mix:{bench:.35,pullup:.35,squat:.3} },
  sprint: { label:'Sprint', mix:{fifteen:.35,launch:.25,jump:.2,squat:.1,pullup:.1} },
  distance: { label:'Distans', mix:{distance:1} },
}

export function programBuild(id, amount) {
  const { mix } = programs[id]
  return novaBuild(Object.fromEntries(Object.entries(mix).map(([key,part])=>[key,amount*part])))
}
