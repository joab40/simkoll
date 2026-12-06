import { GAME_CATALOG } from '../shared/game-catalog.js'
import { shiftActivityDay } from '../shared/activity-streak.js'
import { stockholmDate } from './profile-auth.js'
import { supabaseRequest } from './supabase.js'

export const scheduleId = () => `game-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

function defaultGameSchedule() {
  const today = stockholmDate()
  const endDate = shiftActivityDay(today, 6)
  const defaultKeys = ['swimgames', 'vanda', 'simpaus', 'aljakten', 'breakout', 'dino']
  return GAME_CATALOG.filter(game => defaultKeys.includes(game.key))
    .map(game => ({ id: scheduleId(), gameKey: game.key, startDate: today, endDate, published: true }))
}

export async function loadGameSchedule({ includeDefaults = true } = {}) {
  const result = await supabaseRequest('app_settings?setting_key=eq.game_schedule&select=setting_value&limit=1')
  if (!result.ok) throw new Error(`Game schedule lookup failed: ${result.status}`)
  const [settings] = await result.json()
  const schedule = settings?.setting_value?.schedule
  if (Array.isArray(schedule)) return schedule.filter(item => GAME_CATALOG.some(game => game.key === item?.gameKey))
  return includeDefaults ? defaultGameSchedule() : []
}

export function activeGamePublications(schedule, today = stockholmDate()) {
  return schedule
    .filter(item => item.published !== false && item.startDate <= today && item.endDate >= today)
    .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)) || String(b.endDate).localeCompare(String(a.endDate)))
}

export async function loadFeaturedGamePublication(today) {
  const [publication] = activeGamePublications(await loadGameSchedule({ includeDefaults: false }), today)
  if (!publication) return null
  const game = GAME_CATALOG.find(item => item.key === publication.gameKey)
  return {
    game, startDate: publication.startDate, endDate: publication.endDate,
    id: `game-release-${publication.id || publication.startDate}-${game.key}`,
  }
}
