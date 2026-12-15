import { createHash } from 'node:crypto'
import { parseWorkoutContent } from '../shared/workout-content.js'
import { analyzeWorkoutDraft, isWorkoutWarmup, MAX_WORKOUT_TEXT } from '../shared/workout-writer.js'
import { analyticsRows } from './analytics-rows.js'
import { sendJson, supabaseRequest } from './supabase.js'

async function loadTemplates(prefix) {
  const result = await analyticsRows(`app_settings?setting_key=like.${prefix}*&select=setting_key,setting_value&order=updated_at.desc,setting_key.asc`)
  if (!result.ok || result.truncated) throw new Error('Workout warm-up lookup failed')
  return (await result.json()).map(row => ({ ...row.setting_value, id: row.setting_key.slice(prefix.length) }))
}

function templateName(block) {
  const first = parseWorkoutContent(block.text).find(row => row.type === 'set' || row.type === 'repeat')
  const series = first?.type === 'repeat' ? first.rows.find(row => row.type === 'set')?.text : first?.text
  const title = /^(?:insim|tävlingsinsim|uppvärmning)(?:\s+\d+)?$/i.test(block.title) && series ? `${block.title} · ${series}` : block.title
  return title.slice(0, 80).trimEnd()
}

export async function handleWorkoutWarmups(request, response, coach) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(coach?.sub || '')) {
    return sendJson(response, 403, { error: 'Logga in på ditt tränarkonto för att använda sparade insim.' })
  }
  const prefix = 'workout_warmup.' + coach.sub.toLowerCase() + '.'
  try {
    if (request.method === 'GET') {
      return sendJson(response, 200, { templates: await loadTemplates(prefix) })
    }
    const rawName = request.body?.name
    const name = typeof rawName === 'string' ? rawName.trim() : ''
    const validName = name && name.length <= 80 && !/[\r\n]/.test(name)
    let content, block
    if (request.method === 'POST' || (request.method === 'PATCH' && request.body?.content !== undefined)) {
      const autoName = rawName === undefined
      content = typeof request.body?.content === 'string' ? request.body.content.replace(/\r\n/g, '\n').trim() : ''
      if ((!autoName && !validName) || !content || content.length > MAX_WORKOUT_TEXT) {
        return sendJson(response, 400, { error: 'Kontrollera insimmet och mallens namn.' })
      }
      const { blocks } = analyzeWorkoutDraft(content)
      block = blocks[0]
      if (blocks.length !== 1 || !block.heading || !isWorkoutWarmup(block.title) || block.firstLine === block.lastLine) {
        return sendJson(response, 400, { error: 'Välj ett insimsblock med innehåll.' })
      }
    }
    if (request.method === 'POST') {
      const autoName = rawName === undefined
      const templates = await loadTemplates(prefix)
      const match = templates.find(item => item.content === content && (autoName || item.name === name))
      if (match) return sendJson(response, 200, { template: match })
      let id = createHash('sha256').update(JSON.stringify(autoName ? [content] : [name, content])).digest('hex')
      // An edited template retains its original ID.
      while (templates.some(item => item.id === id)) id = createHash('sha256').update(id).digest('hex')
      const template = { name: autoName ? templateName(block) : name, content, meters: block.unparsed ? null : block.meters || null }
      const saved = await supabaseRequest('app_settings?on_conflict=setting_key', {
        method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify({ setting_key: prefix + id, setting_value: template, updated_at: new Date().toISOString() }),
      })
      if (!saved.ok) throw new Error('Workout warm-up insert failed')
      if ((await saved.json()).length) return sendJson(response, 200, { template: { ...template, id } })
      // Another save may have completed while this request was in flight.
      const existing = (await loadTemplates(prefix)).find(item => item.id === id)
      if (!existing) throw new Error('Saved warm-up was not found')
      return sendJson(response, 200, { template: existing })
    }
    if (request.method === 'PATCH' || request.method === 'DELETE') {
      const id = request.query?.id
      if (typeof id !== 'string' || !/^[\da-f]{64}$/.test(id)) return sendJson(response, 400, { error: 'Välj en insimsmall.' })
      const query = `app_settings?setting_key=eq.${prefix}${id}`
      if (request.method === 'DELETE') {
        const removed = await supabaseRequest(query, { method: 'DELETE' })
        if (!removed.ok) throw new Error('Workout warm-up delete failed')
        return sendJson(response, 200, { id })
      }
      if (!validName) return sendJson(response, 400, { error: 'Ange ett namn på mallen.' })
      const result = await supabaseRequest(query + '&select=setting_value')
      if (!result.ok) throw new Error('Workout warm-up lookup failed')
      const [row] = await result.json()
      if (!row) return sendJson(response, 404, { error: 'Mallen finns inte längre.' })
      const template = { ...row.setting_value, name }
      if (block) Object.assign(template, { content, meters: block.unparsed ? null : block.meters || null })
      const saved = await supabaseRequest(query, {
        method: 'PATCH', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ setting_value: template, updated_at: new Date().toISOString() }),
      })
      if (!saved.ok) throw new Error('Workout warm-up rename failed')
      if (!(await saved.json()).length) return sendJson(response, 404, { error: 'Mallen finns inte längre.' })
      return sendJson(response, 200, { template: { ...template, id } })
    }
  } catch (error) {
    const message = { GET: 'Insimsmallarna kunde inte hämtas.', POST: 'Insimmet kunde inte sparas.', PATCH: 'Mallen kunde inte sparas.', DELETE: 'Mallen kunde inte tas bort.' }[request.method]
    console.warn('Workout warm-up templates:', error.message)
    return sendJson(response, 503, { error: message + ' Försök igen.' })
  }
  return sendJson(response, 405, { error: 'Åtgärden stöds inte.' })
}
