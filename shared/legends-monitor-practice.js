import { practiceStats } from './legends-practice.js'

// A change within one percent stays neutral. Always show the exact difference.
export function practiceTrend(key, series) {
  const stats = practiceStats(key,series)
  const { change, previous } = stats
  const recent = series?.recent || []
  const spread = start => {
    const values = recent.slice(start,start+5).map(point=>point[1])
    return Math.max(...values) - Math.min(...values)
  }
  const status = change == null ? 'waiting' : Math.abs(change)*100 <= previous ? 'steady' : change>0 ? 'up' : 'review'
  return { ...stats, status, tighter:change!=null && spread(0)<spread(5) }
}

export function groupProgress(entries) {
  const summary = { shared:entries.length, active:0, attempts:0, bests:0, improved:0, comparable:0 }
  for(const { results, attempts, bests } of entries) {
    summary.active += Number(attempts>0)
    summary.attempts += attempts
    summary.bests += bests
    const trends = Object.entries(results).filter(([key])=>!key.startsWith('previous')).map(([key,series])=>practiceTrend(key,series))
    summary.improved += Number(trends.some(t=>t.status==='up'))
    summary.comparable += Number(trends.some(t=>t.change!=null))
  }
  return summary
}
