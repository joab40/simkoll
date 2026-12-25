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
