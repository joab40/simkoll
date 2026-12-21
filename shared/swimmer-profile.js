import { racePool } from './flight-record.js'
import { formatTrainingTime, parseTrainingTime } from './swim-times.js'

// Keep the API's newest-first order inside each event. Only compare like courses.
export function profileRaceGroups(results) {
  const groups = new Map()
  for (const result of results) {
    const event = result.event?.trim() || 'Okänd gren'
    const length = racePool(result.pool)
    const pool = length ? `${length} m` : String(result.pool || '').trim() || 'Bassäng saknas'
    const key = JSON.stringify([event, pool])
    if (!groups.has(key)) groups.set(key, { key, event, pool, items: [], best: null })
    const group = groups.get(key)
    const time = result.result_time == null ? parseTrainingTime(result.swim_time) : Number(result.result_time)
    const valid = Number.isSafeInteger(time) && time > 0 && !/^\s*(dsq|dns|dq|disk|dnf)/i.test(result.swim_time)
    group.items.push({ ...result, label: valid ? formatTrainingTime(time) : result.swim_time || 'Tid saknas' })
    if (valid && length && result.event?.trim() && (group.best === null || time < group.best)) group.best = time
  }
  return [...groups.values()].sort((a, b) => a.event.localeCompare(b.event, 'sv', { numeric: true }) || a.pool.localeCompare(b.pool, 'sv'))
}
