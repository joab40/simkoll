import { coachAnalysis } from '../server/coach-analysis.js'
import { competitionEntryRoster } from '../shared/competition-entry-status.js'
import { getRole, sendJson, supabaseRequest, aiAvailability } from '../server/supabase.js'
import { validateWorkoutGeneration, generateWorkoutFromLibrary } from '../server/workout-generation.js'
import { handleWorkoutWarmups } from '../server/workout-warmups.js'
import { authorizeDrylandCoach } from '../server/dryland-program.js'
import { loadWorkoutChoices } from '../server/workout-choice.js'
import { validateCalendarLink, calendarLinkKeys, calendarActivityKey, sameCalendarOccasion, calendarFormValues } from '../shared/planning-calendar.js'
import { interpretCompetitionProgram } from '../server/competition-program.js'
import { interpretStrengthProgram } from '../server/strength-import.js'
import { decodeExerciseImage, ensureStrengthImageStorage, generateExerciseImage, storeExerciseImage } from '../server/strength-images.js'
import { normalizeProgram, validateProgram } from '../src/competition-program.js'
import { getSessionProfile, stockholmDate, touchProfileActivity } from '../server/profile-auth.js'
import { coachFromRequest } from '../server/coach-auth.js'
import { isAssistantBonusQuestion, handleAssistantBonus } from '../server/assistant-bonus.js'
import { sendCompetitionEntryReminder } from '../server/competition-entry-reminder.js'
import { queueMessagePush, queueCategoryPush } from '../server/web-push.js'
import { createHash, randomUUID } from 'node:crypto'
import { workoutOccasionChoices, loadWorkoutOccasions, prepareWorkoutOccasion, persistWorkoutOccasion } from '../server/workout-occasions.js'
import { importDriveWorkbook } from '../server/drive-workout-import.js'
import { loadPlanningFile, inspectPlanningFile, analyzePlanningFile, loadPlanningRows, planningCalendarChoices, preparePlanningImport } from '../server/planning-import.js'
import { validatePlanningSelection, validatePlanningDraft } from '../shared/planning-import.js'
import { loadPlanningGroups } from '../server/planning-groups.js'
import { handlePlanningWeekTypes } from '../server/planning-week-types.js'
import { validCoachWeek } from '../shared/coach-week.js'
import { loadHiddenCalendarActivities, setCalendarVisibility } from '../server/calendar-visibility.js'
import { loadDriveConfig, listDriveFolder, saveDriveSettings, verifyDriveFolder, driveApiKey } from '../server/drive-settings.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { analyticsRows } from '../server/analytics-rows.js'
import { loadWorkoutLibraryFeedback } from '../server/workout-library-feedback.js'
import { handleSwimmerAssistant } from '../server/swimmer-assistant.js'
import { SWIM_WORKBOOK_MAX_SHEETS } from '../shared/swim-workbook.js'
import { readCompetitionLogoAsset, competitionLogoUrl, publicCompetitionLogo, competitionLogoDocument, storeCompetitionLogo, decodeCompetitionLogo, removeCompetitionLogo } from '../server/competition-logo.js'
import { competitionLogoPreset } from '../shared/competition-logo-presets.js'
import { competitionPmUrl, storeCompetitionPm, decodeCompetitionPm, removeCompetitionPm } from '../server/competition-pm.js'
import { competitionUuid, competitionScope, canReadCompetition, saveCompetitionParticipants } from '../server/competition-participation.js'
import { isFlightBuilding } from '../shared/competition-building.js'
import { guardCoachSession } from '../server/coach-session.js'
import { importWorkoutOccasions, loadCoachPlanningWeek, loadSwimmerPlanningWeek, backfillPlanningFromWorkouts, pendingWorkoutFollowUp, updatePlanningHiddenDate, syncPlanningFromWorkout } from '../server/workout-planning.js'
import { publicCycle, forSwimmer, publicWorkout, publicPlan, publicCompetition, mapCompetitionEvent, publicCoachNote } from '../server/workout-data.js'
import { configuredSportAdminCalendars, readSportAdminCalendars, planningLinkError, normalizeSportAdminGroups } from '../server/sportadmin-calendar.js'
import { answerAssistant, invalidateAssistantCalendar } from '../server/workout-assistant.js'
import { transcribeAudio, polishWorkoutContent, interpretWorkoutAttachment, polishCoachNote, parseWorkoutCsv, improveWorkoutWithAi, WORKOUT_FOCUS_VALUES } from '../server/workout-import.js'

export { publicWorkout }
export { parseSportAdminIcs } from '../server/sportadmin-calendar.js'

