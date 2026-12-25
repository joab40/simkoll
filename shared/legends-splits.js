import { favoriteStrokes } from './legends-player.js'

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

export function relaySplit(marker, favorite, event, solo, leg) {
  return 1300 + Math.round(1000 * Math.abs(marker - .5)) - strokeBonus(favorite, event, solo, leg)
}
