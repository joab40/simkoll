import { clubSlotActivity } from '../shared/checkin-activity.js'

export function isClubCheckin(item, slot) {
  return Boolean(clubSlotActivity(slot) && item.trainingSlot === slot && !item.competition && !item.personalSessionId
    && (item.activityType || 'swim') === clubSlotActivity(slot) && ['before', 'after'].includes(item.type))
}

// A newer check-in can replace an older attendance decision. A coach's
// decision after that check-in remains authoritative, including absence.
export function attendanceFromCheckins(rows, responses, slot) {
  const latest = new Map()
  for (const item of responses) {
    if (!item.profileId || item.type !== 'after' || !isClubCheckin(item, slot)) continue
    if (!latest.has(item.profileId) || new Date(item.createdAt) > new Date(latest.get(item.profileId).createdAt)) latest.set(item.profileId, item)
  }
  const result = {}
  for (const [id, item] of latest) result[id] = item.type === 'after' && item.registerTraining !== false
  for (const row of rows) {
    if (slot && row.session_slot !== slot) continue
    const checkin = latest.get(row.profile_id)
    // Intention to train must never undo confirmed attendance.
    if (!checkin || checkin.type !== 'after' || new Date(row.marked_at) >= new Date(checkin.createdAt)) result[row.profile_id] = row.present === true
  }
  return result
}
