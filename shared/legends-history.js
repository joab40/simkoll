import { planningAddDays } from './weekly-planning.js'
import { lessonPasses } from './legends-learning.js'

// The lifetime balance is canonical. Keep only the recent increments needed
// to reconstruct a comparison, never copies of actual workouts on the avatar.
export function recordGainz(state,mode,amount,bonus=0){
  if(!amount)return state.history
  const week=state.week
  const recent={...state.history?.recent}
  recent[week]={...recent[week],[mode]:(recent[week]?.[mode]||0)+amount}
  // 13 distinct weeks cover this week and both historical views.
  const bonuses={...state.history?.bonuses}
  if(bonus)bonuses[week]=(bonuses[week]||0)+bonus
  for(const key of Object.keys(recent).sort().slice(0,-13)){
    delete recent[key]
    delete bonuses[key]
  }
  const legacy=state.history?state.history.legacy:Object.values(state.gainz||{}).some(n=>n>0)
  return {since:state.history?.since||week,legacy,recent,bonuses}
}

export function raceCredit(state,from){
  if(!state.raceCredit)return {}
  let {xp,gainz,weeks}=state.raceCredit
  if(from)for(const [date,[points,amount]] of Object.entries(weeks))if(date>=from){xp-=points;gainz-=amount}
  return {raceXp:xp,raceGainz:gainz}
}

function add(target,values,factor=1){
  for(const [key,n] of Object.entries(values))target[key]=(target[key]||0)+n*factor
}

// Compare against the opening of a week, so a replay today is counted once.
// Pre-history accounts keep all Gainz. Do not invent dates for prior rounds.
export function careerHistory({state,since,week,training,areas}){
  const gainz=state.gainz||{}
  const legacy=state.history?state.history.legacy:Object.values(gainz).some(n=>n>0)
  function snapshot(weeksAgo){
    const from=planningAddDays(week,-7*weeksAgo)
    if(from<since || (legacy && (!state.history || from<state.history.since)))return null
    const real={},played={...gainz}
    for(const [date,values] of Object.entries(training))if(date<from)add(real,values)
    for(const [date,values] of Object.entries(state.history?.recent||{}))if(date>=from)add(played,values,-1)
    let gearBonus=state.gearBonus||0
    for(const [date,value] of Object.entries(state.history?.bonuses||{}))if(date>=from)gearBonus-=value
    let goalXp=state.goalBonus?.xp||0
    for(const [date,value] of Object.entries(state.goalBonus?.weeks||{}))if(date>=from)goalXp-=value
    return {real,played,gearBonus,...raceCredit(state,from),...(goalXp&&{goalXp})}
  }
  const real={}
  for(const values of Object.values(training))add(real,values)
  const now={real,played:gainz,...raceCredit(state),...lessonPasses(state.techniqueMemory),gearBonus:state.gearBonus||0}
  // Keep the coach's current modifiers out of all historical training totals.
  if(state.special)now.special=state.special
  for(const key of ['poolKickGainz','strokeRemainders','ambition'])if(state[key]!=null)now[key]=state[key]
  if(state.strokeGoals)now.strokeGoals=state.strokeGoals
  if(state.goalBonus?.xp)now.goalXp=state.goalBonus.xp
  if(state.skillAdjustments)now.skillAdjustments=state.skillAdjustments
  return {areas,now,week:snapshot(0),month:snapshot(4),quarter:snapshot(12)}
}
