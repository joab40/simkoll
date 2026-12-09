import { createHash } from 'node:crypto'
import { analyzeWorkoutDraft, isWorkoutWarmup, MAX_WORKOUT_TEXT } from '../shared/workout-writer.js'
import { analyticsRows } from './analytics-rows.js'
import { sendJson, supabaseRequest } from './supabase.js'

export async function handleWorkoutWarmups(request, response, coach) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(coach?.sub || '')) {
    return sendJson(response, 403, { error: 'Logga in på ditt tränarkonto för att använda sparade insim.' })
  }
  const prefix = 'workout_warmup.' + coach.sub.toLowerCase() + '.'
  try {
    if (request.method === 'GET') {
      const result = await analyticsRows(`app_settings?setting_key=like.${prefix}*&select=setting_key,setting_value&order=updated_at.desc,setting_key.asc`)
      if (!result.ok || result.truncated) throw new Error('Insimmen kunde inte hämtas. Försök igen.')
      const templates = (await result.json()).map(row => ({ ...row.setting_value, id: row.setting_key.slice(prefix.length) }))
      return sendJson(response, 200, { templates })
    }
    if (request.method === 'POST') {
      const name = typeof request.body?.name === 'string' ? request.body.name.trim() : ''
      const content = typeof request.body?.content === 'string' ? request.body.content.replace(/\r\n/g, '\n').trim() : ''
      if (!name || name.length > 80 || /[\r\n]/.test(name) || !content || content.length > MAX_WORKOUT_TEXT) {
        return sendJson(response, 400, { error: 'Ange ett namn och ett insim att spara.' })
      }
      const { blocks } = analyzeWorkoutDraft(content)
      if (blocks.length !== 1 || !blocks[0].heading || !isWorkoutWarmup(blocks[0].title) || blocks[0].firstLine === blocks[0].lastLine) {
        return sendJson(response, 400, { error: 'Välj ett insimsblock med innehåll.' })
      }
      // Repeating the same save after a lost response leaves one copy.
      const id = createHash('sha256').update(JSON.stringify([name, content])).digest('hex')
      const template = { name, content, meters: blocks[0].unparsed ? null : blocks[0].meters || null }
      const saved = await supabaseRequest('app_settings?on_conflict=setting_key', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ setting_key: prefix + id, setting_value: template, updated_at: new Date().toISOString() }),
      })
      if (!saved.ok) throw new Error('Insimmet kunde inte sparas. Försök igen.')
      return sendJson(response, 200, { template: { ...template, id } })
    }
    if (request.method === 'DELETE') {
      const id = request.query?.id
      if (typeof id !== 'string' || !/^[\da-f]{64}$/.test(id)) return sendJson(response, 400, { error: 'Välj en insimsmall.' })
      const removed = await supabaseRequest(`app_settings?setting_key=eq.${prefix}${id}`, { method: 'DELETE' })
      if (!removed.ok) throw new Error('Mallen kunde inte tas bort. Försök igen.')
      return sendJson(response, 200, { id })
    }
  } catch (error) {
    const message = { GET: 'Insimmen kunde inte hämtas.', POST: 'Insimmet kunde inte sparas.', DELETE: 'Mallen kunde inte tas bort.' }[request.method]
    console.warn('Workout warm-up templates:', error.message)
    return sendJson(response, 503, { error: message + ' Försök igen.' })
  }
  return sendJson(response, 405, { error: 'Åtgärden stöds inte.' })
}
