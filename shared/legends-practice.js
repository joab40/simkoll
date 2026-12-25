import { favoriteStrokes } from './legends-player.js'
import { relaySplit } from './legends-splits.js'

export const practiceWindow = 20
export const sprintStrokes = favoriteStrokes.filter(stroke => stroke !== 'medley')
export const sprintKey = (stroke, calm) => 'sprint-' + stroke + (calm ? '-easy' : '-normal')
const keys = ['reaction', 'fifteen', 'glide', ...sprintStrokes.flatMap(stroke =>
  [sprintKey(stroke, false), sprintKey(stroke, true)])]

function better(key, a, b) {
  if (a == null) return b
  if (b == null) return a
  return key === 'glide' ? Math.max(a, b) : Math.min(a, b)
}

function readSeries(state, key) {
  const saved = state.practice?.series?.[key]
  // Earlier Academy versions saved the best run only, with no attempt date.
  const legacy = (key === 'glide' || key === 'fifteen') ? state.bests?.[key]?.value : null
  return {recent:saved?.recent || [], best:better(key, saved?.best, legacy), count:saved?.count || 0}
}

// Newest first. Tuples keep all eleven histories within the training_state budget.
// Unix seconds, integer ms / hundredths of a second / cm, optional reaction source.
function append(state, key, now, value, source) {
  const {recent, best, count} = readSeries(state, key)
  const point = [Math.floor(now / 1000), value]
  if (source) point.push(source)
  return {recent:[point, ...recent.slice(0, practiceWindow - 1)], count:count + 1, best:better(key, best, value)}
}

export function recordDrill(state, mode, run, now) {
  const series = {...state.practice?.series}
  // Startjakten awards points. Only its actual signal delay is a time.
  if (mode === 'launch' || mode === 'fifteen') {
    series.reaction = append(state, 'reaction', now, run.launch.reaction, mode)
  }
  if (mode === 'glide' || mode === 'fifteen') series[mode] = append(state, mode, now, run.value)
  return {...state.practice, series}
}

export function validSprint(attempt) {
  return typeof attempt?.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(attempt.id) &&
    sprintStrokes.includes(attempt.stroke) && typeof attempt.calm === 'boolean' &&
    Number.isFinite(attempt.marker) && attempt.marker >= 0 && attempt.marker <= 1
}

export function recordSprint(state, attempt, favorite, now) {
  const {id, marker, stroke, calm} = attempt
  const receipts = state.practice?.receipts || []
  if (receipts.includes(id)) return state.practice
  const key = sprintKey(stroke, calm)
  const value = relaySplit(marker, favorite, stroke, true, 0)
  return {series:{...state.practice?.series, [key]:append(state, key, now, value)},
    receipts:[id, ...receipts.slice(0, practiceWindow - 1)]}
}

export function practiceView(state) {
  const result = {}
  for (const key of keys) {
    const series = readSeries(state, key)
    if (series.best != null) result[key] = series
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
