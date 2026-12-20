import { supabaseRequest } from './supabase.js'
import { getSessionProfile } from './profile-auth.js'
import { coachFromRequest } from './coach-auth.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { decodeExerciseImage } from './strength-images.js'
import { LEGENDS_CHOICES, LEGENDS_IMAGE_LIMIT, LEGENDS_INTRO } from '../shared/swim-legends.js'

const stale = 'Förhandsvisningen har ändrats. Hämta den igen.'
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
async function db(path, options) {
  const result = await supabaseRequest(path, options)
  check(result.ok, 'Swim Legends kunde inte nås. Kontrollera att SQL 183 är körd.', 503)
  return result.json()
}

const previewPath = 'swim_legends_preview?id=eq.1'
async function configuration(withImages) {
  const [row] = await db(previewPath + '&select=published,revision,description,group_ids' + (withImages ? ',images' : ',image_count'))
  check(row, 'Inställningarna för Swim Legends saknas.', 503)
  return row
}

async function results() {
  const rows = await db('swim_legends_results?select=choice,votes')
  return Object.fromEntries(rows.map(row => [row.choice, Number(row.votes)]))
}

async function coach(request, setting) {
  const actor = coachFromRequest(request)
  check(actor?.sub, 'Logga in med ditt tränarkonto.', 403)
  if (!['head_coach','superadmin'].includes(actor.role)) {
    const [account] = await db('coach_accounts?id=eq.' + encodeURIComponent(actor.sub) + '&status=eq.active&role=eq.coach&select=navigation_assignment')
    check(actor.role === 'coach' && account?.navigation_assignment?.coach?.legends === true, 'Swim Legends är inte tilldelat ditt konto.', 403)
  }
  let row
  if (request.method === 'GET') row = await configuration(true)
  else {
    const { action, revision, description, groupIds, images } = request.body || {}
    check(Number.isSafeInteger(revision) && revision > 0 && ['publish','hide'].includes(action), 'Ogiltig ändring.')
    const update = { published: action === 'publish', revision: revision + 1, updated_at: new Date().toISOString() }
    if (update.published) {
      check(typeof description === 'string' && description.trim() && description.length <= 180, 'Skriv en presentation på högst 180 tecken.')
      check(Array.isArray(groupIds) && groupIds.length <= 100 && groupIds.every(id =>
        typeof id === 'string' && trainingGroupId(id) === id && moduleAllowsGroup(setting, id)), 'Kontrollera valda grupper.')
      const ids = [...new Set(groupIds)]
      if (ids.length) {
        const groups = await db('training_groups?active=eq.true&id=in.(' + ids.join(',') + ')&select=id')
        check(ids.every(id => groups.some(group => group.id === id)), 'Välj aktiva grupper.')
      }
      check(Array.isArray(images) && images.length <= 3, 'Välj högst tre bilder.')
      for (const image of images) {
        let decoded
        try { decoded = decodeExerciseImage(image) } catch { check(false, 'Välj en giltig bild.') }
        check(decoded.bytes.length <= LEGENDS_IMAGE_LIMIT, 'Bilden är för stor.')
      }
      Object.assign(update, { description: description.trim(), group_ids: ids, images })
    }
    const saved = await db(previewPath + '&revision=eq.' + revision, {
      method:'PATCH', headers:{ Prefer:'return=representation' }, body:JSON.stringify(update),
    })
    check(saved.length, stale, 409)
    row = saved[0]
  }
  return { published: row.published, revision: row.revision, description: row.description || LEGENDS_INTRO,
    groupIds: row.group_ids, images: row.images, results: await results() }
}

async function swimmer(request, setting) {
  const profile = await getSessionProfile(request)
  check(profile?.terms_accepted_at && !profile.is_test_profile, 'Logga in med din simmarprofil.', 403)
  requireModule('legends', setting, profile.training_group)
  const voting = request.method === 'POST'
  const imageRevision = request.query.images
  const row = await configuration(!voting && Boolean(imageRevision))
  const allowed = row.published && (!row.group_ids.length || row.group_ids.includes(trainingGroupId(profile.training_group)))
  if (!voting && !allowed) return { preview:null }
  if (imageRevision && !voting) {
    check(String(row.revision) === imageRevision, stale, 409)
    return { images:row.images }
  }
  if (voting) {
    const { choice, revision, action } = request.body || {}
    check(allowed && revision === row.revision, stale, 409)
    check(action === 'vote' && typeof choice === 'string' && Object.hasOwn(LEGENDS_CHOICES, choice), 'Välj ett svar.')
    const ok = await db('rpc/vote_swim_legends', { method:'POST', body:JSON.stringify({
      p_profile_id:profile.id, p_revision:revision, p_choice:choice,
    }) })
    check(ok === true, stale, 409)
    return { choice }
  }
  const [[own], tally] = await Promise.all([
    db('swim_legends_votes?profile_id=eq.' + encodeURIComponent(profile.id) + '&select=choice'),
    results(),
  ])
  const total = Object.values(tally).reduce((sum, votes) => sum + votes, 0)
  return { preview: { total, description:row.description, revision:row.revision, imageCount:row.image_count, choice:own?.choice || null } }
}

export async function swimLegends(request, role) {
  check(['GET','POST'].includes(request.method), 'Metoden stöds inte.', 405)
  check(role === 'coach' || role === 'swimmer', 'Logga in för att fortsätta.', 403)
  const { modules: { legends } } = await loadClubSettings()
  requireModule('legends', legends)
  return role === 'coach' ? coach(request, legends) : swimmer(request, legends)
}
