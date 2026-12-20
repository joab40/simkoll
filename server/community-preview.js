import { infoAudienceQuery, receivesInfo } from './coach-info-audience.js'
import { supabaseRequest } from './supabase.js'
import { loadTrainerPrivateMessages } from './trainer-private-threads.js'
import { loadOpenChatEngagement } from './open-chat-engagement.js'

// Keep the shortcut to a single preview. PostgREST counts new announcements
// in the same query. Never count the whole archive on a swimmer's first visit.
async function announcement(settings, profile, read, since) {
  if (settings.openChat?.enabled !== true) return { latest: null }
  const scope = infoAudienceQuery(profile.training_group)
  const after = since ? '&created_at=gt.' + encodeURIComponent(since) : ''
  const order = since ? 'important.desc,created_at.desc,id.desc' : 'created_at.desc,id.desc'
  const result = await read('open_chat_messages?deleted_at=is.null&sender_role=eq.coach&visibility=neq.coaches'+scope+after+
    '&select=id,content,important,target_groups,image_count,created_at&order='+order+'&limit=1',
    since ? { headers: { Prefer:'count=exact' } } : {})
  if (!result.ok) throw new Error('Coach preview unavailable')
  const [row] = await result.json()
  if (!row || !receivesInfo(row.target_groups,profile.training_group)) return { latest: null }
  const count = since && Number(result.headers?.get('content-range')?.split('/')[1])
  return {
    ...(count > 0 ? { unread:count } : {}),
    latest: { id:row.id, content:(row.content || '').slice(0,120), important:row.important===true, imageCount:row.image_count, createdAt:row.created_at },
  }
}

async function pendingKeys(profile, read) {
  const result = await read('visible_message_confirmations?profile_id=eq.' + encodeURIComponent(profile.id) +
    '&confirmed_at=is.null&select=kind,message_id')
  if (!result.ok) return []
  return (await result.json()).map(row => row.kind + ':' + row.message_id)
}

export async function latestAnnouncement(settings, profile, read = supabaseRequest, query = {}) {
  if (!profile) return { latest:null }
  if (query.summary !== '1') return announcement(settings, profile, read)
  const since = typeof query.since === 'string' && Number.isFinite(Date.parse(query.since)) ? query.since : null
  const [preview, pending] = await Promise.all([
    announcement(settings, profile, read, since),
    pendingKeys(profile, read).catch(() => []),
  ])
  return { ...preview, pending }
}

export async function loadCommunityPreview(settings, templates, { profileId = null, trainingGroup, read = supabaseRequest } = {}) {
  const chat = settings.openChat || {}
  const [postsResult, pepResult, chatResult, privateMessages] = await Promise.all([
    read('community_posts?deleted_at=is.null&select=id,content,created_at&order=created_at.desc,id.desc&limit=2'),
    read('group_pep?or=(moderation_status.eq.approved,moderation_status.is.null)&select=id,sender_profile_id,template_key,content,created_at,moderation_status&order=created_at.desc,id.desc&limit=2'),
    chat.enabled === true ? read(`open_chat_messages?deleted_at=is.null&sender_role=eq.coach&visibility=neq.coaches${infoAudienceQuery(trainingGroup)}&select=id,content,created_at,sender_role,visibility,target_groups,image_count,important&order=created_at.desc,id.desc&limit=2`) : Promise.resolve({ ok: true, json: async () => [] }),
    loadTrainerPrivateMessages(profileId, 1, read).catch(() => null),
  ])
  if (![postsResult, pepResult, chatResult].every((result) => result.ok)) throw new Error('Community preview lookup failed')
  const [posts, pep, chatRows] = await Promise.all([postsResult.json(), pepResult.json(), chatResult.json()])
  const messages = chatRows.filter(row => receivesInfo(row.target_groups, trainingGroup))
  const ids = [...new Set(pep.map((row) => row.sender_profile_id).filter(Boolean))]
  const [profilesResult, engagement] = await Promise.all([
    ids.length ? read(`profiles?id=in.(${ids.join(',')})&active=eq.true&select=id,display_name,emoji`) : null,
    loadOpenChatEngagement(messages, profileId, read),
  ])
  if (profilesResult && !profilesResult.ok) throw new Error('Preview senders lookup failed')
  const profiles = new Map((profilesResult ? await profilesResult.json() : []).map((row) => [row.id, { id: row.id, displayName: row.display_name, emoji: row.emoji }]))
  const items = [
    ...posts.map((row) => ({ id: row.id, type: 'coach', content: row.content, createdAt: row.created_at })),
    ...pep.filter((row) => (!row.moderation_status || row.moderation_status === 'approved') && profiles.has(row.sender_profile_id)).map((row) => ({ id: row.id, type: 'group', content: row.content || templates[row.template_key], createdAt: row.created_at, sender: profiles.get(row.sender_profile_id) })),
  ].filter((row) => row.content).sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0,2)
  return {
    items,
    trainerPrivate: privateMessages,
    openChat: { enabled: chat.enabled === true, coachOnly: chat.coachOnly === true, backgroundImage: chat.backgroundImage || '/assets/open-chat-bg.png', messages: messages.map((row) => ({ id: row.id, content: row.content, createdAt: row.created_at, ...(row.important ? { important:true } : {}), ...(row.image_count ? { imageCount: row.image_count } : {}), senderRole: 'coach', sender: { displayName: 'Tränare', emoji: '🧑‍🏫' }, ...(engagement.has(row.id) ? { engagement: engagement.get(row.id) } : {}) })).reverse() },
  }
}

export async function loadCoachMessageCount(since, chatEnabled, read = supabaseRequest) {
  const filter = since ? `&created_at=gt.${encodeURIComponent(new Date(since).toISOString())}` : ''
  const [privateResult, chatResult] = await Promise.all([
    read(`private_messages?recipient_role=eq.coach&sender_role=eq.swimmer${filter}&select=id&limit=1`, { headers: { Prefer: 'count=exact' } }),
    chatEnabled ? read(`open_chat_messages?deleted_at=is.null&sender_role=eq.swimmer${filter}&select=id&limit=1`, { headers: { Prefer: 'count=exact' } }) : Promise.resolve({ ok: true, json: async () => [] }),
  ])
  if (!privateResult.ok || !chatResult.ok) throw new Error('Coach message count failed')
  const count = async (result) => {
    const total = result.headers?.get('content-range')?.split('/')[1]
    return total && total !== '*' ? Number(total) : (await result.json()).length
  }
  return { count: await count(privateResult) + await count(chatResult) }
}
