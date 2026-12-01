import { coachFromRequest } from './coach-auth.js'
import { writeAuditLog } from './audit.js'
import { sendJson, supabaseRequest } from './supabase.js'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const pageSize = 100
// Leave room for metadata and keep each response comfortably inside the hosting limit.
const pageBytes = 2 * 1024 * 1024
const table = (name, { filter, order = 'id', select = '*' } = {}) => ({ name, filter, order, select })
const profileFields = [
  'id', 'display_name', 'username', 'emoji', 'created_at', 'active', 'approval_status', 'is_test_profile',
  'training_group', 'primary_stroke', 'secondary_stroke', 'tempus_id', 'terms_accepted_at', 'terms_version',
  'assistant_enabled', 'ai_analysis_status', 'flight_record_offer_id', 'flight_record_choice',
  'flight_record_weights', 'flight_record_sleep_goal_minutes', 'flight_record_taper_weight',
  'flight_record_boost_settings', 'flight_record_pb_boost_settings', 'flight_record_presentation',
].join(',')
const eitherParty = id => `or=(sender_profile_id.eq.${id},recipient_profile_id.eq.${id})`
const competitionFields = 'id,title,start_date,end_date,category,location,notes,updated_at'
const workoutFields = 'id,title,focus,distance_meters,duration_minutes,time_of_day,target_groups,alternative_group_id,updated_at'
const publishedFields = `${workoutFields},workout_date,content,note`
const planFields = `${workoutFields},plan_date,activity_type,notes,source_workout_id,calendar_link,location,sync_status,source_competition_id`
const owner = id => `profile_id=eq.${id}`
const exportSections = {
  profile: [
    table('profiles', { filter: id => `id=eq.${id}`, select: profileFields }),
    table('app_settings', { filter: id => `setting_key=eq.game_beta%3A${id}`, order: 'setting_key' }),
  ],
  training: [
    table('responses'),
    table('session_attendance'),
    table('planned_training_sessions'),
    table('personal_training_sessions'),
    table('training_diary_reflections'),
    table('strength_program_logs'),
    table('dryland_program_logs'),
    table('program_assignments', { select: '*,training_programs(id,program_type,title,description,content,start_date,end_date)' }),
    table('training_swim_times'),
  ],
  competitions: [
    table('competition_results'),
    table('competition_entries', { select: `*,competition_events(*),competition_calendar(${competitionFields})` }),
    table('competition_calendar', {
      filter: id => `participant_overrides->>${id}=not.is.null`,
      select: id => `${competitionFields},participant_override:participant_overrides->${id}`,
    }),
    table('planning_week_types', {
      filter: (_id, group) => `group_id=eq.${encodeURIComponent(group || '')}`, order: 'week_start',
    }),
  ],
  form: [
    table('profile_daily_sleep', { order: 'activity_date' }),
    table('profile_daily_illness', { order: 'activity_date' }),
    table('coach_form_observations'),
    table('coach_taper_goals'),
    table('coach_swimmer_notes'),
    table('flight_record_metrics'),
    table('flight_record_scores', { order: 'activity_date,metric_id' }),
    table('ai_insights', { filter: id => `scope_key=eq.${id}` }),
  ],
  goals: [
    table('season_swim_goals'),
    table('cross_training_goals'),
    table('development_goals'),
    table('goal_updates', {
      filter: id => `development_goals.profile_id=eq.${id}`, select: '*,development_goals!inner()',
    }),
    table('program_goals', {
      filter: id => `program_assignments.profile_id=eq.${id}`, select: '*,program_assignments!inner()',
    }),
    table('development_talks', { filter: id => `swimmer_id=eq.${id}` }),
  ],
  messages: [
    table('private_messages', { filter: eitherParty }),
    table('open_chat_messages', { filter: id => `sender_profile_id=eq.${id}` }),
    table('open_chat_engagement', { order: 'message_id' }),
    table('group_pep', { filter: id => `sender_profile_id=eq.${id}` }),
    table('kudos', { filter: eitherParty }),
    table('community_reactions', { filter: id => `actor_key=eq.swimmer%3A${id}` }),
    table('app_feedback'),
    table('app_feedback_messages', { filter: id => `app_feedback.profile_id=eq.${id}`, select: '*,app_feedback!inner()' }),
    table('app_feedback_reads', { filter: id => `reader_role=eq.swimmer&reader_id=eq.${id}`, order: 'feedback_id' }),
  ],
  activity: [
    table('profile_daily_activity', { order: 'activity_date' }),
    table('profile_activity_corrections'),
    table('workout_unlocks', { order: 'workout_date' }),
    table('point_events'),
    table('profile_artifacts', { select: '*,artifact_catalog(*)' }),
    table('reward_emblem_taps', { order: 'request_id' }),
    table('game_scores'),
    table('rally_times', { order: 'track_version' }),
    table('rally_weekly_ghosts', { order: 'week_start,track_version' }),
    table('rally_score_backup', { order: 'game_score_id' }),
    table('coach_activity_feed'),
    table('training_reminder_deliveries', { order: 'reminder_date' }),
    table('audit_logs', { select: 'id,event_type,role,profile_id,status,created_at' }),
    table('ai_usage_logs', {
      filter: id => `or=(profile_id.eq.${id},actor_profile_id.eq.${id})`,
      select: 'id,feature,model,role,profile_id,actor_profile_id,status,prompt_tokens,completion_tokens,total_tokens,created_at',
    }),
  ],
}

