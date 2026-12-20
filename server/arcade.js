import { waitUntil } from '@vercel/functions'
import { GAME_CATALOG } from '../shared/game-catalog.js'
import { pinballPoints, PINBALL_KEY } from '../src/pinball-engine.js'
import { formatSkiJumpScore } from '../src/ski-jump-engine.js'
import { analyticsRows } from './analytics-rows.js'
import { gameEntry, gameSelect, downhillCourseKey, validAllTimeRecord } from './game-boards.js'
import { loadRallyTimeRows } from './rally-times.js'
import { supabaseRequest } from './supabase.js'

// Count accepted results even when they don't improve the weekly best.
// Sorting is optional and must never prevent a high score from being saved.
export function countArcadeRound(profile, key) {
  if (profile.is_test_profile || !GAME_CATALOG.some(game => game.key === key)) return
  waitUntil(supabaseRequest('rpc/record_arcade_round', {
    method: 'POST', body: JSON.stringify({ p_profile_id: profile.id, p_game_key: key }),
  }).then(response => {
    if (!response.ok) console.warn('Arcade round unavailable', response.status)
  }).catch(() => console.warn('Arcade round unavailable')))
}

function formatResult(row) {
  if (row.displayTime) return row.displayTime
  if (row.game_key === 'skijump') return formatSkiJumpScore(row.score) + ' p'
  const value = row.game_key === PINBALL_KEY ? pinballPoints(row.score) : row.score
  return value.toLocaleString('sv-SE') + ' p'
}

export function buildStandings(profileId, keys, scores, rally, counts) {
  const games = new Map(keys.map(key => [key, new Map()]))
  const activity = new Map(counts.map(row => [row.game_key, Number(row.rounds)]))
  const history = new Map()
  for (const row of scores || []) {
    const key = row.game_key === downhillCourseKey ? 'downhill' : row.game_key
    const players = games.get(key)
    if (!players || !validAllTimeRecord(row)) continue
    if (row.profile_id === profileId) history.set(key, (history.get(key) || 0) + 1)
    const prior = players.get(row.profile_id)
    if (!prior || row.score > prior.score || (row.score === prior.score && row.created_at < prior.created_at)) {
      players.set(row.profile_id, row)
    }
  }
  return Object.fromEntries(keys.map(key => {
    if (key === 'rally' ? !rally : !scores) return [key, null]
    const rows = key === 'rally' ? rally : [...games.get(key).values()]
      .sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at))
      .map((row, i) => ({ ...gameEntry(row, i), game_key: key }))
    const own = rows.find(row => row.profileId === profileId)
    return [key, {
      activity: activity.get(key) ?? history.get(key) ?? (own ? 1 : 0),
      personal: own ? { rank: own.rank, result: formatResult(own) } : null,
      leaderboard: rows.slice(0, 10).map(row => ({
        name: row.displayName, rank: row.rank, result: formatResult(row), self: row.profileId === profileId,
      })),
    }]
  }))
}

async function loadScores(keys) {
  if (!keys.length) return []
  const filter = '?game_key=in.(' + keys.join(',') + ')'
  const result = await analyticsRows('arcade_records' + filter + '&select=*&order=game_key.asc,profile_id.asc')
  if (result.truncated) return null
  const best = result.ok ? await result.json() : []
  // A legacy out-of-range record must not hide a valid second result.
  // Also keep the leaderboard available while the migration rolls out.
  const fallback = result.ok ? [...new Set(best.filter(row => !validAllTimeRecord(row)).map(row => row.game_key))] : keys
  if (!fallback.length) return best
  const raw = await analyticsRows('game_scores?game_key=in.(' + fallback.join(',') + ')&select=' + gameSelect + '&order=game_key.asc,score.desc,created_at.asc,id.asc')
  if (!raw.ok || raw.truncated) return null
  return best.filter(row => !fallback.includes(row.game_key)).concat(await raw.json())
}

export async function arcadeStandings(profileId, keys) {
  if (!keys.length) return {}
  // Use only the current downhill course, just like the playable game.
  const storedKeys = keys.filter(key => key !== 'rally').map(key => key === 'downhill' ? downhillCourseKey : key)
  const [scores, rally, counts] = await Promise.all([
    loadScores(storedKeys).catch(() => null),
    keys.includes('rally') ? loadRallyTimeRows().catch(() => null) : [],
    supabaseRequest('arcade_plays?profile_id=eq.' + encodeURIComponent(profileId) + '&select=game_key,rounds')
      .then(response => response.ok ? response.json() : []).catch(() => []),
  ])
  return buildStandings(profileId, keys, scores, rally, counts)
}
