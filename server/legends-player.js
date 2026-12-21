import { legendsTraining } from './legends-training.js'
import { supabaseRequest } from './supabase.js'
import { nicknameForPlayer, validPlayerModel } from '../shared/legends-player.js'

const table = 'swim_legends_players'
const fields = 'nickname,model,revision,first_start,first_relay'
const conflict = 'Din simmare har ändrats på en annan enhet. Hämta den sparade versionen.'

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}

async function rows(query, method = 'GET', data) {
  const result = await supabaseRequest(table + '?' + query, {
    method, headers: { Prefer: 'return=representation' }, body: JSON.stringify(data),
  })
  if (result.status === 409) fail(conflict, 409)
  if (!result.ok) fail('Kunde inte nå ditt spelkonto. Försök igen om en stund.', 503)
  const list = await result.json()
  if (!Array.isArray(list)) fail('Kunde inte läsa ditt spelkonto.', 503)
  if (!list.length && method !== 'GET') fail(conflict, 409)
  const player = list[0]
  if (!player) return { player: null }
  if (!validPlayerModel(player.model) || !nicknameForPlayer(player.nickname)) fail('Den sparade simmaren kunde inte läsas.', 503)
  return { player: { nickname: player.nickname, model: player.model, revision: player.revision,
    firstStart: player.first_start, firstRelay: player.first_relay } }
}

// Caller has checked module, session, active group and beta eligibility.
export function legendsPlayer(request, profileId, trainingGroup) {
  // A stale tab must not save its draft to a different signed-in swimmer.
  if (request.query.player !== profileId) fail('Öppna spelet igen med rätt simmarprofil.', 403)
  const mine = 'profile_id=eq.' + encodeURIComponent(profileId) + '&select=' + fields
  if (request.method === 'GET') return rows(mine)
  const { action, model, nickname, revision, event } = request.body || {}
  if (['center','gear','equip','round-start','round-end'].includes(action)) return legendsTraining(profileId,trainingGroup,request.body)
  const updated_at = new Date().toISOString()
  if (action === 'finish' && (event === 'start' || event === 'relay')) {
    // Separate idempotent milestones, never synced back from the appearance editor.
    return rows(mine, 'PATCH', { [event === 'start' ? 'first_start' : 'first_relay']: true, updated_at })
  }
  if (action !== 'save-avatar' || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647 || !validPlayerModel(model)) {
    fail('Kontrollera dina val och försök igen.')
  }
  const name = nicknameForPlayer(nickname)
  if (!name) fail('Välj ett smeknamn på 1–16 tecken som börjar med en bokstav eller siffra.')
  const changes = { nickname: name, model, revision: revision + 1, updated_at }
  if (!revision) return rows('select=' + fields, 'POST', { ...changes, profile_id: profileId })
  return rows(mine + '&revision=eq.' + revision, 'PATCH', changes)
}
