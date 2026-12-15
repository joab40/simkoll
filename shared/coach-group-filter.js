import { trainingGroupId } from './club-modules.js'

// null = the whole club. The special choice never becomes a workout target.
export const UNASSIGNED = 'without-group'

export function coachGroupFilter(options, selection, profiles) {
  const all = selection === null
  const unassigned = selection === UNASSIGNED
  const ids = options.map(([id]) => id)
  const wanted = new Set(Array.isArray(selection) ? selection.map(trainingGroupId) : [])
  const groups = all ? ids : ids.filter(id => wanted.has(id))
  const selected = new Set(groups)
  const visible = all ? profiles : profiles.filter(profile => unassigned
    ? !String(profile.trainingGroup ?? '').trim()
    : selected.has(trainingGroupId(profile.trainingGroup)))
  const profileIds = new Set(visible.map(profile => profile.id))
  return {
    all, unassigned, groups, profiles: visible, profileIds,
    matchesResponse: row => row.profileId ? profileIds.has(row.profileId) : all,
    matchesActivity: item => all || matchesCoachGroups(item, groups),
  }
}

export function matchesCoachGroups(item, groups) {
  return groups.length > 0 && (!item.targetGroups?.length ||
    item.targetGroups.some(group => groups.includes(trainingGroupId(group))))
}
