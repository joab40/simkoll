import { coachFromRequest } from './coach-auth.js'
import { getSessionProfile } from './profile-auth.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { queueGroupChatPush } from './web-push.js'

const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const isId = value => typeof value === 'string' && idPattern.test(value)
const unavailable = 'Gruppchatten behöver databasuppdatering 157.'
const fail = (status, message) => Object.assign(new Error(message), { status })

async function rpc(name, body) {
  const result = await supabaseRequest(`rpc/group_chat_${name}`, { method: 'POST', body: JSON.stringify(body) })
  if (result.ok) return result.json()
  const detail = await result.json().catch(() => ({}))
  if (['PT400', 'PT403', 'PT404', 'PT409'].includes(detail?.code)) throw fail(Number(detail.code.slice(2)), detail.message)
  if (['PGRST202', '42883', '42P01'].includes(detail?.code)) throw fail(503, unavailable)
  throw fail(502, 'Gruppchatten kunde inte uppdateras. Försök igen.')
}

export const loadGroupChats = (role, id) => rpc('list', { p_role: role, p_actor: id })

export function isGroupChatRequest(request) {
  return (request.method === 'GET' && request.query?.groupChat !== undefined)
    || (request.method === 'POST' && ['group-chat-save', 'group-chat-delete', 'group-chat-send', 'group-chat-read'].includes(request.body?.action))
}

function memberIds(value) {
  if (!Array.isArray(value) || value.length > 500 || !value.every(isId)) throw fail(400, 'Kontrollera valda deltagare.')
  return [...new Set(value.map(id => id.toLowerCase()))]
}

function cursor(value) {
  if (value == null || value === '') return null
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value))) {
    throw fail(400, 'Ogiltig meddelandeposition.')
  }
  return Number(value)
}

async function groupRoster() {
  const [swimmers, coaches] = await Promise.all([
    supabaseRequest('profiles?active=eq.true&approval_status=eq.approved&select=id,display_name,emoji,training_group&order=display_name.asc,id.asc&limit=1000'),
    supabaseRequest('coach_accounts?status=eq.active&select=id,display_name&order=display_name.asc,id.asc&limit=1000'),
  ])
  if (!swimmers.ok || !coaches.ok) throw fail(502, 'Deltagarlistan kunde inte hämtas.')
  return {
    swimmers: (await swimmers.json()).map(row => ({ id: row.id, name: row.display_name, emoji: row.emoji, group: row.training_group })),
    coaches: (await coaches.json()).map(row => ({ id: row.id, name: row.display_name })),
  }
}

export async function handleGroupChat(request, response, role) {
  try {
    const coach = role === 'coach' ? coachFromRequest(request) : null
    const profile = role === 'swimmer' ? await getSessionProfile(request) : null
    const actor = coach?.sub ?? profile?.id
    if (!isId(actor)) throw fail(403, 'Logga in på ditt personliga konto för att använda gruppchatten.')

    if (request.method === 'GET') {
      const { groupChat, groupId, after, before, revision } = request.query
      if (groupChat === 'list') return sendJson(response, 200, { groups: await loadGroupChats(role, actor) })
      if (groupChat === 'roster') {
        if (!coach) throw fail(403, 'Endast tränare kan välja gruppdeltagare.')
        return sendJson(response, 200, await groupRoster())
      }
      if (groupChat !== 'thread' || !isId(groupId) || (after != null && before != null)) throw fail(400, 'Välj en gruppchatt.')
      const version = cursor(revision)
      if (version > 2147483647) throw fail(400, 'Ogiltig gruppversion.')
      return sendJson(response, 200, await rpc('thread', {
        p_group: groupId, p_role: role, p_actor: actor, p_after: cursor(after), p_before: cursor(before), p_revision: version,
      }))
    }

    const { action, groupId, revision } = request.body
    if (!isId(groupId)) throw fail(400, 'Välj en gruppchatt.')
    if (action === 'group-chat-read') return sendJson(response, 200, {
      readSequence: await rpc('read', { p_group: groupId, p_role: role, p_actor: actor, p_seq: cursor(request.body.seq) }),
    })
    if (action === 'group-chat-send') {
      const { messageId } = request.body
      const content = typeof request.body.content === 'string' ? request.body.content.trim() : ''
      if (!isId(messageId) || !content || content.length > 2000) throw fail(400, 'Skriv ett meddelande på högst 2 000 tecken.')
      const result = await rpc('send', { p_group: groupId, p_role: role, p_actor: actor, p_id: messageId, p_content: content })
      if (result.written) queueGroupChatPush(groupId, messageId)
      return sendJson(response, result.written ? 201 : 200, {
        message: { ...result.message, senderId: actor, senderName: coach?.name || profile?.display_name || (coach ? 'Tränare' : 'Simmare'), emoji: profile?.emoji },
      })
    }
    if (!coach) throw fail(403, 'Endast tränare kan hantera grupper.')
    const deleting = action === 'group-chat-delete'
    const version = cursor(revision)
    if ((deleting && !version) || version > 2147483647) throw fail(400, 'Uppdatera gruppen och försök igen.')
    const name = typeof request.body.name === 'string' ? request.body.name.trim() : ''
    if (!deleting && (!name || name.length > 80)) throw fail(400, 'Skriv ett gruppnamn på högst 80 tecken.')
    return sendJson(response, 200, await rpc('manage', {
      p_group: groupId, p_coach: actor, p_action: deleting ? 'delete' : version ? 'update' : 'create', p_revision: version,
      p_name: name, p_swimmers: deleting ? [] : memberIds(request.body.swimmerIds), p_coaches: deleting ? [] : memberIds(request.body.coachIds),
    }))
  } catch (error) {
    return sendJson(response, error.status || 502, { error: error.status ? error.message : 'Gruppchatten kunde inte hämtas. Försök igen.' })
  }
}