export default async function handler(request, response) {
  if (!await guardCoachSession(request, response)) return
  const code = String(request.headers['x-simkoll-code'] || '')
  const role = getRole(code)
  const coachAccount = role === 'coach' ? coachFromRequest(request) : null
  const canManageCompetitionProgram = ['head_coach', 'superadmin'].includes(coachAccount?.role)

  try {
    if (request.query?.warmupTemplates === 'true') return await handleWorkoutWarmups(request, response, coachAccount)
    if ((request.method === 'GET' && request.query?.weekTypes === 'true' && request.body?.action !== 'logout')
      || (request.method === 'POST' && request.body?.action === 'set-planning-week-type')) {
      try { return await handlePlanningWeekTypes(request, response, role) }
      catch (error) { return sendJson(response, error.status || 503, { error: error.status ? error.message : 'Veckotypen kunde inte behandlas. Försök igen.' }) }
    }
    if (request.method === 'GET') {
      const profile = role === 'coach' ? null : await getSessionProfile(request)
      if (role !== 'coach' && !profile) return sendJson(response, 403, { error: 'Dagens pass visas bara för inloggade profiler.' })
      if (request.query?.driveSettings === 'true') {
        if (role !== 'coach' || coachAccount?.role !== 'superadmin') return sendJson(response, 403, { error: 'Endast superadmin kan läsa Drive-inställningar.' })
        response.setHeader('Cache-Control', 'private, no-store')
        try { return sendJson(response, 200, await loadDriveConfig()) }
        catch (error) { return sendJson(response, error.status || 503, { error: error.message }) }
      }
      if (role === 'coach' && request.query?.drive === 'true') {
        try {
          const purpose = request.query.purpose || 'workout'
          if (!['workout', 'planning'].includes(purpose)) return sendJson(response, 400, { error: 'Välj passmapp eller planeringsmapp.' })
          const config = await loadDriveConfig()
          response.setHeader('Cache-Control', 'private, no-store')
          return sendJson(response, 200, await listDriveFolder(request.query.folderId || config.folders[purpose].id))
        } catch (error) {
          return sendJson(response, 502, { error: error.message || 'Google Drive-mappen kunde inte läsas.' })
        }
      }
      if (request.query?.occasionChoices === 'true') {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan välja befintliga träningstillfällen.' })
        const date = String(request.query.date || '')
        const exclude = String(request.query.exclude || '')
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (exclude && !competitionUuid.test(exclude))) return sendJson(response, 400, { error: 'Välj ett giltigt datum och pass.' })
        response.setHeader('Cache-Control', 'private, no-store')
        const includePlanning = request.query.includePlanning === 'true'
        return sendJson(response, 200, { occasions: workoutOccasionChoices(await (includePlanning ? importWorkoutOccasions(date) : loadWorkoutOccasions(date)), exclude, includePlanning) })
      }
      if (request.query?.checkinChoices === 'true') {
        const date = String(request.query.date || stockholmDate())
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendJson(response, 400, { error: 'Ogiltigt datum.' })
        response.setHeader('Cache-Control', 'private, no-store')
        // Metadata only: this does not unlock the workout instructions.
        const choiceProfile = profile || await getSessionProfile(request)
        if (!choiceProfile) return sendJson(response, 403, { error: 'Logga in på din simmarprofil för att välja pass.' })
        return sendJson(response, 200, { options: await loadWorkoutChoices(date, choiceProfile.training_group) })
      }
      if (request.query?.coachPlanningWeek !== undefined) {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Den här veckoplaneringen visas för tränare.' })
        const start = request.query.coachPlanningWeek
        if (!validCoachWeek(start) || start < '1900-01-01') return sendJson(response, 400, { error: 'Välj en giltig vecka.' })
        return sendJson(response, 200, await loadCoachPlanningWeek(start, planningAddDays(start, 6)))
      }
      if (request.query?.planningCycles === 'true') {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Terminsplaneringen visas för tränare.' })
        const result = await supabaseRequest('training_cycles?select=*&order=start_date.asc&limit=300')
        if (result.ok) return sendJson(response, 200, { cycles: (await result.json()).map(publicCycle) })
        const detail = await result.json().catch(() => null)
        const error = ['42P01', 'PGRST205'].includes(detail?.code)
          ? 'Termins- och blockplanering kräver databasuppdatering 071.'
          : 'Terminer och träningsblock kunde inte hämtas. Försök igen.'
        return sendJson(response, 503, { error })
      }
      if (request.query?.planningWeek !== undefined) {
        if (role !== 'swimmer' || !profile) return sendJson(response, 403, { error: 'Veckoplaneringen visas för inloggade simmare.' })
        const start = request.query.planningWeek
        if (!validCoachWeek(start) || start < '1900-01-01') return sendJson(response, 400, { error: 'Välj en giltig vecka.' })
        return sendJson(response, 200, await loadSwimmerPlanningWeek(profile, start, planningAddDays(start, 6), stockholmDate()))
      }
      if (request.query?.planningCalendar !== undefined) {
        if (role !== 'coach' && role !== 'swimmer') return sendJson(response, 403, { error: 'Kalendern visas för inloggade tränare och simmare.' })
        const start = request.query.planningCalendar
        if (!validCoachWeek(start) || start < '1900-01-01') return sendJson(response, 400, { error: 'Välj en giltig vecka.' })
        const end = planningAddDays(start, 6)
        const [calendars, hiddenActivities] = await Promise.all([
          configuredSportAdminCalendars({ strict: true }),
          role === 'coach' ? loadHiddenCalendarActivities(supabaseRequest, { from: start, to: end }) : null,
        ])
        let incomplete = false
        const activities = await readSportAdminCalendars(calendars, {
          from: start, to: end, hiddenActivities, onFailure: () => { incomplete = true },
        })
        return sendJson(response, 200, {
          incomplete,
          sportAdminActivities: role === 'coach' ? activities : activities.filter(item => forSwimmer(item.targetGroups, profile)),
          ...(role === 'coach' ? { hiddenCalendarActivities: hiddenActivities.map(row => ({ ...row.snapshot, hiddenAt: row.hidden_at })) } : {}),
        })
      }
      if (request.query?.planning === 'true') {
        const hiddenCalendar = await loadHiddenCalendarActivities()
        const planSelect = role === 'coach' ? '*' : `*,competition_calendar(${competitionScope})`
        const planQuery = `training_plans?select=${planSelect}&order=plan_date.asc,id.asc`
        const result = await analyticsRows(planQuery)
        if (!result.ok || result.truncated) throw planningLinkError('Planeringen kunde inte läsas fullständigt. Försök igen.')
        const settingsResult = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
        const settings = settingsResult.ok ? ((await settingsResult.json())[0]?.setting_value || {}) : {}
        const plans = await backfillPlanningFromWorkouts(await result.json(), settings.planningHiddenDates || [], planQuery)
        const visiblePlans = plans.filter(item => !item.hidden_from_weekly_planning && !item.calendar_link?.detachedWorkoutId && (role === 'coach'
          || (item.source_competition_id ? canReadCompetition(item.competition_calendar, role, profile)
            : forSwimmer(item.target_groups, profile))))
        const [workoutsResult, sportAdminActivities, cyclesResult] = await Promise.all([
          analyticsRows('daily_workouts?select=*&order=workout_date.asc,created_at.asc,id.asc'),
          configuredSportAdminCalendars().then(calendars => readSportAdminCalendars(calendars, { hiddenActivities: hiddenCalendar })),
          supabaseRequest('training_cycles?select=*&order=start_date.asc&limit=300'),
        ])
        if (!workoutsResult.ok || workoutsResult.truncated) throw planningLinkError('Publicerade pass kunde inte läsas fullständigt. Försök igen.')
        const workouts = (await workoutsResult.json()).map((item) => publicWorkout(item, { includeDetails: role === 'coach' }))
        const visibleWorkouts = role === 'coach' ? workouts : workouts.filter((item) => forSwimmer(item.targetGroups, profile))
        const visibleSportAdminActivities = role === 'coach' ? sportAdminActivities : sportAdminActivities.filter((item) => forSwimmer(item.targetGroups, profile))
        const cycles = cyclesResult.ok ? await cyclesResult.json() : []
        return sendJson(response, 200, {
          plans: visiblePlans.map(publicPlan),
          workouts: visibleWorkouts,
          sportAdminActivities: visibleSportAdminActivities,
          ...(role === 'coach' ? {
            hiddenCalendarActivities: hiddenCalendar.map(row => ({ ...row.snapshot, hiddenAt: row.hidden_at })),
            hiddenCompetitionPlans: plans.filter(item => item.hidden_from_weekly_planning).map(publicPlan),
          } : {}),
          cycles: role === 'coach' ? cycles.map(publicCycle) : [],
          cyclesAvailable: cyclesResult.ok,
        })
      }
      if (request.query?.calendar === 'true') {
        const result = await supabaseRequest('competition_calendar?select=*&order=start_date.asc&limit=100')
        if (!result.ok) throw new Error(`Competition calendar GET failed: ${result.status} ${await result.text()}`)
        const competitions = await result.json()
        // Kommande tävlingar används både för nedräkning och grenanmälan.
        // Själva anmälan filtreras separat på entriesOpen i simmarvyn, så en
        // stängd anmälan ska inte göra att nästa tävling försvinner helt.
        const visible = competitions.filter(item => canReadCompetition(item, role, profile))
        return sendJson(response, 200, { competitions: visible.map(item => publicCompetition(item, role === 'coach')) })
      }
      if (request.query?.competitionLogoLibrary === 'true' || request.query?.competitionLogoAsset !== undefined) {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Loggbiblioteket är till för tränare.' })
        response.setHeader('Cache-Control', 'private, no-store')
        if (request.query.competitionLogoLibrary === 'true') {
          const result = await analyticsRows('competition_logo_library?select=id,name&order=created_at.desc,id.desc')
          if (!result.ok || result.truncated) return sendJson(response, 503, { error: 'Loggbiblioteket kunde inte hämtas. Kontrollera att databasuppdatering 149 är körd.' })
          return sendJson(response, 200, { logos: await result.json() })
        }
        const id = request.query.competitionLogoAsset
        if (typeof id !== 'string' || !competitionUuid.test(id)) return sendJson(response, 400, { error: 'Välj en logga i biblioteket.' })
        try {
          const asset = await readCompetitionLogoAsset(id)
          if (!asset) return sendJson(response, 404, { error: 'Loggan finns inte längre i biblioteket.' })
          return sendJson(response, 200, { url: await competitionLogoUrl(asset) })
        } catch { return sendJson(response, 502, { error: 'Loggan kunde inte öppnas. Försök igen.' }) }
      }
      if (request.query?.competitionLogo === 'true') {
        const id = String(request.query.id || '')
        if (!competitionUuid.test(id)) return sendJson(response, 400, { error: 'Välj en giltig tävling.' })
        const result = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(id)}&select=id,logo_document,${competitionScope}&limit=1`)
        if (!result.ok) throw new Error('Loggan kunde inte hämtas.')
        const [competition] = await result.json()
        if (!canReadCompetition(competition, role, profile) || !publicCompetitionLogo(competition)) {
          return sendJson(response, 404, { error: 'Ingen logga finns tillgänglig för tävlingen.' })
        }
        try { return sendJson(response, 200, { url: await competitionLogoUrl(competition.logo_document) }) }
        catch { return sendJson(response, 502, { error: 'Loggan kunde inte öppnas. Försök igen.' }) }
      }
      if (request.query?.competitionPm === 'true') {
        const id = String(request.query.id || '')
        if (!competitionUuid.test(id)) return sendJson(response, 400, { error: 'Välj en giltig tävling.' })
        const result = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(id)}&select=*&limit=1`)
        if (!result.ok) throw new Error('PM-uppgifterna kunde inte hämtas.')
        const competition = (await result.json())[0]
        if (!canReadCompetition(competition, role, profile)) return sendJson(response, 404, { error: 'Tävlingen finns inte för din grupp.' })
        try { return sendJson(response, 200, { document: await competitionPmUrl(competition) }) }
        catch (error) { return sendJson(response, 422, { error: error.message }) }
      }
      if (request.query?.program === 'true') {
        const competitionId = String(request.query.id || '')
        if (!competitionId) return sendJson(response, 400, { error: 'Tävling saknas.' })
        const calendarResult = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(competitionId)}&select=*&limit=1`)
        if (!calendarResult.ok) throw new Error('Tävlingen kunde inte hämtas.')
        const calendar = (await calendarResult.json())[0]
        if (!canReadCompetition(calendar, role, profile)) return sendJson(response, 404, { error: 'Tävlingen finns inte för din grupp.' })
        const eventsResult = await supabaseRequest(`competition_events?competition_id=eq.${encodeURIComponent(competitionId)}&select=*&order=event_order.asc`)
        if (!eventsResult.ok) throw new Error(`Competition events GET failed: ${eventsResult.status}`)
        const entryQuery = role === 'coach' ? `competition_entries?competition_id=eq.${encodeURIComponent(competitionId)}&select=*&order=created_at.asc` : profile ? `competition_entries?competition_id=eq.${encodeURIComponent(competitionId)}&profile_id=eq.${profile.id}&select=*&order=created_at.asc` : null
        const withRoster = role === 'coach' && request.query.submissionRoster === 'true'
        const entriesResult = entryQuery ? await (withRoster ? analyticsRows(entryQuery.replace('order=created_at.asc', 'order=created_at.asc,id.asc')) : supabaseRequest(entryQuery)) : null
        if (entriesResult && !entriesResult.ok) throw new Error(`Competition entries GET failed: ${entriesResult.status}`)
        if (entriesResult?.truncated) return sendJson(response, 503, { error: 'Alla grenval kunde inte hämtas. Försök igen innan du följer upp saknade anmälningar.' })
        const entries = entriesResult ? await entriesResult.json() : []
        let publicEntries = entries
        if (role === 'coach' && entries.length) {
          const ids = [...new Set(entries.map((entry) => entry.profile_id).filter(Boolean))]
          const profilesResult = await supabaseRequest(`profiles?id=in.(${ids.map(encodeURIComponent).join(',')})&select=id,display_name,emoji`)
          const profiles = profilesResult.ok ? await profilesResult.json() : []
          const profileMap = new Map(profiles.map((item) => [item.id, item]))
          publicEntries = entries.map((entry) => ({ ...entry, profileName: profileMap.get(entry.profile_id)?.display_name || 'Simmare', profileEmoji: profileMap.get(entry.profile_id)?.emoji || '🏊' }))
        }
        let roster = null
        if (withRoster) {
          // Minimal coach-only directory, never sent to swimmers. A failed or
          // incomplete read must not turn into a list of supposedly missing entries.
          try {
            const result = await analyticsRows('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&select=id,display_name,emoji,training_group,active,approval_status,is_test_profile&order=id.asc')
            if (result.ok && !result.truncated) roster = competitionEntryRoster(await result.json(), calendar.target_groups, calendar.participant_overrides)
          } catch { /* Keep saved entries readable, but mark the roster unavailable. */ }
        }
        const rawEvents = await eventsResult.json()
        return sendJson(response, 200, { events: rawEvents.map(mapCompetitionEvent), entries: publicEntries, sessions: calendar?.program_metadata?.sessions || [], ...(role === 'coach' ? { programSnapshot: rawEvents } : {}), ...(withRoster ? { roster, rosterAvailable: roster !== null } : {}) })
      }
      if (role === 'coach' && request.query?.notes === 'true') {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(request.query?.date || '') ? request.query.date : stockholmDate()
        const result = await supabaseRequest(`coach_activity_notes?note_date=eq.${date}&select=*&order=updated_at.desc&limit=100`)
        if (!result.ok) throw new Error(`Coach notes GET failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 200, { notes: (await result.json()).map(publicCoachNote) })
      }
      if (role === 'coach' && (request.query?.history === 'true' || request.query?.library === 'true')) {
        const includeDetails = request.query.history === 'true'
        const limit = includeDetails ? 200 : 1000
        const select = includeDetails ? '*' : 'id,workout_date,title,focus,distance_meters,duration_minutes,time_of_day,target_groups,updated_at'
        const focusFilter = includeDetails ? '' : '&or=(focus.is.null,focus.neq.tavling)'
        const result = await supabaseRequest(`daily_workouts?select=${select}${focusFilter}&order=workout_date.desc,created_at.desc,id.asc&limit=${limit}`)
        if (!result.ok) throw new Error(`Workout library GET failed: ${result.status} ${await result.text()}`)
        const workouts = (await result.json()).map(item => publicWorkout(item, { includeDetails }))
        if (request.query?.feedback !== 'true') return sendJson(response, 200, { workouts })
        response.setHeader('Cache-Control', 'private, no-store')
        const oldestPartialDate = workouts.length === limit ? workouts.at(-1)?.date : undefined
        const feedback = await loadWorkoutLibraryFeedback(workouts, { oldestPartialDate }).catch(() => null)
        return sendJson(response, 200, { workouts, feedback })
      }
      if (request.query?.planningWorkout !== undefined) {
        if (role !== 'swimmer' || !profile) return sendJson(response, 403, { error: 'Logga in på din simmarprofil för att öppna passet.' })
        const id = request.query.planningWorkout
        if (typeof id !== 'string' || !competitionUuid.test(id)) return sendJson(response, 400, { error: 'Ogiltigt pass-ID.' })
        const result = await supabaseRequest(`daily_workouts?id=eq.${id}&select=*&limit=1`)
        if (!result.ok) throw new Error('Planning workout lookup failed')
        const [workout] = await result.json()
        if (!workout || !forSwimmer(workout.target_groups, profile)) {
          return sendJson(response, 404, { error: 'Passet finns inte för din grupp.' })
        }
        const today = stockholmDate()
        if (workout.workout_date > today) return sendJson(response, 403, { error: 'Passet öppnas tidigast på träningsdagen.' })
        if (workout.workout_date === today && await pendingWorkoutFollowUp(profile, today)) {
          return sendJson(response, 403, { error: 'Du checkade in före träningen igår. Berätta hur det gick under Dagens pass.' })
        }
        const unlock = await supabaseRequest(`workout_unlocks?profile_id=eq.${profile.id}&workout_date=eq.${workout.workout_date}&select=profile_id&limit=1`)
        if (!unlock.ok) throw new Error('Planning workout unlock lookup failed')
        if (!(await unlock.json()).length) return sendJson(response, 403, { error: workout.workout_date === today
          ? 'Checka in för att öppna dagens pass.'
          : 'Passet är tillgängligt för simmare som låste upp det på träningsdagen.' })
        return sendJson(response, 200, { workout: publicWorkout(workout) })
      }
      if (role === 'coach' && request.query?.libraryItem) {
        const id = String(request.query.libraryItem)
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return sendJson(response, 400, { error: 'Ogiltigt pass-ID.' })
        const result = await supabaseRequest(`daily_workouts?id=eq.${id}&select=*&limit=1`)
        if (!result.ok) throw new Error(`Workout library item GET failed: ${result.status} ${await result.text()}`)
        const workout = (await result.json())[0]
        return workout ? sendJson(response, 200, { workout: publicWorkout(workout) }) : sendJson(response, 404, { error: 'Passet finns inte längre i biblioteket.' })
      }
      const requestedDate = /^\d{4}-\d{2}-\d{2}$/.test(request.query?.date || '') ? request.query.date : stockholmDate()
      const result = await supabaseRequest(`daily_workouts?workout_date=eq.${requestedDate}&select=*&order=created_at.asc&limit=100`)
      if (!result.ok) throw new Error(`Workout GET failed: ${result.status} ${await result.text()}`)
      let workouts = (await result.json()).map((item) => publicWorkout(item))
      if (profile) {
        workouts = workouts.filter((item) => forSwimmer(item.targetGroups, profile))
        await touchProfileActivity(profile.id)
        if (workouts.length && requestedDate !== stockholmDate()) return sendJson(response, 200, { workout: null, workouts: [], locked: true })
        const followUpDate = workouts.length ? await pendingWorkoutFollowUp(profile, requestedDate) : null
        if (followUpDate) {
          const previews = workouts.map(({ content, note, ...metadata }) => metadata)
          return sendJson(response, 200, { workout: previews[0], workouts: previews, locked: true, followUpDate })
        }
        const unlockResult = await supabaseRequest(`workout_unlocks?profile_id=eq.${profile.id}&workout_date=eq.${requestedDate}&select=profile_id&limit=1`)
        if (!unlockResult.ok) throw new Error(`Unlock GET failed: ${unlockResult.status} ${await unlockResult.text()}`)
        const unlocked = (await unlockResult.json()).length > 0
        if (workouts.length && !unlocked) return sendJson(response, 200, { workout: null, workouts: [], locked: true })
      }
      return sendJson(response, 200, { workout: workouts[0] || null, workouts, locked: false })
    }

    if (request.method === 'POST') {
      if (['swimmer-assistant-preview', 'swimmer-assistant-chat'].includes(request.body?.action)) return handleSwimmerAssistant(request, response)
      if (request.body?.action === 'set-calendar-visibility') {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan dölja kalenderaktiviteter.' })
        try {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(request.body.date || '')) return sendJson(response, 400, { error: 'Välj datum för kalenderaktiviteten.' })
          const activities = request.body.hidden === true ? await readSportAdminCalendars(await configuredSportAdminCalendars({ strict: true }), { strict: true, includeHidden: true, from: request.body.date || '', to: request.body.date || '' }) : []
          const result = await setCalendarVisibility(request.body, activities, coachAccount?.id)
          invalidateAssistantCalendar()
          return sendJson(response, 200, result)
        } catch (error) { return sendJson(response, error.status || 503, { error: error.message, ...(error.needsConfirmation ? { needsConfirmation: true, impact: error.impact } : {}) }) }
      }
      if (request.body?.action === 'set-competition-plan-visibility') {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan dölja tävlingskort i veckoplaneringen.' })
        const { id, hidden } = request.body
        if (typeof id !== 'string' || !competitionUuid.test(id) || typeof hidden !== 'boolean') {
          return sendJson(response, 400, { error: 'Välj ett giltigt tävlingskort och om det ska döljas eller visas.' })
        }
        const result = await supabaseRequest(`training_plans?id=eq.${id}&activity_type=eq.competition&source_workout_id=is.null`, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ hidden_from_weekly_planning: hidden }),
        })
        if (!result.ok) {
          const detail = await result.json().catch(() => null)
          return sendJson(response, 503, { error: ['42703', 'PGRST204'].includes(detail?.code)
            ? 'Funktionen kräver databasuppdatering 152.'
            : 'Tävlingskortets synlighet kunde inte sparas. Försök igen.' })
        }
        const [saved] = await result.json()
        if (!saved) return sendJson(response, 404, { error: 'Tävlingskortet finns inte längre. Hämta veckoplaneringen igen.' })
        return sendJson(response, 200, { plan: publicPlan(saved) })
      }
      if (['test-drive-folder', 'save-drive-settings'].includes(request.body?.action)) {
        if (role !== 'coach' || coachAccount?.role !== 'superadmin') return sendJson(response, 403, { error: 'Endast superadmin kan ändra Drive-inställningar.' })
        response.setHeader('Cache-Control', 'private, no-store')
        try {
          if (request.body.action === 'save-drive-settings') return sendJson(response, 200, await saveDriveSettings(request.body.settings))
          const purpose = request.body.purpose
          if (!['workout', 'planning'].includes(purpose)) return sendJson(response, 400, { error: 'Välj passmapp eller planeringsmapp.' })
          const config = request.body.folder ? null : await loadDriveConfig()
          return sendJson(response, 200, { verified: await verifyDriveFolder(request.body.folder || config.folders[purpose].id) })
        } catch (error) { return sendJson(response, [400, 503].includes(error.status) ? error.status : 503, { error: error.status ? error.message : 'Drive-inställningen kunde inte sparas eller kontrolleras. Försök igen.' }) }
      }
      if (['planning-import-inspect', 'planning-import-analyze', 'planning-import-preview', 'planning-import-apply'].includes(request.body?.action)) {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan importera veckoplanering.' })
        response.setHeader('Cache-Control', 'private, no-store')
        const body = request.body
        try {
          const groupLabels = body.action === 'planning-import-inspect' ? null : await loadPlanningGroups()
          if (body.action === 'planning-import-inspect' || body.action === 'planning-import-analyze') {
            if (body.action === 'planning-import-analyze') validatePlanningSelection(body, groupLabels)
            if (body.action === 'planning-import-analyze' && body.useAi === true) {
              const availability = await aiAvailability()
              if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? 'AI-budgeten är nådd. Prova tabelläsning utan AI.' : 'AI-stöd är avstängt. Du kan använda tabelläsning utan AI.' })
            }
            const file = await loadPlanningFile(body, driveApiKey())
            if (body.action === 'planning-import-inspect') return sendJson(response, 200, inspectPlanningFile(file))
            const draft = await analyzePlanningFile(request, file, body, { groupLabels })
            if (!draft.weeks.length) return sendJson(response, 200, { ...draft, calendarChoices: [], existing: [] })
            const starts = draft.weeks.map(week => week.monday).sort()
            const calendar = await readSportAdminCalendars(await configuredSportAdminCalendars({ strict: true }), { strict: true, from: starts[0], to: planningAddDays(starts.at(-1), 6) })
            const rows = await loadPlanningRows(draft.weeks)
            return sendJson(response, 200, { ...draft, calendarChoices: planningCalendarChoices(calendar), existing: rows.map(publicPlan) })
          }
          const weeks = validatePlanningDraft(body.weeks, groupLabels)
          const digest = createHash('sha256').update(JSON.stringify(weeks)).digest('hex')
          if (body.action === 'planning-import-apply') {
            if (weeks.some(week => week.mode === 'replace') && body.confirmReplace !== true) return sendJson(response, 400, { error: 'Bekräfta att befintlig grundplan får ersättas för valda veckor och grupper.' })
            if (!competitionUuid.test(String(body.importId || ''))) return sendJson(response, 400, { error: 'Ogiltigt import-ID.' })
            const batch = await supabaseRequest(`planning_import_batches?id=eq.${body.importId}&select=request_digest,summary&limit=1`)
            if (!batch.ok) return sendJson(response, 503, { error: 'Databasstödet för import saknas eller är otillgängligt. Kör SQL-migration 113 först. Inget har sparats.' })
            const previous = (await batch.json())[0]
            if (previous) return sendJson(response, previous.request_digest === digest ? 200 : 409, previous.request_digest === digest ? { saved: true, summary: previous.summary } : { error: 'Import-ID har redan använts för en annan planering.' })
          }
          const starts = weeks.map(week => week.monday).sort()
          const calendar = await readSportAdminCalendars(await configuredSportAdminCalendars({ strict: true }), { strict: true, from: starts[0], to: planningAddDays(starts.at(-1), 6) })
          const prepared = preparePlanningImport(weeks, await loadPlanningRows(weeks), calendar, body.importId, groupLabels)
          const previewToken = createHash('sha256').update(JSON.stringify([prepared.scopes, prepared.rows])).digest('hex')
          if (body.action === 'planning-import-preview') return sendJson(response, 200, { summary: prepared.summary, previewToken })
          if (body.previewToken !== previewToken) return sendJson(response, 409, { error: 'Planeringen eller kalendern har ändrats. Granska importen igen innan du sparar.' })
          const saved = await supabaseRequest('rpc/apply_weekly_planning_import', { method: 'POST', body: JSON.stringify({ p_id: body.importId, p_digest: digest, p_weeks: prepared.scopes, p_rows: prepared.rows, p_summary: prepared.summary }) })
          if (!saved.ok) {
            const detail = await saved.json().catch(() => ({}))
            return sendJson(response, detail.code === '40001' ? 409 : 503, { error: detail.code === '40001' ? 'Planeringen ändrades under tiden. Granska importen igen.' : 'Importen kunde inte sparas. Kontrollera att SQL-migration 113 och 114 är körda. Inga delar av importen har sparats.' })
          }
          return sendJson(response, 200, { saved: true, summary: await saved.json() })
        } catch (error) {
          return sendJson(response, [400, 409, 503].includes(error.status) ? error.status : 400, { error: error.status ? error.message : 'Filen kunde inte läsas. Kontrollera format, storlek och valda flikar. Inget har sparats.' })
        }
      }
      if (request.body?.action === 'coach-analysis') return await coachAnalysis(request, response, role)
      if (request.body?.action === 'assistant-chat') {
        if (role === 'swimmer' && isAssistantBonusQuestion(request.body.question)) return await handleAssistantBonus(request, response)
        const [availability, profile] = await Promise.all([
          aiAvailability({ includeWebappSettings: role === 'swimmer' }),
          role === 'swimmer' ? getSessionProfile(request) : null,
        ])
        if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        return sendJson(response, 200, await answerAssistant(request, role, profile, availability.webappSettings))
      }
      if (request.body?.action === 'competition-entry-reminder') {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan skicka påminnelser om grenval.' })
        const { message, created, status, error } = await sendCompetitionEntryReminder(request.body)
        if (!message) return sendJson(response, status, { error })
        if (created) queueMessagePush({ kind: 'trainer-private', id: message.id, profileId: message.thread.id })
        return sendJson(response, created ? 201 : 200, { sent: true })
      }
      if (['coach-update-competition-entry', 'save-competition-entry', 'submit-competition-entries'].includes(request.body?.action)) {
        const coachEdit = request.body.action === 'coach-update-competition-entry'
        if (coachEdit && role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan ändra tävlingsval.' })
        const swimmer = coachEdit || role === 'coach' ? null : await getSessionProfile(request)
        if (!coachEdit && !swimmer) return sendJson(response, 403, { error: 'Logga in med en simmarprofil först.' })
        const competitionId = String(request.body.competitionId || ''), profileId = coachEdit ? String(request.body.profileId || '') : swimmer.id
        const submitted = request.body.eventIds
        if (!competitionUuid.test(competitionId) || !competitionUuid.test(profileId) || !Array.isArray(submitted) || submitted.length > 30 || submitted.some((id) => typeof id !== 'string' || !competitionUuid.test(id))) return sendJson(response, 400, { error: 'Välj en tävling, simmare och högst 30 giltiga grenar.' })
        const lookup = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(competitionId)}&select=*&limit=1`)
        if (!lookup.ok) throw new Error('Tävlingen kunde inte hämtas.')
        const competition = (await lookup.json())[0]
        if (!canReadCompetition(competition, role, swimmer)) return sendJson(response, 404, { error: 'Tävlingen finns inte för din grupp.' })
        const status = coachEdit || request.body.action === 'submit-competition-entries' ? 'submitted' : 'draft'
        const saved = await supabaseRequest('rpc/save_competition_entries', { method: 'POST', body: JSON.stringify({ p_competition: competitionId, p_profile: profileId, p_events: [...new Set(submitted)], p_status: status, p_coach: coachEdit }) })
        if (!saved.ok) {
          const failure = await saved.json().catch(() => ({})), message = String(failure.message || '')
          return sendJson(response, 409, { error: message.includes('ENTRIES_CLOSED') ? 'Grenanmälan är stängd. Dina tidigare val finns kvar.' : message.includes('INVALID_SELECTION') ? 'Någon gren är inte längre valbar i den här tävlingen. Hämta programmet igen. Dina tidigare val finns kvar.' : 'Grenvalen kunde inte sparas. Dina tidigare val finns kvar. Kontrollera att databasuppdatering 099 är körd.' })
        }
        return sendJson(response, 200, { entries: await saved.json(), status })
      }
      if (request.body?.action === 'assistant-transcribe') {
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        if (role === 'swimmer' && !(await getSessionProfile(request))) return sendJson(response, 403, { error: 'Logga in med din simmarprofil först.' })
        const dataUrl = String(request.body.dataUrl || '')
        if (!dataUrl.startsWith('data:audio/')) return sendJson(response, 400, { error: 'Ljudfilen saknas.' })
        return sendJson(response, 200, await transcribeAudio(request, dataUrl, String(request.body.mimeType || 'audio/webm')))
      }
      if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränaren kan ändra dagens pass.' })
      if (request.body?.action === 'save-training-cycle') {
        const body = request.body
        const type = String(body.type || '')
        const name = String(body.name || '').trim().slice(0, 100)
        const startDate = String(body.startDate || '')
        const endDate = String(body.endDate || '')
        const groups = Array.isArray(body.targetGroups) ? [...new Set(body.targetGroups.map((value) => String(value).trim()).filter(Boolean))].slice(0, 20) : []
        const phases = ['adaptation', 'build', 'specific', 'taper', 'recovery']
        if (!['term', 'block'].includes(type) || !name || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate || (type === 'block' && !body.parentId)) return sendJson(response, 400, { error: 'Kontrollera namn, datum och kopplingen till terminen.' })
        if (type === 'block') {
          const parentResult = await supabaseRequest(`training_cycles?id=eq.${encodeURIComponent(String(body.parentId))}&cycle_type=eq.term&select=id,start_date,end_date&limit=1`)
          if (!parentResult.ok) throw new Error(`Training cycle parent lookup failed: ${parentResult.status}`)
          const parent = (await parentResult.json())[0]
          if (!parent || startDate < parent.start_date || endDate > parent.end_date) return sendJson(response, 400, { error: 'Träningsblocket måste ligga inom terminens datum.' })
        }
        const payload = { parent_id: type === 'block' ? String(body.parentId) : null, cycle_type: type, name, start_date: startDate, end_date: endDate, target_groups: groups, focus: String(body.focus || '').trim().slice(0, 160) || null, goal: String(body.goal || '').trim().slice(0, 500) || null, phase: phases.includes(body.phase) ? body.phase : 'build', notes: String(body.notes || '').trim().slice(0, 2000) || null, updated_at: new Date().toISOString() }
        const id = String(body.id || '')
        const result = await supabaseRequest(id ? `training_cycles?id=eq.${encodeURIComponent(id)}` : 'training_cycles', { method: id ? 'PATCH' : 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload) })
        if (!result.ok) throw new Error(`Training cycle save failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 200, { cycle: publicCycle((await result.json())[0]) })
      }
      if (request.body?.action === 'delete-training-cycle') {
        const id = String(request.body.id || '')
        if (!id) return sendJson(response, 400, { error: 'Planeringsperiod saknas.' })
        const result = await supabaseRequest(`training_cycles?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
        if (!result.ok) throw new Error(`Training cycle delete failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 200, { deleted: true, id })
      }
      if (request.body?.action === 'transcribe-audio') {
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        const dataUrl = String(request.body.dataUrl || '')
        if (!dataUrl.startsWith('data:audio/')) return sendJson(response, 400, { error: 'Ljudfilen saknas.' })
        return sendJson(response, 200, await transcribeAudio(request, dataUrl, String(request.body.mimeType || 'audio/webm')))
      }
      if (request.body?.action === 'polish-workout-content') {
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        const content = String(request.body.content || '').trim()
        if (!content || content.length > 5000) return sendJson(response, 400, { error: 'Skriv in huvudserien först.' })
        return sendJson(response, 200, await polishWorkoutContent(request, content, String(request.body.title || '').slice(0, 80), String(request.body.focus || '').slice(0, 80)))
      }
      if (request.body?.action === 'interpret-workout-image') {
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        const fileData = String(request.body.fileData || '')
        const mimeType = String(request.body.mimeType || '')
        if (!fileData.startsWith('data:image/') || fileData.length > 8_000_000) return sendJson(response, 400, { error: 'Bilden saknas eller är för stor. Välj en bild under cirka 6 MB.' })
        return sendJson(response, 200, await interpretWorkoutAttachment(request, fileData, mimeType, String(request.body.fileName || '').slice(0, 120)))
      }
      if (request.body?.action === 'polish-coach-note') {
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        const content = String(request.body.content || '').trim()
        const noteDate = String(request.body.noteDate || stockholmDate())
        if (!content || content.length > 5000) return sendJson(response, 400, { error: 'Skriv en sammanfattning först.' })
        const polished = await polishCoachNote(request, content, noteDate, String(request.body.activityLabel || '').slice(0, 120))
        return sendJson(response, 200, polished)
      }
      if (request.body?.action === 'save-coach-note') {
        const noteDate = String(request.body.noteDate || '')
        const activityType = String(request.body.activityType || 'day')
        const activityId = request.body.activityId ? String(request.body.activityId) : null
        const content = String(request.body.content || '').trim()
        if (!/^\d{4}-\d{2}-\d{2}$/.test(noteDate) || !['day', 'workout', 'competition'].includes(activityType) || !content || content.length > 5000) return sendJson(response, 400, { error: 'Kontrollera datum och sammanfattning.' })
        const scopeKey = `${activityType}:${activityId || noteDate}`
        const result = await supabaseRequest('coach_activity_notes?on_conflict=scope_key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ note_date: noteDate, activity_type: activityType, activity_id: activityId, scope_key: scopeKey, content, updated_at: new Date().toISOString() }) })
        if (!result.ok) throw new Error(`Coach note save failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 200, { note: publicCoachNote((await result.json())[0]) })
      }
      if (['upload-competition-pm', 'remove-competition-pm'].includes(request.body?.action)) {
        const id = String(request.body.competitionId || '')
        if (!competitionUuid.test(id)) return sendJson(response, 400, { error: 'Spara tävlingen innan du bifogar PM.' })
        const lookup = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(id)}&select=*&limit=1`)
        if (!lookup.ok) throw new Error('Tävlingen kunde inte hämtas.')
        const current = (await lookup.json())[0]
        if (!current) return sendJson(response, 404, { error: 'Tävlingen finns inte längre.' })
        let document = null
        if (request.body.action === 'upload-competition-pm') {
          try { document = await storeCompetitionPm(id, decodeCompetitionPm(request.body.fileData, request.body.fileName)) }
          catch (error) { return sendJson(response, 422, { error: error.message }) }
        }
        // Compare the original pointer so simultaneous replacements cannot delete
        // another coach's new document. Storage stays independent of AI metadata.
        const filter = current.pm_document?.path ? `&pm_document->>path=eq.${encodeURIComponent(current.pm_document.path)}` : '&pm_document=is.null'
        const result = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(id)}${filter}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ pm_document: document, updated_at: new Date().toISOString() }) })
        if (!result.ok) { await removeCompetitionPm(document); return sendJson(response, 422, { error: 'PM kunde inte kopplas till tävlingen. Kontrollera att databasuppdatering 099 är körd.' }) }
        const row = (await result.json())[0]
        if (!row) { await removeCompetitionPm(document); return sendJson(response, 409, { error: 'Tävlingens PM ändrades av någon annan. Hämta tävlingslistan igen.' }) }
        await removeCompetitionPm(current.pm_document)
        return sendJson(response, 200, { competition: publicCompetition(row) })
      }
      if (request.body?.action === 'set-competition-logo') {
        const { competitionId: id, logoData = null, surface, previousVersion,
          presetId = null, libraryId = null, logoName, logoUploadId } = request.body
        const sourceCount = [logoData, libraryId, presetId].filter(value => value !== null).length
        if (sourceCount > 1 || (presetId !== null && !competitionLogoPreset(presetId))
          || (libraryId !== null && (typeof libraryId !== 'string' || !competitionUuid.test(libraryId)))
          || (logoUploadId !== undefined && (typeof logoUploadId !== 'string' || !competitionUuid.test(logoUploadId)))) {
          return sendJson(response, 400, { error: 'Välj en giltig tävlingslogga.' })
        }
        if (!competitionUuid.test(id) || (previousVersion !== null && !competitionUuid.test(previousVersion))) {
          return sendJson(response, 400, { error: 'Välj en giltig tävling.' })
        }
        const endpoint = `competition_calendar?id=eq.${encodeURIComponent(id)}`
        const lookup = await supabaseRequest(`${endpoint}&select=*&limit=1`)
        if (!lookup.ok) throw new Error('Tävlingen kunde inte hämtas.')
        const [current] = await lookup.json()
        if (!current) return sendJson(response, 404, { error: 'Tävlingen finns inte längre.' })
        if (!Object.hasOwn(current, 'logo_document')) return sendJson(response, 503, { error: 'Logglagringen kräver databasuppdatering 148.' })
        const conflict = 'Loggan ändrades av någon annan. Hämta tävlingslistan igen.'
        if ((publicCompetitionLogo(current)?.version ?? null) !== previousVersion) return sendJson(response, 409, { error: conflict })
        let logo = null
        try {
          if (presetId) logo = competitionLogoDocument({ presetId })
          if (libraryId) {
            const asset = await readCompetitionLogoAsset(libraryId)
            if (!asset) return sendJson(response, 404, { error: 'Loggan finns inte längre i biblioteket.' })
            logo = competitionLogoDocument({ asset })
          }
          if (logoData !== null) {
            const name = (typeof logoName === 'string' && logoName.trim() || current.title || 'Tävlingslogga').slice(0, 120).trim()
            logo = await storeCompetitionLogo(id, decodeCompetitionLogo(logoData), name, surface, logoUploadId)
          }
        } catch (error) { return sendJson(response, 422, { error: error.message }) }
        const filter = previousVersion ? `logo_document->>version=eq.${encodeURIComponent(previousVersion)}` : 'logo_document=is.null'
        const result = await supabaseRequest(`${endpoint}&${filter}`, {
          method: 'PATCH', headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ logo_document: logo, updated_at: new Date().toISOString() }),
        })
        const row = result.ok ? (await result.json())[0] : null
        if (!row) {
          await removeCompetitionLogo(id, logo)
          return sendJson(response, result.ok ? 409 : 422, { error: result.ok ? conflict : 'Loggan kunde inte kopplas till tävlingen.' })
        }
        await removeCompetitionLogo(id, current.logo_document)
        return sendJson(response, 200, { competition: publicCompetition(row) })
      }
      if (request.body?.action === 'save-competition-participants') {
        const result = await saveCompetitionParticipants(request.body)
        if (result.error) return sendJson(response, result.status, { error: result.error })
        return sendJson(response, 200, { competition: publicCompetition(result.row) })
      }
      if (request.body?.action === 'save-competition') {
        const body = request.body
        const { flightBuilding } = body
        if (flightBuilding !== undefined && flightBuilding !== null && !isFlightBuilding(flightBuilding)) {
          return sendJson(response, 400, { error: 'Välj en giltig byggnad för Flight Record.' })
        }
        const startDate = String(body.startDate || ''), endDate = String(body.endDate || startDate), title = String(body.title || '').trim()
        const targetGroups = Array.isArray(body.targetGroups) ? body.targetGroups.map((group) => String(group).trim()).filter((group, index, groups) => group && groups.indexOf(group) === index).slice(0, 20) : []
        const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value
        if (!validDate(startDate) || !validDate(endDate) || endDate < startDate || !title || !targetGroups.length || (body.id && !competitionUuid.test(String(body.id)))) return sendJson(response, 400, { error: 'Fyll i giltiga datum, namn och minst en grupp. Slutdatum får inte vara före startdatum.' })
        if (Date.parse(endDate) - Date.parse(startDate) > 366 * 86400000) return sendJson(response, 400, { error: 'Kontrollera tävlingsdatumen. En tävling får sträcka sig över högst ett år.' })
        const payload = { start_date: startDate, end_date: endDate, title: title.slice(0, 120), category: String(body.category || '').slice(0, 80) || null, location: String(body.location || '').slice(0, 120) || null, target_groups: targetGroups, notes: String(body.notes || '').slice(0, 500) || null, updated_at: new Date().toISOString() }
        if (flightBuilding !== undefined) payload.flight_building = flightBuilding
        const endpoint = body.id ? `competition_calendar?id=eq.${encodeURIComponent(body.id)}` : 'competition_calendar'
        const result = await supabaseRequest(endpoint, { method: body.id ? 'PATCH' : 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload) })
        if (!result.ok) {
          const detail = await result.json().catch(() => null)
          if (flightBuilding !== undefined && ['42703', 'PGRST204'].includes(detail?.code)) {
            return sendJson(response, 503, { error: 'Byggnadsvalet kräver databasuppdatering 145.' })
          }
          throw new Error(`Competition save failed: ${result.status}`)
        }
        const row = (await result.json())[0]
        if (!row) return sendJson(response, 404, { error: 'Tävlingen finns inte längre. Uppdatera listan.' })
        return sendJson(response, 200, { competition: publicCompetition(row) })
      }
      if (request.body?.action === 'set-competition-entries-open') {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan publicera grenanmälan.' })
        const competitionId = String(request.body.competitionId || '')
        if (!competitionUuid.test(competitionId) || typeof request.body.open !== 'boolean') return sendJson(response, 400, { error: 'Välj en giltig tävling och om anmälan ska öppnas eller stängas.' })
        const current = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(competitionId)}&select=id,entries_open,title,target_groups&limit=1`)
        if (!current.ok) throw new Error(`Competition lookup failed: ${current.status}`)
        const previous = (await current.json())[0]
        if (!previous) return sendJson(response, 404, { error: 'Tävlingen hittades inte.' })
        if (request.body.open === true) {
          const program = await supabaseRequest(`competition_events?competition_id=eq.${encodeURIComponent(competitionId)}&item_type=eq.race&entry_allowed=eq.true&select=id&limit=1`)
          if (!program.ok) throw new Error('Det sparade grenprogrammet kunde inte kontrolleras.')
          if (!(await program.json()).length) return sendJson(response, 422, { error: 'Spara ett grenprogram med valbara grenar innan du öppnar anmälan för simmarna.' })
        }
        const result = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(competitionId)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ entries_open: request.body.open === true, updated_at: new Date().toISOString() }) })
        if (!result.ok) throw new Error(`Competition publication update failed: ${result.status} ${await result.text()}`)
        const [savedCompetition] = await result.json()
        if (!savedCompetition) return sendJson(response, 404, { error: 'Tävlingen finns inte längre. Uppdatera listan.' })
        const competition = publicCompetition(savedCompetition)
        if (request.body.open === true && !previous.entries_open) queueCategoryPush({
          category: 'competitionEntries', id: competition.id, targetGroups: competition.targetGroups, participantOverrides: competition.participantOverrides,
        })
        return sendJson(response, 200, { competition })
      }
      if (request.body?.action === 'save-plan') {
        const body = request.body
        const date = String(body.date || '')
        const activityType = String(body.activityType || '')
        const title = String(body.title || '').trim()
        const targetGroups = Array.isArray(body.targetGroups) ? body.targetGroups.map((group) => String(group).trim()).filter((group, index, groups) => group && groups.indexOf(group) === index).slice(0, 20) : []
        if ((body.id && !competitionUuid.test(body.id)) || !validateCalendarLink(body.calendarLink)) return sendJson(response, 400, { error: 'Ogiltig aktivitet eller kalenderkoppling.' })
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !['swim', 'strength', 'dryland', 'competition'].includes(activityType) || !title || !targetGroups.length) return sendJson(response, 400, { error: 'Fyll i datum, aktivitet, rubrik och minst en grupp.' })
        const payload = { plan_date: date, activity_type: activityType, title: title.slice(0, 100), focus: String(body.focus || '').slice(0, 80) || null, distance_meters: body.distanceMeters ? Number(body.distanceMeters) : null, duration_minutes: body.durationMinutes ? Number(body.durationMinutes) : null, time_of_day: ['morning', 'afternoon'].includes(body.timeOfDay) ? body.timeOfDay : null, target_groups: targetGroups, location: String(body.location || '').slice(0, 120) || null, notes: String(body.notes || '').slice(0, 500) || null, sync_status: 'manual', updated_at: new Date().toISOString() }
        if (Object.hasOwn(body, 'calendarLink')) {
          payload.calendar_link = body.calendarLink?.mode === 'none' ? (body.calendarLink.detachedWorkoutId ? body.calendarLink : { mode: 'none' }) : null
          if (body.calendarLink?.mode === 'linked') {
            const activities = await configuredSportAdminCalendars().then(readSportAdminCalendars)
            const selected = calendarLinkKeys(body.calendarLink).map((key) => activities.find((item) => item.date === date && calendarActivityKey(item) === key))
            if (selected.some((item) => !item)) return sendJson(response, 400, { error: 'En kalenderaktivitet kunde inte hittas för den här dagen. Välj aktiviteter igen eller välj Ingen koppling.' })
            if (!sameCalendarOccasion(selected)) return sendJson(response, 400, { error: 'Välj samma typ av träning på samma datum, starttid och plats för att koppla grupperna till ett gemensamt pass.' })
            if (selected.some((activity) => activity.targetGroups?.length && !targetGroups.some((group) => activity.targetGroups.includes(group)))) return sendJson(response, 400, { error: 'Välj berörda grupper för alla kalenderaktiviteter som du kopplar till passet.' })
            const values = calendarFormValues(selected)
            payload.calendar_link = values.calendarLink
            payload.time_of_day = values.timeOfDay || payload.time_of_day
            payload.location = values.location || null
          }
        }
        if (body.sourceWorkoutId) {
          if (!competitionUuid.test(body.sourceWorkoutId)) return sendJson(response, 400, { error: 'Ogiltig passkoppling.' })
          if (body.id) {
            const currentResult = await supabaseRequest(`training_plans?id=eq.${encodeURIComponent(body.id)}&select=id,source_workout_id&limit=1`)
            if (!currentResult.ok) return sendJson(response, 503, { error: 'Passkopplingen kunde inte kontrolleras. Inget har sparats.' })
            const [current] = await currentResult.json()
            if (!current || (current.source_workout_id && current.source_workout_id !== body.sourceWorkoutId)) return sendJson(response, 409, { error: 'Planeringskortets passkoppling har ändrats. Hämta planeringen igen innan du ändrar kalenderkopplingen.' })
          }
          const linked = await supabaseRequest(`daily_workouts?id=eq.${encodeURIComponent(body.sourceWorkoutId)}&workout_date=eq.${date}&select=id,alternative_group_id&limit=1`)
          const [linkedWorkout] = linked.ok ? await linked.json() : []
          if (!linkedWorkout) return sendJson(response, 400, { error: 'Det upplagda passet kunde inte hittas för dagen.' })
          payload.source_workout_id = body.sourceWorkoutId
          payload.alternative_group_id = linkedWorkout.alternative_group_id || null
          payload.sync_status = 'linked'
        }
        await updatePlanningHiddenDate(date, false)
        const endpoint = body.id ? `training_plans?id=eq.${body.id}` : 'training_plans'
        const result = await supabaseRequest(endpoint, { method: body.id ? 'PATCH' : 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload) })
        if (!result.ok) {
          const detail = await result.json().catch(() => ({}))
          if (['PGRST204', '42703'].includes(detail.code)) return sendJson(response, 503, { error: 'Kalenderkopplingen behöver databasuppdatering 104_planning_calendar_link. Inget har sparats.' })
          throw new Error(`Training plan save failed: ${result.status}`)
        }
        return sendJson(response, 200, { plan: publicPlan((await result.json())[0]) })
      }
      if (request.body?.action === 'detach-plan') {
        const id = String(request.body.id || '')
        if (!id) return sendJson(response, 400, { error: 'Planeringsaktivitet saknas.' })
        const current = await supabaseRequest(`training_plans?id=eq.${encodeURIComponent(id)}&select=id,source_workout_id,calendar_link&limit=1`)
        if (!current.ok) throw new Error(`Training plan lookup failed: ${current.status} ${await current.text()}`)
        const [plan] = await current.json()
        if (!plan?.source_workout_id) return sendJson(response, 409, { error: 'Passet är redan frikopplat. Uppdatera planeringen.' })
        if (!competitionUuid.test(String(plan.source_workout_id))) return sendJson(response, 409, { error: 'Passet har en ogiltig koppling. Uppdatera planeringen.' })
        const link = plan.calendar_link && typeof plan.calendar_link === 'object' ? plan.calendar_link : { mode: 'none', detachedCalendarAuto: true }
        const result = await supabaseRequest(`training_plans?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ source_workout_id: null, calendar_link: { ...link, detachedWorkoutId: plan.source_workout_id }, sync_status: 'manual', synced_at: null, updated_at: new Date().toISOString() }) })
        if (!result.ok) throw new Error(`Training plan detach failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 200, { plan: publicPlan((await result.json())[0]) })
      }
      if (request.body?.action === 'import-sheet') {
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        const sheetUrl = String(request.body.url || '')
        const match = sheetUrl.match(/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
        if (!match) return sendJson(response, 400, { error: 'Ange en giltig Google Sheets-länk.' })
        const source = await fetch(`https://docs.google.com/spreadsheets/d/${match[1]}/gviz/tq?tqx=out:csv`)
        if (!source.ok) return sendJson(response, 502, { error: 'Kunde inte läsa träningsmallen.' })
        const text = await source.text()
        const fallback = parseWorkoutCsv(text)
        const draft = await improveWorkoutWithAi(request, text, fallback)
        return sendJson(response, 200, { draft })
      }
      if (request.body?.action === 'import-drive-file') {
        if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan läsa in pass från Google Drive.' })
        const fileId = String(request.body.fileId || '').trim()
        if (!/^[a-zA-Z0-9_-]+$/.test(fileId)) return sendJson(response, 400, { error: 'Ogiltigt Google Drive-fil-ID.' })
        try {
          return sendJson(response, 200, await importDriveWorkbook(fileId, driveApiKey()))
        } catch (error) {
          return sendJson(response, 502, { error: error.message || 'Google Drive-filen kunde inte läsas.' })
        }
      }
      if (request.body?.action === 'publish-workout-alternatives') {
        const body = request.body
        const groupId = String(body.publicationId || '')
        const date = String(body.date || '')
        const timeOfDay = String(body.timeOfDay || '')
        const groups = [...new Set(Array.isArray(body.targetGroups) ? body.targetGroups.filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim()) : [])]
        const drafts = body.workouts
        if (!competitionUuid.test(groupId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date || !['morning', 'afternoon'].includes(timeOfDay) || !groups.length || groups.length > 20 || !Array.isArray(drafts) || !drafts.length || drafts.length > SWIM_WORKBOOK_MAX_SHEETS) return sendJson(response, 400, { error: 'Välj giltigt datum, morgon/eftermiddag, grupper och 1–20 pass.' })
        const keys = new Set()
        const payload = []
        for (const draft of drafts) {
          const key = typeof draft?.key === 'string' ? draft.key : ''
          const title = String(draft?.title || '').trim(), content = String(draft?.content || '').trim(), note = String(draft?.note || '').trim(), focus = String(draft?.focus || '').trim()
          const meters = draft?.distanceMeters === '' || draft?.distanceMeters == null ? null : Number(draft.distanceMeters)
          const minutes = draft?.durationMinutes === '' || draft?.durationMinutes == null ? null : Number(draft.durationMinutes)
          if (!key || key.length > 100 || keys.has(key) || !title || title.length > 80 || !content || content.length > 5000 || note.length > 500 || !WORKOUT_FOCUS_VALUES.includes(focus) || (meters !== null && (!Number.isInteger(meters) || meters < 1 || meters > 50000)) || (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 600))) return sendJson(response, 400, { error: 'Kontrollera varje valt pass: rubrik, innehåll, inriktning, meter och minuter.' })
          keys.add(key)
          // Stable IDs make a retry safe if publication succeeded but its response was lost.
          const hash = createHash('sha256').update(`${groupId}:${key}`).digest('hex')
          const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
          payload.push({ id, alternative_group_id: groupId, workout_date: date, time_of_day: timeOfDay, target_groups: groups, title, content, note: note || null, focus: focus || null, distance_meters: meters, duration_minutes: minutes })
        }
        const mode = body.occasionMode
        const targets = [body.alternativeToWorkoutId, body.alternativeToPlanId, body.alternativeToCalendarKey].filter(Boolean)
        if (!['new', 'existing'].includes(mode) || (mode === 'new' && targets.length) || (mode === 'existing' && (targets.length !== 1 || (body.alternativeToWorkoutId && !competitionUuid.test(String(body.alternativeToWorkoutId))) || (body.alternativeToPlanId && !competitionUuid.test(String(body.alternativeToPlanId))) || (body.alternativeToCalendarKey && (typeof body.alternativeToCalendarKey !== 'string' || body.alternativeToCalendarKey.length > 2000))))) return sendJson(response, 400, { error: 'Välj Nytt träningstillfälle eller ange vilket befintligt träningstillfälle passet ska kopplas till. Inget har publicerats.' })
        const context = mode === 'existing' ? await (body.alternativeToCalendarKey ? importWorkoutOccasions(date) : loadWorkoutOccasions(date)) : null
        const link = context ? prepareWorkoutOccasion(context, { targetId: body.alternativeToWorkoutId, targetPlanId: body.alternativeToPlanId, targetCalendarKey: body.alternativeToCalendarKey, timeOfDay, targetGroups: groups }) : null
        const occasionPlan = link ? { calendar_link: link.calendarPlan?.calendar_link || { mode: 'none' }, location: link.calendarPlan?.location || null, planIds: link.planIds || [] } : null
        if (link) payload.forEach((workout) => { workout.alternative_group_id = link.groupId })
        // Query only this import's stable IDs: the shared occasion may contain
        // other workouts published earlier, including earlier workbook imports.
        const groupPath = `daily_workouts?id=in.(${payload.map((workout) => workout.id).join(',')})&select=*&order=created_at.asc&limit=20`
        const previousResult = await supabaseRequest(groupPath)
        if (!previousResult.ok) {
          const detail = await previousResult.text()
          if (/alternative_group_id|schema cache/i.test(detail)) return sendJson(response, 503, { error: 'Kör först databasuppdatering 107 för passalternativ. Inga pass har publicerats.' })
          throw new Error('Workout alternatives could not be checked')
        }
        const previous = await previousResult.json()
        if (previous.length && (previous.length !== payload.length || payload.some((item) => !previous.some((saved) => saved.id === item.id && ['alternative_group_id', 'workout_date', 'time_of_day', 'title', 'content', 'note', 'focus', 'distance_meters', 'duration_minutes'].every((key) => (saved[key] ?? null) === (item[key] ?? null)) && JSON.stringify(saved.target_groups) === JSON.stringify(item.target_groups))))) return sendJson(response, 409, { error: 'Den här importen har redan publicerats. Avbryt importen och öppna de sparade passen om du vill ändra dem.' })
        let inserted = [], saved = previous
        if (link) for (const member of await persistWorkoutOccasion(link)) await syncPlanningFromWorkout(member, occasionPlan)
        if (!previous.length) {
          // One database statement publishes all selected tabs atomically.
          const result = await supabaseRequest('daily_workouts?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(payload) })
          if (!result.ok) {
            const detail = await result.text()
            if (/alternative_group_id|schema cache/i.test(detail)) return sendJson(response, 503, { error: 'Kör först databasuppdatering 107 för passalternativ. Inga nya pass har publicerats.' })
            throw new Error(`Workout alternatives failed: ${result.status}`)
          }
          inserted = await result.json()
          const persisted = await supabaseRequest(groupPath)
          if (!persisted.ok) throw new Error('Published alternatives could not be read')
          saved = await persisted.json()
        }
        await updatePlanningHiddenDate(date, false)
        for (const workout of saved) await syncPlanningFromWorkout(workout, occasionPlan)
        if (inserted.length) queueCategoryPush({ category: 'publishedWorkouts', id: groupId, targetGroups: groups, date, timeOfDay, workoutCount: saved.length })
        return sendJson(response, 200, { workouts: saved.map((workout) => publicWorkout(workout)) })
      }
      if (request.body?.action === 'generate-from-library') {
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        try { validateWorkoutGeneration(request.body) } catch (error) { return sendJson(response, 400, { error: error.message }) }
        const generated = await generateWorkoutFromLibrary(request, request.body)
        return sendJson(response, generated.error ? 422 : 200, generated)
      }
      if (request.body?.action === 'import-strength-program') {
        if (role !== 'coach' || !canManageCompetitionProgram) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan AI-importera styrkeprogram.' })
        if (request.body.type != null && !['strength', 'dryland'].includes(request.body.type)) return sendJson(response, 400, { error: 'Välj styrka eller landträning.' })
        if (request.body.type === 'dryland') { try { await authorizeDrylandCoach(request, true) } catch (error) { return sendJson(response, error.status || 503, { error: error.message }) } }
        const availability = await aiAvailability()
        if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? 'Klubbens månadstak för AI är nått.' : 'AI-stöd är avstängt i webapp-inställningarna.' })
        const parsed = await interpretStrengthProgram(request, request.body)
        return sendJson(response, parsed.error ? 422 : 200, parsed)
      }
      if (['generate-strength-image', 'upload-strength-image'].includes(request.body?.action)) {
        if (role !== 'coach' || !canManageCompetitionProgram) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan lägga till övningsbilder.' })
        try {
          const generate = request.body.action === 'generate-strength-image'
          if (generate) {
            const availability = await aiAvailability()
            if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? 'Klubbens månadstak för AI är nått.' : 'AI-stöd är avstängt i webapp-inställningarna.' })
          }
          const upload = generate ? null : decodeExerciseImage(request.body.imageData)
          await ensureStrengthImageStorage()
          const decoded = generate ? await generateExerciseImage(request, request.body) : upload
          const image = await storeExerciseImage(coachAccount.sub, decoded, generate ? 'ai' : 'upload')
          return sendJson(response, 201, { image })
        } catch (error) { return sendJson(response, 422, { error: error.message }) }
      }
      if (request.body?.action === 'import-competition-program') {
        if (role !== 'coach' || !canManageCompetitionProgram) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan läsa in eller AI-analysera tävlings-PM.' })
        const availability = await aiAvailability(); if (!availability.allowed) return sendJson(response, 403, { error: availability.reason === 'limit' ? `Månadstaket på ${availability.limit.toLocaleString('sv-SE')} tokens är nått.` : 'AI-stöd är avstängt i webapp-inställningarna.' })
        const competitionId = String(request.body.competitionId || '')
        if (!competitionId) return sendJson(response, 400, { error: 'Tävling saknas.' })
        const lookup = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(competitionId)}&select=id,title,start_date,end_date&limit=1`)
        if (!lookup.ok) return sendJson(response, 502, { error: 'Den valda tävlingen kunde inte hämtas. Inget har analyserats eller sparats.' })
        const competition = (await lookup.json())[0]
        if (!competition) return sendJson(response, 404, { error: 'Den valda tävlingen finns inte längre.' })
        const parsed = await interpretCompetitionProgram(request, { ...request.body, competition: { title: competition.title, startDate: competition.start_date, endDate: competition.end_date } })
        if (parsed.error) return sendJson(response, 422, parsed)
        return sendJson(response, 200, parsed)
      }
      if (request.body?.action === 'publish-competition-program') {
        if (role !== 'coach' || !canManageCompetitionProgram) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan publicera tävlingsprogram.' })
        const competitionId = String(request.body.competitionId || '')
        if (!competitionId || !Array.isArray(request.body.programSnapshot) || request.body.reviewed !== true) return sendJson(response, 400, { error: 'Hämta programmet och granska utkastet innan du publicerar.' })
        const draft = normalizeProgram(request.body.draft)
        const issues = validateProgram(draft)
        if (issues.length) return sendJson(response, 422, { error: issues.map((i) => i.message).join(' '), issues })
        if (draft.events.some(event => event.raceRound || event.itemType === 'race' && !event.entryAllowed)) {
          // The old publisher treats every race as selectable.
          const schema = await supabaseRequest(`competition_events?competition_id=eq.${encodeURIComponent(competitionId)}&select=race_round&limit=1`)
          if (!schema.ok) return sendJson(response, 503, { error: 'Databasstödet för finalpass kunde inte kontrolleras. Kontrollera att SQL-migration 154 är körd. Inget har sparats.' })
        }
        const saved = await supabaseRequest('rpc/publish_competition_program', { method: 'POST', body: JSON.stringify({ p_competition: competitionId, p_previous: request.body.programSnapshot, p_events: draft.events, p_metadata: { sessions: draft.sessions } }) })
        if (!saved.ok) {
          const failure = await saved.json().catch(() => ({}))
          const message = String(failure.message || '')
          return sendJson(response, 409, { error: message.includes('PROGRAM_CHANGED') ? 'Programmet har ändrats sedan det hämtades. Hämta det sparade programmet igen och jämför med ditt utkast.' : message.includes('ENTRIES_PROTECTED') ? 'En gren som ändrats eller tagits bort har redan anmälningar. Inget har ändrats. Hantera anmälningarna först, eller behåll grenens nummer, pass, omgång, valbarhet, kön, klass, distans och simsätt.' : 'Programmet kunde inte publiceras. Inget har ändrats. Kontrollera att databasändring 073 är körd.' })
        }
        const rawEvents = await saved.json()
        return sendJson(response, 200, { events: rawEvents.map(mapCompetitionEvent), programSnapshot: rawEvents, sessions: draft.sessions })
      }
      if (request.body?.action === 'save-sportadmin-calendars' || request.body?.action === 'sync-sportadmin-calendars') {
        const coachAccount = role === 'coach' ? coachFromRequest(request) : null
        if (coachAccount?.role !== 'superadmin') return sendJson(response, 403, { error: 'Endast superadmin kan ändra SportAdmin-kalendrar.' })
        const calendars = Array.isArray(request.body.calendars) ? request.body.calendars.map((item, index) => {
          const url = String(item.url || '').trim()
          const match = url.match(/^https:\/\/portalweb\.sportadmin\.se\/webcal\?id=([a-zA-Z0-9-]+)$/)
          if (!match) return null
          return { id: String(item.id || `sportadmin-${match[1]}`), name: String(item.name || `SportAdmin-kalender ${index + 1}`).slice(0, 100), url, groups: normalizeSportAdminGroups(item.groups), enabled: item.enabled !== false }
        }).filter(Boolean) : []
        if (!calendars.length) return sendJson(response, 400, { error: 'Lägg till minst en giltig SportAdmin Webcal-länk.' })
        const current = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
        const settings = current.ok ? ((await current.json())[0]?.setting_value || {}) : {}
        const save = await supabaseRequest('app_settings?on_conflict=setting_key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ setting_key: 'webapp', setting_value: { ...settings, sportAdminCalendars: calendars }, updated_at: new Date().toISOString() }) })
        if (!save.ok) throw new Error(`SportAdmin settings save failed: ${save.status} ${await save.text()}`)
        const calendarFailures = []
        const activities = await readSportAdminCalendars(calendars, { onFailure: id => calendarFailures.push(id) })
        return sendJson(response, 200, { calendars, activities, calendarFailures, fetchedAt: new Date().toISOString() })
      }
      const date = String(request.body?.date || stockholmDate())
      const title = String(request.body?.title || '').trim()
      const content = String(request.body?.content || '').trim()
      const note = String(request.body?.note || '').trim()
      const focus = String(request.body?.focus || '').trim()
      const timeOfDay = String(request.body?.timeOfDay || '').trim()
      const distanceMeters = request.body?.distanceMeters === '' || request.body?.distanceMeters == null ? null : Number(request.body.distanceMeters)
      const durationMinutes = request.body?.durationMinutes === '' || request.body?.durationMinutes == null ? null : Number(request.body.durationMinutes)
      const targetGroups = Array.isArray(request.body?.targetGroups) ? request.body.targetGroups.map((group) => String(group).trim()).filter((group, index, groups) => group && groups.indexOf(group) === index).slice(0, 20) : []
      const validFocus = WORKOUT_FOCUS_VALUES.includes(focus)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title || title.length > 80 || !content || content.length > 5000 || note.length > 500 || !validFocus || !['', 'morning', 'afternoon'].includes(timeOfDay) || !targetGroups.length || (distanceMeters !== null && (!Number.isInteger(distanceMeters) || distanceMeters < 1 || distanceMeters > 50000)) || (durationMinutes !== null && (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600))) {
        return sendJson(response, 400, { error: 'Kontrollera datum, rubrik och passbeskrivning.' })
      }
      const payload = { workout_date: date, title, content, note: note || null, focus: focus || null, distance_meters: distanceMeters, duration_minutes: durationMinutes, time_of_day: timeOfDay || null, target_groups: targetGroups, updated_at: new Date().toISOString() }
      const workoutId = String(request.body?.id || '')
      const mode = request.body?.occasionMode
      const targets = [request.body.alternativeToWorkoutId, request.body.alternativeToPlanId, request.body.alternativeToCalendarKey].filter(Boolean)
      if ((workoutId && !competitionUuid.test(workoutId)) || (mode && !['keep', 'new', 'existing'].includes(mode)) || (mode === 'keep' && !workoutId) || (mode === 'existing' && (targets.length !== 1 || (request.body.alternativeToWorkoutId && !competitionUuid.test(String(request.body.alternativeToWorkoutId))) || (request.body.alternativeToPlanId && !competitionUuid.test(String(request.body.alternativeToPlanId))) || (request.body.alternativeToCalendarKey && (typeof request.body.alternativeToCalendarKey !== 'string' || request.body.alternativeToCalendarKey.length > 2000))))) return sendJson(response, 400, { error: 'Välj ett giltigt pass och träningstillfälle.' })
      let link = null
      if (mode === 'new') payload.alternative_group_id = randomUUID()
      if (mode === 'existing') {
        const context = request.body.alternativeToCalendarKey ? await importWorkoutOccasions(date) : await loadWorkoutOccasions(date)
        link = prepareWorkoutOccasion(context, { targetId: request.body.alternativeToWorkoutId, targetPlanId: request.body.alternativeToPlanId, targetCalendarKey: request.body.alternativeToCalendarKey, workoutId, timeOfDay, targetGroups })
        payload.alternative_group_id = link.groupId
        for (const member of await persistWorkoutOccasion(link)) await syncPlanningFromWorkout(member)
      }
      await updatePlanningHiddenDate(date, false)
      const result = await supabaseRequest(workoutId ? `daily_workouts?id=eq.${encodeURIComponent(workoutId)}` : 'daily_workouts', {
        method: workoutId ? 'PATCH' : 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(payload),
      })
      if (!result.ok) {
        const detail = await result.text()
        if (/alternative_group_id|schema cache/i.test(detail)) return sendJson(response, 503, { error: 'Kör först databasuppdatering 107 för passalternativ och försök igen. Passet har inte sparats.' })
        throw new Error(`Workout POST failed: ${result.status} ${detail}`)
      }
      const savedWorkout = (await result.json())[0]
      if (!savedWorkout) return sendJson(response, 409, { error: 'Passet finns inte längre. Hämta dagens pass igen.' })
      await syncPlanningFromWorkout(savedWorkout, link ? { calendar_link: link.calendarPlan?.calendar_link || { mode: 'none' }, location: link.calendarPlan?.location || null, planIds: link.planIds || [] } : null)
      // A newly-created daily workout is published immediately. Updates to an
      // existing pass are intentionally quiet to avoid notifying on every edit.
      if (!workoutId && savedWorkout) queueCategoryPush({ category: 'publishedWorkouts', id: savedWorkout.id, targetGroups: savedWorkout.target_groups || [], date: savedWorkout.workout_date, timeOfDay: savedWorkout.time_of_day || '' })
      return sendJson(response, 200, { workout: publicWorkout(savedWorkout) })
    }

    if (request.method === 'DELETE') {
      if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan ta bort planerade pass eller tävlingar.' })
      if (request.query?.calendar === 'true') {
        const id = String(request.query?.id || '')
        if (!competitionUuid.test(id)) return sendJson(response, 400, { error: 'Tävling saknas.' })
        const result = await supabaseRequest(`competition_calendar?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Prefer: 'return=representation' } })
        if (!result.ok) throw new Error(`Competition DELETE failed: ${result.status} ${await result.text()}`)
        const [deleted] = await result.json()
        if (!deleted) return sendJson(response, 404, { error: 'Tävlingen finns inte längre.' })
        await Promise.all([removeCompetitionPm(deleted.pm_document), removeCompetitionLogo(deleted.id, deleted.logo_document)])
        return sendJson(response, 200, { ok: true })
      }
      if (request.query?.planning === 'true') {
        const id = String(request.query?.id || '')
        const date = String(request.query?.date || '')
        if (id ? !competitionUuid.test(id) : !/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendJson(response, 400, { error: 'Välj en planeringsaktivitet eller dag.' })
        if (id) {
          const result = await supabaseRequest(`training_plans?id=eq.${encodeURIComponent(id)}&source_workout_id=is.null&activity_type=neq.competition`, {
            method: 'DELETE', headers: { Prefer: 'return=representation' },
          })
          if (!result.ok) return sendJson(response, 503, { error: 'Passet kunde inte tas bort. Försök igen.' })
          if (!(await result.json()).length) return sendJson(response, 409, { error: 'Passet har ändrats eller tagits bort. Hämta planeringen igen.' })
          return sendJson(response, 200, { ok: true })
        }
        await updatePlanningHiddenDate(date, true)
        const result = await supabaseRequest(`training_plans?plan_date=eq.${encodeURIComponent(date)}`, { method: 'DELETE' })
        if (!result.ok) throw new Error(`Training plan DELETE failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 200, { ok: true })
      }
      const date = /^\d{4}-\d{2}-\d{2}$/.test(request.query?.date || '') ? request.query.date : stockholmDate()
      const workoutId = String(request.query?.id || '')
      if (workoutId && !competitionUuid.test(workoutId)) return sendJson(response, 400, { error: 'Välj ett giltigt pass.' })
      // Ta även bort den automatiskt synkade planeringsraden. Manuellt skapade
      // planeringar lämnas orörda så att en raderad dag inte tar bort annat.
      const linkedPlanQuery = workoutId
        ? `training_plans?source_workout_id=eq.${encodeURIComponent(workoutId)}`
        : `training_plans?plan_date=eq.${encodeURIComponent(date)}&source_workout_id=not.is.null`
      const result = await supabaseRequest(workoutId ? `daily_workouts?id=eq.${encodeURIComponent(workoutId)}` : `daily_workouts?workout_date=eq.${date}`, { method: 'DELETE' })
      if (!result.ok) throw new Error(`Workout DELETE failed: ${result.status} ${await result.text()}`)
      await supabaseRequest(linkedPlanQuery, { method: 'DELETE' })
      return sendJson(response, 200, { ok: true })
    }

    return sendJson(response, 405, { error: 'Method not allowed' })
  } catch (error) {
    if ([400, 409, 503].includes(error.status)) return sendJson(response, error.status, { error: error.message })
    console.error(error)
    return sendJson(response, 500, { error: 'Kunde inte hämta dagens pass. Försök igen.' })
  }
}
