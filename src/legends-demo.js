import { awardCareer } from './legends-graphics/development.js'
import { raceCredit } from '../shared/legends-history.js'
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
// One fixed example day for the local coach demo, without profile data.
export function demoLevels(state,levels,revision=0){
  return levels?awardCareer(state,16*90+50,levels,revision):state
}
export function demoEnergy(state,rules,levels,revision){
  state=demoLevels(state,levels,revision)
  if(!rules||state.energyBonus)return state
  const {welcome,daily,planning,diary}=rules
  const weekly=planning+diary
  return {...state,reserve:{shared:pooled(state.reserve)+welcome+daily+weekly},
    energyBonus:{welcome,daily,weekly,today:daily,week:'test',awards:{planning,diary}}}
}
export function demoDevelopment(played=demoGainz,state={},rules,levels){
  const past=weeks=>({real:{sprint:20*weeks,distance:13*weeks,technique:7*weeks,
    gym:25*weeks,land:25*weeks},played:{}})
  const real=past(16).real
  return {areas:demoWeek,balances:homeBalances(trainingView(demoEnergy({...state,gainz:played},rules,levels),demoWeek,demoPoints)),week:past(16),month:past(12),quarter:past(4),
    now:{played,...raceCredit(state),special:state.special,strokeGoals:state.strokeGoals,gearBonus:state.gearBonus||0,real:{...real,sprint:real.sprint+9,distance:real.distance+8,gym:real.gym+17,land:real.land+16}}}
}

// An in-memory fallback keeps results available across screens in a private browser.
export function demoTraining(key, memory) {
  const saved = memory?.current || readDemoTraining(key)
  return {state:saved?.state || {week:'test',gainz:demoGainz}, revision:saved?.revision || 0}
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
