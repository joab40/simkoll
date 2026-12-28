import { planningMonday } from './weekly-planning.js'
import { favoriteStrokes } from './legends-player.js'
import { sprint25 } from './legends-km-engine.js'
import { entryAngleAllowed,progressStartLevel } from './legends-entry.js'
import { relaySplit } from './legends-splits.js'

export const practiceWindow = 20
export const sprintStrokes = favoriteStrokes.filter(stroke => stroke !== 'medley')
export const sprintKey = (stroke, calm) => 'sprint-' + stroke + (calm ? '-easy' : '-normal')
const keys = ['block', 'reaction', 'fifteen', 'previousFifteen', 'glide', ...sprintStrokes.flatMap(stroke =>
  [sprintKey(stroke, false), sprintKey(stroke, true)])]

// Old 15 m times went straight from tap to flight. Keep the original best,
// replay and samples, but never race or average against that shorter clock.
export function separateStartClocks(state) {
  const best = state.bests?.fifteen
  if (!best || best.replay?.block != null) return state
  const {fifteen, ...bests} = state.bests
  const {fifteen:history, ...series} = state.practice?.series || {}
  if (history) series.previousFifteen = history
  return {...state, bests:{...bests, previousFifteen:fifteen}, practice:{...state.practice, series}}
}

function better(key, a, b) {
  if (a == null) return b
  if (b == null) return a
  return key === 'glide' ? Math.max(a, b) : Math.min(a, b)
}

function readSeries(state, key) {
  const saved = state.practice?.series?.[key]
  // Earlier Academy versions saved the best run only, with no attempt date.
  const legacy = ['glide','fifteen','previousFifteen'].includes(key) ? state.bests?.[key]?.value : null
  return {recent:saved?.recent || [], best:better(key, saved?.best, legacy), count:saved?.count || 0}
}

// Newest first. Tuples keep the histories within the training_state budget.
// Unix seconds, integer ms / hundredths of a second / cm, optional reaction source.
function append(state, key, now, value, source) {
  const {recent, best, count} = readSeries(state, key)
  const point = [Math.floor(now / 1000), value]
  if (source) point.push(source)
  return {recent:[point, ...recent.slice(0, practiceWindow - 1)], count:count + 1, best:better(key, best, value)}
}

const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Stockholm' })
export const practiceWeek = (now = Date.now()) => planningMonday(localDay.format(now))

// Count completed rounds, not data points. A 15 m round includes a reaction.
// Counters survive eviction from each 20-point series. First results are baselines.
function weekly(state, series, now) {
  const week = practiceWeek(now)
  const saved = state.practice?.weekly
  const prior = saved?.week === week ? saved : { attempts:0, bests:0 }
  const improved = Object.keys(series).some(key => {
    if (series[key] === state.practice?.series?.[key]) return false
    const before = readSeries(state, key).best
    return before != null && series[key].best !== before
  })
  return { week, attempts:prior.attempts + 1, bests:prior.bests + Number(improved) }
}

export function recordDrill(state, mode, run, now) {
  const series = {...state.practice?.series}
  // 'reaction' has always held raw tap milliseconds. Older attempts have
  // no recorded block time and cannot be inferred from today's skills.
  if (mode === 'launch' || mode === 'fifteen') {
    series.reaction = append(state, 'reaction', now, run.launch.reaction, mode)
    if (Number.isSafeInteger(run.launch.block)) series.block = append(state, 'block', now, run.launch.block, mode)
  }
  if (mode === 'glide' || mode === 'fifteen') series[mode] = append(state, mode, now, run.value)
  return {...state.practice, series, weekly:weekly(state,series,now)}
}

export function validSprint(attempt) {
  return (attempt?.clock===undefined||attempt.clock===2) && typeof attempt?.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(attempt.id) &&
    sprintStrokes.includes(attempt.stroke) && typeof attempt.calm === 'boolean' &&
    (attempt.angle===undefined||attempt.clock===2&&entryAngleAllowed(attempt.angle,attempt.stroke==='backstroke')) &&
    Number.isFinite(attempt.marker) && attempt.marker >= 0 && attempt.marker <= 1
}

export const firstStartKey=stroke=>stroke==='backstroke'?'firstBackStart':'firstBlockStart'

// Only the swimmer's own development view receives these two baselines.
export function savedStarts(practice){
  const {firstBlockStart,firstBackStart}=practice??{}
  return {...(firstBlockStart&&{firstBlockStart}),...(firstBackStart&&{firstBackStart})}
}

export function recordSprint(state, attempt, favorite, now, athlete) {
  const {id, marker, stroke, calm} = attempt
  const receipts = state.practice?.receipts || []
  if (receipts.includes(id)) return state.practice
  // Older clients can still submit a finish. Never mix the two clocks.
  const key = (attempt.clock===2?'pace-':'')+sprintKey(stroke, calm)
  const value = attempt.clock===2 ? sprint25(marker,stroke,athlete.model,athlete.progress) :
    relaySplit(marker, favorite, stroke, true, 0)
  const series = {...state.practice?.series, [key]:append(state, key, now, value)}
  // Keep one completed 3D start per start type outside the rolling window.
  // Only the angle comes from the drill. Derive skill before any rewards.
  const starts=savedStarts(state.practice)
  const baseline=firstStartKey(stroke)
  if(!starts[baseline]&&attempt.angle!=null&&validSprint(attempt)){
    starts[baseline]={stroke,angle:attempt.angle,at:now,startLevel:progressStartLevel(athlete.progress)}
  }
  return {...state.practice,series, weekly:weekly(state,series,now),...starts,
    receipts:[id, ...receipts.slice(0, practiceWindow - 1)]}
}

export function practiceView(state) {
  state = separateStartClocks(state)
  const result = {}
  for (const key of keys) {
    const series = readSeries(state, key)
    const paced = key.startsWith('sprint-') && state.practice?.series?.['pace-'+key]
    if (series.best != null) result[paced?'previous-'+key:key] = series
    if (paced) result[key] = readSeries(state,'pace-'+key)
  }
  return result
}

// Compare two complete, disjoint groups. A positive change is always an improvement.
export function practiceStats(key, series) {
  const recent = series?.recent || []
  // Compare the same rounded times the swimmer sees in the two columns.
  const mean = offset => Math.round(recent.slice(offset, offset + 5).reduce((sum, point) => sum + point[1], 0) / 5)
  const average = recent.length >= 5 ? mean(0) : null
  const previous = recent.length >= 10 ? mean(5) : null
  const gain = (now, before) => key === 'glide' ? now - before : before - now
  const change = previous == null ? null : gain(average, previous)
  const delta = recent.length < 2 ? null : gain(recent[0][1], recent[1][1])
  return {average, previous, change, delta, latest:recent[0]?.[1], best:series?.best}
}
