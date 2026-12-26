import { feedbackAreas, feedbackKinds, feedbackLimit, feedbackStatuses } from '../shared/legends-feedback.js'
import { supabaseRequest } from './supabase.js'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const pageSize = 30
const validId = id => Number.isSafeInteger(id) && id > 0
const valid = (choices, key) => typeof key === 'string' && Object.hasOwn(choices, key)
function requireValid(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}

async function feedback(query, options) {
  const response = await supabaseRequest('swim_legends_feedback?' + query, options)
  requireValid(response.ok, 'Betafeedback är inte tillgänglig just nu. Försök igen senare.', 503)
  return response
}

export async function submitFeedback(profileId, { requestId, kind, area, message, blocking = false }) {
  requireValid(typeof requestId === 'string' && uuid.test(requestId), 'Öppna formuläret igen.')
  requireValid(valid(feedbackKinds, kind) && valid(feedbackAreas, area), 'Välj typ och del av spelet.')
  requireValid(typeof blocking === 'boolean' && (!blocking || kind === 'bug'), 'Bara en bugg kan stoppa spelet.')
  requireValid(typeof message === 'string' && message.trim() && message.length <= feedbackLimit && !message.includes('\0'),
    `Skriv ett meddelande på högst ${feedbackLimit} tecken.`)
  // Retrying a lost response must not create another report or reopen a resolved one.
  await feedback('on_conflict=profile_id,request_id', {
    method:'POST', headers:{ Prefer:'resolution=ignore-duplicates,return=minimal' },
    body:JSON.stringify({ profile_id:profileId, request_id:requestId, kind, area, message:message.trim(), blocking }),
  })
  return { sent:true }
}

export async function manageFeedback({ action, kind, status, before, id, previous }) {
  if (action === 'feedback-status') {
    requireValid(validId(id) && valid(feedbackStatuses, previous) && valid(feedbackStatuses, status), 'Välj en giltig status.')
    const response = await feedback(`id=eq.${id}&status=eq.${previous}&select=id,status`, {
      method:'PATCH', headers:{ Prefer:'return=representation' }, body:JSON.stringify({ status }),
    })
    const [updated] = await response.json()
    requireValid(updated, 'Rapporten har ändrats. Uppdatera listan.', 409)
    return { id:updated.id, status:updated.status }
  }
  requireValid(action === 'feedback-list', 'Okänt val.')
  const filters = new URLSearchParams({
    select:'id,kind,area,message,blocking,status,created_at', order:'id.desc', limit:String(pageSize + 1),
  })
  if (kind !== undefined) {
    requireValid(valid(feedbackKinds, kind), 'Välj en giltig typ.')
    filters.set('kind', 'eq.' + kind)
  }
  if (status !== undefined) {
    requireValid(valid(feedbackStatuses, status), 'Välj en giltig status.')
    filters.set('status', 'eq.' + status)
  }
  if (before !== undefined) {
    requireValid(validId(before), 'Uppdatera listan.')
    filters.set('id', 'lt.' + before)
  }
  const rows = await (await feedback(filters)).json()
  return { reports:rows.slice(0, pageSize), more:rows.length > pageSize }
}
