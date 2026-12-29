// FIT length durations are milliseconds. Use one clock in hundredths,
// including rests, and a separate active clock for each uninterrupted swim.
const strokes = ['freestyle','backstroke','breaststroke','butterfly']

export function poolWorkout(pool, rows) {
  if (![25,50].includes(pool)) throw new Error('Passreplay stöder bassänger på 25 eller 50 meter.')
  if (!rows.length) throw new Error('Passet saknar tider per längd. Välj en bassängaktivitet med längdtider.')
  if (rows.length > 2000) throw new Error('Passet har fler än 2 000 längder.')
  const sets = [], lengths = []
  let total = 0, active = 0, previousEnd, current
  for (const row of rows) {
    const duration = Math.round(row.ms / 10)
    if (![0,1].includes(row.type) || !(duration > 0) || duration > 8640000) {
      throw new Error('En längd saknar giltig tid eller uppgift om vila.')
    }
    // FIT start times only have whole-second precision. Do not count
    // rounding noise or add an explicit idle length to the same gap twice.
    const gap = row.start * 100 - previousEnd
    if (gap > 150) { total += gap; current = null }
    previousEnd = row.start * 100 + duration
    if (row.type === 0) { total += duration; current = null; continue }
    if (!current || row.lap) {
      current = {start:total,first:lengths.length,times:[],strokes:[],total:0}
      sets.push(current)
    }
    const stroke = strokes[row.stroke] ?? (row.stroke === 4 ? 'drill' : null)
    lengths.push({start:total,duration,stroke,count:row.strokes ?? null,set:sets.length-1})
    current.times.push(duration)
    current.strokes.push(stroke)
    current.total += duration
    total += duration
    active += duration
  }
  if (!lengths.length || total > 8640000) throw new Error('Passet saknar simmade längder eller har en ogiltig tidslinje.')
  for (const [i,set] of sets.entries()) {
    set.rest = (sets[i+1]?.start ?? total) - set.start - set.total
    set.distance = set.times.length * pool
    const medley = set.strokes.length%4===0 && set.strokes.every((s,j) =>
      s===['butterfly','backstroke','breaststroke','freestyle'][Math.floor(4*j/set.strokes.length)])
    set.stroke = medley ? 'medley' : set.strokes.every(s => s === set.strokes[0]) ? set.strokes[0] : 'mixed'
  }
  return {pool,sets,lengths,total,active,distance:lengths.length*pool}
}

export function workoutFrame(workout, time) {
  const {lengths,sets,pool} = workout
  const index = Math.max(0,lengths.findLastIndex(length => length.start <= time))
  const length = lengths[index], set = sets[length.set]
  const fraction = Math.min(1,Math.max(0,(time-length.start)/length.duration))
  const rest = time < length.start ? length.start-time :
    fraction===1 ? Math.max(0,(lengths[index+1]?.start ?? workout.total)-time) : 0
  return {index,length,set,rest,meters:Math.floor((index+fraction)*pool),seconds:Math.max(0,(time-set.start)/100)}
}

export function sampleWorkout() {
  const rows = []
  for (const [i,times] of [[1690,1830,1850,1790],[2070,2190,2230,2170],[1690,2020,2260,1760],[1620,1770,1810,1720]].entries()) {
    if (i) rows.push({type:0,ms:20000})
    times.forEach((time,j) => rows.push({type:1,stroke:i===1?2:i===2?[3,1,2,0][j]:0,ms:time*10,strokes:8+j}))
  }
  return poolWorkout(25,rows)
}
