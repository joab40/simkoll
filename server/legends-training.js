import { randomUUID } from 'node:crypto'
import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { rewardTotals } from './reward-points.js'
import { stockholmDate } from './profile-auth.js'
import { trainingGroupId } from '../shared/club-modules.js'
import { planningMonday, planningAddDays } from '../shared/weekly-planning.js'
import { stations, trainingAction } from '../shared/legends-training.js'
import { product } from '../shared/legends-shop.js'
import { wearable, wearProduct } from '../shared/legends-outfit.js'
import { validPlayerModel } from '../shared/legends-player.js'

function fail(message,status=503) { throw Object.assign(new Error(message),{status}) }

// Session rows are the canonical completed slots (also for attendance and program
// logs). Don't combine them with check-ins, plans, or logs a second time.
export function trainingWeeks({today,since,state,sessions,swim,cross,rests}) {
  const monday=planningMonday(today)
  const counts=new Map()
  for (const row of sessions) {
    if (row.session_date<since || row.session_date>today) continue
    const key=planningMonday(row.session_date)+'/'+row.activity_type
    counts.set(key,(counts.get(key)||0)+1)
  }
  const off=new Set(rests.map(r=>r.week_start))
  const reserve={...state.reserve}
  const week={}
  for(let start=since;start<=monday;start=planningAddDays(start,7)){
    const current=start===monday
    const end=current?today:planningAddDays(start,6)
    // An earlier season is deactivated when the next one is created. For
    // closed weeks use its dated target. For this week use only active goals.
    const goal=rows=>rows.find(g=>g.start_date<=end && (!g.end_date||g.end_date>=(current?today:start)) && (!current||g.active!==false))
    const primary=goal(swim),other=goal(cross)
    const targets={swim:primary?.target_sessions_per_week,strength:other?.strength_sessions_per_week,dryland:other?.dryland_sessions_per_week}
    for(const {id} of stations){
      const target=targets[id]||0, done=counts.get(start+'/'+id)||0
      const rest=off.has(start)
      const earned=!rest && target ? Math.min(100,Math.round(done*100/target)) : 0
      if(current) week[id]={target,done,rest,earned}
      else {
        const used=state.week===start ? state.spent?.[id]||0 : 0
        reserve[id]=(reserve[id]||0)+Math.max(0,earned-used)
      }
    }
  }
  return {state:{...state,week:monday,reserve,spent:state.week===monday?state.spent:{}},week}
}

async function rows(query) {
  const result=await analyticsRows(query)
  if(!result.ok || result.truncated) fail('Kunde inte hämta hela träningsveckan. Försök igen.')
  return result.json()
}

export async function legendsTraining(profileId,trainingGroup,body,gameFilter) {
  const mine='profile_id=eq.'+encodeURIComponent(profileId)
  const path='swim_legends_players?'+mine+gameFilter
  const fitting=['gear','equip'].includes(body.action) && !body.remove && body.wearRevision!==undefined && wearable(product(body.product))
  const read=await supabaseRequest(path+'&select=training_state,training_revision,training_since'+(fitting?',model,revision':''))
  if(!read.ok) fail('Kunde inte öppna träningscentret. Kontrollera SQL 187.')
  const [player]=await read.json()
  if(!player) fail('Spelet har ändrats. Stäng och öppna Swim Legends igen.',409)
  const {training_revision:revision, training_state:stored}=player
  if(fitting && (player.revision!==body.wearRevision || !validPlayerModel(player.model))) {
    fail('Avataren har ändrats. Öppna spelet igen innan du provar utrustningen.',409)
  }
  const since=stored.week||player.training_since
  const today=stockholmDate(),group=trainingGroupId(trainingGroup)
  const goals=mine+'&start_date=lte.'+today+'&or=(end_date.is.null,end_date.gte.'+since+')&order=start_date.desc,created_at.desc,id.desc'
  const [sessions,swim,cross,rests,totals]=await Promise.all([
    rows('personal_training_sessions?'+mine+'&session_date=gte.'+since+'&session_date=lte.'+today+'&select=session_date,activity_type&order=session_date.asc,id.asc'),
    rows('season_swim_goals?'+goals+'&select=start_date,end_date,active,target_sessions_per_week'),
    rows('cross_training_goals?'+goals+'&select=start_date,end_date,strength_sessions_per_week,dryland_sessions_per_week'),
    group?rows('planning_week_types?group_id=eq.'+encodeURIComponent(group)+'&week_start=gte.'+since+'&week_start=lte.'+today+'&week_type=eq.rest&select=week_start&order=week_start.asc'):[],
    rewardTotals([profileId]),
  ])
  const context=trainingWeeks({today,since,state:stored,sessions,swim,cross,rests})
  const {next,...response}=trainingAction({...context,points:totals[profileId],revision},body,Date.now(),randomUUID())
  if(next){
    // Charge, equip and dress the swimmer in one conditional write. A concurrent
    // avatar edit or purchase invalidates the entire operation, including the cost.
    const outfit=fitting ? {model:wearProduct(player.model,product(body.product)),revision:player.revision+1} : null
    const guard=fitting ? '&revision=eq.'+player.revision : ''
    const changed=await supabaseRequest(path+'&training_revision=eq.'+revision+guard+'&select=training_revision',{
      method:'PATCH',headers:{Prefer:'return=representation'},
      body:JSON.stringify({...outfit,training_state:next,training_revision:revision+1,updated_at:new Date().toISOString()}),
    })
    if(!changed.ok) fail('Kunde inte spara träningscentret. Försök igen.')
    if(!(await changed.json()).length) fail('Spelet har uppdaterats på en annan enhet. Hämta igen.',409)
    if(outfit)response.outfit=outfit
  }
  return response
}
