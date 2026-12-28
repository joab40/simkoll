import { validPain } from '../shared/checkin-pain.js'
import { createHmac } from 'node:crypto'
import { analyticsRows } from '../server/analytics-rows.js'
import { coachWeekAddDays, validCoachWeek } from '../shared/coach-week.js'
import { dailySleep } from '../server/daily-sleep.js'
import { dailyIllness } from '../server/daily-illness.js'
import { loadCheckinChoices, loadWorkoutChoices } from '../server/workout-choice.js'
import { validWorkoutOption } from '../shared/swim-workout-options.js'
import { checkinTraining, validCheckinActivity, clubSlotActivity } from '../shared/checkin-activity.js'
import { reportPersonalTraining } from '../server/personal-training.js'
import { personalSlot } from '../shared/personal-training.js'
import { alreadyReportedCheckin, checkinAnswerPatch, historicalCheckinKey, isPastCheckinDay, validCheckinHistoryRange } from '../shared/checkin-history.js'
import { getRole, sendJson, supabaseRequest } from '../server/supabase.js'
import { awardArtifact, awardPoints, getSessionProfile, stockholmDate, touchProfileActivity } from '../server/profile-auth.js'

const numberFields = {
  feeling: [1, 5], energy: [1, 5], body: [1, 5], motivation: [1, 5],
  sleep: [1, 5], rpe: [1, 10], speedFeeling: [1, 5], temperature: [1, 5], pass: [1, 5], setup: [1, 5],
}

function validate(body) {
  if (body.pain != null && (!validPain(body.pain) || body.identified !== true || body.competition === true || !['before', 'after'].includes(body.type))) return false
  if (!validCheckinActivity(body)) return false
  if (body.plannedCompletion != null && !['full', 'partial', 'no'].includes(body.plannedCompletion)) return false
  if (!['before', 'after', 'rest', 'sick'].includes(body.type)) return false
  if (!Number.isInteger(body.feeling) || body.feeling < 1 || body.feeling > 5) return false
  if (body.pass != null && ![1, 3, 5].includes(body.pass)) return false
  if (body.setup != null && ![1, 3, 5].includes(body.setup)) return false
  if (body.raceConcern != null && !['sick_or_pain', 'none'].includes(body.raceConcern)) return false
  return Object.entries(numberFields).every(([key, [min, max]]) =>
    body[key] == null || (Number.isInteger(body[key]) && body[key] >= min && body[key] <= max)
  )
}

export function toDatabase(response, profileId, activityDate, lateEntryKey = null) {
  return {
    activity_date: activityDate,
    late_entry: Boolean(lateEntryKey),
    late_entry_key: lateEntryKey,
    day_type: response.type,
    feeling: response.feeling,
    energy: response.energy ?? null,
    body: response.body ?? null,
    ...(profileId && response.pain != null ? { pain: response.pain } : {}),
    motivation: response.motivation ?? null,
    sleep: response.sleep ?? null,
    rpe: response.rpe ?? null,
    speed_feeling: response.speedFeeling ?? null,
    temperature: response.temperature ?? null,
    pass_rating: response.pass ?? null,
    setup_rating: response.setup ?? null,
    comment: response.comment?.trim().slice(0, 300) || null,
    profile_id: profileId || null,
    race_concern: response.raceConcern || null,
    competition: response.competition === true,
    activity_type: response.activityType || null,
    activity_minutes: response.activityMinutes ?? null,
    activity_distance_meters: response.activityDistanceMeters ?? null,
    planned_completion: response.plannedCompletion || null,
    session_slot: response.competition !== true && ['before', 'after'].includes(response.type) &&
      clubSlotActivity(response.trainingSlot) === (response.activityType || 'swim') ? response.trainingSlot : null,
    training_registered: response.registerTraining ?? null,
    ...(response.workoutReference ? { workout_reference: response.workoutReference } : {}),
    ...(response.personalSessionId ? { personal_session_id: response.personalSessionId, session_slot: personalSlot(response.personalSessionId), training_origin: response.trainingOrigin, activity_focus: response.activityFocus || null, activity_sport: response.activitySport || null } : {}),
  }
}

