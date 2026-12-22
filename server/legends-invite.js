import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'

// A revision is immutable. A single insert makes double clicks, retries and
// two coaches announcing the same presentation share one notification.
const key = revision => 'swim_legends_invite_' + revision
export async function readInvite(revision) {
  const response = await supabaseRequest('app_settings?setting_key=eq.' + key(revision) + '&select=setting_value')
  if (!response.ok) throw new Error('Invite lookup failed')
  return (await response.json())[0]?.setting_value ?? null
}

export async function claimInvite(revision, push) {
  const invite = { at: new Date().toISOString(), push }
  const response = await supabaseRequest('app_settings?on_conflict=setting_key', {
    method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify({ setting_key: key(revision), setting_value: invite, updated_at: invite.at }),
  })
  if (!response.ok) throw Object.assign(new Error('Kortet kunde inte publiceras.'), { status: 503 })
  if (!(await response.json()).length) throw Object.assign(new Error('Den här versionen har redan lyfts på startsidan.'), { status: 409 })
  return invite
}

async function all(query) {
  const result = await analyticsRows(query)
  if (!result.ok || result.truncated) throw new Error('Swim Legends recipients unavailable')
  return result.json()
}

export async function inviteDevices(revision, setting) {
  if (!Number.isSafeInteger(revision) || revision <= 0) return []
  if (!(await readInvite(revision))?.push) return []
  const devices = await all('push_subscriptions?coach_messages=eq.true&profile_id=not.is.null&select=id,profile_id,subscription&order=id')
  if (!devices.length) return []
  const [profiles, votes, groups] = await Promise.all([
    all('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&terms_accepted_at=not.is.null&select=id,training_group&order=id'),
    all('swim_legends_votes?select=profile_id&order=profile_id'),
    all('training_groups?active=eq.true&select=id&order=id'),
  ])
  // Recheck the live audience after the async dispatch starts. Never accept
  // a recipient list, notification text or group override from a browser.
  const [poll] = await all('swim_legends_preview?id=eq.1&select=published,revision,group_ids&order=id')
  if (!poll?.published || poll.revision !== revision) return []
  const voted = new Set(votes.map(v => v.profile_id))
  const active = new Set(groups.map(g => g.id))
  const eligible = new Set(profiles.filter(p => {
    const group = trainingGroupId(p.training_group)
    return !voted.has(p.id) && moduleAllowsGroup(setting, group) &&
      (!p.training_group || active.has(group)) && (!poll.group_ids.length || poll.group_ids.includes(group))
  }).map(p => p.id))
  return devices.filter(row => eligible.has(row.profile_id))
}
