// An update replaces complete teams. Unsubmitted teams retain their old line-up.
export function relayChanges(previous, submitted) {
  const slots = new Map()
  const teams = new Set()
  const changes = new Map()
  function record(id, no) {
    if (!changes.has(id)) changes.set(id, new Set())
    changes.get(id).add(no)
  }
  for (const { no, team, leg, profileId } of submitted) {
    teams.add(no + ':' + team)
    slots.set(no + ':' + leg + ':' + team, { profileId, no })
  }
  for (const { no, team, leg, profileId } of previous) {
    if (!team || !teams.has(no + ':' + team)) continue
    const key = no + ':' + leg + ':' + team
    if (slots.get(key)?.profileId === profileId) slots.delete(key)
    else record(profileId, no)
  }
  for (const { profileId, no } of slots.values()) record(profileId, no)
  return changes
}

export function relayPushTarget(screen) {
  const match = /^relay:([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}):([1-9]\d{0,4}(?:,[1-9]\d{0,4}){0,499})$/.exec(screen)
  return match && { meetId: match[1], events: match[2].split(',').map(Number) }
}
