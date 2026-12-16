import { supabaseRequest } from './supabase.js'

const validGroup = id => typeof id === 'string' && /^[a-z0-9_]{1,48}$/.test(id)

// Filter before LIMIT so unrelated messages cannot displace the swimmer's preview.
export function infoAudienceQuery(group) {
  return validGroup(group)
    ? `&and=(or(target_groups.is.null,target_groups.cs.{${group}}))`
    : '&target_groups=is.null'
}

export function receivesInfo(targets, group) {
  return targets == null || (Array.isArray(targets) && validGroup(group) && targets.includes(group))
}

export function infoChannelQuery(role, viewer) {
  const scope = role === 'coach' ? '' :
    `&or=(visibility.neq.coaches,sender_profile_id.eq.${viewer.id})${infoAudienceQuery(viewer.training_group)}`
  return `open_chat_messages?deleted_at=is.null${scope}&select=id,sender_role,sender_profile_id,content,visibility,created_at,target_groups&order=created_at.desc&limit=300`
}

export function visibleInfo(row, role, viewer) {
  return !row.deleted_at && (role === 'coach' || (
    (row.visibility !== 'coaches' || row.sender_profile_id === viewer.id)
    && receivesInfo(row.target_groups, viewer.training_group)))
}

// Null is a club announcement (also used by older clients). Never broaden a bad selection.
export async function resolveInfoAudience(input, read = supabaseRequest) {
  if (input == null) return null
  if (!Array.isArray(input) || !input.length || input.length > 200 || !input.every(validGroup)) return false
  const ids = [...new Set(input)]
  const result = await read('training_groups?active=eq.true&select=id&limit=201')
  if (!result.ok) throw new Error('Training groups unavailable')
  const active = new Set((await result.json()).map(row => row.id))
  return ids.every(id => active.has(id)) ? ids : false
}
