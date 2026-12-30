import { raceCredit } from './legends-history.js'

export const disciplines={
  sprint:{label:'Sprint',area:'swim',mix:{fifteen:.6,launch:.4}},
  distance:{label:'Distans',area:'swim',mix:{distance:1}},
  technique:{label:'Teknik',area:'swim',mix:{glide:.6,turn:.4}},
  // Keep the historical distribution of logged gym sessions. Game sets
  // are credited to the chosen exercise, including deadlift.
  gym:{label:'Gym',area:'strength',mix:{squat:.4,pullup:.35,bench:.25,deadlift:0}},
  land:{label:'Landträning',area:'dryland',mix:{jump:.4,rope:.25,core:.35,pushup:0,crunch:0,handstand:0}},
}
export const trainingXp=energy=>energy*.4
export const gameXp=gainz=>gainz*.6
export const clamp=(x,max)=>Number.isFinite(x)?Math.max(0,Math.min(x,max)):0
export const quantity=n=>clamp(n,Number.MAX_SAFE_INTEGER)

export function careerXp(training,game,{goalXp=0,raceXp=0,gearBonus=0,raceGainz=0}){
  return goalXp+raceXp+Math.round(trainingXp(training)+gameXp(game-clamp(gearBonus+raceGainz,game)))
}

export function earnedXp(state,training=0){
  let game=0
  for(const {mix} of Object.values(disciplines)){
    for(const mode of Object.keys(mix))game+=quantity(state.gainz?.[mode])
  }
  return careerXp(training,game,{gearBonus:state.gearBonus,goalXp:state.goalBonus?.xp,...raceCredit(state)})
}
