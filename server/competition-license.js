import { licenseHint, normalizeLicense } from '../shared/competition-license.js'
import { writeAuditLog } from './audit.js'
import { coachFromRequest } from './coach-auth.js'
import { getSessionProfile } from './profile-auth.js'
import { getRole, sendJson, supabaseRequest } from './supabase.js'

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const table = 'swimmer_competition_licenses'
const fields = 'license_code,verified_at'

// Called after guardCoachSession has checked the account and session version.
export async function handleCompetitionLicense(request, response) {
  const fail = (status, error) => sendJson(response, status, { error })
  const unavailable = () => fail(503, 'Tävlingslicensen är inte tillgänglig just nu. Försök igen senare.')
  const missing = () => fail(404, 'Det behövs en aktiv och godkänd simmarprofil.')
  const write = request.method === 'POST'
  if (request.method !== 'GET' && (!write || request.body?.action !== 'set-competition-license')) {
    return fail(405, 'Metoden stöds inte.')
  }
  try {
    const role = getRole(request.headers['x-simkoll-code'])
    const coach = coachFromRequest(request)
    let id = write ? request.body.profileId : request.query.competitionLicense
    if (role === 'swimmer' && !write && id === 'self') {
      const own = await getSessionProfile(request)
      if (!own) return fail(401, 'Logga in på din simmarprofil igen.')
      id = own.id
    } else {
      if (role !== 'coach' || !coach?.sub || !['head_coach', 'superadmin'].includes(coach.role)) {
        return fail(403, 'Du har inte behörighet att hantera tävlingslicensen.')
      }
      if (typeof id !== 'string' || !uuid.test(id)) return fail(400, 'Ogiltig simmarprofil.')
      const profile = await supabaseRequest(`profiles?id=eq.${id}&active=eq.true&approval_status=eq.approved&select=id&limit=1`)
      if (!profile.ok) return unavailable()
      if (!(await profile.json()).length) return missing()
    }

    const path = `${table}?profile_id=eq.${id}`
    const remove = write && request.body.licenseCode === null
    let result
    if (!write) {
      result = await supabaseRequest(`${path}&select=${fields}&limit=1`)
    } else if (remove) {
      result = await supabaseRequest(path, { method: 'DELETE' })
    } else {
      const value = normalizeLicense(request.body.licenseCode)
      if (!value) return fail(400, licenseHint)
      result = await supabaseRequest(`${table}?on_conflict=profile_id&select=${fields}`, {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({ profile_id: id, license_code: value,
          verified_at: request.body.verified === true ? new Date().toISOString() : null }),
      })
    }
    if (!result.ok) {
      const { code } = await result.json()
      if (code === '23505') return fail(409, 'Licensnumret är redan registrerat. Kontrollera numret med klubben.')
      if (code === '23503') return missing()
      return unavailable()
    }
    const row = remove ? null : (await result.json())[0]
    if (write) await writeAuditLog(request, {
      eventType: remove ? 'competition_license_delete' : 'competition_license_save',
      role: 'coach', profileId: id, details: { coachAccountId: coach.sub },
    })
    return sendJson(response, 200, { license: row ? { code: row.license_code, verifiedAt: row.verified_at } : null })
  } catch {
    // Supabase error details can contain the actual identifier.
    return unavailable()
  }
}