async function readContextRows(source, filter, fields, read) {
  const rows = []
  while (true) {
    const result = await read(`${source}?${filter}&select=${fields}&order=id&limit=${pageSize}&offset=${rows.length}`)
    if (!result.ok) throw new Error(source)
    const page = await result.json()
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

function readByIds(source, values, fields, read) {
  const ids = [...new Set(values.filter(id => typeof id === 'string' && uuid.test(id)).map(id => id.toLowerCase()))]
  return ids.length ? readContextRows(source, `id=in.(${ids.join(',')})`, fields, read) : []
}

async function withWorkoutContext(rows, read) {
  const references = rows.map(row => row.workout_reference).filter(Boolean).map(reference => reference.toLowerCase())
  const idsFor = prefix => references.filter(reference => reference.startsWith(prefix)).map(reference => reference.slice(prefix.length))
  const [workouts, plans] = await Promise.all([
    readByIds('daily_workouts', idsFor('workout:'), publishedFields, read),
    readByIds('training_plans', idsFor('plan:'), planFields, read),
  ])
  const byWorkout = new Map(workouts.map(workout => [workout.id, workout]))
  const sourceIds = plans.map(plan => plan.source_workout_id).filter(id => !byWorkout.has(id))
  for (const workout of await readByIds('daily_workouts', sourceIds, publishedFields, read)) byWorkout.set(workout.id, workout)
  const byPlan = new Map(plans.map(plan => [plan.id, {
    ...plan, published_workout: byWorkout.get(plan.source_workout_id) ?? null,
  }]))

  return rows.map(row => {
    if (!row.workout_reference) return row
    const [kind, id] = row.workout_reference.toLowerCase().split(':')
    const workout = kind === 'plan' ? byPlan.get(id) : kind === 'workout' ? byWorkout.get(id) : null
    return { ...row, linked_workout: workout ?? null }
  })
}

async function withTaperCompetition(rows, profileId, read) {
  const competitions = await readByIds('competition_calendar', rows.map(row => row.competition_id),
    `${competitionFields},participant_override:participant_overrides->${profileId}`, read)
  const byId = new Map(competitions.map(row => [row.id, row]))
  return rows.map(row => ({ ...row, linked_competition: byId.get(row.competition_id) ?? null }))
}

export async function readSwimmerExportPage(id, section, cursor, read = supabaseRequest) {
  const sources = exportSections[section]
  const [start, startOffset] = cursor
  const tables = {}
  let bytes = 0

  const result = await read(`profiles?id=eq.${id}&select=id,training_group&limit=1`)
  if (!result.ok) throw new Error('profiles')
  const [profile] = await result.json()
  if (!profile) return null

  for (let index = start; index < sources.length; index++) {
    const { name, filter = owner, order, select } = sources[index]
    const columns = typeof select === 'function' ? select(id) : select
    const rows = tables[name] = []
    let offset = index === start ? startOffset : 0
    while (true) {
      const result = await read(`${name}?${filter(id, profile.training_group)}&select=${columns}&order=${order}&limit=${pageSize}&offset=${offset}`)
      if (!result.ok) throw new Error(name)
      const raw = await result.json()
      let page = raw
      if (name === 'responses' || name === 'personal_training_sessions') page = await withWorkoutContext(raw, read)
      if (name === 'coach_taper_goals') page = await withTaperCompetition(raw, id, read)
      for (const row of page) {
        const size = Buffer.byteLength(JSON.stringify(row)) + 1
        if (size > pageBytes) throw new Error(name)
        if (bytes + size > pageBytes) return { tables, next: `${index}.${offset}` }
        rows.push(row)
        bytes += size
        offset++
      }
      if (page.length < pageSize) break
    }
  }

  return { tables, next: null }
}

// api/profiles verifies the trainer session against the active account first.
export async function handleSwimmerExport(request, response, {
  read = supabaseRequest, actor = coachFromRequest, audit = writeAuditLog,
} = {}) {
  const coach = actor(request)
  if (coach?.role !== 'superadmin' || !coach.sub) return sendJson(response, 403, { error: 'Endast superadmin kan exportera simmardata.' })
  if (request.method !== 'GET') return sendJson(response, 405, { error: 'Metoden stöds inte.' })

  const { profileId, section, cursor = '0.0' } = request.query
  if (typeof profileId !== 'string' || !uuid.test(profileId) || typeof section !== 'string' || !Object.hasOwn(exportSections, section)
    || typeof cursor !== 'string' || !/^\d{1,2}\.\d{1,9}$/.test(cursor)) {
    return sendJson(response, 400, { error: 'Ogiltigt val för export.' })
  }
  const position = cursor.split('.').map(Number)
  if (position[0] >= exportSections[section].length) return sendJson(response, 400, { error: 'Ogiltig fortsättning för export.' })

  try {
    const page = await readSwimmerExportPage(profileId.toLowerCase(), section, position, read)
    if (!page) return sendJson(response, 404, { error: 'Simmarprofilen finns inte.' })
    if (section === 'profile' && cursor === '0.0' && page.tables.profiles.length) {
      await audit(request, { eventType: 'swimmer_data_export', role: 'coach', profileId, details: { coachAccountId: coach.sub } })
    }
    return sendJson(response, 200, page)
  } catch (error) {
    // Don't return upstream errors that can include raw database values.
    const knownSources = [...exportSections[section].map(item => item.name), 'daily_workouts', 'training_plans', 'competition_calendar']
    const source = knownSources.includes(error.message) ? error.message : null
    return sendJson(response, 503, { error: source ? `Exporten avbröts när ”${source}” skulle hämtas.` : 'Dataexporten kunde inte hämtas. Försök igen.' })
  }
}
