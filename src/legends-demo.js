import { awardCareer } from './legends-graphics/development.js'
import { tourDay } from '../shared/legends-tour-season.js'
import { huntView } from '../shared/legends-hunt.js'
import { raceCredit } from '../shared/legends-history.js'
import { savedStarts } from '../shared/legends-practice.js'
import { homeBalances, pooled, trainingView } from '../shared/legends-training.js'

export function demoPlayerKey(accountId) {
  return accountId ? 'simkoll-legends-demo-' + accountId : null
}

export function readDemoTraining(key) {
  try { return key && JSON.parse(localStorage.getItem(key)) }
  catch { return null }
}

// The coach's local player has an example training history, never a link
// to the logged-in coach's own workouts or to any swimmer's data.
export const demoWeek={
  swim:{target:4,done:2,earned:17},strength:{target:2,done:1,earned:17},dryland:{target:2,done:1,earned:16},
}
export const demoGainz={rope:50,squat:25,turn:75}
export const demoPoints=1000
export const demoTrainingTotal=16*90+50
export function demoLevels(state,levels,revision=0){
  return levels?awardCareer(state,demoTrainingTotal,levels,revision):state
}
// The example workouts stay fixed. Only real Stockholm dates advance the
// daily grant, independently of the coach's simulated tour date.
export function demoEnergy(state,rules,levels,revision,today=tourDay()){
  state=demoLevels(state,levels,revision)
  const old=state.energyBonus
  if(!rules||old?.day>=today)return state
  const {welcome,daily,planning,diary}=rules
  // Old example wallets have no date. Start with today, keeping the
  // original welcome and weekly awards even if the rules have changed.
  const receipt=old??{welcome,daily:0,weekly:planning+diary,week:'test',awards:{planning,diary}}
  const days=old?.day?(Date.parse(today)-Date.parse(old.day))/86400000:1
  const amount=days*daily
  return {...state,reserve:{shared:pooled(state.reserve)+amount+(old?0:welcome+receipt.weekly)},
    energyBonus:{...receipt,day:today,daily:receipt.daily+amount,today:daily}}
}
export function demoDevelopment(played=demoGainz,state={},rules,levels){
  const past=weeks=>({real:{sprint:20*weeks,distance:13*weeks,technique:7*weeks,
    gym:25*weeks,land:25*weeks},played:{}})
  const real=past(16).real
  return {areas:demoWeek,hunt:huntView(state,tourDay(),true),...savedStarts(state.practice),firstTurns:state.practice?.firstTurns,firstBreakouts:state.practice?.firstBreakouts,
    balances:homeBalances(trainingView(demoEnergy({...state,gainz:played},rules,levels),demoWeek,demoPoints)),week:past(16),month:past(12),quarter:past(4),
    now:{played,...raceCredit(state),...(state.poolKickGainz!=null&&{poolKickGainz:state.poolKickGainz}),...(state.ambition&&{ambition:state.ambition}),
      ...(state.strokeRemainders&&{strokeRemainders:state.strokeRemainders}),special:state.special,strokeGoals:state.strokeGoals,gearBonus:state.gearBonus||0,real:{...real,sprint:real.sprint+9,distance:real.distance+8,gym:real.gym+17,land:real.land+16}}}
}

// An in-memory fallback keeps results available across screens in a private browser.
export function demoTraining(key, memory) {
  const saved = memory?.current || readDemoTraining(key)
  return {state:saved?.state || {week:'test',gainz:demoGainz}, revision:saved?.revision || 0}
}

// Persist the date even if the coach only views the balance or daily is 0.
export function openDemoTraining(key,memory,rules,levels,today){
  const saved=demoTraining(key,memory)
  const state=demoEnergy(saved.state,rules,levels,saved.revision,today)
  if(state===saved.state)return saved
  const credited={state,revision:saved.revision}
  storeDemoTraining(key,memory,credited)
  return credited
}

export function storeDemoTraining(key, memory, saved) {
  if (key) {
    try {
      localStorage.setItem(key, JSON.stringify(saved))
      if (memory) memory.current = null
      return true
    } catch { /* use the session copy */ }
  }
  if (memory) memory.current = saved
  return false
}
