import { validActivityDay, shiftActivityDay } from './activity-streak.js'
import { reportDates } from './reports.js'

export const goalStatuses = {planned:'Planerat',active:'Pågår',paused:'Pausat',complete:'Klart'}
export const followupTabs = {attendance:'Närvaro', goals:'Utvecklingsmål', trends:'Trender', actions:'Att följa upp'}

export function followupPeriod(from, to, today) {
  const valid = month => typeof month === 'string' && validActivityDay(month+'-01') && month >= '2000-01' && month <= today.slice(0,7)
  if (!valid(from) || !valid(to) || to < from) return null
  const months = []
  let start = from+'-01'
  while (start.slice(0,7) <= to) {
    if (months.length === 12) return null
    months.push(start.slice(0,7))
    start = shiftActivityDay(reportDates('month',start).end,1)
  }
  const last = shiftActivityDay(start,-1)
  return {start:from+'-01',end:last < today ? last : today,months}
}

// Twelve months ending in the current month, then non-overlapping earlier periods.
export function swimmerFollowupRange(today, previous = 0) {
  const end = new Date(today.slice(0,7)+'-01T12:00Z')
  end.setUTCFullYear(end.getUTCFullYear()-previous)
  const to = end.toISOString().slice(0,7)
  end.setUTCMonth(end.getUTCMonth()-11)
  const from = end.toISOString().slice(0,7)
  return {from:from < '2000-01' ? '2000-01' : from,to}
}

export function followupTrendMonths({months,today}) {
  return months.filter(month => month < today.slice(0,7)).slice(-2)
}

export function attendanceBand(value) {
  return value == null ? 'none' : value < 70 ? 'low' : value < 90 ? 'medium' : value < 100 ? 'near' : 'met'
}
export const percentText = value => value == null ? '–' : value + ' %'
export const targetText = value => value.toLocaleString('sv-SE',{maximumFractionDigits:2})
export const monthLabel = month => new Date(month+'-01T12:00Z').toLocaleDateString('sv-SE',{month:'short',year:'2-digit',timeZone:'UTC'})
export const changeText = n => n == null ? '–' : (n>0?'+':'')+n+' pp'

export function followupTrends(data) {
  const [before,after] = followupTrendMonths(data)
  if (!after) return []
  return data.rows.map(person => {
    const first = person.months[before].percent
    const last = person.months[after].percent
    return {person,first,last,change:first == null || last == null ? null : last-first}
  }).sort((a,b) => (a.change ?? Infinity)-(b.change ?? Infinity))
}

export function followupActions(data) {
  const soon = shiftActivityDay(data.today,14)
  const stale = shiftActivityDay(data.today,-30)
  const actions = []
  for (const person of data.rows) {
    for (const goal of person.goals) {
      if (goal.status === 'complete' || goal.status === 'paused') continue
      if (goal.target && goal.target <= soon) {
        actions.push({person,goal,reason:goal.target < data.today ? 'Måldatum passerat' : 'Mål inom 14 dagar',date:goal.target})
      } else if (goal.updated && goal.updated <= stale) {
        actions.push({person,goal,reason:'Inget nytt på 30 dagar',date:goal.updated,stale:true})
      }
    }
    for (const talk of person.talks) {
      const reason = talk.followup ? 'Uppföljning av samtal' : 'Utvecklingssamtal'
      actions.push({person,talk,reason,date:talk.date})
    }
  }
  return actions.sort((a,b) => a.date.localeCompare(b.date))
}
