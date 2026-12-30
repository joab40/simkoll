import { beginDatabaseRead } from './legends-timing.js'
import { analyticsRows } from './analytics-rows.js'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { storageMutationEvent, recordStorageEvent } from './storage-events.js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

export function isDatabaseConfigured() {
  return Boolean(supabaseUrl && supabaseKey)
}

export async function supabaseStorageRequest(path, options = {}) {
  if (!isDatabaseConfigured()) throw new Error('Supabase is not configured')
  const event = storageMutationEvent(path, options)
  let response
  try { response = await fetch(`${supabaseUrl}/storage/v1/${path}`, { ...options, headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, ...options.headers } }) }
  catch (error) { await recordStorageEvent(supabaseRequest, event); throw error }
  await recordStorageEvent(supabaseRequest, event, response)
  return response
}

export function supabaseStorageUrl(path) {
  return `${supabaseUrl}${path.startsWith('/storage/v1/') ? '' : '/storage/v1'}${path}`
}

export async function supabaseRequest(path, options = {}) {
  if (!isDatabaseConfigured()) throw new Error('Supabase is not configured')

  const finish = beginDatabaseRead()
  const result = fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  return finish ? result.finally(finish) : result
}

// AI is controlled centrally by the coach-facing webapp settings. Missing
// settings preserve the historic default (enabled), while an explicit false
// is a hard stop for every server-side AI endpoint.
export async function isAiEnabled() {
  try {
    const result = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
    if (!result.ok) return true
    const rows = await result.json()
    return rows[0]?.setting_value?.aiEnabled !== false
  } catch {
    return true
  }
}

export async function aiAvailability({ includeWebappSettings = false, failClosed = false } = {}) {
  const unavailable={allowed:false,reason:'unavailable'}
  try {
    const result = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
    if(failClosed&&!result.ok)return unavailable
    const settings = result.ok ? (await result.json())[0]?.setting_value || {} : {}
    const context = includeWebappSettings ? { webappSettings: result.ok ? settings : null } : {}
    if (settings.aiEnabled === false) return { allowed: false, reason: 'disabled' }
    const limit = Math.max(0, Number(settings.aiMonthlyTokenLimit || 0))
    if (!limit) return { allowed: true, limit: 0, used: 0, ...context }
    const start = new Date()
    start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0)
    const query='ai_usage_logs?created_at=gte.'+encodeURIComponent(start.toISOString())+'&select=total_tokens'
    const usage = failClosed
      ? await analyticsRows(query+'&order=created_at.desc,id.desc')
      : await supabaseRequest(query+'&limit=10000')
    if(failClosed&&(!usage.ok||usage.truncated))return unavailable
    const rows = usage.ok ? await usage.json() : []
    const used = rows.reduce((sum, row) => sum + Number(row.total_tokens || 0), 0)
    return used >= limit ? { allowed: false, reason: 'limit', limit, used } : { allowed: true, limit, used, ...context }
  } catch {
    if(failClosed)return unavailable
    // A missing settings table must not accidentally take down AI features.
    return { allowed: true, limit: 0, used: 0 }
  }
}

export function getRole(code) {
  if (String(code).startsWith('coach.')) {
    const [, encoded, signature] = String(code).split('.')
    const secret = process.env.COACH_SESSION_SECRET || process.env.SIMKOLL_COACH_BOOTSTRAP_TOKEN
    if (!secret) return null
    if (!encoded || !signature) return null
    const expected = Buffer.from(createHmac('sha256', secret).update(encoded).digest('base64url')), actual = Buffer.from(signature)
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
      return payload.exp > Math.floor(Date.now() / 1000) && (payload.role === 'coach' || payload.role === 'head_coach' || payload.role === 'superadmin') ? 'coach' : null
    } catch { return null }
  }
  if (process.env.SIMKOLL_COACH_CODE && code === process.env.SIMKOLL_COACH_CODE) return 'coach'
  if (process.env.SIMKOLL_SWIMMER_CODE && code === process.env.SIMKOLL_SWIMMER_CODE) return 'swimmer'
  return null
}

export function sendJson(response, status, data) {
  response.setHeader('Cache-Control', 'no-store')
  return response.status(status).json(data)
}
