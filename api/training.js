import { getRole, sendJson, supabaseRequest } from '../server/supabase.js'
import { awardArtifact, awardPoints, getSessionProfile, stockholmDate } from '../server/profile-auth.js'
import { coachFromRequest } from '../server/coach-auth.js'
import { normalizeStrengthDraft, validateStrengthDraft, strengthDraftContent, draftExerciseImages } from '../shared/strength-import.js'
import { resolveExerciseImages, signedExerciseImages } from '../server/strength-images.js'
import { strengthPasses, strengthExercises } from '../shared/strength-program.js'
import { loadTrainingDiary, saveDiaryReflection } from '../server/training-diary.js'
import { loadSwimTimes, saveSwimTime, deleteSwimTime } from '../server/swim-times.js'
import { isTimeId } from '../shared/swim-times.js'
import { writeAuditLog } from '../server/audit.js'
import { loadCoachWeek } from '../server/coach-week.js'
import { loadSwimmerTraffic } from '../server/swimmer-traffic.js'
import { loadPeriodization } from '../server/periodization.js'
import { loadFormKollen } from '../server/form-kollen.js'
import { loadTaperKollen, saveTaperGoal } from '../server/taper-kollen.js'
import { saveCoachFormContext } from '../server/form-context.js'
import { normalizeFormContext } from '../shared/form-context.js'
import { planningWeekStart, planningGoalWeeks } from '../shared/weekly-planning.js'
import { sessionSwimMetrics } from '../server/session-swim-metrics.js'
import { swimGoalEndDate } from '../shared/swimmer-profile-setup.js'
import { validProgramType } from '../shared/program-kind.js'
import { mapDrylandLog } from '../shared/dryland-program.js'
import { loadPersonalTraining, savePersonalTraining } from '../server/personal-training.js'
import { diaryWorkoutChoices, saveDiaryWorkoutChoice } from '../server/diary-workout-choice.js'
import { saveDrylandLog, authorizeDrylandCoach } from '../server/dryland-program.js'
import { handleLaneUsage } from '../server/lane-usage.js'
import { handleFlightRecord } from '../server/flight-record.js'

const mapProgram = (program) => program ? ({ id: program.id, type: program.program_type, title: program.title, description: program.description, content: program.content, startDate: program.start_date, endDate: program.end_date, active: program.active, exerciseImages: program.exercise_images || [] }) : null
const mapSeasonGoal = (goal) => ({ id: goal.id, profileId: goal.profile_id, title: goal.title, target: goal.target_sessions_per_week, startDate: goal.start_date, endDate: goal.end_date, reflection: goal.reflection || '', active: goal.active })
const comparableStrengthValue = (value) => {
  const text = String(value || '').toLocaleLowerCase('sv-SE').replace(',', '.')
  const match = text.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|reps?|sek|s)\b/)
  if (!match) return null
  const unit = /^kilo?$/.test(match[2]) ? 'kg' : /^rep/.test(match[2]) ? 'reps' : 'sek'
  return { unit, value: Number(match[1]) }
}

async function loadTraining(profileId = null, { summary = false } = {}) {
  const profileFilter = profileId ? `&profile_id=eq.${profileId}` : ''
  const [goalsResult, crossGoalsResult, sessionsResult, plannedResult, assignmentsResult, programsResult, programGoalsResult, workoutsResult, strengthLogsResult, metricResponsesResult, metricPlansResult, metricProfilesResult, drylandLogsResult] = await Promise.all([
    supabaseRequest(`season_swim_goals?select=*${profileFilter}&order=start_date.desc`),
    supabaseRequest(`cross_training_goals?select=*${profileFilter}&order=start_date.desc`),
    supabaseRequest(`personal_training_sessions?select=*${profileFilter}&order=completed_at.desc&limit=1000`),
    supabaseRequest(`planned_training_sessions?select=*${profileFilter}&planned_date=gte.${currentWeekStart()}&planned_date=lt.${addDays(currentWeekStart(), 14)}&order=planned_date.asc&limit=1000`),
    supabaseRequest(`program_assignments?select=*${profileFilter}&removed_at=is.null`),
    supabaseRequest(`training_programs?select=${summary ? 'id,program_type,title,description,start_date,end_date,active' : '*'}&order=created_at.desc`),
    supabaseRequest('program_goals?select=*&order=created_at.desc'),
    supabaseRequest('daily_workouts?select=id,workout_date,title,focus,distance_meters,duration_minutes,time_of_day,target_groups&order=workout_date.asc,created_at.asc&limit=1000'),
    supabaseRequest(`strength_program_logs?select=*${profileFilter}&order=session_date.desc,completed_at.desc&limit=2000`),
    supabaseRequest(`responses?select=profile_id,activity_date,created_at,day_type,activity_type,session_slot,competition,planned_completion,activity_distance_meters,activity_minutes,workout_reference${profileFilter}&day_type=eq.after&order=created_at.desc&limit=10000`),
    supabaseRequest('training_plans?select=id,source_workout_id,calendar_link,plan_date,activity_type,title,focus,distance_meters,duration_minutes,time_of_day,target_groups&order=plan_date.asc&limit=1000'),
    supabaseRequest(`profiles?select=id,training_group${profileId ? `&id=eq.${profileId}` : ''}&limit=1000`),
    summary ? Promise.resolve({ ok: true, json: async () => [] }) : supabaseRequest(`dryland_program_logs?select=*${profileFilter}&order=session_date.desc,completed_at.desc&limit=2000`).catch(() => ({ ok: false })),
  ])
  if (![goalsResult, crossGoalsResult, sessionsResult, plannedResult, assignmentsResult, programsResult, programGoalsResult].every((item) => item.ok)) throw new Error('Training data lookup failed')
  const assignments = await assignmentsResult.json()
  // Registreringar skapas vid check-in eller en uttrycklig närvaromarkering.
  // En läsning får aldrig återskapa borttagna pass eller gissa eftermiddag
  // utifrån ett gammalt svar: det kan avse morgon, tävling eller annan träning.
  const sessionRows = await sessionsResult.json()
  const allowedAssignments = new Set(assignments.map((item) => item.id))
  const programs = Object.fromEntries((await programsResult.json()).map((item) => [item.id, item]))
  const assignedPrograms = new Set(assignments.map((item) => item.program_id))
  if (!summary) await Promise.all(Object.values(programs).map(async (program) => {
    program.exercise_images = !profileId || assignedPrograms.has(program.id) ? await signedExerciseImages(program.exercise_images || []).catch(() => []) : []
  }))
  const workoutRows = workoutsResult.ok ? await workoutsResult.json() : []
  if (![metricResponsesResult, metricPlansResult, metricProfilesResult].every((result) => result.ok)) throw new Error('Passval och träningsmängd kunde inte hämtas. Kontrollera databasuppdatering 103.')
  const swimMetrics = sessionSwimMetrics({ sessions: sessionRows, responses: await metricResponsesResult.json(), workouts: workoutRows, plans: await metricPlansResult.json(), profiles: await metricProfilesResult.json() })
  const mappedPrograms = Object.values(programs).filter((program) => program.program_type !== 'dryland' || !profileId || assignedPrograms.has(program.id)).map((program) => ({ ...mapProgram(program), assignedCount: assignments.filter((item) => item.program_id === program.id).length }))
  const data = {
    seasonGoals: (await goalsResult.json()).map(mapSeasonGoal),
    crossGoals: (await crossGoalsResult.json()).map((goal) => ({ id: goal.id, profileId: goal.profile_id, strengthTarget: goal.strength_sessions_per_week, drylandTarget: goal.dryland_sessions_per_week, startDate: goal.start_date, endDate: goal.end_date })),
    sessions: sessionRows.map((item) => ({ id: item.id, profileId: item.profile_id, type: item.activity_type, slot: item.session_slot, date: item.session_date, source: item.source, completedAt: item.completed_at, ...(item.personal_details ? { ...item.personal_details, personalSession: true } : item.activity_type === 'swim' ? (swimMetrics.get(`${item.profile_id}|${item.session_date}|${item.session_slot}`) || {}) : {}) })),
    plannedSessions: (await plannedResult.json()).filter(item => item.personal_details?.wasPlanned !== false).map((item) => ({ id: item.id, profileId: item.profile_id, weekStart: item.week_start, date: item.planned_date, slot: item.session_slot, ...(item.personal_details ? { ...item.personal_details, personalSession: true } : {}) })),
    programs: mappedPrograms,
    assignments: assignments.map((item) => ({ id: item.id, profileId: item.profile_id, program: mapProgram(programs[item.program_id]) })).filter((item) => item.program),
    strengthLogs: strengthLogsResult.ok ? (await strengthLogsResult.json()).map((item) => ({ id: item.id, assignmentId: item.assignment_id, profileId: item.profile_id, passNumber: item.pass_number, sessionDate: item.session_date, weights: item.weights || {}, notes: item.notes || '', completedAt: item.completed_at })) : [],
    drylandLogs: drylandLogsResult.ok ? (await drylandLogsResult.json()).map(mapDrylandLog) : [],
    drylandLogsAvailable: drylandLogsResult.ok,
    programGoals: (await programGoalsResult.json()).filter((item) => !profileId || allowedAssignments.has(item.assignment_id)).map((item) => ({ id: item.id, assignmentId: item.assignment_id, title: item.title, description: item.description, rewardPoints: item.reward_points, status: item.status, coachFeedback: item.coach_feedback || '', submittedAt: item.submitted_at, approvedAt: item.approved_at })),
  }
  await awardCompletedWeeks(data, profileId)
  return data
}

