import { supabaseRequest } from './supabase.js'
import { batchLimit, devices, maxDuration, requests, views } from '../shared/legends-performance.js'

const event = 'legends_performance'
const duration = n => Number.isInteger(n) && n >= 0 && n <= maxDuration
const invalid = () => Object.assign(new Error('Ogiltiga prestandamätningar.'), { status: 400 })
const unavailable = () => Object.assign(new Error('Kunde inte nå prestandaloggen.'), { status: 503 })

// Rebuild the payload from fixed labels and bounded numbers. No free text,
// identifiers, user agent, IP, group, screen history or request URLs.
export function cleanBatch({ device, samples }) {
  if (typeof device !== 'string' || !Object.hasOwn(devices, device) ||
      !Array.isArray(samples) || !samples.length || samples.length > batchLimit) throw invalid()
  return { device, samples: samples.map(sample => {
    const { key, ms, db, status } = sample || {}
    const api = typeof key === 'string' && Object.hasOwn(requests, key)
    if (typeof key !== 'string' || (!api && !Object.hasOwn(views, key)) || !duration(ms) ||
        !(api ? ['ok','error','cache'] : ['ok']).includes(status) ||
        (db !== undefined && (!api || status !== 'ok' || !duration(db)))) throw invalid()
    return { key, ms, status, ...(db !== undefined && { db }) }
  }) }
}

export async function savePerformance(body) {
  const details = cleanBatch(body)
  const result = await supabaseRequest('audit_logs', {
    method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ event_type: event, details }),
  })
  if (!result.ok) throw unavailable()
  return { saved: true }
}

function percentile(values, p) {
  if (!values.length) return null
  return values.sort((a,b) => a-b)[Math.ceil(values.length*p)-1]
}

export function summarize(batches, device) {
  const groups = new Map()
  for (const { details } of batches) {
    if (!details || (device !== 'all' && details.device !== device)) continue
    let batch
    try { batch = cleanBatch(details) } catch { continue }
    for (const {key, ms, db, status} of batch.samples) {
      if (!groups.has(key)) groups.set(key, {key, times: [], database: [], errors: 0, hits: 0})
      const group = groups.get(key)
      if (status === 'cache') group.hits++
      else if (status === 'error') group.errors++
      else {
        group.times.push(ms)
        if (db !== undefined) group.database.push(db)
      }
    }
  }
  return [...groups.values()].map(({key, times, database, errors, hits}) => ({
    key, count: times.length, errors, hits, median: percentile(times, .5),
    p90: percentile(times, .9), db: percentile(database, .5),
  })).sort((a,b) => b.p90-a.p90)
}

export async function performanceReport({ hours = 24, device = 'all' }) {
  if (![1,24,168].includes(hours) || typeof device !== 'string' ||
      (device !== 'all' && !Object.hasOwn(devices,device))) throw invalid()
  const since = new Date(Date.now()-hours*3600000).toISOString()
  const result = await supabaseRequest('audit_logs?event_type=eq.' + event +
    '&created_at=gte.' + encodeURIComponent(since) + '&select=details&order=created_at.desc&limit=501')
  if (!result.ok) throw unavailable()
  const batches = await result.json()
  return { rows: summarize(batches.slice(0,500), device), capped: batches.length > 500 }
}
