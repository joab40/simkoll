import { favoriteStrokes } from '../shared/legends-player.js'

// Game time and bonuses are in hundredths. Only the player's own leg gets a bonus.
export const favoriteBonus = 20
export const medleyPracticeBonus = 10
const medleyOrder = ['backstroke', 'breaststroke', 'butterfly', 'freestyle']
export const strokeForLeg = (event, leg) => event === 'medley' ? medleyOrder[leg] : event
export const defaultEvent = (favorite, solo) =>
  solo && favorite === 'medley' ? medleyOrder[0] : favorite || 'freestyle'

export function strokeBonus(favorite, event, solo, leg = 0) {
  if (leg !== 0 || !favoriteStrokes.includes(event) || (solo && event === 'medley')) return 0
  if (event === favorite) return favoriteBonus
  return solo && favorite === 'medley' ? medleyPracticeBonus : 0
}

// Original games only had freestyle. Keep those record keys intact.
export function raceRecordKey(prefix, solo, event, calm) {
  if (!prefix) return null
  return prefix + (solo ? '-practice' : '') + (event === 'freestyle' ? '' : '-' + event) + (calm ? '-easy' : '-normal')
}

const recordSuffix = new RegExp('^(?:[0-9a-f-]{36}-)?(?:calm|(?:practice-)?(?:(?:' + favoriteStrokes.join('|') + ')-)?(?:easy|normal))$')
export const isRelayRecord = suffix => recordSuffix.test(suffix)

export const relayTarget = 6000
export const legDuration = 2400

export function markerAt(elapsed, leg, calm) {
  const phase = (elapsed / ((calm ? 2100 : 1400) - 125 * leg)) % 2
  return 1 - Math.abs(phase - 1)
}

export function relaySplit(marker, favorite, event, solo, leg) {
  return 1300 + Math.round(1000 * Math.abs(marker - .5)) - strokeBonus(favorite, event, solo, leg)
}

export function relayTime(value) {
  return (value / 100).toFixed(2).replace('.', ',') + ' s'
}