const addDays = (date, days) => { const next = new Date(`${date}T12:00:00Z`); next.setUTCDate(next.getUTCDate() + days); return next.toISOString().slice(0, 10) }
const mondayOnOrAfter = (date) => { const value = new Date(`${date}T12:00:00Z`); const offset = (value.getUTCDay() + 6) % 7; return offset === 0 ? date : addDays(date, 7 - offset) }

async function awardCompletedWeeks(data, profileId) {
  const currentMonday = currentWeekStart()
  const filter = profileId ? `&profile_id=eq.${profileId}` : ''
  const result = await supabaseRequest(`point_events?event_type=in.(weekly_goal,strength_weekly_goal,dryland_weekly_goal,planning_weekly_goal)${filter}&select=source_key&limit=10000`)
  if (!result.ok) throw new Error('Weekly rewards lookup failed')
  const existing = new Set((await result.json()).map((item) => item.source_key))
  const awards = []
  for (const goal of planningGoalWeeks(data.plannedSessions)) {
    if (!existing.has(goal.sourceKey)) {
      existing.add(goal.sourceKey)
      awards.push(awardPoints(goal.profileId, 'planning_weekly_goal', 2, goal.sourceKey))
      awards.push(awardArtifact(goal.profileId, 'proactive'))
    }
  }
  data.seasonGoals.forEach((goal) => {
    for (let monday = mondayOnOrAfter(goal.startDate); addDays(monday, 6) <= goal.endDate && addDays(monday, 7) <= currentMonday; monday = addDays(monday, 7)) {
      const sourceKey = `weekly:${goal.id}:${monday}`
      const end = addDays(monday, 7)
      const completed = data.sessions.filter((session) => session.profileId === goal.profileId && session.type === 'swim' && session.date >= monday && session.date < end).length
      if (completed >= goal.target && !existing.has(sourceKey)) { existing.add(sourceKey); awards.push(awardPoints(goal.profileId, 'weekly_goal', 5, sourceKey)); awards.push(awardArtifact(goal.profileId, 'goal_minded')) }
    }
  })
  data.crossGoals.forEach((goal) => {
    const goalEnd = goal.endDate || addDays(currentMonday, -1)
    for (let monday = mondayOnOrAfter(goal.startDate); addDays(monday, 6) <= goalEnd && addDays(monday, 7) <= currentMonday; monday = addDays(monday, 7)) {
      ;[['strength', goal.strengthTarget, 'strength_weekly_goal'], ['dryland', goal.drylandTarget, 'dryland_weekly_goal']].forEach(([type, target, eventType]) => {
        if (!target) return
        const sourceKey = `${eventType}:${goal.id}:${monday}`, end = addDays(monday, 7)
        const completed = data.sessions.filter((session) => session.profileId === goal.profileId && session.type === type && session.date >= monday && session.date < end).length
        if (completed >= target && !existing.has(sourceKey)) { existing.add(sourceKey); awards.push(awardPoints(goal.profileId, eventType, 5, sourceKey)) }
      })
    }
  })
  await Promise.all(awards)
}

async function findAssignment(id) {
  const result = await supabaseRequest(`program_assignments?id=eq.${id}&select=*,training_programs(program_type)&limit=1`)
  if (!result.ok) throw new Error('Assignment lookup failed')
  return (await result.json())[0] || null
}

function currentWeekStart() {
  const today = new Date(`${stockholmDate()}T12:00:00Z`)
  today.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7))
  return today.toISOString().slice(0, 10)
}

async function trainingCheer(profileId, slot) {
  const type = slot.includes('swim') ? 'swim' : slot
  const targetResult = type === 'swim'
    ? await supabaseRequest(`season_swim_goals?profile_id=eq.${profileId}&active=eq.true&start_date=lte.${stockholmDate()}&end_date=gte.${stockholmDate()}&select=target_sessions_per_week&limit=1`)
    : await supabaseRequest(`cross_training_goals?profile_id=eq.${profileId}&start_date=lte.${stockholmDate()}&or=(end_date.is.null,end_date.gte.${stockholmDate()})&select=strength_sessions_per_week,dryland_sessions_per_week&order=start_date.desc&limit=1`)
  if (!targetResult.ok) return null
  const [goal] = await targetResult.json()
  const target = type === 'swim' ? goal?.target_sessions_per_week : type === 'strength' ? goal?.strength_sessions_per_week : goal?.dryland_sessions_per_week
  const sessionsResult = await supabaseRequest(`personal_training_sessions?profile_id=eq.${profileId}&activity_type=eq.${type}&session_date=gte.${currentWeekStart()}&session_date=lt.${addDays(currentWeekStart(), 7)}&select=id`)
  if (!sessionsResult.ok) return null
  const count = (await sessionsResult.json()).length
  const label = type === 'swim' ? 'simpass' : type === 'strength' ? 'styrkepass' : 'landträningar'
  if (target && count >= target) return `Grymt jobbat! Veckans mål är klart: ${count} av ${target} ${label}. 🎉`
  if (target) return `Bra jobbat! ${count} av ${target} ${label} klara den här veckan. ${target - count} kvar. 💪`
  return `Passet är registrerat. Bra att du håller koll på din träning! ✓`
}