export function fromDatabase(response, includeDetails) {
  const base = { id: response.id, createdAt: response.created_at, submittedAt: response.created_at, activityDate: response.activity_date, lateEntry: response.late_entry === true, feeling: response.feeling }
  if (!includeDetails) return base
  return {
    ...base,
    type: response.day_type,
    energy: response.energy,
    body: response.body,
    ...(response.profile_id && validPain(response.pain) ? { pain: response.pain } : {}),
    motivation: response.motivation,
    sleep: response.sleep,
    rpe: response.rpe,
    speedFeeling: response.speed_feeling,
    temperature: response.temperature,
    pass: response.pass_rating,
    setup: response.setup_rating,
    comment: response.comment || '',
    profileId: response.profile_id || null,
    raceConcern: response.race_concern || null,
    competition: response.competition === true,
    activityType: response.activity_type || null,
    activityMinutes: response.activity_minutes ?? null,
    activityDistanceMeters: response.activity_distance_meters ?? null,
    plannedCompletion: response.planned_completion || null,
    workoutReference: response.workout_reference || null,
    ...(response.scheduled_session && { scheduledSession: response.scheduled_session }),
    trainingSlot: response.session_slot || null,
    registerTraining: response.training_registered ?? null,
    ...(response.personal_session_id ? { personalSessionId: response.personal_session_id, trainingOrigin: response.training_origin, activityFocus: response.activity_focus, activitySport: response.activity_sport } : {}),
  }
}

function yesterdayDate(date = stockholmDate()) {
  const value = new Date(`${date}T12:00:00Z`)
  value.setUTCDate(value.getUTCDate() - 1)
  return value.toISOString().slice(0, 10)
}

export function checkinPointAwards(body, activityDate) {
  if (body.type === 'before') return [{ eventType: 'checkin_before', points: 1, sourceKey: activityDate }]
  if (body.type !== 'after') return []
  const activityKey = body.personalSessionId ? `personal:${body.activityType}` : body.competition === true
    ? 'competition'
    : (body.activityType || 'swim') === 'swim'
      ? body.trainingSlot
      : body.activityType
  if (!activityKey) return []
  return [{ eventType: 'training_feedback', points: 3, sourceKey: `${activityDate}:${activityKey}` }]
}

