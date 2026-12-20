import { analyticsRows } from './analytics-rows.js'
import { supabaseRequest } from './supabase.js'
import { loadRallyTimeRows } from './rally-times.js'
import { SPRINT_BASE, SPRINT_MIN_MS, SPRINT_MAX_MS, sprintTime, validSprintScore } from '../src/sprint-engine.js'
import { jumpMetres, validJumpScore, JUMP_MAX_SCORE } from '../src/long-jump-engine.js'
import { RALLY_MAX_SCORE, validRallyScore } from '../src/rally-engine.js'
import { BALANCE_MAX_SCORE, validBalanceScore } from '../src/balance-engine.js'
import { BOTTLE_MAX_SCORE, validBottleScore } from '../src/bottle-flip-engine.js'
import { SNOW_MAX_SCORE, validSnowScore } from '../src/snow-rider-engine.js'
import { SKI_MAX_SCORE, validSkiJumpScore } from '../src/ski-jump-engine.js'
import { DOWNHILL_COURSE, DOWNHILL_MAX_MS, DOWNHILL_MIN_MS, DOWNHILL_PREVIOUS_MIN_MS, DOWNHILL_SCORE_BASE, downhillTime, validDownhillScore } from '../src/downhill-engine.js'
import { BOB_MAX_MS, BOB_MIN_MS, BOB_SCORE_BASE, bobTime, validBobScore } from '../src/bobsled-engine.js'
import { HURDLE_BASE, HURDLE_MIN_MS, HURDLE_MAX_MS, hurdleTime, validHurdleScore } from '../src/hurdles-engine.js'
import { PINBALL_KEY, PINBALL_MAX_SCORE, validPinballScore } from '../src/pinball-engine.js'

