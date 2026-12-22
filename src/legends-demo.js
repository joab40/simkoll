import { homeBalances, trainingView } from '../shared/legends-training.js'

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
  swim:{target:4,done:2,earned:50},strength:{target:2,done:1,earned:50},dryland:{target:2,done:1,earned:50},
}
export const demoGainz={rope:50,squat:25,turn:75}
export const demoPoints=1000
export function demoDevelopment(played=demoGainz,state={}){
  const past=weeks=>({real:{sprint:40*weeks,distance:25*weeks,technique:10*weeks,
    gym:50*weeks,land:50*weeks},played:{}})
  const real=past(16).real
  return {areas:demoWeek,balances:homeBalances(trainingView(state,demoWeek,demoPoints)),week:past(16),month:past(12),quarter:past(4),
    now:{played,real:{...real,sprint:real.sprint+25,distance:real.distance+25,gym:real.gym+50,land:real.land+50}}}
}
