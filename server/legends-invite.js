import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'

// A revision is immutable. A single insert makes double clicks, retries and
// two coaches announcing the same presentation share one notification.
const key = (revision, profileId = null) => 'swim_legends_invite_' + revision + (profileId === null ? '' : '-' + profileId)
export async function readInvite(revision, profileId = null) {
  const response = await supabaseRequest('app_settings?setting_key=eq.' + key(revision,profileId) + '&select=setting_value')
  if (!response.ok) throw new Error('Invite lookup failed')
  return (await response.json())[0]?.setting_value ?? null
}

// A swimmer can read only the group invitation and their own, never the recipient list.
export async function swimmerInvite(revision, profileId, inGroup) {
  const personal = key(revision,profileId)
  const keys = inGroup ? [personal,key(revision)] : [personal]
  const response = await supabaseRequest('app_settings?setting_key=in.(' + keys.join(',') + ')&select=setting_key,setting_value')
  if (!response.ok) throw Object.assign(new Error('Startkortet kunde inte hämtas.'), { status:503 })
  const rows = await response.json()
  const direct = rows.find(row => row.setting_key === personal)
  if (direct) return { ...direct.setting_value, personal:true }
  return inGroup ? rows.find(row => row.setting_key === key(revision))?.setting_value : null
}

export async function personalInvites(revision) {
  const prefix = key(revision) + '-'
  const rows = await all('app_settings?setting_key=like.' + prefix + '*&select=setting_key,setting_value&order=setting_key')
  return rows.filter(r => r.setting_key.startsWith(prefix)).map(r => ({
    profileId:r.setting_key.slice(prefix.length), at:r.setting_value.at, push:r.setting_value.push,
  }))
}

export async function claimInvite(revision, push, profileId = null) {
  const invite = { at: new Date().toISOString(), push }
  const response = await supabaseRequest('app_settings?on_conflict=setting_key', {
    method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify({ setting_key: key(revision,profileId), setting_value: invite, updated_at: invite.at }),
  })
  if (!response.ok) throw Object.assign(new Error('Kortet kunde inte publiceras.'), { status: 503 })
  if (!(await response.json()).length) throw Object.assign(new Error(profileId
    ? 'Den här simmaren har redan fått startkortet för denna version.'
    : 'Den här versionen har redan lyfts på startsidan.'), { status: 409 })
  return invite
}

async function all(query) {
  const result = await analyticsRows(query)
  if (!result.ok || result.truncated) throw new Error('Swim Legends recipients unavailable')
  return result.json()
}

export async function inviteDevices(revision, setting, profileId = null) {
  if (!Number.isSafeInteger(revision) || revision <= 0) return []
  if (profileId !== null && (typeof profileId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(profileId))) return []
  if (!(await readInvite(revision,profileId))?.push) return []
  const owner = profileId ? 'eq.' + profileId : 'not.is.null'
  const devices = await all('push_subscriptions?coach_messages=eq.true&profile_id=' + owner + '&select=id,profile_id,subscription&order=id')
  if (!devices.length) return []
  const [profiles, votes, groups, personal] = await Promise.all([
    all('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&terms_accepted_at=not.is.null&select=id,training_group&order=id' + (profileId ? '&id=eq.' + profileId : '')),
    profileId ? [] : all('swim_legends_votes?select=profile_id&order=profile_id'),
    all('training_groups?active=eq.true&select=id&order=id'),
    profileId ? [] : personalInvites(revision),
  ])
  // Recheck the live audience after the async dispatch starts. Never accept
  // a recipient list, notification text or group override from a browser.
  const [poll] = await all('swim_legends_preview?id=eq.1&select=published,revision,group_ids&order=id')
  if (!poll?.published || poll.revision !== revision) return []
  const skip = new Set([...votes.map(v => v.profile_id), ...personal.filter(i => i.push).map(i => i.profileId)])
  const active = new Set(groups.map(g => g.id))
  const eligible = new Set(profiles.filter(p => {
    const group = trainingGroupId(p.training_group)
    return moduleAllowsGroup(setting, group) && (!p.training_group || active.has(group)) &&
      (profileId ? p.id === profileId : !skip.has(p.id) && (!poll.group_ids.length || poll.group_ids.includes(group)))
  }).map(p => p.id))
  return devices.filter(row => eligible.has(row.profile_id))
}
