import { planningMonday } from '../shared/weekly-planning.js'
import { validActivityDay } from '../shared/activity-streak.js'
import { validPlayerModel } from '../shared/legends-player.js'
import { trainingView } from '../shared/legends-training.js'
import { readEnergy } from './legends-energy.js'
import { trainingRows, trainingWeeks } from './legends-training.js'
import { stockholmDate } from './profile-auth.js'
import { supabaseRequest } from './supabase.js'

// Only the first identified after-report of the week unlocks the diary
// bonus. Other pending rewards (e.g. daily energy) belong to the game.
async function diaryEnergy(player, profileId, group, { since, today, responseId }) {
  const bonus = player.training_state.energyBonus
  if (!responseId || !player.energy_since || (bonus?.week === since && Object.hasOwn(bonus.awards, 'diary'))) return 0
  const first = await supabaseRequest('responses?profile_id=eq.' + encodeURIComponent(profileId) +
    '&day_type=eq.after&activity_date=gte.' + since + '&activity_date=lte.' + today + '&select=id&order=created_at.asc,id.asc&limit=1')
  if (!first.ok || (await first.json())[0]?.id !== responseId) return 0
  const weeks = await readEnergy(player, profileId, group, today)
  const week = weeks?.at(-1)
  return week?.diary ? week.rules.diary : 0
}

// Project the open week's wallet with and without this particular slot.
// Rounding is shared across sports, so subtracting just one sport's share
// can be off by a point. This preview never settles or grants a reward.
export function checkinProgress(input, checkin) {
  const session = input.sessions.find(row => row.session_date === checkin.date && row.session_slot === checkin.slot)
  if (checkin.slot && !session) return null
  const added = checkin.added === true && session?.source === 'checkin' &&
    (!checkin.reportedAt || Date.parse(session.created_at) === Date.parse(checkin.reportedAt))
  const current = trainingWeeks(input)
  const area = session && current.week[session.activity_type]
  const balance = ({state, week}) => trainingView(state, week, 0, 0).energy
  const energy = added ? balance(current) - balance(trainingWeeks({
    ...input, sessions: input.sessions.filter(row => row !== session),
  })) : 0
  return {
    energy, total: input.sessions.length, activity: session?.activity_type ?? null,
    done: area?.done ?? 0, target: area?.target ?? 0, rest: area?.rest ?? false,
    alreadyLogged: Boolean(session && !added),
  }
}

export async function checkinReceipt(profileId, group, checkin) {
  const today = stockholmDate(), since = planningMonday(today)
  if (!validActivityDay(checkin?.date) || checkin.date < since || checkin.date > today ||
      (!checkin.slot && !checkin.responseId)) return null
  const mine = 'profile_id=eq.' + encodeURIComponent(profileId)
  const result = await supabaseRequest('swim_legends_players?' + mine +
    '&select=nickname,model,training_since,balance_cutover,energy_since,week:training_state->>week,spent:training_state->spent,bonus:training_state->energyBonus')
  if (!result.ok) return null
  const [player] = await result.json()
  if (!player || player.training_since > since || !validPlayerModel(player.model)) return null
  const state = { week: player.week, spent: player.spent, energyBonus: player.bonus }
  const [data, diary] = await Promise.all([
    trainingRows(mine, group, since, today, ',session_slot,source'),
    diaryEnergy({ ...player, training_state: state }, profileId, group, { since, today, responseId: checkin.responseId }),
  ])
  const progress = checkinProgress({ ...data, state, cutover: player.balance_cutover }, checkin)
  if (!progress || (!progress.activity && !diary)) return null
  return { nickname: player.nickname, model: player.model, ...progress, diary }
}
