import { qualificationSync } from '../server/qualification-tempus.js'
import { clubSlotActivity } from '../shared/checkin-activity.js'
import { randomInt } from 'node:crypto'
import { removeGameBeta } from '../server/game-beta.js'
import { aiAvailability, getRole, sendJson, supabaseRequest } from '../server/supabase.js'
import { logRememberedSwimmerLogin, writeAiUsage, writeAuditLog } from '../server/audit.js'
import { loggedAiCost, safeAssistantTelemetry } from '../server/swimmer-assistant-telemetry.js'
import { coachFromRequest } from '../server/coach-auth.js'
import { handleStorageAdmin } from '../server/storage-admin.js'
import { handleActivityCorrections } from '../server/activity-corrections.js'
import { handleSwimmerExport } from '../server/swimmer-data-export.js'
import { handleCompetitionLicense } from '../server/competition-license.js'
import { fetchTempusResults, tempusResultRows, storeTempusRows, newTempusBests } from '../server/tempus-results.js'
import { getSessionDays } from '../server/session-settings.js'
import { loadClubSettings, requireModule } from '../server/club-modules.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { analyticsRows } from '../server/analytics-rows.js'
import {
  clearSessionCookie, createSession, deleteCurrentSession, getSessionProfile, hashPin,
  hashToken, normalizeUsername, publicProfile, touchProfileActivity, validPin, validUsername, verifyPin, awardPoints,
} from '../server/profile-auth.js'

