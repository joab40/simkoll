import { raceName, tempusRaceTime, compareQualification } from '../shared/qualifications.js'
import { racePool } from '../shared/flight-record.js'

// Each course has an all-time best, even if the selected period is empty.
// Only the expanded race list is paged, never the input to these comparisons.
export function competitionCourses(rows, period) {
  const groups = new Map()
  const standards = new Map()
  if (period.category && period.standards) {
    for (const { event, courses } of compareQualification(period, period.category, rows)) {
      for (const course of courses) standards.set(event + '|' + course.pool, course)
    }
  }
  for (const row of rows) {
    const time = tempusRaceTime(row)
    if (!time) continue
    const event = raceName(row.event) || row.event
    const pool = racePool(row.pool) ?? row.pool
    const key = event + '|' + pool
    if (!groups.has(key)) groups.set(key, { key, event, pool, races: [], standard: standards.get(key) })
    const course = groups.get(key)
    const race = { ...row, event, pool, time }
    if (!course.pb || time < course.pb.time || (time === course.pb.time && race.result_date < course.pb.result_date)) course.pb = race
    if (race.result_date < period.starts || race.result_date > period.ends) continue
    course.races.push(race)
    if (!course.best || time < course.best.time) course.best = race
  }
  for (const course of groups.values()) course.races.sort((a,b) => b.result_date.localeCompare(a.result_date))
  const order = ['frisim', 'ryggsim', 'bröstsim', 'fjärilsim', 'medley']
  const rank = event => {
    const stroke = order.findIndex(name => event.endsWith(' ' + name))
    return stroke < 0 ? order.length : stroke
  }
  return [...groups.values()].sort((a,b) => rank(a.event) - rank(b.event) ||
    a.event.localeCompare(b.event, 'sv', { numeric: true }) || String(a.pool).localeCompare(String(b.pool)))
}

// Pick by result date but keep the incoming display order, also for ties.
export function recentCompetitionResults(results) {
  const groups = new Map()
  for (const result of results) {
    const key = JSON.stringify([result.profile_id, result.event, result.pool || ''])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(result)
  }

  const selected = new Set()
  for (const group of groups.values()) {
    if (group.length > 20) {
      group.sort((a, b) => String(b.result_date || '').localeCompare(String(a.result_date || '')))
    }
    for (const item of group.slice(0, 20)) selected.add(item)
  }
  return results.filter(result => selected.has(result))
}
