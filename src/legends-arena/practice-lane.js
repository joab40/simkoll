import { wearOutfit } from '../../shared/legends-player.js'
import { raceFromHeat,sectionPlan } from './race.js'

// One repeatable, neutral 25 m lane for drills and technique comparisons.
export function practiceLane(model,stroke,technique,round){
  const swimmer={model:{...wearOutfit(model,1),position:1},growth:model.careerGrowth}
  const race=raceFromHeat({pool:25,laneCount:8,event:{stroke,distance:50},round,
    lanes:[{lane:4,swimmers:[swimmer],times:[1600,1700],total:3300,reactions:[67]}]})
  race.winner.technique=technique
  return race
}

// Evaluate the same wall track as the race. Keep the two splits constant
// to isolate the effect of progression from changes in surface speed.
export function turnMetrics(p,turnLevel){
  const swimmer={...p,turnLevel}
  const before=sectionPlan(swimmer,0)
  const {turn,outTen}=sectionPlan(swimmer,1)
  return {...turn,section:Math.round((outTen-before.inFive)*100)}
}
