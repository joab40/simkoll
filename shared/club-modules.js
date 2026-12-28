export const CLUB_MODULES = Object.freeze({
  talks: 'Utvecklingssamtal',
  'flight-record': 'Flight Record',
  games: 'Veckans spel',
  legends: 'Swim Legends',
  meeting: 'Veckomöte',
  trends: 'Grupptrend',
  competition: 'Tävlingsresultat',
  quiz: 'Quiz',
  followup: 'Uppföljning',
  reports: 'Rapporter',
  evaluation: 'Utvärdering av Simkoll',
  qualifications: 'Kvalkollen',
  meets: 'Simtävlingar',
  jump: 'Simkoll Jump',
})

export function trainingGroupId(value) {
  const id = String(value ?? '').trim().toLowerCase().replace(/^ungdoms? (orange|svart)$/, 'ungdom_$1')
  return /^[a-z0-9_]{1,48}$/.test(id) ? id : null
}

export const moduleActive = setting => setting?.scope === 'all' || (setting?.scope === 'groups' && setting.groupIds.length > 0)
export const moduleAllowsGroup = (setting, group) => setting?.scope === 'all'
  || (setting?.scope === 'groups' && setting.groupIds.includes(trainingGroupId(group)))