export default async function handler(request, response) {
  if (!await guardCoachSession(request, response)) return
  const code = String(request.headers['x-simkoll-code'] || '')
  const role = getRole(code)
  try {
    if (request.method==='POST' && request.body?.action==='garmin-test') {
      const {testGarmin}=await import('../server/garmin-connect.js')
      return await testGarmin(request,response,role)
    }
    if (request.query?.flightRecord !== undefined) return await handleFlightRecord(request, response, role)
    if(request.query?.laneUsage || ['save-lane-settings','save-lane-measurement'].includes(request.body?.action)) return await handleLaneUsage(request,response)
    if ((request.method==='GET' && request.query?.diaryChoices==='true') || (request.method==='POST' && request.body?.action==='diary-workout-choice')) {
      response.setHeader?.('Cache-Control','private, no-store')
      if (role!=='swimmer') return sendJson(response,403,{error:'Välj pass från din egen simmarvy.'})
      const profile=await getSessionProfile(request)
      if (!profile) return sendJson(response,403,{error:'Logga in på din simmarprofil.'})
      try { return sendJson(response,200,request.method==='GET'
        ? await diaryWorkoutChoices(profile,String(request.query.date||''),String(request.query.slot||''))
        : await saveDiaryWorkoutChoice(profile,request.body))
      } catch(error) { return sendJson(response,error.status||502,{error:error.message}) }
    }
    if ((request.method === 'GET' && request.query?.personalSessions === 'true') || (request.method === 'POST' && ['save-personal-session','delete-personal-session'].includes(request.body?.action))) {
      response.setHeader?.('Cache-Control', 'private, no-store')
      if (role !== 'swimmer') return sendJson(response, 403, { error: 'Öppna din egen simmarprofil för att hantera egna pass.' })
      const profile = await getSessionProfile(request)
      if (!profile) return sendJson(response, 403, { error: 'Logga in på din simmarprofil.' })
      try {
        return sendJson(response, 200, request.method === 'GET'
          ? await loadPersonalTraining(profile.id, String(request.query.start || ''), String(request.query.end || ''))
          : await savePersonalTraining(profile.id, request.body))
      } catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
    }
    if (request.query?.taperKollen === 'true') {
      response.setHeader?.('Cache-Control', 'private, no-store')
      const actor = coachFromRequest(request)
      if (role !== 'coach' || !actor || !isTimeId(actor.sub)) return sendJson(response, 403, { error: 'Toppningskollen är endast för personliga tränarkonton.' })
      const saving = request.method === 'POST' && request.body?.action === 'save-taper-goal'
      if (request.method !== 'GET' && !saving) return sendJson(response, 405, { error: 'Åtgärden stöds inte för Toppningskollen.' })
      const profileId = String(request.query.profileId || '')
      if (!isTimeId(profileId)) return sendJson(response, 400, { error: 'Välj en giltig simmare.' })
      const found = await supabaseRequest(`profiles?id=eq.${profileId}&active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&select=id,training_group&limit=1`)
      if (!found.ok) return sendJson(response, 503, { error: 'Simmaren kunde inte kontrolleras.' })
      const profile = (await found.json())[0]
      if (!profile) return sendJson(response, 404, { error: 'Simmarprofilen är inte aktiv och godkänd.' })
      try {
        if (!saving) return sendJson(response, 200, await loadTaperKollen(profile, stockholmDate()))
        const goal = await saveTaperGoal(profileId, actor.sub, request.body.goal)
        await writeAuditLog(request, { eventType: 'coach_taper_goal', role: 'coach', profileId, details: { goalRevisionId: goal.id, actorAccountId: actor.sub } })
        return sendJson(response, 201, { goal })
      } catch (error) { return sendJson(response, error.status || 503, { error: error.message }) }
    }
    if (request.query?.formKollen === 'true') {
      response.setHeader?.('Cache-Control', 'private, no-store')
      const saving = request.method === 'POST' && request.body?.action === 'save-form-context'
      if (request.method !== 'GET' && !saving) return sendJson(response, 405, { error: 'Åtgärden stöds inte för Formkollen.' })
      if (!['coach', 'swimmer'].includes(role)) return sendJson(response, 403, { error: 'Logga in för att se Formkollen.' })
      if (saving && role !== 'coach') return sendJson(response, 403, { error: 'Endast en tränare kan spara tränaruppgifter.' })
      let profileId = String(request.query.profileId || '')
      if (role === 'coach') {
        const coach = coachFromRequest(request)
        if (!coach || !isTimeId(coach.sub)) return sendJson(response, 403, { error: 'Logga in med ditt personliga tränarkonto.' })
      } else {
        const own = await getSessionProfile(request)
        if (!own || (profileId && profileId !== own.id)) return sendJson(response, 403, { error: 'Du kan bara se din egen Formkoll.' })
        profileId = own.id
      }
      if (!isTimeId(profileId)) return sendJson(response, 400, { error: 'Välj en simmare.' })
      const found = await supabaseRequest(`profiles?id=eq.${profileId}&active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&select=id,training_group&limit=1`)
      if (!found.ok) return sendJson(response, 502, { error: 'Simmaren kunde inte hämtas.' })
      const profile = (await found.json())[0]
      if (!profile) return sendJson(response, 404, { error: 'Simmarprofilen ingår inte i underlaget.' })
      if (saving) {
        let context
        try { context = normalizeFormContext(request.body.context, stockholmDate()) } catch (error) { return sendJson(response, 400, { error: error.message }) }
        try {
          const observation = await saveCoachFormContext(profileId, coachFromRequest(request).sub, context, stockholmDate())
          await writeAuditLog(request, { eventType: 'coach_form_observation', role: 'coach', profileId, details: { observationId: observation.id, actorAccountId: coachFromRequest(request).sub } })
          return sendJson(response, 201, { observation })
        } catch (error) { return sendJson(response, 503, { error: error.message }) }
      }
      try { return sendJson(response, 200, await loadFormKollen(profile, stockholmDate(), supabaseRequest, { includeCoachContext: role === 'coach' })) } catch (error) { return sendJson(response, 502, { error: error.message }) }
    }
    if (request.query?.periodization === 'true') {
      response.setHeader?.('Cache-Control', 'private, no-store')
      if (request.method !== 'GET') return sendJson(response, 405, { error: 'Periodisering kan bara läsas.' })
      if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan se periodisering i simmarkortet.' })
      const coach = coachFromRequest(request)
      if (!coach || !isTimeId(coach.sub)) return sendJson(response, 403, { error: 'Logga in med ditt personliga tränarkonto.' })
      const membership = await supabaseRequest(`coach_accounts?id=eq.${coach.sub}&status=eq.active&select=id,role&limit=1`)
      if (!membership.ok) return sendJson(response, 503, { error: 'Tränarbehörigheten kunde inte verifieras.' })
      const account = (await membership.json())[0]
      if (!account || account.role !== coach.role || !['coach', 'head_coach', 'superadmin'].includes(account.role)) return sendJson(response, 403, { error: 'Tränarkontot saknar behörighet.' })
      const profileId = String(request.query.profileId || '')
      if (!isTimeId(profileId)) return sendJson(response, 400, { error: 'Välj en simmare.' })
      const found = await supabaseRequest(`profiles?id=eq.${profileId}&active=eq.true&approval_status=eq.approved&select=id,training_group&limit=1`)
      if (!found.ok) return sendJson(response, 502, { error: 'Simmaren kunde inte hämtas.' })
      const profile = (await found.json())[0]
      if (!profile) return sendJson(response, 404, { error: 'Simmarprofilen är inte tillgänglig.' })
      try { return sendJson(response, 200, await loadPeriodization(profile, stockholmDate())) } catch (error) { return sendJson(response, 502, { error: error.message }) }
    }
    if (request.method === 'GET' && request.query?.traffic === 'true') {
      if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan se gruppens trafikljus.' })
      response.setHeader?.('Cache-Control', 'private, no-store')
      try { return sendJson(response, 200, await loadSwimmerTraffic(stockholmDate())) } catch (error) { return sendJson(response, 502, { error: error.message }) }
    }
    if (request.method === 'GET' && request.query?.coachWeek !== undefined) {
      if (role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan se gruppens veckoplanering.' })
      response.setHeader?.('Cache-Control', 'private, no-store')
      try { return sendJson(response, 200, await loadCoachWeek(String(request.query.coachWeek))) } catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
    }
    if ((request.method === 'GET' && request.query?.swimTimes === 'true') || (request.method === 'POST' && ['save-swim-time', 'delete-swim-time'].includes(request.body?.action))) {
      if (!['swimmer', 'coach'].includes(role)) return sendJson(response, 403, { error: 'Logga in för att använda träningstider.' })
      let profile, coach = null
      if (role === 'coach') {
        // Club-wide coach read/create/update access was explicitly approved by
        // the club owner. Recheck active personal membership on every request;
        // a shared legacy code or suspended/stale coach token is insufficient.
        coach = coachFromRequest(request)
        if (!coach || !isTimeId(coach.sub)) return sendJson(response, 403, { error: 'Logga in med ditt personliga tränarkonto.' })
        const membership = await supabaseRequest(`coach_accounts?id=eq.${coach.sub}&status=eq.active&select=id,role&limit=1`)
        if (!membership.ok) return sendJson(response, 503, { error: 'Tränarbehörigheten kunde inte verifieras.' })
        const account = (await membership.json())[0]
        if (!account || account.role !== coach.role || !['coach', 'head_coach', 'superadmin'].includes(account.role)) return sendJson(response, 403, { error: 'Tränarkontot saknar behörighet.' })
        if (request.method === 'POST' && request.body.action === 'delete-swim-time') return sendJson(response, 403, { error: 'Simmaren kan ta bort sina egna tider. Tränaren kan lägga till och rätta tider.' })
        const profileId = String((request.method === 'GET' ? request.query.profileId : request.body.profileId) || '')
        if (!isTimeId(profileId)) return sendJson(response, 400, { error: 'Välj en simmare.' })
        const found = await supabaseRequest(`profiles?id=eq.${profileId}&active=eq.true&approval_status=eq.approved&select=id,training_group&limit=1`)
        if (!found.ok) return sendJson(response, 502, { error: 'Simmaren kunde inte hämtas.' })
        profile = (await found.json())[0]
      } else profile = await getSessionProfile(request)
      if (!profile) return sendJson(response, 403, { error: 'Simmarprofilen är inte tillgänglig.' })
      try {
        if (request.method === 'GET') return sendJson(response, 200, await loadSwimTimes(profile.id, String(request.query.start || ''), String(request.query.end || '')))
        if (request.body.action === 'delete-swim-time') {
          await deleteSwimTime(profile.id, request.body.id)
          await writeAuditLog(request, { eventType: 'training_time_delete', role, profileId: profile.id, details: { timeId: request.body.id } })
          return sendJson(response, 200, { ok: true })
        }
        const time = await saveSwimTime(profile, request.body)
        await writeAuditLog(request, { eventType: request.body.id ? 'training_time_update' : 'training_time_create', role, profileId: profile.id, details: { timeId: time.id, ...(coach ? { coachAccountId: coach.sub } : {}) } })
        return sendJson(response, request.body.id ? 200 : 201, { time })
      } catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
    }
    if ((request.method === 'GET' && request.query?.diary === 'true') || (request.method === 'POST' && request.body?.action === 'diary-reflection')) {
      if (role !== 'swimmer') return sendJson(response, 403, { error: 'Öppna din egen simmarvy för att använda träningsdagboken.' })
      const profile = await getSessionProfile(request)
      if (!profile) return sendJson(response, 403, { error: 'Logga in på din simmarprofil.' })
      response.setHeader?.('Cache-Control', 'private, no-store')
      if (request.method === 'POST') {
        try { return sendJson(response, 200, { reflection: await saveDiaryReflection(profile, request.body) }) } catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
      }
      const start = String(request.query.start || ''), end = String(request.query.end || '')
      const { view } = request.query
      if (view === 'day' && start !== end) return sendJson(response, 400, { error: 'Välj en dag för att visa passdetaljer.' })
      try {
        const data = await loadTrainingDiary(profile, start, end, view === 'day'
          ? { includeComparison: false, includeGoals: false } : { overview: view === 'overview' })
        return sendJson(response, 200, view === 'day'
          ? { entries: data.entries, reflectionsAvailable: data.reflectionsAvailable, warnings: data.warnings } : data)
      } catch (error) { return sendJson(response, /Välj/.test(error.message) ? 400 : 502, { error: error.message }) }
    }
    if (request.method === 'GET') {
      if (role === 'coach') return sendJson(response, 200, await loadTraining())
      const profile = await getSessionProfile(request)
      if (!profile) return sendJson(response, 403, { error: 'Träningsplanering visas bara för profiler.' })
      return sendJson(response, 200, await loadTraining(profile.id, { summary: request.query?.summary === 'true' }))
    }

    if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed' })
    const action = request.body?.action
    const programType = request.body?.type ?? 'strength'
    const typedProgramActions = ['save-strength-import', 'create-strength-from-library', 'save-strength-images', 'assign', 'archive-program', 'delete-program', 'update-program']
    if (typedProgramActions.includes(action) && !validProgramType(programType)) return sendJson(response, 400, { error: 'Välj styrka eller landträning.' })
    if ((typedProgramActions.includes(action) || action === 'create-program') && programType === 'dryland' && role !== 'coach') return sendJson(response, 403, { error: 'Endast tränare kan hantera landträningsprogram.' })
    if (role === 'coach' && (typedProgramActions.includes(action) && programType === 'dryland' || action === 'create-program' && request.body.type === 'dryland')) {
      try { await authorizeDrylandCoach(request, action !== 'assign') } catch (error) { return sendJson(response, error.status || 503, { error: error.message }) }
    }
    if (action === 'log-dryland-pass' && role !== 'swimmer') return sendJson(response, 403, { error: 'Logga in på din egen simmarprofil för att registrera landträning.' })
    const coachAccount = role === 'coach' ? coachFromRequest(request) : null
    // The legacy shared coach code has no account role attached. Keep it
    // backwards compatible, while signed-in ordinary coaches cannot manage
    // the shared strength-program library.
    const canManageStrengthPrograms = !coachAccount || ['head_coach', 'superadmin'].includes(coachAccount.role)

    if (role !== 'coach') {
      const profile = await getSessionProfile(request)
      if (!profile) return sendJson(response, 403, { error: 'Logga in på din profil.' })
      if (action === 'log-dryland-pass') {
        try { return sendJson(response, 201, { log: await saveDrylandLog(profile.id, request.body) }) } catch (error) { return sendJson(response, error.status || 502, { error: error.message }) }
      }
      if (action === 'season-goal') {
        return sendJson(response, 403, { error: 'Tränaren sätter simmålet i dialog med simmaren.' })
        /* Kept below as documentation of the original validation contract. */
        const target = Number(request.body.target)
        const title = String(request.body.title || 'Mitt simmål').trim()
        const startDate = String(request.body.startDate || '')
        const endDate = String(request.body.endDate || '')
        const reflection = String(request.body.reflection || '').trim()
        if (!Number.isInteger(target) || target < 1 || target > 14 || !title || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate || reflection.length > 1000) return sendJson(response, 400, { error: 'Kontrollera ditt simmål.' })
        await supabaseRequest(`season_swim_goals?profile_id=eq.${profile.id}&active=eq.true`, { method: 'PATCH', body: JSON.stringify({ active: false }) })
        const result = await supabaseRequest('season_swim_goals', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ profile_id: profile.id, title, target_sessions_per_week: target, start_date: startDate, end_date: endDate, reflection: reflection || null }) })
        if (!result.ok) throw new Error(`Season goal insert failed: ${result.status} ${await result.text()}`)
        return sendJson(response, 201, { goal: mapSeasonGoal((await result.json())[0]) })
      }
      if (action === 'complete-program') {
        const assignment = await findAssignment(String(request.body.assignmentId || ''))
        if (!assignment || assignment.profile_id !== profile.id) return sendJson(response, 403, { error: 'Programmet tillhör inte din profil.' })
        const type = assignment.training_programs?.program_type
        if (!['strength', 'dryland'].includes(type)) return sendJson(response, 400, { error: 'Ogiltig programtyp.' })
        if (type === 'dryland' && assignment.removed_at) return sendJson(response, 403, { error: 'Landträningsprogrammet är inte längre tilldelat dig.' })
        const result = await supabaseRequest('personal_training_sessions', { method: 'POST', body: JSON.stringify({ profile_id: profile.id, activity_type: type, session_slot: type, session_date: stockholmDate(), source: 'program' }) })
        if (!result.ok && result.status !== 409) throw new Error(`Program completion failed: ${result.status}`)
        return sendJson(response, 201, { ok: true })
      }
      if (action === 'log-strength-pass') {
        const assignment = await findAssignment(String(request.body.assignmentId || ''))
        const passNumber = Number(request.body.passNumber)
        const sessionDate = String(request.body.sessionDate || stockholmDate())
        const weights = request.body.weights && typeof request.body.weights === 'object' && !Array.isArray(request.body.weights) ? request.body.weights : {}
        if (!assignment || assignment.profile_id !== profile.id) return sendJson(response, 403, { error: 'Programmet tillhör inte din profil.' })
        if (assignment.training_programs?.program_type !== 'strength' || !Number.isInteger(passNumber) || passNumber < 1 || passNumber > 5 || !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || sessionDate > stockholmDate()) return sendJson(response, 400, { error: 'Kontrollera passet och datumet.' })
        const safeWeights = Object.fromEntries(Object.entries(weights).slice(0, 40).map(([key, value]) => [String(key).slice(0, 120), String(value).trim().slice(0, 40)]).filter(([, value]) => value))
        const previousResult = await supabaseRequest(`strength_program_logs?assignment_id=eq.${assignment.id}&pass_number=eq.${passNumber}&session_date=lt.${sessionDate}&select=session_date,weights&order=session_date.desc&limit=1`)
        const previousLog = previousResult.ok ? (await previousResult.json())[0] : null
        const result = await supabaseRequest('strength_program_logs?on_conflict=assignment_id,pass_number,session_date', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ assignment_id: assignment.id, profile_id: profile.id, pass_number: passNumber, session_date: sessionDate, weights: safeWeights, notes: String(request.body.notes || '').trim().slice(0, 1000) || null, completed_at: new Date().toISOString() }) })
        if (!result.ok) throw new Error(`Strength log failed: ${result.status}`)
        const improvements = Object.entries(safeWeights).map(([exercise, value]) => {
          const before = comparableStrengthValue(previousLog?.weights?.[exercise]); const after = comparableStrengthValue(value)
          return before && after && before.unit === after.unit && after.value > before.value ? { exercise, before: String(previousLog.weights[exercise]), after: String(value) } : null
        }).filter(Boolean).slice(0, 6)
        if (improvements.length) {
          const details = encodeURIComponent(improvements.map((item) => `${item.exercise}|${item.before}|${item.after}`).join('~'))
          await awardPoints(profile.id, 'strength_progress', 3, `strength_progress:${sessionDate}:${passNumber}:${details}`)
        }
        const session = await supabaseRequest('personal_training_sessions', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ profile_id: profile.id, activity_type: 'strength', session_slot: 'strength', session_date: sessionDate, source: 'program' }) })
        if (!session.ok && session.status !== 409) throw new Error(`Strength session failed: ${session.status}`)
        return sendJson(response, 201, { ok: true, log: (await result.json())[0] || null })
      }
      if (action === 'toggle-session') {
        const date = String(request.body.date || ''), slot = String(request.body.slot || '')
        const slots = { morning_swim: 'swim', afternoon_swim: 'swim', strength: 'strength', dryland: 'dryland' }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !slots[slot] || date < currentWeekStart() || date > stockholmDate()) return sendJson(response, 400, { error: 'Du kan bara registrera pass under den pågående veckan.' })
        const filter = `profile_id=eq.${profile.id}&session_date=eq.${date}&session_slot=eq.${slot}`
        let addedSessionId = null
        if (request.body.completed === true) {
          const existing = await supabaseRequest(`personal_training_sessions?${filter}&select=id&limit=1`)
          if (!existing.ok) throw new Error('Session lookup failed')
          if (!(await existing.json()).length) {
            const result = await supabaseRequest('personal_training_sessions?select=id', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ profile_id: profile.id, activity_type: slots[slot], session_slot: slot, session_date: date, source: 'manual' }) })
            if (!result.ok && result.status !== 409) throw new Error(`Session insert failed: ${result.status}`)
            if (result.ok) addedSessionId = (await result.json())[0]?.id ?? null
          }
        } else {
          const result = await supabaseRequest(`personal_training_sessions?${filter}`, { method: 'DELETE' })
          if (!result.ok) throw new Error(`Session delete failed: ${result.status}`)
        }
        return sendJson(response, 200, { ok: true, addedSessionId, message: request.body.completed === true && request.body.skipCheer !== true ? await trainingCheer(profile.id, slot) : null })
      }
      if (action === 'toggle-plan') {
        const date = String(request.body.date || ''), slot = String(request.body.slot || ''), weekStart = planningWeekStart(date, stockholmDate())
        if (!weekStart || !['morning_swim', 'afternoon_swim', 'strength', 'dryland'].includes(slot)) return sendJson(response, 400, { error: 'Planeringen kan ändras från idag till och med söndag nästa vecka.' })
        const filter = `profile_id=eq.${profile.id}&planned_date=eq.${date}&session_slot=eq.${slot}`
        if (request.body.planned === true) {
          const result = await supabaseRequest('planned_training_sessions', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ profile_id: profile.id, week_start: weekStart, planned_date: date, session_slot: slot }) })
          if (!result.ok && result.status !== 409) throw new Error(`Plan insert failed: ${result.status}`)
        } else {
          const result = await supabaseRequest(`planned_training_sessions?${filter}`, { method: 'DELETE' })
          if (!result.ok) throw new Error(`Plan delete failed: ${result.status}`)
          return sendJson(response, 200, { ok: true, message: 'Planeringen är uppdaterad.' })
        }
        const planned = await supabaseRequest(`planned_training_sessions?profile_id=eq.${profile.id}&week_start=eq.${weekStart}&select=*`)
        if (!planned.ok) throw new Error('Plan lookup failed')
        const plannedDays = new Set((await planned.json()).filter(item => item.personal_details?.wasPlanned !== false).map((item) => item.planned_date)).size
        let message = plannedDays >= 3 ? `Bra planerat! Du har en plan för ${plannedDays} dagar den här veckan. 🗓️` : `Veckoplan: ${plannedDays} dagar planerade.`
        if (plannedDays >= 3) {
          const sourceKey = `planning:${profile.id}:${weekStart}`
          const existing = await supabaseRequest(`point_events?profile_id=eq.${profile.id}&event_type=eq.planning_weekly_goal&source_key=eq.${sourceKey}&select=id&limit=1`)
          if (existing.ok && !(await existing.json()).length) { await awardPoints(profile.id, 'planning_weekly_goal', 2, sourceKey); await awardArtifact(profile.id, 'proactive'); message = `${message} +2 poäng för proaktiv planering! ✨` }
        }
        return sendJson(response, 200, { ok: true, message })
      }
      if (action === 'submit-program-goal') {
        const result = await supabaseRequest(`program_goals?id=eq.${request.body.goalId}&status=in.(active,continue)&select=assignment_id&limit=1`)
        if (!result.ok) throw new Error('Program goal lookup failed')
        const [goal] = await result.json()
        const assignment = goal ? await findAssignment(goal.assignment_id) : null
        if (!assignment || assignment.profile_id !== profile.id) return sendJson(response, 403, { error: 'Målet tillhör inte din profil.' })
        await supabaseRequest(`program_goals?id=eq.${request.body.goalId}`, { method: 'PATCH', body: JSON.stringify({ status: 'submitted', submitted_at: new Date().toISOString() }) })
        return sendJson(response, 200, { ok: true })
      }
      return sendJson(response, 400, { error: 'Okänd åtgärd.' })
    }

    if (action === 'save-strength-import') {
      if (!['head_coach', 'superadmin'].includes(coachFromRequest(request)?.role)) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan spara importerade styrkeprogram.' })
      if (request.body.reviewed !== true) return sendJson(response, 400, { error: 'Granska programmet innan du sparar det.' })
      const draft = normalizeStrengthDraft(request.body.draft)
      const issues = validateStrengthDraft(draft)
      if (issues.length) return sendJson(response, 422, { error: issues.join(' '), issues })
      const references = draftExerciseImages(draft)
      let images
      try { images = await resolveExerciseImages(coachFromRequest(request).sub, references) } catch (error) { return sendJson(response, 422, { error: error.message }) }
      const result = await supabaseRequest('training_programs', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ program_type: programType, title: draft.title, description: draft.description, content: strengthDraftContent(draft), start_date: stockholmDate(), ...(images.length ? { exercise_images: images } : {}) }) })
      if (!result.ok) throw new Error('Strength import save failed')
      return sendJson(response, 201, { program: mapProgram((await result.json())[0]) })
    }
    if (action === 'create-strength-from-library') {
      if (!canManageStrengthPrograms) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan skapa styrkeprogram.' })
      const title = String(request.body.title || '').trim()
      const description = String(request.body.description || '').trim()
      const requestedPasses = request.body.passes
      if (!title || title.length > 100 || !description || description.length > 1000 || !Array.isArray(requestedPasses) || requestedPasses.length < 1 || requestedPasses.length > 5) return sendJson(response, 422, { error: 'Ange namn, beskrivning och 1–5 pass.' })
      const selections = requestedPasses.flatMap((pass) => Array.isArray(pass?.exercises) ? pass.exercises : [])
      const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      const validSelection = (item) => item && typeof item.prescription === 'string' && item.prescription.length <= 160 && !/[\r\n]/.test(item.prescription) && (item.kind === 'custom'
        ? typeof item.name === 'string' && !!item.name.trim() && item.name.length <= 150 && !/[\r\n]/.test(item.name) && typeof item.instructions === 'string' && item.instructions.length <= 1000 && (!item.imageId || idPattern.test(item.imageId)) && (item.imageInstructions == null || typeof item.imageInstructions === 'string' && item.imageInstructions.length <= 2000)
        : item.kind == null && idPattern.test(item.sourceProgramId || '') && Number.isInteger(item.passNumber) && Number.isInteger(item.exerciseIndex) && item.exerciseIndex >= 0 && item.exerciseIndex <= 100 && typeof item.exerciseName === 'string' && !!item.exerciseName.trim() && item.exerciseName.length <= 150)
      if (requestedPasses.some((pass) => !pass || typeof pass.title !== 'string' || !pass.title.trim() || pass.title.length > 100 || !Array.isArray(pass.exercises) || pass.exercises.length < 1 || pass.exercises.length > 30) || selections.some((item) => !validSelection(item))) return sendJson(response, 422, { error: 'Kontrollera pass, övningar och dosering.' })
      const sourceIds = [...new Set(selections.filter((item) => item.kind !== 'custom').map((item) => item.sourceProgramId))]
      let sourcePrograms = []
      if (sourceIds.length) {
        const lookup = await supabaseRequest(`training_programs?id=in.(${sourceIds.join(',')})&program_type=eq.${programType}&active=eq.true&select=id,title,content,exercise_images`)
        if (!lookup.ok) throw new Error('Strength exercise source lookup failed')
        sourcePrograms = await lookup.json()
      }
      const sources = new Map(sourcePrograms.map((program) => [program.id, program]))
      const sourceImages = [...sources.values()].flatMap((program) => Array.isArray(program.exercise_images) ? program.exercise_images : [])
      const passes = []
      for (const requestedPass of requestedPasses) {
        const exercises = []
        for (const selection of requestedPass.exercises) {
          if (selection.kind === 'custom') {
            exercises.push({ name: selection.name.trim(), prescription: selection.prescription.trim(), instructions: selection.instructions.trim(), ...(selection.imageId ? { imageId: selection.imageId, imageInstructions: (selection.imageInstructions || '').trim() } : {}) })
            continue
          }
          const source = sources.get(selection.sourceProgramId)
          const sourcePass = source && strengthPasses(source).find((pass) => pass.passNumber === selection.passNumber)
          const exercise = sourcePass && strengthExercises(sourcePass.content)[selection.exerciseIndex]
          if (!exercise || exercise.name !== selection.exerciseName) return sendJson(response, 422, { error: 'En vald övning saknas eller källprogrammet har ändrats. Ladda om sidan och välj övningen igen.' })
          const image = source.exercise_images?.find((item) => item.passNumber === selection.passNumber && item.exerciseIndex === selection.exerciseIndex && item.exerciseName === exercise.name)
          exercises.push({ name: exercise.name, prescription: selection.prescription.trim(), instructions: exercise.instructions, ...(image?.imageId ? { imageId: image.imageId, imageInstructions: image.imageInstructions || '' } : {}) })
        }
        passes.push({ title: requestedPass.title.trim(), exercises })
      }
      const draft = normalizeStrengthDraft({ title, description, passes })
      const issues = validateStrengthDraft(draft)
      if (issues.length) return sendJson(response, 422, { error: issues.join(' '), issues })
      let images
      try {
        const references = draftExerciseImages(draft)
        const customPositions = new Set(requestedPasses.flatMap((pass, passIndex) => pass.exercises.flatMap((exercise, exerciseIndex) => exercise.kind === 'custom' ? [`${passIndex + 1}:${exerciseIndex}`] : [])))
        const isCustom = (image) => customPositions.has(`${image.passNumber}:${image.exerciseIndex}`)
        const [inherited, own] = await Promise.all([
          resolveExerciseImages(coachAccount?.sub || '', references.filter((image) => !isCustom(image)), sourceImages),
          resolveExerciseImages(coachAccount?.sub || '', references.filter(isCustom)),
        ])
        images = [...inherited, ...own]
      } catch (error) { return sendJson(response, 422, { error: error.message }) }
      const result = await supabaseRequest('training_programs', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ program_type: programType, title, description, content: strengthDraftContent(draft), start_date: stockholmDate(), ...(images.length ? { exercise_images: images } : {}) }) })
      if (!result.ok) throw new Error('Strength library program save failed')
      return sendJson(response, 201, { program: mapProgram((await result.json())[0]) })
    }
    if (action === 'save-strength-images') {
      const account = coachFromRequest(request)
      if (!['head_coach', 'superadmin'].includes(account?.role)) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan ändra övningsbilder.' })
      if (request.body.reviewed !== true || !Array.isArray(request.body.images)) return sendJson(response, 400, { error: 'Granska övningsbilderna innan du sparar.' })
      const programId = encodeURIComponent(String(request.body.programId || ''))
      const lookup = await supabaseRequest(`training_programs?id=eq.${programId}&program_type=eq.${programType}&select=*&limit=1`)
      const program = lookup.ok ? (await lookup.json())[0] : null
      if (!program) return sendJson(response, 404, { error: 'Programmet kunde inte hittas.' })
      const passes = strengthPasses(program)
      const seen = new Set()
      for (const image of request.body.images) {
        const pass = passes.find((pass) => pass.passNumber === image.passNumber)
        const exercise = pass && Number.isInteger(image.exerciseIndex) ? strengthExercises(pass.content)[image.exerciseIndex] : null
        const position = `${image.passNumber}:${image.exerciseIndex}`
        if (!exercise || exercise.name !== image.exerciseName || seen.has(position)) return sendJson(response, 422, { error: 'Programmet har ändrats eller en bild ligger på fel övning. Öppna programmet igen.' })
        seen.add(position)
      }
      let images
      try { images = await resolveExerciseImages(account.sub, request.body.images, program.exercise_images || []) } catch (error) { return sendJson(response, 422, { error: error.message }) }
      const result = await supabaseRequest(`training_programs?id=eq.${programId}&program_type=eq.${programType}`, { method: 'PATCH', body: JSON.stringify({ exercise_images: images, updated_at: new Date().toISOString() }) })
      if (!result.ok) return sendJson(response, 422, { error: 'Bilderna kunde inte sparas. Kontrollera att migration 086 är körd.' })
      return sendJson(response, 200, { ok: true })
    }
    if (action === 'create-program') {
      const type = String(request.body.type || '')
      if (type === 'strength' && !canManageStrengthPrograms) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan skapa styrkeprogram.' })
      const title = String(request.body.title || '').trim(), description = String(request.body.description || '').trim(), content = String(request.body.content || '').trim()
      const startDate = String(request.body.startDate || ''), endDate = request.body.endDate || null
      const profileIds = [...new Set(Array.isArray(request.body.profileIds) ? request.body.profileIds : [])]
      if (!['strength', 'dryland'].includes(type) || !title || title.length > 100 || !description || description.length > 1000 || !content || content.length > 5000 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || (endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate)) || !profileIds.length) return sendJson(response, 400, { error: 'Kontrollera programmet och välj minst en simmare.' })
      const programResult = await supabaseRequest('training_programs', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ program_type: type, title, description, content, start_date: startDate, end_date: endDate }) })
      if (!programResult.ok) throw new Error(`Program insert failed: ${programResult.status} ${await programResult.text()}`)
      const [program] = await programResult.json()
      if (profileIds.length) {
        const assignmentResult = await supabaseRequest('program_assignments', { method: 'POST', body: JSON.stringify(profileIds.map((profileId) => ({ program_id: program.id, profile_id: profileId }))) })
        if (!assignmentResult.ok) throw new Error(`Program assignment failed: ${assignmentResult.status}`)
      }
      return sendJson(response, 201, { program: mapProgram(program) })
    }
    if (action === 'cross-goals') {
      const profileId = String(request.body.profileId || ''), strength = Number(request.body.strengthTarget), dryland = Number(request.body.drylandTarget)
      if (!profileId || !Number.isInteger(strength) || strength < 0 || strength > 7 || !Number.isInteger(dryland) || dryland < 0 || dryland > 7) return sendJson(response, 400, { error: 'Målen ska vara mellan 0 och 7 pass per vecka.' })
      const startDate = addDays(currentWeekStart(), 7), previousEnd = addDays(startDate, -1)
      const closeResult = await supabaseRequest(`cross_training_goals?profile_id=eq.${profileId}&start_date=lt.${startDate}&end_date=is.null`, { method: 'PATCH', body: JSON.stringify({ end_date: previousEnd }) })
      if (!closeResult.ok) throw new Error('Cross goal close failed')
      const result = await supabaseRequest('cross_training_goals?on_conflict=profile_id,start_date', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ profile_id: profileId, strength_sessions_per_week: strength, dryland_sessions_per_week: dryland, start_date: startDate, end_date: null }) })
      if (!result.ok) throw new Error(`Cross goal insert failed: ${result.status}`)
      return sendJson(response, 201, { ok: true, startDate })
    }
    if (action === 'coach-season-goal') {
      const profileId = String(request.body.profileId || ''), target = Number(request.body.target)
      const title = String(request.body.title || 'Mitt simmål').trim(), startDate = String(request.body.startDate || stockholmDate()), endDate = String(request.body.endDate || swimGoalEndDate(startDate)), reflection = String(request.body.reflection || '').trim()
      if (!profileId || !Number.isInteger(target) || target < 1 || target > 14 || !title || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate || reflection.length > 1000) return sendJson(response, 400, { error: 'Kontrollera simmålet.' })
      const closeResult = await supabaseRequest(`season_swim_goals?profile_id=eq.${profileId}&active=eq.true`, { method: 'PATCH', body: JSON.stringify({ active: false }) })
      if (!closeResult.ok) throw new Error('Season goal close failed')
      const result = await supabaseRequest('season_swim_goals', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ profile_id: profileId, title, target_sessions_per_week: target, start_date: startDate, end_date: endDate, reflection: reflection || null }) })
      if (!result.ok) throw new Error(`Season goal insert failed: ${result.status}`)
      return sendJson(response, 201, { goal: mapSeasonGoal((await result.json())[0]) })
    }
    if (action === 'assign') {
      const programId = String(request.body.programId || ''), profileId = String(request.body.profileId || '')
      if (programType === 'dryland') {
        if (![programId, profileId].every((value) => /^[0-9a-f-]{36}$/i.test(value))) return sendJson(response, 400, { error: 'Välj en simmare och ett landträningsprogram.' })
        const assigned = await supabaseRequest('rpc/assign_dryland_program', { method: 'POST', body: JSON.stringify({ p_profile_id: profileId, p_program_id: programId }) })
        if (!assigned.ok) return sendJson(response, 503, { error: 'Programmet kunde inte tilldelas. Kontrollera simmaren, programmet och SQL 111_dryland_program_logs.' })
        return sendJson(response, 201, { ok: true })
      }
      const programResult = await supabaseRequest(`training_programs?id=eq.${encodeURIComponent(programId)}&program_type=eq.${programType}&active=eq.true&select=id,program_type&limit=1`)
      if (!programResult.ok || !(await programResult.json()).length) return sendJson(response, 404, { error: 'Programmet finns inte eller är arkiverat.' })
      const existing = await supabaseRequest(`program_assignments?profile_id=eq.${encodeURIComponent(profileId)}&removed_at=is.null&select=id,training_programs!inner(program_type)`)
      if (!existing.ok) throw new Error('Existing assignment lookup failed')
      const oldStrength = (await existing.json()).filter((item) => item.training_programs?.program_type === programType)
      if (oldStrength.length) await Promise.all(oldStrength.map((item) => supabaseRequest(`program_assignments?id=eq.${encodeURIComponent(item.id)}`, { method: 'PATCH', body: JSON.stringify({ removed_at: new Date().toISOString() }) })))
      const result = await supabaseRequest('program_assignments?on_conflict=program_id,profile_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ program_id: programId, profile_id: profileId, removed_at: null }) })
      if (!result.ok) throw new Error(`Assignment failed: ${result.status}`)
      return sendJson(response, 201, { ok: true })
    }
    if (action === 'remove-assignment') {
      const assignmentId = String(request.body.assignmentId || '')
      if (!assignmentId) return sendJson(response, 400, { error: 'Tilldelningen saknas.' })
      const assignment = await findAssignment(assignmentId)
      if (!assignment) return sendJson(response, 404, { error: 'Tilldelningen finns inte.' })
      if (assignment.training_programs?.program_type === 'dryland') {
        try { await authorizeDrylandCoach(request) } catch (error) { return sendJson(response, error.status || 503, { error: error.message }) }
      }
      const result = await supabaseRequest(`program_assignments?id=eq.${encodeURIComponent(assignmentId)}`, { method: 'PATCH', body: JSON.stringify({ removed_at: new Date().toISOString() }) })
      if (!result.ok) throw new Error(`Assignment removal failed: ${result.status}`)
      return sendJson(response, 200, { ok: true })
    }
    if (action === 'archive-program') {
      if (!canManageStrengthPrograms) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan arkivera styrkeprogram.' })
      const programId = String(request.body.programId || '')
      if (!programId) return sendJson(response, 400, { error: 'Programmet saknas.' })
      const result = await supabaseRequest(`training_programs?id=eq.${encodeURIComponent(programId)}&program_type=eq.${programType}`, { method: 'PATCH', body: JSON.stringify({ active: false, updated_at: new Date().toISOString() }) })
      if (!result.ok) throw new Error(`Program archive failed: ${result.status}`)
      return sendJson(response, 200, { ok: true })
    }
    if (action === 'delete-program') {
      if (!canManageStrengthPrograms) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan radera styrkeprogram.' })
      const programId = String(request.body.programId || '')
      if (!programId) return sendJson(response, 400, { error: 'Programmet saknas.' })
      const assignmentsResult = await supabaseRequest(`program_assignments?program_id=eq.${encodeURIComponent(programId)}&removed_at=is.null&select=id&limit=1`)
      if (!assignmentsResult.ok) throw new Error('Assignment lookup failed')
      if ((await assignmentsResult.json()).length) return sendJson(response, 409, { error: 'Programmet används fortfarande av en eller flera simmare. Ta bort tilldelningarna först.' })
      const logsResult = await supabaseRequest(`${programType === 'dryland' ? 'dryland_program_logs' : 'strength_program_logs'}?assignment_id=is.not.null&select=id,program_assignments!inner(program_id)&program_assignments.program_id=eq.${encodeURIComponent(programId)}&limit=1`)
      if (!logsResult.ok) return sendJson(response, 503, { error: 'Träningshistoriken kunde inte kontrolleras. Programmet har inte raderats.' })
      if ((await logsResult.json()).length) return sendJson(response, 409, { error: 'Programmet har träningshistorik och kan inte raderas permanent. Arkivera det i stället.' })
      const result = await supabaseRequest(`training_programs?id=eq.${encodeURIComponent(programId)}&program_type=eq.${programType}`, { method: 'DELETE' })
      if (!result.ok) throw new Error(`Program deletion failed: ${result.status}`)
      return sendJson(response, 200, { ok: true })
    }
    if (action === 'update-program') {
      if (!canManageStrengthPrograms) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan redigera styrkeprogram.' })
      const programId = String(request.body.programId || ''), title = String(request.body.title || '').trim(), description = String(request.body.description || '').trim(), content = String(request.body.content || '').trim()
      if (!programId || !title || title.length > 100 || !description || description.length > 1000 || !content || content.length > 5000) return sendJson(response, 400, { error: 'Kontrollera programmets namn, beskrivning och innehåll.' })
      const result = await supabaseRequest(`training_programs?id=eq.${encodeURIComponent(programId)}&program_type=eq.${programType}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ title, description, content, updated_at: new Date().toISOString() }) })
      if (!result.ok) throw new Error(`Program update failed: ${result.status}`)
      const [program] = await result.json()
      return sendJson(response, 200, { program: mapProgram(program) })
    }
    if (action === 'program-goal') {
      const points = Number(request.body.rewardPoints), title = String(request.body.title || '').trim(), description = String(request.body.description || '').trim()
      if (![5, 10, 20].includes(points) || !title || !description) return sendJson(response, 400, { error: 'Kontrollera programmålet.' })
      const assignment = await findAssignment(String(request.body.assignmentId || ''))
      if (!assignment) return sendJson(response, 404, { error: 'Tilldelningen finns inte.' })
      const result = await supabaseRequest('program_goals', { method: 'POST', body: JSON.stringify({ assignment_id: request.body.assignmentId, title, description, reward_points: points }) })
      if (!result.ok) throw new Error(`Program goal insert failed: ${result.status}`)
      return sendJson(response, 201, { ok: true })
    }
    if (action === 'review-program-goal') {
      const goalResult = await supabaseRequest(`program_goals?id=eq.${request.body.goalId}&status=eq.submitted&select=*,program_assignments(profile_id)&limit=1`)
      if (!goalResult.ok) throw new Error(`Goal review lookup failed: ${goalResult.status}`)
      const [goal] = await goalResult.json()
      if (!goal) return sendJson(response, 409, { error: 'Målet väntar inte på godkännande.' })
      const approved = request.body.approved === true
      const feedback = String(request.body.feedback || '').trim()
      const result = await supabaseRequest(`program_goals?id=eq.${goal.id}`, { method: 'PATCH', body: JSON.stringify({ status: approved ? 'approved' : 'continue', approved_at: approved ? new Date().toISOString() : null, coach_feedback: feedback || null }) })
      if (!result.ok) throw new Error('Goal review failed')
      if (approved) await awardPoints(goal.program_assignments.profile_id, 'program_goal', goal.reward_points, goal.id)
      return sendJson(response, 200, { ok: true })
    }
    return sendJson(response, 400, { error: 'Okänd åtgärd.' })
  } catch (error) {
    console.error(error)
    return sendJson(response, 500, { error: 'Kunde inte hantera träningsplaneringen.' })
  }
}
import { guardCoachSession } from '../server/coach-session.js'