export default async function handler(request, response) {
  if (!await guardCoachSession(request, response)) return
  const code = String(request.headers['x-simkoll-code'] || '')
  const role = getRole(code)
  if (!role) return sendJson(response, 401, { error: 'Du behöver logga in igen.' })

  try {
    if (request.method === 'GET' && request.query?.painHistory != null) {
      if (role !== 'coach') return sendJson(response, 403, { error: 'Endast för tränare.' })
      const profileId = request.query.painHistory
      if (typeof profileId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(profileId)) {
        return sendJson(response, 400, { error: 'Välj en simmare.' })
      }
      const today = stockholmDate()
      const result = await analyticsRows('responses?select=activity_date,day_type,session_slot,pain,profiles!inner(id)' +
        `&profile_id=eq.${profileId}&activity_date=gte.${coachWeekAddDays(today, -89)}&activity_date=lte.${today}` +
        '&profiles.active=eq.true&profiles.approval_status=eq.approved&profiles.is_test_profile=eq.false' +
        '&day_type=in.(before,after)&competition=not.is.true&pain=not.is.null&order=activity_date.asc,created_at.asc,id.asc')
      if (!result.ok || result.truncated) return sendJson(response, 503, { error: 'Smärthistoriken kunde inte hämtas.' })
      const answers = (await result.json()).filter(row => validPain(row.pain)).map(row => ({
        date: row.activity_date, type: row.day_type, slot: row.session_slot, pain: row.pain,
      }))
      return sendJson(response, 200, { today, answers })
    }
    if ((request.method === 'GET' && request.query?.illness === 'true') || (request.method === 'POST' && request.body?.action === 'save-illness')) {
      response.setHeader('Cache-Control', 'private, no-store')
      try { return sendJson(response, 200, await dailyIllness(request, role)) }
      catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
    }
    if ((request.method === 'GET' && request.query?.sleep === 'true') || (request.method === 'POST' && request.body?.action === 'save-sleep')) {
      response.setHeader('Cache-Control', 'private, no-store')
      try { return sendJson(response, 200, await dailySleep(request, role)) }
      catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
    }
    if ((request.method === 'GET' && request.query?.checkinHistory === 'true') || (request.method === 'PATCH' && request.body?.action === 'edit-checkin-answers')) {
      const profile = role === 'swimmer' ? await getSessionProfile(request) : null
      if (!profile) return sendJson(response, 403, { error: 'Logga in på din simmarprofil för att öppna tidigare incheckningar.' })
      const today = stockholmDate()
      if (request.method === 'GET') {
        const { start, end } = request.query
        if (!validCheckinHistoryRange(start, end, today)) return sendJson(response, 400, { error: 'Välj ett giltigt datum före idag.' })
        const result = await analyticsRows(`responses?profile_id=eq.${profile.id}&activity_date=gte.${start}&activity_date=lte.${end}&select=*&order=activity_date.asc,created_at.asc,id.asc`)
        if (!result.ok || result.truncated) return sendJson(response, 503, { error: 'Incheckningarna kunde inte hämtas. Försök igen.' })
        return sendJson(response, 200, { responses: (await result.json()).map(row => fromDatabase(row, true)) })
      }
      const { id, date, changes } = request.body
      const edits = checkinAnswerPatch(changes)
      if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || !isPastCheckinDay(date, today) || !edits) {
        return sendJson(response, 400, { error: 'Välj en tidigare incheckning och kontrollera svaren.' })
      }
      const phaseFilter = Object.hasOwn(edits, 'pain') ? '&day_type=in.(before,after)&competition=not.is.true' : ''
      const result = await supabaseRequest(`responses?id=eq.${id}&profile_id=eq.${profile.id}&activity_date=eq.${date}${phaseFilter}`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(edits),
      })
      if (!result.ok) return sendJson(response, 503, { error: 'Svarens ändringar kunde inte sparas. Försök igen.' })
      const [row] = await result.json()
      return row ? sendJson(response, 200, { response: fromDatabase(row, true) }) : sendJson(response, 404, { error: 'Incheckningen finns inte på din profil för det datumet.' })
    }
    if (request.method === 'GET') {
      const week = request.query?.coachWeek
      if (week != null && role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan läsa gruppens veckounderlag.' })
      if (week != null && !validCoachWeek(week)) return sendJson(response, 400, { error: 'Välj en giltig vecka med start på en måndag.' })
      const wantsOwn = request.query?.mine === 'true'
      const sessionProfile = wantsOwn ? await getSessionProfile(request) : null
      if (wantsOwn && !sessionProfile) return sendJson(response, 401, { error: 'Logga in på din profil igen.' })
      const isDetailed = role === 'coach' || Boolean(sessionProfile)
      const select = isDetailed ? '*' : 'id,created_at,activity_date,late_entry,feeling'
      const recent = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
      const requestedDate = role === 'coach' ? String(request.query?.date || '') : ''
      if (requestedDate && !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) return sendJson(response, 400, { error: 'Ogiltigt datum.' })
      const dateFilter = requestedDate ? `&activity_date=eq.${encodeURIComponent(requestedDate)}` : ''
      // Selected week plus two preceding weeks for rolling 14-day follow-up. Do not
      // reuse the initial/latest responses list for historical weekly reports.
      const weekFilter = week != null ? `&activity_date=gte.${coachWeekAddDays(week, -14)}&activity_date=lte.${[coachWeekAddDays(week, 6), stockholmDate()].sort()[0]}` : ''
      const filter = sessionProfile ? `&profile_id=eq.${sessionProfile.id}` : role === 'coach' ? weekFilter || dateFilter : `&created_at=gte.${encodeURIComponent(recent)}`
      if (week != null) response.setHeader('Cache-Control', 'private, no-store')
      const result = week != null
        ? await analyticsRows(`responses?select=${select}${filter}&order=activity_date.asc,created_at.asc,id.asc`)
        : await supabaseRequest(`responses?select=${select}${filter}&order=created_at.desc&limit=2000`)
      if (!result.ok) throw new Error(`Supabase GET failed: ${result.status} ${await result.text()}`)
      if (result.truncated) return sendJson(response, 422, { error: 'Veckounderlaget är för stort för en fullständig sammanställning.' })
      let rows = await result.json()
      if (role === 'coach') {
        const testProfiles = await supabaseRequest('profiles?is_test_profile=eq.true&select=id')
        if (!testProfiles.ok) throw new Error('Test profile lookup failed')
        const testIds = new Set((await testProfiles.json()).map((item) => item.id))
        rows = rows.filter((item) => !testIds.has(item.profile_id))
      }
      return sendJson(response, 200, { responses: rows.map((item) => fromDatabase(item, isDetailed)) })
    }

    if (request.method === 'POST') {
      if (request.body?.personalSessionId && role !== 'swimmer') return sendJson(response, 403, { error: 'Egna pass rapporteras från din egen simmarvy.' })
      if (request.body?.pain != null && role !== 'swimmer') return sendJson(response, 403, { error: 'Svara från din egen simmarprofil.' })
      if (!validate(request.body || {})) return sendJson(response, 400, { error: 'Svaret innehåller ogiltiga värden.' })
      if (!request.body.personalSessionId && request.body.competition !== true && ['before', 'after'].includes(request.body.type) && (!request.body.activityType || request.body.activityType === 'swim') && !['morning_swim', 'afternoon_swim'].includes(request.body.trainingSlot)) return sendJson(response, 400, { error: 'Välj morgonpass eller eftermiddag / kväll innan du skickar. Ladda om sidan om passvalet saknas.' })
      const sessionProfile = await getSessionProfile(request)
      const today = stockholmDate()
      const activityDate = String(request.body?.activityDate || today)
      const yesterday = yesterdayDate(today)
      const historical = request.body?.historical === true
      if (historical && (role !== 'swimmer' || !sessionProfile || request.body.identified !== true)) return sendJson(response, 403, { error: 'Efterregistrering via kalendern sparas på din egen simmarprofil.' })
      if (historical ? !isPastCheckinDay(activityDate, today) || request.body.type === 'before'
        : ![today, yesterday].includes(activityDate)) return sendJson(response, 400, { error: 'Välj ett giltigt datum för incheckningen.' })
      const lateEntry = activityDate !== today
      if (lateEntry && !sessionProfile) return sendJson(response, 401, { error: 'Logga in på din simmarprofil för att efterregistrera gårdagen.' })
      const profile = request.body?.identified ? sessionProfile : null
      if (request.body?.identified && !sessionProfile) return sendJson(response, 401, { error: 'Logga in på profilen igen eller svara anonymt.' })
      if (historical) {
        const existing = await analyticsRows(`responses?profile_id=eq.${profile.id}&activity_date=eq.${activityDate}&select=id,day_type,competition,activity_type,session_slot,personal_session_id&order=id.asc`)
        if (!existing.ok || existing.truncated) return sendJson(response, 503, { error: 'Tidigare svar för dagen kunde inte kontrolleras. Försök igen.' })
        if (alreadyReportedCheckin(await existing.json(), request.body)) return sendJson(response, 409, { error: 'Det här är redan rapporterat. Gå tillbaka till kalendern och välj Ändra svar.' })
      }
      let scheduledSession
      if (request.body.workoutReference) {
        if (!sessionProfile) return sendJson(response, 401, { error: 'Logga in på din profil igen för att välja ett schemalagt pass.' })
        const { workoutReference, activityType, trainingSlot } = request.body
        const calendarOnly = workoutReference.startsWith('calendar:')
        const { options, incomplete } = calendarOnly
          ? await loadCheckinChoices(activityDate, sessionProfile.training_group)
          : { options: await loadWorkoutChoices(activityDate, sessionProfile.training_group) }
        const option = options.find(item => item.workoutReference === workoutReference)
        if (!option && incomplete) return sendJson(response, 503, { error: 'Kunde inte kontrollera SportAdmin just nu. Försök igen.' })
        if (!['before', 'after'].includes(request.body.type) || request.body.competition === true || activityType !== option?.activityType ||
          !validWorkoutOption(option, { date: activityDate, slot: trainingSlot, trainingGroup: sessionProfile.training_group })) {
          return sendJson(response, 400, { error: 'Passet stämmer inte med datumet, gruppen eller träningen. Välj passet igen.' })
        }
        // Only persist server-verified metadata, never a client-provided title
        // or the contents of the calendar. Published swims have their own link.
        if (activityType === 'strength' || calendarOnly) scheduledSession = {
          title: option.title, time: option.time, timeOfDay: option.timeOfDay, durationMinutes: option.durationMinutes,
        }
      }
      const hmacSecret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
      const entryScope = historical ? `:${historicalCheckinKey(request.body)}` : ''
      const lateEntryKey = lateEntry ? createHmac('sha256', hmacSecret).update(`${sessionProfile.id}:${activityDate}${entryScope}`).digest('hex') : null
      let personalResult
      if (request.body.personalSessionId) {
        try { personalResult = await reportPersonalTraining(sessionProfile.id, request.body, { ...toDatabase(request.body, profile.id, activityDate, null), late_entry: lateEntry }) }
        catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
      }
      const result = personalResult ? { ok: true, status: 201, json: async () => [personalResult.response] } : await supabaseRequest('responses', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ ...toDatabase(request.body, profile?.id, activityDate, lateEntryKey), ...(scheduledSession && { scheduled_session: scheduledSession }) }),
      })
      if (lateEntry && result.status === 409) return sendJson(response, 409, { error: historical
        ? 'Det här är redan rapporterat. Gå tillbaka till kalendern och välj Ändra svar.'
        : 'Det finns redan en efterregistrering för den valda dagen.' })
      if (!result.ok) {
        const detail = await result.json().catch(() => ({}))
        if (scheduledSession && ['PGRST204', '42703', '23514'].includes(detail.code)) return sendJson(response, 503, { error: 'Schemalagda pass behöver SQL 210. Inget svar har sparats.' })
        if (['PGRST204', '42703'].includes(detail.code)) return sendJson(response, 503, { error: `Incheckningen behöver en databasuppdatering. Be administratören köra migration ${request.body.pain != null ? '165_checkin_pain' : request.body.workoutReference ? '103_checkin_workout_choice' : '087'}. Inget svar har sparats.` })
        throw new Error(`Supabase POST failed: ${result.status}`)
      }
      const [created] = await result.json()
      let registration
      if (sessionProfile) {
        if (activityDate >= yesterday) {
          await touchProfileActivity(sessionProfile.id, activityDate)
          for (const award of checkinPointAwards(request.body, activityDate)) {
            await awardPoints(sessionProfile.id, award.eventType, award.points, award.sourceKey)
          }
          await awardArtifact(sessionProfile.id, 'first_step')
        }
        if (!lateEntry) {
          const unlockResult = await supabaseRequest('workout_unlocks?on_conflict=profile_id,workout_date', {
            method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' },
            body: JSON.stringify({ profile_id: sessionProfile.id, workout_date: today }),
          })
          if (!unlockResult.ok) console.error(`Workout unlock failed: ${unlockResult.status} ${await unlockResult.text()}`)
        }
        // Explicit activity choice drives the training log. An unchecked
        // registration toggle must not create a session. Legacy clients
        // without activity type retain their previous behavior.
        const trainingActivity = checkinTraining(request.body)
        if (personalResult) {
          // A personal report and its new session share a transaction timestamp.
          // An upsert can also reuse an older session without adding a pass.
          if (personalResult.created && trainingActivity) registration = { slot: trainingActivity.session_slot, added: true, reportedAt: created.created_at }
        } else if (trainingActivity) {
          const trainingResult = await supabaseRequest('personal_training_sessions', {
            method: 'POST', body: JSON.stringify({ profile_id: sessionProfile.id, ...trainingActivity, session_date: activityDate, source: 'checkin' }),
          })
          if (trainingResult.ok || trainingResult.status === 409) registration = { slot: trainingActivity.session_slot, added: trainingResult.ok }
          if (!trainingResult.ok && trainingResult.status !== 409) console.error(`Training registration failed: ${trainingResult.status} ${await trainingResult.text()}`)
        }
      }
      // Only a new after-report can trigger a receipt. Anonymous feedback
      // stays separate from the activity explicitly saved in the training log.
      const checkin = role === 'swimmer' && request.body.type === 'after' && personalResult?.created !== false && (profile || registration)
        ? { date: activityDate, ...registration, ...(profile && { responseId: created.id }) }
        : null
      // Return the same detailed response shape for the logged-in swimmer as
      // for coaches, so the status card can immediately show the selected
      // status without requiring a reload.
      return sendJson(response, 201, { response: fromDatabase(created, role === 'coach' || Boolean(sessionProfile)), ...(checkin && { checkin }) })
    }

    if (request.method === 'DELETE' && role === 'coach') {
      const result = await supabaseRequest('responses?id=not.is.null', { method: 'DELETE' })
      if (!result.ok) throw new Error(`Supabase DELETE failed: ${result.status} ${await result.text()}`)
      return sendJson(response, 200, { ok: true })
    }

    return sendJson(response, 405, { error: 'Method not allowed' })
  } catch (error) {
    console.error(error)
    return sendJson(response, 500, { error: 'Kunde inte kontakta databasen. Försök igen.' })
  }
}
import { guardCoachSession } from '../server/coach-session.js'
