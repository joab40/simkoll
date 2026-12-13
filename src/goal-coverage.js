export function goalCoverage(profiles, goals) {
  const swimmers = profiles.filter(profile => !profile.isTestProfile && profile.active !== false
    && (!profile.approvalStatus || profile.approvalStatus === 'approved'))
  const covered = new Set(goals.filter(goal => !goal.archivedAt && goal.status !== 'complete').map(goal => goal.profileId))
  const missing = swimmers.filter(profile => !covered.has(profile.id))
    .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '', 'sv'))
  return { missing, total: swimmers.length }
}
