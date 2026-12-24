import { analyticsRows } from './analytics-rows.js'
import { planningMonday } from '../shared/weekly-planning.js'
import { defaultGoalRules, validGoalBonus } from '../shared/legends-goal-rewards.js'
import { pooled } from '../shared/legends-training.js'

// Only the owner's home request reads these. Never expose goal text in
// training_state, club snapshots, telemetry or another swimmer's response.
export async function readGoals(profileId){
  const mine='?profile_id=eq.'+encodeURIComponent(profileId)
  const [goals,events]=await Promise.all([
    analyticsRows('development_goals'+mine+'&archived_at=is.null&select=profile_id,id,title,status,target_date&order=updated_at.desc,id'),
    analyticsRows('swim_legends_goal_events'+mine+'&select=profile_id,goal_id,kind,day,bonus&order=day,goal_id,kind'),
  ])
  if([goals,events].some(r=>!r.ok||r.truncated))return null
  return {
    items:(await goals.json()).filter(g=>g.profile_id===profileId).map(g=>({id:g.id,title:g.title,status:g.status,date:g.target_date})),
    events:(await events.json()).filter(e=>e.profile_id===profileId),
  }
}

export function settleGoals(player,events,today){
  const {training_state:state,training_revision:revision,training_since:since}=player
  const receipts={...player.goal_rewards}
  const bonus={xp:0,energy:0,count:0,steps:0,...state.goalBonus,weeks:{...state.goalBonus?.weeks}}
  const week=planningMonday(today)
  let changed=false,energy=0
  for(const {goal_id:id,kind,day,bonus:published} of events){
    const key=id+'/'+kind
    if(!id||!day||day>today||receipts[key]||!Object.hasOwn(defaultGoalRules,kind))continue
    // Older confirmed goals count towards the collection only.
    const historic=day<since
    if(historic&&kind!=='goal_complete')continue
    const reward=validGoalBonus(published)?published:defaultGoalRules[kind]
    const {xp,energy:extra}=historic?{xp:0,energy:0}:reward
    receipts[key]={id,kind,day,xp,energy:extra,...(historic&&{historic})}
    if(kind==='goal_complete')bonus.count++
    if(!historic)bonus.steps++
    bonus.xp+=xp
    bonus.energy+=extra
    energy+=extra
    if(xp)bonus.weeks[week]=(bonus.weeks[week]||0)+xp
    changed=true
  }
  if(!changed)return player
  for(const key of Object.keys(bonus.weeks).sort().slice(0,-13))delete bonus.weeks[key]
  const next={...state,goalBonus:bonus,reserve:{shared:pooled(state.reserve)+energy}}
  if(state.round)next.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  return {...player,training_state:next,goal_rewards:receipts}
}

export function goalView(player,sources){
  const {weeks,...totals}=player.training_state.goalBonus||{xp:0,energy:0,count:0,steps:0}
  const awards=Object.values(player.goal_rewards||{}).reverse().sort((a,b)=>b.day.localeCompare(a.day))
  return {...totals,awards,items:sources?.items||[],unavailable:!sources}
}
