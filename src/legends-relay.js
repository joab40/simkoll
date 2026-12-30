import { favoriteStrokes } from '../shared/legends-player.js'

export { favoriteBonus, medleyPracticeBonus, strokeForLeg, defaultEvent, strokeBonus, relaySplit } from '../shared/legends-splits.js'

// Original games only had freestyle. Keep those record keys intact.
export function raceRecordKey(prefix, solo, event, calm, paced=false) {
  if (!prefix) return null
  return prefix + (solo ? '-practice' : '') + (event === 'freestyle' ? '' : '-' + event) + (calm ? '-easy' : '-normal') + (paced ? '-v2' : '')
}

const recordSuffix = new RegExp('^(?:[0-9a-f-]{36}-)?(?:calm|(?:practice-)?(?:(?:' + favoriteStrokes.join('|') + ')-)?(?:easy|normal)(?:-v2)?)$')
export const isRelayRecord = suffix => recordSuffix.test(suffix)

export const relayPrefix = accountId => accountId ? 'simkoll-legends-relay-' + accountId : null
// The coach cannot reach the swimmer's browser. Discard this swimmer's
// retired records on open, keeping the current career and other accounts.
export function clearOldRelayProgress(accountId, gameId) {
  const prefix = relayPrefix(accountId) + '-'
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (!key?.startsWith(prefix)) continue
      const suffix = key.slice(prefix.length)
      if (gameId && suffix.startsWith(gameId + '-')) continue
      if (isRelayRecord(suffix)) localStorage.removeItem(key)
    }
  } catch { /* New games use separate keys even if storage is blocked. */ }
}

// A selected swimmer occupies exactly one slot. Picking a teammate who
// already has a leg swaps the two, including a vacant practice slot.
export function choosePartner(mates,index,partner){
  const next=mates.slice()
  const old=partner?mates.findIndex(p=>p?.id===partner.id):-1
  if(old>=0)next[old]=mates[index]
  next[index]=partner
  return next
}

export const relayTarget = 6000
export const legDuration = 2400

export function markerAt(elapsed, leg, calm) {
  const phase = (elapsed / ((calm ? 2100 : 1400) - 125 * leg)) % 2
  return 1 - Math.abs(phase - 1)
}

export function relayTime(value) {
  return (value / 100).toFixed(2).replace('.', ',') + ' s'
}
