import { wearOutfit, goalCap, goalLens } from './legends-player.js'
import { customize } from './legends-outfit.js'

export const goalKinds={
  progress:{label:'Bra framsteg',points:5},
  strong_week:{label:'Stark träningsvecka',points:5},
  milestone:{label:'Delmål klart',points:10},
  goal_complete:{label:'Utvecklingsmål klart',points:20},
}
export const defaultGoalRules={
  progress:{xp:5,energy:0},strong_week:{xp:0,energy:5},
  milestone:{xp:15,energy:10},goal_complete:{xp:50,energy:25},
}
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const amount=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max
export const validGoalBonus=b=>object(b)&&Object.keys(b).length===2&&amount(b.xp,100)&&amount(b.energy,50)
export function goalRulesError(rules){
  if(!object(rules)||Object.keys(rules).length!==Object.keys(goalKinds).length||
    !Object.keys(goalKinds).every(key=>validGoalBonus(rules[key])))
    return 'Ange heltal mellan 0 och 100 XP och mellan 0 och 50 energi för varje steg.'
}

export const goalGear=[
  {at:1,name:'Stjärnfall',type:'Badmössa',patch:{cap:goalCap},on:m=>m.cap===goalCap},
  {at:3,name:'Solguld',type:'Simglasögon',patch:{goggles:goalLens,position:1},on:m=>m.goggles===goalLens},
  {at:5,name:'Polarsken',type:'Tävlingsdräkt',patch:{pattern:'aurora',shirt:'#0a2258',shorts:'#091944',trim:'#ffd467',clubTop:null,clubBottom:null},on:m=>m.design?.print==='aurora'},
  {at:10,name:'Legends',type:'Lagjacka',patch:{clubTop:'legend'},on:m=>m.design?.clubTop==='legend'},
]
export function wearGoalGear(model,item){
  return customize(item.at===5?{...model,suit:0}:model,item.patch)
}
export function canWearGoals(model,count=0){
  const looks=[model,...(model.outfits||[]).map((_,i)=>wearOutfit(model,i))]
  return goalGear.every(item=>count>=item.at||!looks.some(item.on))
}
