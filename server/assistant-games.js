import { GAME_CATALOG } from '../shared/game-catalog.js'
import { GAME_TIPS } from '../shared/game-tips.js'
import { rewardProgress } from '../shared/reward-levels.js'
import { diaryMonday } from '../shared/training-diary.js'
import { analyticsRows } from './analytics-rows.js'
import { activeGamePublications, loadGameSchedule } from './game-schedule.js'
import { rewardTotals } from './reward-points.js'
import { supabaseRequest } from './supabase.js'

export async function assistantRewards(profile) {
  const [totals, levels] = await Promise.all([
    rewardTotals([profile.id]),
    analyticsRows('reward_levels?select=name,min_points&order=min_points.asc,id.asc'),
  ])
  if (!levels.ok || levels.truncated) throw new Error('Nivåer saknas')
  const thresholds = (await levels.json()).map(row => ({ name: row.name, minPoints: row.min_points }))
  return { status: 'available', ...rewardProgress(totals[profile.id], thresholds) }
}

async function gameHistory(profile, games) {
  const owner = 'profile_id=eq.' + encodeURIComponent(profile.id)
  const [scores, rally] = await Promise.all([
    analyticsRows('game_scores?' + owner + '&select=game_key&order=game_key.asc,id.asc'),
    games.some(game => game.key === 'rally') ? supabaseRequest('rally_times?' + owner + '&select=duration_ms&limit=1') : null,
  ])
  if (!scores.ok || scores.truncated || (rally && !rally.ok)) return { status: 'unavailable' }
  const played = new Set((await scores.json()).map(row => row.game_key.startsWith('downhill-') ? 'downhill' : row.game_key))
  if (rally && (await rally.json()).length) played.add('rally')
  return { status: 'available', withoutSavedResult: games.filter(game => !played.has(game.key)).map(game => game.title) }
}

async function gameStanding(profile, game, today, overall, weekly) {
  const { lifetimeGameLeaderboard, gameLeaderboard, allTimeGameLeaderboard, downhillCourseKey, gameEntry } = await import('./game-boards.js')
  const key = game?.key === 'downhill' ? downhillCourseKey : game?.key
  const rally = !overall && key === 'rally'
  const pinball = !overall && key === 'norrland'
  const week = !overall && !rally && !pinball && weekly ? diaryMonday(today) : null
  const board = overall ? await allTimeGameLeaderboard(profile.id)
    : rally ? await (await import('./rally-times.js')).rallyTimeLeaderboard(profile.id)
    : week ? await gameLeaderboard(profile.id, week, key) : await lifetimeGameLeaderboard(profile.id, key)
  const first = board.leaderboard[0]
  const own = overall ? board.personal : board.leaderboard.find(row => row.profileId === profile.id)
  const points = pinball ? (await import('../src/pinball-engine.js')).pinballPoints : score => score
  const display = row => !row ? null : row.displayTime || points(row.score).toLocaleString('sv-SE') + ' poäng'
  const personal = own || (rally ? board.ownBest : board.ownBest ? gameEntry({ score: board.ownBest, game_key: key }, 0) : null)
  return {
    leaderName: first?.displayName,
    standing: { status: 'available', title: overall ? 'All time-topplistan' : game.title, weekStart: week,
      leaderResult: display(first), youLead: own?.rank === 1,
      yourRankInTop10: own?.rank <= 10 ? own.rank : null, yourResult: display(personal),
      ...(overall && { yourRank: own?.rank ?? null, playerCount: board.playerCount }) },
  }
}

export async function assistantGames(profile, today, sources) {
  const schedule = await loadGameSchedule()
  const [active] = activeGamePublications(schedule, today)
  const games = GAME_CATALOG.filter(game => schedule.some(item => item.gameKey === game.key && item.published !== false && item.startDate <= today))
  const featured = games.find(game => game.key === active?.gameKey)
  const selected = sources.gameKey ? games.find(game => game.key === sources.gameKey) : featured
  const [history, ranking] = await Promise.all([
    sources.gameHistory ? gameHistory(profile, games).catch(() => ({ status: 'unavailable' })) : null,
    sources.ranking && (sources.overall || selected)
      ? gameStanding(profile, selected, today, sources.overall, sources.weekly).catch(() => ({ standing: { status: 'unavailable' } })) : null,
  ])
  return { status: 'available', game: featured?.title || null, startDate: active?.startDate, endDate: active?.endDate,
    selectedGame: selected?.title || null, tip: selected ? GAME_TIPS[selected.key] : null, history, ...ranking }
}
