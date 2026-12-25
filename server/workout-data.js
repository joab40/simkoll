import { publicCompetitionLogo } from './competition-logo.js'
import { publicPm } from './competition-pm.js'

// An unassigned swimmer only sees activities without a group target.
export const forSwimmer = (groups, profile) => !groups?.length || Boolean(profile?.training_group && groups.includes(profile.training_group))

export function publicWorkout(item, { includeDetails = true } = {}) {
  if (!item) return null
  const workout = { id: item.id, date: item.workout_date, title: item.title, focus: item.focus || '', distanceMeters: item.distance_meters || null, durationMinutes: item.duration_minutes || null, timeOfDay: item.time_of_day || '', targetGroups: item.target_groups || [], alternativeGroupId: item.alternative_group_id || null, updatedAt: item.updated_at }
  return includeDetails ? { ...workout, content: item.content, note: item.note || '' } : workout
}

export function publicPlan(item) {
  return { id: item.id, date: item.plan_date, activityType: item.activity_type, title: item.title, focus: item.focus || '', distanceMeters: item.distance_meters || null, durationMinutes: item.duration_minutes || null, timeOfDay: item.time_of_day || '', targetGroups: item.target_groups || [], alternativeGroupId: item.alternative_group_id || null, location: item.location || '', notes: item.notes || '', sourceWorkoutId: item.source_workout_id || null, calendarLink: item.calendar_link || null, time: item.calendar_link?.mode === 'linked' ? item.calendar_link.time || '' : '', syncStatus: item.sync_status || 'manual', syncedAt: item.synced_at || null, updatedAt: item.updated_at, ...(item.hidden_from_weekly_planning === true ? { hiddenFromWeeklyPlanning: true } : {}) }
}

export function publicCycle(item) {
  return { id: item.id, parentId: item.parent_id || null, type: item.cycle_type, name: item.name, startDate: item.start_date, endDate: item.end_date, targetGroups: item.target_groups || [], focus: item.focus || '', goal: item.goal || '', phase: item.phase || 'build', notes: item.notes || '', updatedAt: item.updated_at }
}

export function publicCompetition(item, includeParticipants = true) {
  return { id: item.id, startDate: item.start_date, endDate: item.end_date, title: item.title, category: item.category || '', location: item.location || '', targetGroups: item.target_groups || [], notes: item.notes || '', entriesOpen: item.entries_open === true, pmDocument: publicPm(item), logo: publicCompetitionLogo(item), updatedAt: item.updated_at, flightBuilding: item.flight_building ?? null, ...(includeParticipants && item.participant_overrides != null ? { participantOverrides: item.participant_overrides } : {}) }
}

export function publicCoachNote(item) {
  return { id: item.id, noteDate: item.note_date, activityType: item.activity_type, activityId: item.activity_id || null, scopeKey: item.scope_key, content: item.content, createdAt: item.created_at, updatedAt: item.updated_at }
}

export const mapCompetitionEvent = (item) => {
  const sessionLabel = String(item.session_label || '').trim()
  const baseLabel = String(item.label || '').trim()
  const label = sessionLabel && !baseLabel.toLowerCase().includes(sessionLabel.toLowerCase()) ? `${sessionLabel} · ${baseLabel}` : baseLabel
  const itemType = item.item_type || 'race'
  const entryAllowed = itemType === 'race' && item.entry_allowed !== false
  return { id: item.id, competitionId: item.competition_id, eventOrder: item.event_order, eventNumber: item.event_number || '', gender: `Kön: ${item.gender === 'Dam' ? 'Damer' : item.gender === 'Herr' ? 'Herrar' : item.gender || 'Alla'}`, ageClass: `Klass: ${item.age_class || 'Ej angiven – se PM'}`, distanceMeters: item.distance_meters || null, stroke: item.stroke, label, sessionLabel, itemType, raceRound: item.race_round || '', entryAllowed, selectable: entryAllowed }
}
