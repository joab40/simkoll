import { coachWeekAddDays } from '../shared/coach-week.js'

// API order is activity day, then submission time. Only an explicit no
// establishes zero. A different area alone says nothing about this one.
export function painHistory({ answers, today }, days, phase) {
  const start = coachWeekAddDays(today, 1 - days)
  const rows = answers.filter(row => row.date >= start && row.date <= today && (!phase || row.type === phase))
  const areas = new Set(rows.flatMap(row => Object.keys(row.pain)))
  const reports = Array.from(areas, key => {
    const points = []
    const dates = new Set()
    for (const row of rows) {
      if (Object.hasOwn(row.pain, key)) dates.add(row.date)
      else if (!dates.size || Object.keys(row.pain).length) continue
      points.push({ ...row, score: row.pain[key] ?? 0 })
    }
    const last = points.at(-1)
    const change = last.date === points[0].date ? null : last.score - points[0].score
    return { key, count: dates.size, points, last, change }
  })
  reports.sort((a, b) => b.count - a.count || b.last.date.localeCompare(a.last.date) || b.last.score - a.last.score)
  return { reports, answeredDays: new Set(rows.map(row => row.date)).size }
}
