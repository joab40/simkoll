import { supabaseRequest } from './supabase.js'
import { trainingGroupId } from '../shared/club-modules.js'
import { planningMonday,planningAddDays } from '../shared/weekly-planning.js'
import { defaultEnergyRules,energyRulesError,energySources,weeklySources } from '../shared/legends-energy.js'
import { pooled } from '../shared/legends-training.js'

// SQL 219 publishes the increase with a timestamp. Unpublished dates in
// the historical ledger must retain the original rate, including missed days.
const historicalDefaults={...defaultEnergyRules,daily:10}

// The server owns the clock, the profile, the group and the last paid date.
// Closed weeks use the last published settings of that week. Daily amounts
// use each individual date's price even after a long break from the game.
export async function readEnergy(player,profileId,group,today){
  const receipt=player.training_state.energyBonus
  const from=receipt?.week||planningMonday(player.energy_since)
  const dailyFrom=receipt?.day?planningAddDays(receipt.day,1):player.energy_since
  const response=await supabaseRequest('rpc/swim_legends_energy_weeks',{method:'POST',
    body:JSON.stringify({p_profile_id:profileId,p_group_id:trainingGroupId(group)||null,
      p_from:from,p_daily_from:dailyFrom,p_today:today,p_defaults:historicalDefaults})})
  if(!response.ok)return null
  const weeks=await response.json()
  // Never move the receipt past a truncated response or a missing week.
  if(!Array.isArray(weeks)||weeks.at(-1)?.week_start!==planningMonday(today)||
    weeks.some((w,i)=>w.week_start!==planningAddDays(from,7*i)||energyRulesError(w.rules)||
      !Number.isInteger(w.daily_energy)||w.daily_energy<0||w.daily_energy>7*energySources.daily.max||
      weeklySources.some(id=>typeof w[id]!=='boolean')))return null
  return weeks
}

// Keep just the open week's receipts and two lifetime counters for the
// celebration. An award of zero is also final if the coach later enables it.
export function settleEnergy(player,weeks,today,rules){
  const {training_state:state,training_revision:revision}=player
  const old=state.energyBonus
  const next=old?{...old,awards:{...old.awards}}:{welcome:rules.welcome,daily:0,weekly:0,awards:{}}
  let changed=!old
  if(weeks){
    for(const row of weeks){
      if(row.week_start<next.week)continue
      if(row.week_start!==next.week){
        next.week=row.week_start
        next.awards={}
      }
      if(!old?.day||old.day<today)next.daily+=row.daily_energy
      for(const id of weeklySources){
        if(!row[id]||Object.hasOwn(next.awards,id))continue
        next.awards[id]=row.rules[id]
        next.weekly+=row.rules[id]
        changed=true
      }
    }
    if(!old?.day||old.day<today){
      next.day=today
      next.today=weeks.at(-1).rules.daily
      changed=true
    }
  }
  if(!changed)return player
  const credit=(old?0:next.welcome)+next.daily-(old?.daily||0)+next.weekly-(old?.weekly||0)
  const updated={...state,energyBonus:next,reserve:{shared:pooled(state.reserve)+credit}}
  if(state.round)updated.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  return {...player,training_state:updated}
}
