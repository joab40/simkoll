// Art direction for Nova only. These are bounded drawing weights, never
// measurements or predictions about the swimmer. Distance is a preview input.
const influences = {
  //      shoulders, arms, thighs, calves
  bench:   [1, 1, .1, 0],
  pullup:  [1, 1, 0, 0],
  squat:   [.22, .1, 1, .65],
  jump:    [.15, .12, 1, 1],
  rope:    [.1, .16, .5, 1],
  launch:  [.6, .35, 1, 1],
  fifteen: [.85, .7, .83, .67],
  distance:[-.63, -.65, -.59, -.54],
}

export function novaBuild(gainz = {}) {
  const sums = [0,0,0,0]
  let total = 0
  for (const [mode,weights] of Object.entries(influences)) {
    const value = gainz[mode]
    if (!Number.isFinite(value) || value <= 0) continue
    const amount = Math.min(value, Number.MAX_SAFE_INTEGER)
    total += amount
    weights.forEach((weight,i) => { sums[i] += weight*amount })
  }
  // The mix sets the silhouette. Total effort gradually approaches its limit.
  const scale = total ? -Math.expm1(-total/400)/total : 0
  const [shoulders,arms,thighs,calves] = sums.map(sum => sum*scale)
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
