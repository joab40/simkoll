import { clubSlotActivity } from '../shared/checkin-activity.js'

// Activity day and submission order are separate: late entries belong to
// yesterday, while multiple entries on one day retain their actual order.
export function checkinDay(item) {
  return item.activityDate || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(item.createdAt))
}

export function compareCheckinsNewest(a, b) {
  const dayOrder = checkinDay(b).localeCompare(checkinDay(a))
  if (dayOrder) return dayOrder
  return new Date(b.submittedAt || b.createdAt).getTime() - new Date(a.submittedAt || a.createdAt).getTime()
}

export function latestCheckinForDay(items, day) {
  return items.filter((item) => checkinDay(item) === day).slice().sort(compareCheckinsNewest)[0]
}

export function checkinStatus(item) {
  if (!item) return null
  if (item.type === 'before') return item.competition === true ? 'ska tävla' : item.trainingSlot === 'strength' ? 'ska styrketräna' : 'ska träna'
  if (item.type === 'after') return item.competition === true ? 'har tävlat' : ({ swim: 'har simmat', cycling: 'har cyklat', strength: 'har styrketränat', dryland: 'har landtränat', other: 'har tränat annat' }[item.activityType] || 'har tränat')
  return { sick: 'känner sig sjuk', rest: 'vilar idag' }[item.type] || null
}

export function clubCheckinStatuses(items, day) {
  const statuses = new Map()
  for (const item of items.filter(item => checkinDay(item) === day).sort(compareCheckinsNewest)) {
    if (item.competition || item.personalSessionId || !['before','after'].includes(item.type) ||
      clubSlotActivity(item.trainingSlot) !== (item.activityType || 'swim')) continue
    if (!statuses.has(item.trainingSlot)) statuses.set(item.trainingSlot, item)
  }
  return statuses
}

export function checkinFollowUp(items, day) {
  const latest = latestCheckinForDay(items, day)
  const pending = latest?.type === 'after' && [...clubCheckinStatuses(items, day).values()].some(item => item.type === 'before')
  return { followUp: pending || (latest?.type === 'before' && latest.competition !== true), raceFollowUp: latest?.type === 'before' && latest.competition === true }
}