const gameSelect = 'score,profile_id,game_key,created_at,profiles(display_name,emoji)'
const downhillCourseKey = `downhill-${DOWNHILL_COURSE}`
const isDownhillScoreKey = key => key === 'downhill' || key === downhillCourseKey
const downhillMinimumTime = key => key === 'downhill' ? DOWNHILL_PREVIOUS_MIN_MS : DOWNHILL_MIN_MS
const SWIMGAMES_BASE = 100000
// Keep only an anti-tampering floor. The game itself now measures the real
// time from GO to the finish line instead of applying an artificial floor.
const SWIMGAMES_MIN_TIME_MS = 3000
const SWIMGAMES_MAX_SCORE = SWIMGAMES_BASE - SWIMGAMES_MIN_TIME_MS
const formatSwimgamesTime = (score) => { const total = Math.max(0, SWIMGAMES_BASE - Number(score || 0)); const minutes = Math.floor(total / 60000); const seconds = Math.floor((total % 60000) / 1000); const millis = total % 1000; return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}` }
const gameEntry = (item, index) => ({ rank: index + 1, score: item.score, displayTime: item.game_key === 'swimgames' ? formatSwimgamesTime(item.score) : item.game_key === 'sprint100' ? sprintTime(SPRINT_BASE - item.score) : item.game_key === 'hurdles100' ? hurdleTime(HURDLE_BASE - item.score) : item.game_key === 'longjump' ? jumpMetres(item.score) : isDownhillScoreKey(item.game_key) ? downhillTime(DOWNHILL_SCORE_BASE - item.score, 3) : item.game_key === 'bobsled' ? bobTime(BOB_SCORE_BASE - item.score) : null, profileId: item.profile_id, displayName: item.profiles?.display_name || 'Simmare', emoji: item.profiles?.emoji || '🏊' })
function winterScoreFilter(key) {
  if (key === 'bobsled') return `&score=gte.${BOB_SCORE_BASE - BOB_MAX_MS}&score=lte.${BOB_SCORE_BASE - BOB_MIN_MS}`
  if (isDownhillScoreKey(key)) return `&score=gte.${DOWNHILL_SCORE_BASE - DOWNHILL_MAX_MS}&score=lte.${DOWNHILL_SCORE_BASE - downhillMinimumTime(key)}`
  const max = key === 'skijump' ? SKI_MAX_SCORE : key === 'snowrider' ? SNOW_MAX_SCORE : 0
  return max ? `&score=gt.0&score=lte.${max}` : ''
}

const gameScoreFilter = key => key === PINBALL_KEY ? `&score=gt.0&score=lte.${PINBALL_MAX_SCORE}` : winterScoreFilter(key)

const validWinterScore = (key, score) => key === 'bobsled' ? validBobScore(Number(score)) : key === 'skijump' ? validSkiJumpScore(Number(score))
  : isDownhillScoreKey(key) ? validDownhillScore(Number(score), downhillMinimumTime(key)) : key !== 'snowrider' || validSnowScore(Number(score))

const validBoardScore = (key, score) => key === PINBALL_KEY ? validPinballScore(Number(score)) : validWinterScore(key, score)

async function lifetimeGameLeaderboard(profileId, key = 'simpaus') {
  const scoreFilter = key === 'bottleflip' ? `&score=gt.0&score=lte.${BOTTLE_MAX_SCORE}` : key === 'swimgames' ? `&score=lte.${SWIMGAMES_MAX_SCORE}` : key === 'sprint100' ? `&score=lte.${SPRINT_BASE - SPRINT_MIN_MS}&score=gte.${SPRINT_BASE - SPRINT_MAX_MS}` : key === 'hurdles100' ? `&score=lte.${HURDLE_BASE - HURDLE_MIN_MS}&score=gte.${HURDLE_BASE - HURDLE_MAX_MS}` : key === 'longjump' ? `&score=gt.0&score=lte.${JUMP_MAX_SCORE}` : key === 'balance' ? `&score=gt.0&score=lte.${BALANCE_MAX_SCORE}` : key === 'rally' ? `&score=gte.10000&score=lte.${RALLY_MAX_SCORE}` : ''
  const boundedFilter = gameScoreFilter(key)
  const result = await supabaseRequest(`game_scores?game_key=eq.${key}${scoreFilter}${boundedFilter}&select=${gameSelect}&order=score.desc,created_at.asc&limit=10000`)
  if (!result.ok) throw new Error(`Lifetime game leaderboard lookup failed: ${result.status}`)
  const best = new Map(); (await result.json()).filter(item => item.game_key === key && (key !== 'rally' || validRallyScore(Number(item.score))) && (key !== 'bottleflip' || validBottleScore(Number(item.score))) && validBoardScore(key, item.score)).forEach((item) => { const current = best.get(item.profile_id); if (!current || item.score > current.score) best.set(item.profile_id, item) })
  const rows = [...best.values()].sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at)).slice(0, 10)
  let ownBest = best.get(profileId)?.score || 0
  if (boundedFilter && profileId && !ownBest) {
    const personal = await supabaseRequest(`game_scores?profile_id=eq.${encodeURIComponent(profileId)}&game_key=eq.${key}${boundedFilter}&select=score&order=score.desc&limit=1`)
    if (!personal.ok) throw new Error('Game personal record lookup failed')
    const score = Number((await personal.json())[0]?.score)
    if (validBoardScore(key, score)) ownBest = score
  }
  return { leaderboard: rows.map((item, index) => gameEntry(item, index)), ownBest }
}

async function gameLeaderboard(profileId, week, key = 'simpaus') {
  const boundedFilter = gameScoreFilter(key)
  const result = await supabaseRequest(`game_scores?game_key=eq.${key}${boundedFilter}&week_start=eq.${week}&select=${gameSelect}&order=score.desc,created_at.asc&limit=10`)
  if (!result.ok) throw new Error(`Game leaderboard lookup failed: ${result.status}`)
  const rows = (await result.json()).filter(item => validBoardScore(key, item.score))
  const own = rows.find((item) => item.profile_id === profileId)
  let ownBest = own ? own.score : 0
  if (!own && profileId) {
    const ownResult = await supabaseRequest(`game_scores?profile_id=eq.${profileId}&game_key=eq.${key}${boundedFilter}&week_start=eq.${week}&select=score&limit=1`)
    if (!ownResult.ok) throw new Error('Own game score lookup failed')
    ownBest = (await ownResult.json())[0]?.score || 0
    if (!validBoardScore(key, ownBest)) ownBest = 0
  }
  return { weekStart: week, leaderboard: rows.map((item, index) => gameEntry(item, index)), ownBest }
}
export const validAllTimeRecord = (item) => item.game_key !== 'rally' && (item.game_key !== 'swimgames' || Number(item.score) <= SWIMGAMES_MAX_SCORE) && (item.game_key !== 'sprint100' || validSprintScore(Number(item.score))) && (item.game_key !== 'hurdles100' || validHurdleScore(Number(item.score))) && (item.game_key !== 'longjump' || validJumpScore(Number(item.score))) && (item.game_key !== 'balance' || validBalanceScore(Number(item.score))) && (item.game_key !== 'bottleflip' || validBottleScore(Number(item.score))) && validBoardScore(item.game_key, item.score)

async function allTimeGameLeaderboard(profileId) {
  const [result, rally, pinball] = await Promise.all([
    analyticsRows(`game_scores?game_key=in.(simpaus,vanda,swimgames,aljakten,breakout,bikerun,twenty48,sprint100,longjump,hurdles100,bottleflip,dino,balance,snowrider,skijump,downhill,bobsled,${downhillCourseKey})&select=profile_id,game_key,score,created_at,profiles(display_name,emoji)&order=score.desc,created_at.asc,id.asc`),
    loadRallyTimeRows(),
    lifetimeGameLeaderboard(null, PINBALL_KEY),
  ])
  if (!result.ok || result.truncated) throw new Error(`All-time game leaderboard lookup failed: ${result.status}`)
  // Legacy rally points must not contribute alongside rally's time ranking.
  const rows = (await result.json()).filter(validAllTimeRecord)
  rows.push(...rally.map(row=>({profile_id:row.profileId,game_key:'rally',score:-row.durationMs,created_at:row.savedAt,profiles:{display_name:row.displayName,emoji:row.emoji}})))
  rows.push(...pinball.leaderboard.map(row => ({ profile_id: row.profileId, game_key: PINBALL_KEY, score: row.score, created_at: '', profiles: { display_name: row.displayName, emoji: row.emoji } })))
  const games = new Map()
  rows.forEach((item) => { if (!games.has(item.game_key)) games.set(item.game_key, []); games.get(item.game_key).push(item) })
  if (games.has(downhillCourseKey)) games.delete('downhill')
  const totals = new Map()
  for (const items of games.values()) {
    const best = new Map()
    for (const item of items) {
      const current = best.get(item.profile_id)
      if (!current || item.score > current.score) best.set(item.profile_id, item)
    }
    const top = [...best.values()].sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at)).slice(0, 10)
    top.forEach((item, index) => {
      const current = totals.get(item.profile_id) || { score: 0, displayName: item.profiles?.display_name || 'Simmare', emoji: item.profiles?.emoji || '🏊' }
      current.score += 10 - index
      totals.set(item.profile_id, current)
    })
  }
  // Rank all scoring players before limiting the public list. Keep IDs server-side.
  const ranked = [...totals.entries()].sort(([, a], [, b]) => b.score - a.score || a.displayName.localeCompare(b.displayName, 'sv'))
  const index = ranked.findIndex(([id]) => id === profileId)
  return {
    leaderboard: ranked.slice(0, 10).map(([, item], i) => ({ ...item, rank: i + 1 })),
    personal: index < 0 ? null : { rank: index + 1, score: ranked[index][1].score },
    playerCount: ranked.length,
    scoring: '10 poäng till vinnaren i varje spel över tid, därefter 9–1.',
  }
}

export { gameSelect, downhillCourseKey, SWIMGAMES_MAX_SCORE, gameEntry, winterScoreFilter, validWinterScore, lifetimeGameLeaderboard, gameLeaderboard, allTimeGameLeaderboard }
