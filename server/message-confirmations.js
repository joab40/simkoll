import { sendJson, supabaseRequest } from './supabase.js'
import { getSessionProfile } from './profile-auth.js'

const validId = id => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
const validKind = kind => kind === 'group' || kind === 'private'

async function rpc(name, params) {
  const result = await supabaseRequest('rpc/' + name, { method: 'POST', body: JSON.stringify(params) })
  if (!result.ok) throw new Error('Message confirmation unavailable')
  return result.json()
}

export function loadImportantInbox(profileId) {
  return rpc('important_message_inbox', { p_profile: profileId })
}

export async function handleMessageConfirmations(request, response, role) {
  response.setHeader('Cache-Control', 'private, no-store')
  const respond = (status, data) => sendJson(response, status, data)
  try {
    if (request.method === 'GET' && request.query.confirmationDetails !== undefined) {
      if (role !== 'coach') return respond(403, { error: 'Endast tränare kan se bekräftelselistan.' })
      const { confirmationDetails: id, kind, groups } = request.query
      const latest = id === 'latest' && kind === 'group'
      if (!validKind(kind) || (!latest && !validId(id))) return respond(400, { error: 'Välj ett giltigt meddelande.' })
      let selected = null
      if (latest && groups !== 'all') {
        selected = typeof groups === 'string' ? groups.split(',') : []
        if (!selected.length || selected.length > 200 || !selected.every(item => /^(?:[a-z0-9_]{1,48}|without-group)$/.test(item))) {
          return respond(400, { error: 'Välj giltiga grupper.' })
        }
      }
      const [row] = await rpc('important_message_details', {
        p_kind: kind, p_id: latest ? null : id, p_groups: selected,
      })
      return respond(200, row ? {
        sentAt: row.sent_at, recipientCount: row.recipient_count, confirmedCount: row.confirmed_count,
        missing: row.missing.map(({ id, displayName, emoji }) => ({ id, displayName, emoji })),
      } : { recipientCount: 0, confirmedCount: 0, missing: [] })
    }
    const profile = role === 'swimmer' && await getSessionProfile(request)
    if (!profile?.id) return respond(403, { error: 'Logga in som simmare.' })
    if (request.method === 'GET') return respond(200, await loadImportantInbox(profile.id))
    const { messageId, kind } = request.body
    if (!validId(messageId) || !validKind(kind)) return respond(400, { error: 'Ogiltigt meddelande.' })
    const ok = await rpc('confirm_important_message', { p_profile: profile.id, p_kind: kind, p_id: messageId })
    return ok === true ? respond(200, { ok }) : respond(404, { error: 'Meddelandet är inte längre tillgängligt.' })
  } catch {
    return respond(503, { error: 'Bekräftelser är inte tillgängliga just nu. Försök igen.' })
  }
}
