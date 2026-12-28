import { supabaseRequest } from './supabase.js'
import { visibleCalendarActivities, loadHiddenCalendarActivities } from './calendar-visibility.js'

function compactSportAdminNotes(value) {
  const text = String(value || '').replace(/\r\n?/g, '\n').trim()
  if (!text) return ''
  // Some SportAdmin feeds contain a short summary followed by the same
  // labelled sections again. Keep the first occurrence of each section.
  const labels = ['Priser', 'Grenar', 'Grupper från SSS', 'Ledare', 'Ta med']
  const matcher = new RegExp(`(?=(?:${labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\s*:)`, 'gi')
  const chunks = text.split(matcher)
  const seen = new Set()
  return chunks.filter((chunk) => {
    const match = chunk.match(/^\s*(Priser|Grenar|Grupper från SSS|Ledare|Ta med)\s*:/i)
    if (!match) return true
    const key = match[1].toLocaleLowerCase('sv-SE')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).join('').replace(/\n{3,}/g, '\n\n').trim()
}

export function parseSportAdminIcs(source, { strict = false, from = '', to = '' } = {}) {
  const lines = String(source || '').replace(/\r\n[ \t]/g, '').split(/\r?\n/), events = []
  const timestamp = value => {
    const match = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/)
    if (!match) return null
    let date = `${match[1]}-${match[2]}-${match[3]}`, time = match[4] ? `${match[4]}:${match[5]}` : ''
    if (match[7]) {
      const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(`${date}T${time}:${match[6] || '00'}Z`))
      const part = name => parts.find(item => item.type === name)?.value
      date = `${part('year')}-${part('month')}-${part('day')}`; time = `${part('hour')}:${part('minute')}`
    }
    return { date, time }
  }
  let event = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { event = {}; continue }
    if (line === 'END:VEVENT') {
      if (event?.date && event.title && (!from || event.date >= from) && (!to || event.date <= to)) {
        const minutes = event.time && event.end?.time ? (Date.parse(`${event.end.date}T${event.end.time}:00Z`) - Date.parse(`${event.date}T${event.time}:00Z`)) / 60000 : null
        const { end, ...clean } = event
        events.push({ ...clean, ...(minutes > 0 && minutes <= 600 ? { durationMinutes: minutes } : {}), notes: compactSportAdminNotes(event.notes), id: `sportadmin-${events.length}-${event.date}-${event.title}` })
      }
      event = null; continue
    }
    if (!event) continue
    const separator = line.indexOf(':'); if (separator < 0) continue
    const key = line.slice(0, separator).split(';')[0], value = line.slice(separator + 1).replace(/\\n/g, '\n').replace(/\\,/g, ',').trim()
    if (key === 'UID') event.uid = value
    if (key === 'SUMMARY') event.title = value
    if (key === 'LOCATION') event.location = value
    if (key === 'DESCRIPTION') event.notes = value
    if (key === 'DTSTART') Object.assign(event, timestamp(value) || {})
    if (key === 'DTEND') event.end = timestamp(value)
  }
  if (strict) { if (events.length > 1000) throw planningLinkError('Kalendern innehåller för många träningar för säker import. Välj färre veckor.'); return events }
  return events.slice(0, 300)
}

const SPORTADMIN_GROUP_ALIASES = { 'ungdom orange': 'ungdom_orange', 'ungdom svart': 'ungdom_svart', 'ungdoms orange': 'ungdom_orange', 'ungdoms svart': 'ungdom_svart', junior: 'junior' }

export function normalizeSportAdminGroups(values) {
  return (Array.isArray(values) ? values : []).map((value) => String(value).trim()).filter(Boolean).map((value) => SPORTADMIN_GROUP_ALIASES[value.toLowerCase()] || value).filter((value, index, all) => all.indexOf(value) === index)
}

function inferSportAdminGroups(item, fallback) {
  const title = String(item.title || '').toLowerCase()
  const text = `${item.title || ''} ${item.notes || ''}`.toLowerCase()
  const titleGroups = []
  if (/\bjunior(er)?\b/.test(title)) titleGroups.push('junior')
  if (/ungdoms?\s*svart|\bsvart\b/.test(title)) titleGroups.push('ungdom_svart')
  if (/ungdoms?\s*orange|\borange\b/.test(title)) titleGroups.push('ungdom_orange')
  if (titleGroups.length) return normalizeSportAdminGroups(titleGroups)
  const inferred = []
  if (/\bjunior(er)?\b/.test(text)) inferred.push('junior')
  if (/ungdoms?\s*svart|\bsvart\b/.test(text)) inferred.push('ungdom_svart')
  if (/ungdoms?\s*orange|\borange\b/.test(text)) inferred.push('ungdom_orange')
  return inferred.length ? normalizeSportAdminGroups(inferred) : normalizeSportAdminGroups(fallback)
}

export const planningLinkError = message => Object.assign(new Error(message), { status: 503 })

export async function configuredSportAdminCalendars({ strict = false } = {}) {
  const result = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
  if (!result.ok) { if (strict) throw planningLinkError('Kalenderinställningarna kunde inte hämtas. Försök igen.'); return [] }
  const value = (await result.json())[0]?.setting_value || {}
  return Array.isArray(value.sportAdminCalendars) ? value.sportAdminCalendars : []
}

export async function readSportAdminCalendars(calendars, { strict = false, from = '', to = '', includeHidden = false, hiddenActivities = null, onFailure, timeoutMs = 10000 } = {}) {
  const safe = Array.isArray(calendars) ? calendars : []
  const results = await Promise.all(safe.filter((calendar) => calendar.enabled !== false && calendar.url).map(async (calendar) => {
    try {
      const source = await fetch(calendar.url, { signal: AbortSignal.timeout(timeoutMs) })
      if (!source.ok) throw new Error(`SportAdmin svarade med HTTP ${source.status}.`)
      const body = await source.text()
      if (!/(?:^|\n)BEGIN:VCALENDAR\r?(?:\n|$)/.test(body)) throw new Error('SportAdmin returnerade ingen kalenderdata.')
      return parseSportAdminIcs(body, { strict, from, to }).map((item) => ({ ...item, calendarId: calendar.id, calendarName: calendar.name || 'SportAdmin', targetGroups: inferSportAdminGroups(item, calendar.groups) }))
    } catch (error) {
      if (strict) throw planningLinkError('Dagens kalenderträningar kunde inte hämtas. Försök igen.')
      onFailure?.(calendar.id)
      console.warn('SportAdmin calendar fetch failed:', error.message)
      return []
    }
  }))
  const activities = results.flat()
  if (strict && activities.length > 1000) throw planningLinkError('För många kalenderträningar för säker import. Välj färre veckor.')
  if (includeHidden || !activities.length) return activities.slice(0, 1000)
  return visibleCalendarActivities(activities, hiddenActivities || await loadHiddenCalendarActivities()).slice(0, 1000)
}