async function saveTempusSyncTimestamp(mode, details = {}) {
  const syncedAt = new Date().toISOString()
  try {
    await supabaseRequest('app_settings?on_conflict=setting_key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ setting_key: 'tempus_sync', setting_value: { syncedAt, mode, ...details }, updated_at: syncedAt }) })
  } catch (error) { console.warn('Tempus sync timestamp could not be saved:', error.message) }
  return syncedAt
}

async function getTempusSyncTimestamp() {
  const result = await supabaseRequest('app_settings?setting_key=eq.tempus_sync&select=setting_value&limit=1')
  if (!result.ok) return null
  return (await result.json())[0]?.setting_value || null
}

async function requireCompetitionModule(...group) {
  const { modules: { competition } } = await loadClubSettings()
  requireModule('competition', competition, ...group)
  return competition
}

async function requireCompetitionProfile(profileId) {
  const setting = await requireCompetitionModule()
  if (setting.scope === 'all') return
  const result = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(profileId)}&select=training_group&limit=1`)
  if (!result.ok) throw new Error('Resultatprofilen kunde inte kontrolleras.')
  const [profile] = await result.json()
  requireModule('competition', setting, profile?.training_group)
}

async function loadCoachCompetitionResults(setting) {
  let query = 'competition_results?select=*&order=result_date.desc&limit=10000'
  if (setting.scope === 'groups') {
    const profiles = await analyticsRows('profiles?select=id,training_group&order=id.asc', supabaseRequest, { maxRows: 50000 })
    if (!profiles.ok || profiles.truncated) throw new Error('Träningsgrupperna kunde inte läsas för tävlingsresultat.')
    const groups = new Set((await profiles.json())
      .filter(profile => moduleAllowsGroup(setting, profile.training_group))
      .map(profile => profile.training_group))
    if (!groups.size) return []
    const groupFilter = [...groups].map(group => JSON.stringify(group)).join(',')
    query = `competition_results?select=*,profiles!inner(training_group)&profiles.training_group=in.(${encodeURIComponent(groupFilter)})&order=result_date.desc&limit=10000`
  }
  const result = await supabaseRequest(query)
  if (!result.ok) throw new Error(`Competition results GET failed: ${result.status} ${await result.text()}`)
  const rows = await result.json()
  return setting.scope === 'all' ? rows : rows.map(({ profiles, ...row }) => row)
}

async function runTempusCron() {
  const {modules} = await loadClubSettings()
  const qualifications = qualificationSync(modules.qualifications)
  // Flight Record and lane planning also use the stored competition times.
  const profilesResult = await supabaseRequest('profiles?active=eq.true&approval_status=eq.approved&tempus_id=not.is.null&select=id,tempus_id,training_group,is_test_profile')
  if (!profilesResult.ok) throw new Error('Tempus profiles lookup failed')
  let synced = 0; let personalBests = 0; let gratifications = 0
  const failures = [], deadline = Date.now() + 45000
  for (const profile of await profilesResult.json()) {
    if (Date.now() >= deadline) { failures.push('Tidsgränsen nåddes innan alla profiler hann hämtas.'); break }
    const existingResult = await supabaseRequest(`competition_results?profile_id=eq.${profile.id}&source=eq.tempus&select=event,pool,result_time&order=result_time.asc&limit=10000`)
    if (!existingResult.ok) { failures.push(`${profile.id}: tidigare resultat kunde inte hämtas.`); continue }
    const best = new Map(); (await existingResult.json()).forEach((item) => { if (Number.isFinite(item.result_time)) { const key = `${item.event}|${item.pool || ''}`; best.set(key, Math.min(best.get(key) ?? Infinity, item.result_time)) } })
    let fetched
    try { fetched = await fetchTempusResults(profile.tempus_id, { deadline: Math.min(deadline, Date.now() + 20000) }) } catch (error) { failures.push(`${profile.id}: ${error.message}`); continue }
    if (!fetched.complete) failures.push(`${profile.id}: ${fetched.warnings.join(' ')}`)
    qualifications.add(profile,fetched.swimmer)
    const rows = tempusResultRows(profile.id, fetched.results)
    if (!rows.length) continue
    const improved = fetched.complete ? newTempusBests(rows, best) : []
    const upsert = await storeTempusRows(supabaseRequest, rows)
    synced += upsert.saved
    if (!upsert.ok) { failures.push(`${profile.id}: resultat kunde inte sparas (HTTP ${upsert.status}).`); continue }
    if (improved.length) { gratifications += await awardCompetitionBest(profile.id, improved); personalBests += improved.length }
  }
  await qualifications.save(supabaseRequest, failures)
  const syncedAt = await saveTempusSyncTimestamp('cron', { synced, personalBests, gratifications, complete: failures.length === 0, failures })
  return { synced, personalBests, gratifications, syncedAt, complete: failures.length === 0, failures }
}

const groupRole = (request) => getRole(String(request.headers['x-simkoll-code'] || ''))
const parseSwimTime = (value) => {
  const match = String(value || '').trim().replace(',', '.').match(/^(?:(\d+):)?(\d{1,3})(?:\.(\d{1,2}))?$/)
  if (!match) return null
  const minutes = Number(match[1] || 0), seconds = Number(match[2]), hundredths = Number((match[3] || '').padEnd(2, '0') || 0)
  if ((match[1] && seconds >= 60) || minutes > 99 || seconds > 5999) return null
  return minutes * 6000 + seconds * 100 + hundredths
}
const validIsoDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
const elevatedCoach = (request) => ['head_coach', 'superadmin'].includes(coachFromRequest(request)?.role)
const publicCoachNote = (item) => ({ id: item.id, profileId: item.profile_id, noteDate: item.note_date, content: item.content, createdAt: item.created_at, updatedAt: item.updated_at })
const awardCompetitionBest = async (profileId, rows) => {
  const competitions = new Map()
  rows.forEach((row) => competitions.set(`${row.result_date}|${row.competition_name || 'tävling'}`, { date: row.result_date, name: row.competition_name || 'tävling' }))
  for (const item of competitions.values()) await awardPoints(profileId, 'personal_best', 3, `pb_competition:${item.date}:${item.name}`)
  return competitions.size
}

async function polishSwimmerNote(request, content, noteDate) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return { text: content, usedAi: false }
  const prompt = `Du är en erfaren simtränarassistent. Förbättra en kort intern tränaranteckning om en ungdoms- eller juniorsimmare på svenska. Gör texten tydlig, saklig och respektfull.
- Behåll alla konkreta observationer och fakta.
- Får gärna göra språket mer strukturerat, men hitta inte på orsaker, diagnoser, resultat eller egenskaper.
- Skriv inte medicinska slutsatser. Använd “kan vara värt att följa upp” om något behöver undersökas.
- Behåll en varm och professionell ton. Returnera endast JSON med nyckeln text.

Datum: ${noteDate}
Tränarens anteckning:
${String(content).slice(0, 3000)}`
  try {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini'
    const result = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: 0.2, max_tokens: 500, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'Du returnerar alltid strikt JSON utan markdown.' }, { role: 'user', content: prompt }] }) })
    if (!result.ok) { await writeAiUsage(request, { feature: 'swimmer_note', model, role: 'coach', response: null, status: 'failure', error: `HTTP ${result.status}` }); return { text: content, usedAi: false } }
    const payload = await result.json(), raw = String(payload.choices?.[0]?.message?.content || '{}')
    await writeAiUsage(request, { feature: 'swimmer_note', model, role: 'coach', response: payload })
    const first = raw.indexOf('{'), last = raw.lastIndexOf('}'), parsed = JSON.parse(first >= 0 && last > first ? raw.slice(first, last + 1) : raw)
    const text = String(parsed.text || '').trim().slice(0, 3000)
    return { text: text || content, usedAi: Boolean(text) }
  } catch (error) {
    console.warn('Swimmer note AI fallback:', error.message)
    return { text: content, usedAi: false }
  }
}
const BACKUP_TABLES = ['profiles', 'responses', 'daily_workouts', 'training_plans', 'competition_calendar', 'competition_events', 'competition_entries', 'training_groups', 'profile_daily_activity', 'workout_unlocks', 'season_swim_goals', 'cross_training_goals', 'personal_training_sessions', 'training_programs', 'program_assignments', 'program_goals', 'development_goals', 'goal_updates', 'development_talks', 'group_pep', 'private_messages', 'community_posts', 'kudos', 'point_events', 'reward_levels', 'artifact_catalog', 'profile_artifacts', 'game_scores', 'arcade_plays', 'competition_results', 'session_attendance', 'app_feedback', 'app_settings', 'ai_insights', 'coach_activity_notes', 'coach_swimmer_notes', 'coach_form_observations', 'coach_taper_goals', 'training_swim_times']

async function findProfile(username) {
  const result = await supabaseRequest(`profiles?username=eq.${encodeURIComponent(username)}&select=*&limit=1`)
  if (!result.ok) throw new Error(`Profile lookup failed: ${result.status} ${await result.text()}`)
  return (await result.json())[0] || null
}

async function updateProfile(id, values) {
  const result = await supabaseRequest(`profiles?id=eq.${id}`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(values),
  })
  if (!result.ok) throw new Error(`Profile update failed: ${result.status} ${await result.text()}`)
  return (await result.json())[0]
}

export default async function handler(request, response) {
  if (!await guardCoachSession(request, response)) return
  try {
    if (request.query?.qualifications === 'true' || String(request.body?.action || '').startsWith('qualification-')) return handleQualifications(request,response)
    if (request.query?.swimMeets === 'true' || String(request.body?.action || '').startsWith('swim-meet-')) return handleSwimMeets(request, response)
    if (request.query?.competitionLicense !== undefined || request.body?.action === 'set-competition-license') {
      return handleCompetitionLicense(request, response)
    }
    if (request.query?.swimmerExport === 'true') return handleSwimmerExport(request, response)
    if (request.query?.activityAdmin === 'true' || request.body?.action === 'correct-activity-day') return handleActivityCorrections(request, response)
    if (request.query?.storage === 'true') return handleStorageAdmin(request, response)
    if (request.method === 'GET' && request.query?.cron === 'tempus') {
      const secret = process.env.CRON_SECRET
      if (secret && request.headers.authorization !== `Bearer ${secret}`) return sendJson(response, 401, { error: 'Unauthorized' })
      return sendJson(response, 200, { ok: true, ...(await runTempusCron()) })
    }
    if (request.method === 'GET') {
      if (groupRole(request) === 'coach') {
        if (request.query?.backup === 'export') {
          if (coachFromRequest(request)?.role !== 'superadmin') return sendJson(response, 403, { error: 'Endast superadmin kan exportera en backup.' })
          const tables = {}, warnings = []
          for (const table of BACKUP_TABLES) {
            const result = await supabaseRequest(`${table}?select=*&limit=100000`)
            if (!result.ok) { warnings.push(table); continue }
            tables[table] = await result.json()
          }
          const counts = Object.fromEntries(Object.entries(tables).map(([table, rows]) => [table, rows.length]))
          return sendJson(response, 200, { format: 'simkoll-backup', formatVersion: 1, exportedAt: new Date().toISOString(), tables, counts, warnings })
        }
        if (request.query?.audit === 'true') {
          const coachAccount = coachFromRequest(request)
          if (coachAccount?.role !== 'superadmin') return sendJson(response, 403, { error: 'Endast superadmin kan se loggar.' })
          const [logsResult, usageResult, profilesResult, coachesResult] = await Promise.all([
            supabaseRequest('audit_logs?select=id,event_type,role,status,details,ip_hash,created_at&order=created_at.desc&limit=300'),
            supabaseRequest('ai_usage_logs?select=id,feature,model,role,status,profile_id,actor_profile_id,coach_account_id,prompt_tokens,completion_tokens,total_tokens,error_message,created_at,usage_details&order=created_at.desc&limit=10000'),
            supabaseRequest('profiles?select=id,display_name,username,emoji&limit=10000'),
            supabaseRequest('coach_accounts?select=id,display_name&limit=1000'),
          ])
          const actorUsageResult = usageResult.ok ? usageResult : await supabaseRequest('ai_usage_logs?select=id,feature,model,role,status,profile_id,actor_profile_id,coach_account_id,prompt_tokens,completion_tokens,total_tokens,error_message,created_at&order=created_at.desc&limit=10000')
          const legacyUsageResult = actorUsageResult.ok ? actorUsageResult : await supabaseRequest('ai_usage_logs?select=id,feature,model,role,status,profile_id,prompt_tokens,completion_tokens,total_tokens,error_message,created_at&order=created_at.desc&limit=10000')
          if (!logsResult.ok || !legacyUsageResult.ok || !profilesResult.ok || !coachesResult.ok) throw new Error('Audit lookup failed')
          const logs = await logsResult.json()
          const profilesById = new Map((await profilesResult.json()).map((profile) => [profile.id, profile]))
          const coachesById = new Map((await coachesResult.json()).map((coach) => [coach.id, coach]))
          const aiUsage = (await legacyUsageResult.json()).map((item) => {
            const swimmer = item.actor_profile_id ? profilesById.get(item.actor_profile_id) : null
            const coach = item.coach_account_id ? coachesById.get(item.coach_account_id) : null
            const actorType = swimmer ? 'swimmer' : coach ? 'coach' : item.role || 'unknown'
            const actorName = swimmer ? `${swimmer.emoji ? `${swimmer.emoji} ` : ''}${swimmer.display_name || swimmer.username || 'Simmare'}` : coach?.display_name || (actorType === 'swimmer' ? 'Simmare · ej identifierad' : actorType === 'coach' ? 'Tränare · ej identifierad' : 'Användare · ej identifierad')
            return { ...item, usage_details: safeAssistantTelemetry(item.usage_details), actor_user_key: swimmer ? `swimmer:${swimmer.id}` : coach ? `coach:${coach.id}` : `unknown:${actorType}`, actor_name: actorName, actor_role: actorType, estimated_cost_usd: loggedAiCost(item) }
          })
          const totals = aiUsage.reduce((sum, item) => ({ calls: sum.calls + 1, successful: sum.successful + (item.status === 'success' ? 1 : 0), promptTokens: sum.promptTokens + Number(item.prompt_tokens || 0), completionTokens: sum.completionTokens + Number(item.completion_tokens || 0), totalTokens: sum.totalTokens + Number(item.total_tokens || 0) }), { calls: 0, successful: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0 })
          const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0)
          const settingsResult = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
          const settings = settingsResult.ok ? (await settingsResult.json())[0]?.setting_value || {} : {}
          const tokenLimit = Math.max(0, Number(settings.aiMonthlyTokenLimit || 0))
          const monthRows = aiUsage.filter((item) => item.created_at && new Date(item.created_at) >= monthStart)
          const month = monthRows.reduce((sum, item) => ({ calls: sum.calls + 1, promptTokens: sum.promptTokens + Number(item.prompt_tokens || 0), completionTokens: sum.completionTokens + Number(item.completion_tokens || 0), totalTokens: sum.totalTokens + Number(item.total_tokens || 0), estimatedCostUsd: sum.estimatedCostUsd + (item.estimated_cost_usd || 0), pricedCalls: sum.pricedCalls + (item.estimated_cost_usd == null ? 0 : 1) }), { calls: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUsd: 0, pricedCalls: 0 })
          const byModel = Object.values(monthRows.reduce((all, item) => { const key = item.model || 'Okänd modell'; const cost = item.estimated_cost_usd; all[key] ||= { model: key, calls: 0, totalTokens: 0, estimatedCostUsd: 0, pricedCalls: 0 }; all[key].calls += 1; all[key].totalTokens += Number(item.total_tokens || 0); if (cost != null) { all[key].estimatedCostUsd += cost; all[key].pricedCalls += 1 }; return all }, {})).sort((a, b) => b.totalTokens - a.totalTokens)
          return sendJson(response, 200, { logs, aiUsage, totals, month: { ...month, tokenLimit, monthStart: monthStart.toISOString(), byModel } })
        }
        if (request.query?.notes === 'true') {
          const profileId = String(request.query.profileId || '')
          if (!profileId) return sendJson(response, 400, { error: 'Simmare saknas.' })
          const result = await supabaseRequest(`coach_swimmer_notes?profile_id=eq.${profileId}&select=*&order=note_date.desc,updated_at.desc&limit=100`)
          if (!result.ok) throw new Error(`Swimmer notes GET failed: ${result.status} ${await result.text()}`)
          return sendJson(response, 200, { notes: (await result.json()).map(publicCoachNote) })
        }
        if (request.query?.groups === 'true') {
          const result = await supabaseRequest('training_groups?select=*&order=active.desc,name.asc')
          if (!result.ok) throw new Error(`Training groups GET failed: ${result.status} ${await result.text()}`)
          return sendJson(response, 200, { groups: await result.json() })
        }
        if (request.query?.attendance === 'true') {
          const date = String(request.query.date || '').slice(0, 10)
          const slot = clubSlotActivity(request.query.slot) ? request.query.slot : null
          if (request.query.slot && !slot) return sendJson(response, 400, { error: 'Ogiltigt träningspass.' })
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendJson(response, 400, { error: 'Ogiltigt närvarodatum.' })
          const result = await supabaseRequest(`session_attendance?attendance_date=eq.${date}${slot ? `&session_slot=eq.${slot}` : ''}&select=profile_id,present,session_slot,marked_at`)
          if (!result.ok) throw new Error(`Attendance GET failed: ${result.status} ${await result.text()}`)
          return sendJson(response, 200, { attendance: await result.json() })
        }
        if (request.query?.laneTimes === 'true') {
          const result = await supabaseRequest('competition_results?select=profile_id,event,result_time&order=result_date.desc&limit=10000')
          if (!result.ok) throw new Error(`Lane times lookup failed: ${result.status}`)
          return sendJson(response, 200, { results: await result.json() })
        }
        if (request.query?.tempusResults === 'true') {
          const setting = await requireCompetitionModule()
          const [results, tempusSync] = await Promise.all([loadCoachCompetitionResults(setting), getTempusSyncTimestamp()])
          return sendJson(response, 200, { results, tempusSync })
        }
        const result = await supabaseRequest('profiles?select=id,username,display_name,emoji,training_group,primary_stroke,secondary_stroke,assistant_enabled,tempus_id,active,approval_status,is_test_profile,ai_analysis_status,terms_accepted_at,terms_version,created_at&active=eq.true&order=display_name.asc')
        if (!result.ok) throw new Error(`Profiles GET failed: ${result.status} ${await result.text()}`)
        const profiles = (await result.json()).map(publicProfile)
        return sendJson(response, 200, { profiles: profiles.filter((item) => item.approvalStatus === 'approved'), pendingProfiles: profiles.filter((item) => item.approvalStatus === 'pending') })
      }
      const profile = await getSessionProfile(request)
      if (!profile) return sendJson(response, 401, { error: 'Inte inloggad.' })
      // A saved profile session is restored automatically after the group code
      // login. Log that restore as a profile login as well; otherwise the
      // audit view only shows manual username/PIN logins.
      await logRememberedSwimmerLogin(request, profile)
      if (request.query?.competitionResults === 'true') {
        await requireCompetitionModule(profile.training_group)
        const result = await supabaseRequest(`competition_results?profile_id=eq.${profile.id}&select=*&order=result_date.desc&limit=1000`)
        if (!result.ok) throw new Error(`Competition results GET failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 200, { results: await result.json() })
      }
      if (request.query?.directory === 'true') {
        const result = await supabaseRequest(`profiles?id=neq.${profile.id}&active=eq.true&select=id,display_name,emoji&order=display_name.asc`)
        if (!result.ok) throw new Error(`Directory GET failed: ${result.status}`)
        return sendJson(response, 200, { profiles: (await result.json()).map((item) => ({ id: item.id, displayName: item.display_name, emoji: item.emoji })) })
      }
      return sendJson(response, 200, { profile: publicProfile(profile) })
    }

    if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed' })
    const action = request.body?.action

    if (['add-manual-result', 'update-manual-result'].includes(action)) {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan registrera äldre resultat.' })
      if (action === 'update-manual-result' && !elevatedCoach(request)) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan rätta manuella resultat.' })
      const profileId = String(request.body.profileId || '').trim()
      const event = String(request.body.event || '').trim().replace(/\s+/g, ' ')
      const pool = String(request.body.pool || '')
      const swimTime = String(request.body.swimTime || '').trim().replace(',', '.')
      const competitionName = String(request.body.competitionName || '').trim().slice(0, 120) || null
      const datePrecision = String(request.body.datePrecision || 'unknown')
      const resultDate = String(request.body.resultDate || '')
      const resultYear = Number(request.body.resultYear)
      const resultTime = parseSwimTime(swimTime)
      if (!profileId || !event || event.length > 100 || !['25m', '50m'].includes(pool) || resultTime == null) return sendJson(response, 400, { error: 'Ange simmare, gren, 25 eller 50 meter och en giltig tid, till exempel 1:08.42.' })
      if (!['exact', 'year', 'unknown'].includes(datePrecision) || (datePrecision === 'exact' && !validIsoDate(resultDate)) || (datePrecision === 'year' && (!Number.isInteger(resultYear) || resultYear < 1900 || resultYear > new Date().getFullYear()))) return sendJson(response, 400, { error: 'Kontrollera datum eller år.' })
      const coach = coachFromRequest(request)
      const values = { profile_id: profileId, event, pool, result_date: datePrecision === 'exact' ? resultDate : null, result_year: datePrecision === 'year' ? resultYear : null, date_precision: datePrecision, swim_time: swimTime, result_time: resultTime, competition_name: competitionName, source: 'manual', entered_by: coach?.sub || null, synced_at: new Date().toISOString() }
      const resultId = String(request.body.resultId || '').trim()
      if (action === 'update-manual-result' && !resultId) return sendJson(response, 400, { error: 'Resultatet saknas.' })
      await requireCompetitionProfile(profileId)
      const endpoint = action === 'update-manual-result' ? `competition_results?id=eq.${encodeURIComponent(resultId)}&profile_id=eq.${encodeURIComponent(profileId)}&source=eq.manual` : 'competition_results'
      const saved = await supabaseRequest(endpoint, { method: action === 'update-manual-result' ? 'PATCH' : 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(values) })
      if (!saved.ok) throw new Error(`Manual competition result save failed: ${saved.status} ${await saved.text()}`)
      const row = (await saved.json())[0]
      if (!row) return sendJson(response, 404, { error: 'Resultatet kunde inte hittas.' })
      await writeAuditLog(request, { eventType: 'competition_result_manual', role: 'coach', profileId, details: { action, resultId: row.id, event, pool, datePrecision } })
      return sendJson(response, 200, { result: row })
    }

    if (action === 'delete-manual-result') {
      if (groupRole(request) !== 'coach' || !elevatedCoach(request)) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan ta bort manuella resultat.' })
      const profileId = String(request.body.profileId || '').trim(), resultId = String(request.body.resultId || '').trim()
      if (!profileId || !resultId) return sendJson(response, 400, { error: 'Resultatet saknas.' })
      await requireCompetitionProfile(profileId)
      const deleted = await supabaseRequest(`competition_results?id=eq.${encodeURIComponent(resultId)}&profile_id=eq.${encodeURIComponent(profileId)}&source=eq.manual`, { method: 'DELETE', headers: { Prefer: 'return=representation' } })
      if (!deleted.ok) throw new Error(`Manual competition result delete failed: ${deleted.status} ${await deleted.text()}`)
      const row = (await deleted.json())[0]
      if (!row) return sendJson(response, 404, { error: 'Det manuella resultatet kunde inte hittas.' })
      await writeAuditLog(request, { eventType: 'competition_result_manual_delete', role: 'coach', profileId, details: { resultId } })
      return sendJson(response, 200, { ok: true })
    }

    if (action === 'accept-terms') {
      const profile = await getSessionProfile(request)
      if (!profile) return sendJson(response, 401, { error: 'Du måste vara inloggad som simmare.' })
      const updated = await updateProfile(profile.id, { terms_accepted_at: new Date().toISOString(), terms_version: '1.0' })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'backup-import') {
      if (coachFromRequest(request)?.role !== 'superadmin') return sendJson(response, 403, { error: 'Endast superadmin kan importera en backup.' })
      const backup = request.body?.backup
      if (!backup || backup.format !== 'simkoll-backup' || backup.formatVersion !== 1 || !backup.tables || typeof backup.tables !== 'object') return sendJson(response, 400, { error: 'Filen är inte en giltig Simkoll-backup.' })
      const imported = {}, warnings = []
      for (const table of BACKUP_TABLES) {
        const rows = Array.isArray(backup.tables[table]) ? backup.tables[table].filter((row) => row && typeof row === 'object').slice(0, 100000) : []
        if (!rows.length) continue
        const conflict = table === 'arcade_plays' ? 'profile_id,game_key' : 'id'
        const result = await supabaseRequest(`${table}?on_conflict=${conflict}`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) })
        if (!result.ok) warnings.push(table)
        else imported[table] = rows.length
      }
      return sendJson(response, 200, { imported, warnings })
    }

    if (action === 'polish-swimmer-note') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan förbättra observationer.' })
      const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
      const content = String(request.body.content || '').trim(), noteDate = String(request.body.noteDate || '')
      if (!content || content.length > 3000 || !/^\d{4}-\d{2}-\d{2}$/.test(noteDate)) return sendJson(response, 400, { error: 'Skriv en anteckning och välj datum först.' })
      return sendJson(response, 200, await polishSwimmerNote(request, content, noteDate))
    }

    if (action === 'save-swimmer-note' || action === 'update-swimmer-note') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan skriva observationer.' })
      const profileId = String(request.body.profileId || ''), noteDate = String(request.body.noteDate || ''), content = String(request.body.content || '').trim(), noteId = String(request.body.noteId || '')
      if (!profileId || !/^\d{4}-\d{2}-\d{2}$/.test(noteDate) || !content || content.length > 3000) return sendJson(response, 400, { error: 'Kontrollera datum och anteckning.' })
      const endpoint = action === 'update-swimmer-note' ? `coach_swimmer_notes?id=eq.${noteId}&profile_id=eq.${profileId}` : 'coach_swimmer_notes'
      if (action === 'update-swimmer-note' && !noteId) return sendJson(response, 400, { error: 'Anteckning saknas.' })
      const result = await supabaseRequest(endpoint, { method: action === 'update-swimmer-note' ? 'PATCH' : 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ profile_id: profileId, note_date: noteDate, content, updated_at: new Date().toISOString() }) })
      if (!result.ok) throw new Error(`Swimmer note save failed: ${result.status} ${await result.text()}`)
      return sendJson(response, 200, { note: publicCoachNote((await result.json())[0]) })
    }

    if (action === 'delete-swimmer-note') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan radera observationer.' })
      const profileId = String(request.body.profileId || ''), noteId = String(request.body.noteId || '')
      if (!profileId || !noteId) return sendJson(response, 400, { error: 'Anteckning saknas.' })
      const result = await supabaseRequest(`coach_swimmer_notes?id=eq.${noteId}&profile_id=eq.${profileId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
      if (!result.ok) throw new Error(`Swimmer note delete failed: ${result.status} ${await result.text()}`)
      return sendJson(response, 200, { ok: true })
    }

    if (action === 'set-attendance') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan registrera närvaro.' })
      const profileId = String(request.body.profileId || '')
      const date = String(request.body.date || '').slice(0, 10)
      const slot = String(request.body.slot || '')
      const present = request.body.present === true
      const activityType = clubSlotActivity(slot)
      if (!profileId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !activityType) return sendJson(response, 400, { error: 'Profil, datum eller träningspass saknas.' })
      const result = await supabaseRequest('session_attendance?on_conflict=profile_id,attendance_date,session_slot', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ profile_id: profileId, attendance_date: date, session_slot: slot, present, marked_at: new Date().toISOString() }) })
      if (!result.ok) throw new Error(`Attendance update failed: ${result.status} ${await result.text()}`)
      if (present) {
        const existing = await supabaseRequest(`personal_training_sessions?profile_id=eq.${profileId}&session_date=eq.${date}&session_slot=eq.${slot}&select=id&limit=1`)
        if (existing.ok && !(await existing.json()).length) await supabaseRequest('personal_training_sessions', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ profile_id: profileId, activity_type: activityType, session_slot: slot, session_date: date, source: 'checkin' }) })
      }
      return sendJson(response, 200, { attendance: (await result.json())[0] || null })
    }

    if (action === 'create') {
      if (groupRole(request) !== 'swimmer') return sendJson(response, 401, { error: 'Simmarkoden behövs för att skapa en profil.' })
      const username = normalizeUsername(request.body.username)
      const displayName = String(request.body.displayName || '').trim()
      const emoji = String(request.body.emoji || '🏊').slice(0, 16)
      const pin = String(request.body.pin || '')
      if (request.body.acceptedTerms !== true) return sendJson(response, 400, { error: 'Du måste läsa och godkänna Info & villkor.' })
      if (!validUsername(username)) return sendJson(response, 400, { error: 'Användarnamnet behöver vara 3–24 tecken: bokstäver, siffror, punkt, streck eller understreck.' })
      if (!displayName || displayName.length > 40) return sendJson(response, 400, { error: 'Välj ett namn med högst 40 tecken.' })
      if (!validPin(pin)) return sendJson(response, 400, { error: 'PIN-koden ska bestå av fyra siffror.' })
      const existing = await findProfile(username)
      if (existing) return sendJson(response, 409, { error: 'Användarnamnet är redan upptaget.' })
      const pinData = await hashPin(pin)
      const result = await supabaseRequest('profiles', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ username, display_name: displayName, emoji, pin_hash: pinData.hash, pin_salt: pinData.salt, approval_status: 'pending', terms_accepted_at: new Date().toISOString(), terms_version: '1.0' }),
      })
      if (!result.ok) throw new Error(`Profile insert failed: ${result.status} ${await result.text()}`)
      const [profile] = await result.json()
      return sendJson(response, 202, { pending: true })
    }

    if (action === 'login') {
      if (groupRole(request) !== 'swimmer') return sendJson(response, 401, { error: 'Simmarkoden behövs för att logga in.' })
      const username = normalizeUsername(request.body.username)
      const pin = String(request.body.pin || '')
      const profile = await findProfile(username)
      const genericError = { error: 'Fel användarnamn eller PIN-kod.' }
      if (!profile || !profile.active) return sendJson(response, 401, genericError)
      if (profile.locked_until && new Date(profile.locked_until) > new Date()) return sendJson(response, 429, { error: 'För många försök. Vänta 15 minuter och försök igen.' })
      if (!validPin(pin) || !(await verifyPin(pin, profile.pin_salt, profile.pin_hash))) {
        const attempts = profile.failed_attempts + 1
        await updateProfile(profile.id, { failed_attempts: attempts >= 5 ? 0 : attempts, locked_until: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null })
        return sendJson(response, 401, genericError)
      }
      await updateProfile(profile.id, { failed_attempts: 0, locked_until: null })
      if (profile.approval_status === 'pending') return sendJson(response, 403, { error: 'Din profil väntar på godkännande. Kontakta din tränare om du eller din vårdnadshavare har frågor.' })
      if (profile.approval_status === 'rejected') return sendJson(response, 403, { error: 'Profilen har inte godkänts. Prata med en tränare.' })
      await createSession(response, profile.id, request.body?.remember === false ? 1 : await getSessionDays('swimmer'))
      await touchProfileActivity(profile.id)
      await writeAuditLog(request, { eventType: 'profile_login', role: 'swimmer', profileId: profile.id, details: { alias: profile.display_name || profile.username } })
      return sendJson(response, 200, { profile: publicProfile(profile) })
    }

    if (action === 'logout') {
      await deleteCurrentSession(request)
      clearSessionCookie(response)
      return sendJson(response, 200, { ok: true })
    }

    if (action === 'update-profile') {
      if (groupRole(request) !== 'swimmer') return sendJson(response, 403, { error: 'Endast simmaren kan ändra sin profil.' })
      const sessionProfile = await getSessionProfile(request)
      const displayName = String(request.body.displayName || '').trim()
      const emoji = String(request.body.emoji || '').trim().slice(0, 16)
      if (!sessionProfile) return sendJson(response, 401, { error: 'Profilen är inte längre inloggad.' })
      if (!displayName || displayName.length > 40) return sendJson(response, 400, { error: 'Välj ett namn med högst 40 tecken.' })
      if (!emoji || emoji.length > 16) return sendJson(response, 400, { error: 'Välj en emoji.' })
      const updated = await updateProfile(sessionProfile.id, { display_name: displayName, emoji })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'set-test-profile') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra testprofilstatus.' })
      const profileId = String(request.body.profileId || '')
      if (!profileId) return sendJson(response, 400, { error: 'Profil saknas.' })
      const updated = await updateProfile(profileId, { is_test_profile: request.body.isTestProfile === true })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'set-training-group') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra träningsgrupp.' })
      const profileId = String(request.body.profileId || '')
      const trainingGroup = request.body.trainingGroup ? String(request.body.trainingGroup) : null
      if (!profileId) return sendJson(response, 400, { error: 'Profil saknas.' })
      if (trainingGroup) {
        const groupResult = await supabaseRequest(`training_groups?id=eq.${encodeURIComponent(trainingGroup)}&active=eq.true&select=id&limit=1`)
        if (!groupResult.ok || !(await groupResult.json()).length) return sendJson(response, 400, { error: 'Ogiltig eller arkiverad träningsgrupp.' })
      }
      const updated = await updateProfile(profileId, { training_group: trainingGroup })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'set-specialties') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra simsätt.' })
      const profileId = String(request.body.profileId || '')
      const primaryStroke = request.body.primaryStroke ? String(request.body.primaryStroke) : null
      const secondaryStroke = request.body.secondaryStroke ? String(request.body.secondaryStroke) : null
      const allowed = new Set(['freestyle', 'backstroke', 'breaststroke', 'butterfly', 'individual_medley'])
      if (!profileId || (primaryStroke && !allowed.has(primaryStroke)) || (secondaryStroke && !allowed.has(secondaryStroke))) return sendJson(response, 400, { error: 'Välj ett giltigt simsätt.' })
      if (primaryStroke && secondaryStroke && primaryStroke === secondaryStroke) return sendJson(response, 400, { error: 'Primärt och sekundärt simsätt måste vara olika.' })
      const updated = await updateProfile(profileId, { primary_stroke: primaryStroke, secondary_stroke: secondaryStroke })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'create-group') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan skapa grupper.' })
      const name = String(request.body.name || '').trim()
      if (!name || name.length > 80) return sendJson(response, 400, { error: 'Gruppnamnet måste vara 1–80 tecken.' })
      const id = String(request.body.id || name).toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48)
      if (!id) return sendJson(response, 400, { error: 'Gruppnamnet kunde inte användas.' })
      const result = await supabaseRequest('training_groups', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ id, name, active: true }) })
      if (!result.ok) {
        if (result.status === 409) return sendJson(response, 409, { error: 'En grupp med det namnet finns redan.' })
        throw new Error(`Training group insert failed: ${result.status} ${await result.text()}`)
      }
      return sendJson(response, 201, { group: (await result.json())[0] })
    }

    if (action === 'update-group') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra grupper.' })
      const id = String(request.body.id || '').trim()
      const name = String(request.body.name || '').trim()
      if (!id || !name || name.length > 80) return sendJson(response, 400, { error: 'Grupp och namn saknas.' })
      const updated = await supabaseRequest(`training_groups?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name, updated_at: new Date().toISOString() }) })
      if (!updated.ok) throw new Error(`Training group update failed: ${updated.status} ${await updated.text()}`)
      return sendJson(response, 200, { group: (await updated.json())[0] || null })
    }

    if (action === 'archive-group') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan arkivera grupper.' })
      const id = String(request.body.id || '').trim()
      if (!id) return sendJson(response, 400, { error: 'Grupp saknas.' })
      const updated = await supabaseRequest(`training_groups?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ active: false, updated_at: new Date().toISOString() }) })
      if (!updated.ok) throw new Error(`Training group archive failed: ${updated.status} ${await updated.text()}`)
      return sendJson(response, 200, { group: (await updated.json())[0] || null })
    }

    if (action === 'set-ai-analysis-status') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra AI-analysens status.' })
      const profileId = String(request.body.profileId || '')
      const status = String(request.body.status || '')
      if (!profileId || !['not_requested', 'pending', 'approved', 'revoked'].includes(status)) return sendJson(response, 400, { error: 'Ogiltig AI-status.' })
      const updated = await updateProfile(profileId, { ai_analysis_status: status })
      await writeAuditLog(request, { eventType: 'profile_ai_analysis_status', role: 'coach', profileId,
        details: { coachAccountId: coachFromRequest(request)?.sub, status } })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'set-assistant-status') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra assistentens status.' })
      const profileId = String(request.body.profileId || '')
      if (!profileId || typeof request.body.enabled !== 'boolean') return sendJson(response, 400, { error: 'Profil eller status saknas.' })
      const updated = await updateProfile(profileId, { assistant_enabled: request.body.enabled })
      await writeAuditLog(request, { eventType: 'profile_assistant_status', role: 'coach', profileId,
        details: { coachAccountId: coachFromRequest(request)?.sub, enabled: request.body.enabled } })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'set-tempus-id') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra Tempus-ID.' })
      const profileId = String(request.body.profileId || '')
      const rawId = String(request.body.tempusId || '').trim()
      if (!profileId || (rawId && !/^\d{1,12}$/.test(rawId))) return sendJson(response, 400, { error: 'Tempus-ID ska vara ett numeriskt ID.' })
      const updated = await updateProfile(profileId, { tempus_id: rawId || null })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'get-tempus-results') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan hämta Tempus-resultat.' })
      const tempusId = String(request.body.tempusId || '').trim()
      if (!/^\d{1,12}$/.test(tempusId)) return sendJson(response, 400, { error: 'Ogiltigt Tempus-ID.' })
      const setting = await requireCompetitionModule()
      if (setting.scope === 'groups') {
        const linked = await supabaseRequest(`profiles?tempus_id=eq.${tempusId}&select=training_group`)
        if (!linked.ok) throw new Error('Simmarens Tempus-ID kunde inte kontrolleras.')
        if (!(await linked.json()).some(profile => moduleAllowsGroup(setting, profile.training_group))) requireModule('competition', setting, null)
      }
      let fetched
      try { fetched = await fetchTempusResults(tempusId) } catch (error) { return sendJson(response, 502, { error: error.message }) }
      const swimmer = fetched.swimmer
      const byEvent = new Map()
      const allResults = fetched.results
      for (const item of allResults) {
        const pool = item.pool_type_name || ''
        const result = { event: item.event_name || '', date: item.result_date || '', time: item.swim_time || '', aquaPoints: Number.isFinite(Number(item.aqua_points)) ? Number(item.aqua_points) : null, pool, timeValue: Number(item.result_time) }
        if (!result.event || !result.date || !result.time) continue
        const key = `${result.event}|${result.pool}`
        const previous = byEvent.get(key)
        if (!previous || (Number.isFinite(result.timeValue) && result.timeValue < previous.timeValue)) byEvent.set(key, result)
      }
      const results = [...byEvent.values()].sort((a, b) => a.event.localeCompare(b.event, 'sv') || a.pool.localeCompare(b.pool, 'sv')).map(({ timeValue, ...result }) => result).slice(0, 100)
      const historyMap = new Map()
      for (const item of allResults) {
        const date = String(item.result_date || '')
        if (!item.event_name || !item.swim_time || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
        const key = `${item.event_name}|${item.pool_type_name || ''}`
        if (!historyMap.has(key)) historyMap.set(key, { event: item.event_name, pool: item.pool_type_name || '', items: [] })
        historyMap.get(key).items.push({ date, time: item.swim_time, aquaPoints: Number.isFinite(Number(item.aqua_points)) ? Number(item.aqua_points) : null })
      }
      const history = [...historyMap.values()].map((group) => ({ ...group, items: group.items.sort((a, b) => b.date.localeCompare(a.date)) })).sort((a, b) => a.event.localeCompare(b.event, 'sv') || a.pool.localeCompare(b.pool, 'sv'))
      return sendJson(response, 200, { swimmer: { name: swimmer.name || '', license: swimmer.license || '', club: swimmer.club_name || '' }, results, history, complete: fetched.complete, warnings: fetched.warnings })
    }

    if (action === 'sync-tempus-results') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan synka Tempus-resultat.' })
      const {modules} = await loadClubSettings()
      const setting = modules.competition
      requireModule('competition',setting)
      const qualifications = qualificationSync(modules.qualifications)
      const requestedProfileId = request.body.profileId ? String(request.body.profileId).trim() : ''
      // En profilsynk ska alltid vara strikt begränsad till det valda UUID:t.
      // Använd eq i stället för in så att ett felaktigt/oväntat filter aldrig
      // kan göra att hela gruppen hämtas av misstag.
      const profileScope = requestedProfileId ? `&id=eq.${encodeURIComponent(requestedProfileId)}` : ''
      const profilesResult = await supabaseRequest(`profiles?active=eq.true&approval_status=eq.approved&tempus_id=not.is.null&select=id,tempus_id,training_group,is_test_profile${profileScope}`)
      if (!profilesResult.ok) throw new Error(`Tempus profiles lookup failed: ${profilesResult.status}`)
      const profiles = await profilesResult.json()
      if (requestedProfileId) {
        const profile = profiles.find(row => String(row.id) === requestedProfileId)
        if (!profile) return sendJson(response, 404, { error: 'Simmaren saknar godkänt Tempus-ID eller är inte tillgänglig.', profileId: requestedProfileId })
        requireModule('competition', setting, profile.training_group)
      }
      const targetProfiles = profiles.filter(profile => moduleAllowsGroup(setting, profile.training_group))
      let synced = 0, attempted = 0, failures = []
      const deadline = Date.now() + 45000
      for (const profile of targetProfiles) {
        if (Date.now() >= deadline) { failures.push('Tidsgränsen nåddes innan alla profiler hann hämtas.'); break }
        let fetched
        try { fetched = await fetchTempusResults(profile.tempus_id, { deadline: Math.min(deadline, Date.now() + 20000) }) } catch (error) { failures.push(`${profile.id}: ${error.message}`); continue }
        if (!fetched.complete) failures.push(`${profile.id}: ${fetched.warnings.join(' ')}`)
        qualifications.add(profile,fetched.swimmer)
        const rows = tempusResultRows(profile.id, fetched.results)
        attempted += rows.length
        if (rows.length) {
          const existingResult = await supabaseRequest(`competition_results?profile_id=eq.${profile.id}&source=eq.tempus&select=event,pool,result_time&limit=10000`)
          const best = new Map()
          if (existingResult.ok) (await existingResult.json()).forEach((item) => { if (Number.isFinite(item.result_time)) { const key = `${item.event}|${item.pool || ''}`; best.set(key, Math.min(best.get(key) ?? Infinity, item.result_time)) } })
          if (!existingResult.ok) { failures.push(`${profile.id}: tidigare resultat kunde inte hämtas.`); continue }
          const improved = fetched.complete ? newTempusBests(rows, best) : []
          const upsert = await storeTempusRows(supabaseRequest, rows)
          synced += upsert.saved
          if (upsert.ok) { if (improved.length) await awardCompetitionBest(profile.id, improved) } else failures.push(`${profile.id}: resultat kunde inte sparas (HTTP ${upsert.status}).`)
        }
      }
      await qualifications.save(supabaseRequest, failures)
      const syncedAt = await saveTempusSyncTimestamp('manual', { synced, attempted, profileId: requestedProfileId || null, profileCount: targetProfiles.length, complete: failures.length === 0, failures })
      return sendJson(response, 200, { synced, attempted, failures, complete: failures.length === 0, profileId: requestedProfileId || null, profileCount: targetProfiles.length, syncedAt })
    }

    if (action === 'delete-profile') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ta bort profiler.' })
      const profileId = String(request.body.profileId || '')
      if (!profileId) return sendJson(response, 400, { error: 'Profil saknas.' })
      await removeGameBeta(profileId)
      const result = await supabaseRequest(`profiles?id=eq.${profileId}`, { method: 'DELETE' })
      if (result.ok) return sendJson(response, 200, { ok: true })
      // Äldre profiler kan ha svar, poäng eller meddelanden som hindrar fysisk radering.
      // Inaktivering ger samma synliga resultat utan att förlora historiken.
      const archived = await updateProfile(profileId, { active: false, approval_status: 'rejected' })
      return sendJson(response, 200, { ok: true, archived: Boolean(archived) })
    }

    if (action === 'approve-profile' || action === 'reject-profile') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan granska profiler.' })
      const profileId = String(request.body.profileId || '')
      if (!profileId) return sendJson(response, 400, { error: 'Profil saknas.' })
      const targetResult = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(profileId)}&select=id,display_name,username&limit=1`)
      const target = targetResult.ok ? (await targetResult.json())[0] : null
      const result = await supabaseRequest(`profiles?id=eq.${profileId}&approval_status=eq.pending`, action === 'approve-profile'
        ? { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ approval_status: 'approved' }) }
        : { method: 'DELETE', headers: { Prefer: 'return=representation' } })
      if (!result.ok) throw new Error(`Profile approval failed: ${result.status} ${await result.text()}`)
      if (!(await result.json()).length) return sendJson(response, 409, { error: 'Profilen är redan granskad.' })
      await writeAuditLog(request, { eventType: action === 'approve-profile' ? 'profile_approval' : 'profile_rejection', role: 'coach', profileId, details: { action, targetProfileId: profileId, targetAlias: target?.display_name || target?.username || profileId } })
      return sendJson(response, 200, { ok: true })
    }

    if (action === 'set-profile-access') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra simmarens åtkomst.' })
      const profileId = String(request.body.profileId || '')
      if (!profileId) return sendJson(response, 400, { error: 'Profil saknas.' })
      const approvalStatus = request.body.approved === true ? 'approved' : 'pending'
      const targetResult = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(profileId)}&select=id,display_name,username&limit=1`)
      const target = targetResult.ok ? (await targetResult.json())[0] : null
      const updated = await updateProfile(profileId, { approval_status: approvalStatus })
      await writeAuditLog(request, { eventType: 'profile_access_change', role: 'coach', profileId, details: { action: approvalStatus === 'approved' ? 'access-enabled' : 'access-disabled', targetProfileId: profileId, targetAlias: target?.display_name || target?.username || profileId } })
      return sendJson(response, 200, { profile: publicProfile(updated) })
    }

    if (action === 'create-reset') {
      if (groupRole(request) !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan återställa en PIN-kod.' })
      const profileId = String(request.body.profileId || '')
      const resetCode = String(randomInt(10000000, 100000000))
      await supabaseRequest(`profile_reset_tokens?profile_id=eq.${profileId}&used_at=is.null`, { method: 'DELETE' })
      const result = await supabaseRequest('profile_reset_tokens', {
        method: 'POST',
        body: JSON.stringify({ profile_id: profileId, token_hash: hashToken(resetCode), expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() }),
      })
      if (!result.ok) throw new Error(`Reset insert failed: ${result.status} ${await result.text()}`)
      return sendJson(response, 201, { resetCode, expiresInMinutes: 30 })
    }

    if (action === 'reset-pin') {
      if (groupRole(request) !== 'swimmer') return sendJson(response, 401, { error: 'Simmarkoden behövs.' })
      const username = normalizeUsername(request.body.username)
      const resetCode = String(request.body.resetCode || '').replace(/\s/g, '')
      const newPin = String(request.body.newPin || '')
      if (!validPin(newPin)) return sendJson(response, 400, { error: 'Den nya PIN-koden ska bestå av fyra siffror.' })
      const profile = await findProfile(username)
      if (!profile) return sendJson(response, 400, { error: 'Återställningskoden är inte giltig.' })
      const tokenResult = await supabaseRequest(`profile_reset_tokens?profile_id=eq.${profile.id}&token_hash=eq.${hashToken(resetCode)}&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=id&limit=1`)
      if (!tokenResult.ok) throw new Error(`Reset lookup failed: ${tokenResult.status}`)
      const [token] = await tokenResult.json()
      if (!token) return sendJson(response, 400, { error: 'Återställningskoden är inte giltig eller har gått ut.' })
      const pinData = await hashPin(newPin)
      await updateProfile(profile.id, { pin_hash: pinData.hash, pin_salt: pinData.salt, failed_attempts: 0, locked_until: null })
      await supabaseRequest(`profile_reset_tokens?id=eq.${token.id}`, { method: 'PATCH', body: JSON.stringify({ used_at: new Date().toISOString() }) })
      await supabaseRequest(`profile_sessions?profile_id=eq.${profile.id}`, { method: 'DELETE' })
      return sendJson(response, 200, { ok: true })
    }

    return sendJson(response, 400, { error: 'Okänd åtgärd.' })
  } catch (error) {
    if (error.status) return sendJson(response, error.status, { error: error.message })
    console.error(error)
    return sendJson(response, 500, { error: 'Något gick fel. Försök igen.' })
  }
}
import { handleQualifications } from '../server/qualifications.js'
import { handleSwimMeets } from '../server/swim-meets.js'
import { guardCoachSession } from '../server/coach-session.js'
