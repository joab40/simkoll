import { defaultGym, gymProgress } from './legends-gym.js'
import { raceCategory } from './legends-special.js'
import { careerRules } from './legends-levels.js'

// Fictional avatar milestones. A point is one hundredth of a full,
// accurate first set of the day. Neither XP nor body shape sets a load.
export const strengthRanks=['Nybörjare','Klubb','Distrikt','Nationell','Svensk elit','Internationell','Världselit','Legend']
const milestones=[0,18,60,140,240,370,540,750]
const profiles={
  Dam:{
    squat:[20,35,50,65,80,95,110,135],bench:[10,17.5,25,35,45,60,70,90],
    deadlift:[20,35,50,65,80,95,110,150],pullup:[0,1.25,2.5,5,7.5,10,15,25],
  },
  Herr:{
    squat:[20,45,70,95,120,145,170,205],bench:[15,30,45,65,85,105,120,145],
    deadlift:[30,55,80,120,155,185,210,250],pullup:[0,5,10,20,30,45,60,80],
  },
  Öppen:{
    squat:[20,40,60,80,100,120,140,170],bench:[10,25,35,50,65,80,95,115],
    deadlift:[20,45,65,90,115,140,160,200],pullup:[0,2.5,5,10,15,22.5,32.5,50],
  },
}
export const strengthClass=raceClass=>raceCategory(raceClass)??'Öppen'
export const gymDay=now=>new Date(now).toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
// A fatigue scale, not a rep limit. Use the highest earned career level
// and actual pull-up training, including progress between weight unlocks.
export function pullupEndurance(level,points,config=defaultGym,levels){
  const {junior,senior}=careerRules(levels)
  const youth=Math.min(1,(level-1)/(junior-1))
  const career=Math.max(0,Math.min(1,(level-junior)/(senior-junior)))
  // Half the training benefit after 45 full sets at the configured cost.
  const strength=points/(points+45*config.pullup.gainz)
  return 5+2*youth+10*career+(5+42*career)*strength
}

// Floor work is the main driver. Bench progress contributes even between
// unlocks, and career experience helps a little without replacing practice.
export function pushupEndurance(view,config=defaultGym,levels){
  const reps=view.gainz?.pushup||0
  const bench=strengthProgress('bench',view,config).points
  const career=Math.min(1,((view.levelRewards?.through||1)-1)/(careerRules(levels).senior-1))
  return 9+36*reps/(reps+225)+12*bench/(bench+45*config.bench.gainz)+8*career
}

export function strengthLoads(mode,profile,config=defaultGym){
  const anchors=(profiles[profile]||profiles.Öppen)[mode]
  const {step,gainz}=config[mode]
  const last=anchors.at(-1),rows=[]
  for(let weight=anchors[0];;weight+=step){
    const kg=Math.min(weight,last)
    const i=anchors.findLastIndex(n=>n<=kg)
    const sets=kg===last?milestones[i]:milestones[i]+(milestones[i+1]-milestones[i])*(kg-anchors[i])/(anchors[i+1]-anchors[i])
    rows.push({kg,points:Math.max(rows.length*200,Math.ceil(sets*gainz))})
    if(kg===last)return rows
  }
}

// The initial conversion uses the balance BEFORE the first new workout.
// A saved PB always remains selectable, including after a change of step.
export function strengthProgress(mode,view,config=defaultGym){
  const profile=view.gymProfile||'Öppen'
  const all=strengthLoads(mode,profile,config)
  const saved=view.strength?.[mode]
  const old=view.gainz?.[mode]||0
  const best=view.bests?.[mode==='pullup'?'weighted':mode]?.value||0
  const floor=Math.max(best,saved?.floor||0,!saved&&old?gymProgress(mode,old,config).max:0)
  const points=saved?.points??(all.findLast(r=>r.kg<=floor)?.points||0)
  const loads=all.filter(row=>row.points<=points||row.kg<=floor)
  const next=all[loads.length],base=loads.at(-1)
  for(const kg of [best,floor]){
    if(kg&&!loads.some(r=>r.kg===kg))loads.push({kg,points:base.points})
  }
  loads.sort((a,b)=>a.kg-b.kg)
  const max=loads.at(-1).kg
  const anchors=(profiles[profile]||profiles.Öppen)[mode]
  const index=anchors.findLastIndex(n=>n<=max)
  const rank=strengthRanks[index]
  const level=index===anchors.length-1?1:(index+(max-anchors[index])/(anchors[index+1]-anchors[index]))/(anchors.length-1)
  const remaining=next?next.points-points:0
  const progress=next?Math.max(0,(points-base.points)/(next.points-base.points)):1
  // Strength grows between plates. Only the discrete loads can be selected.
  const capacity=next?max+(next.kg-max)*progress:max
  const sets=saved?.day===view.gymDay?saved?.sets||0:0
  return {profile,points,rank,level,loads,max,next,progress,capacity,remaining,sets}
}

// A bigger energy stake still earns normal Gainz, but cannot replace
// several sessions. Repeating a lift in the same Stockholm day tapers off.
export function strengthen(view,mode,config,{quality=1,sets=1,simulated=false}={}){
  const before=strengthProgress(mode,view,config)
  const {coach,repeat}=config.progression
  const unit=Math.min(1,Math.max(0,quality))*(simulated?coach:100)
  let earned=0
  for(let i=before.sets;i<before.sets+sets;i++){
    const credit=Math.round(unit*(repeat/100)**i)
    if(!credit)break
    earned+=credit
  }
  const row={points:before.points+earned,day:view.gymDay,sets:before.sets+sets,floor:before.max}
  const strength={...view.strength,[mode]:row}
  const after=strengthProgress(mode,{...view,strength},config)
  row.floor=after.max
  return {strength,earned,unlocked:after.max>before.max?after.max:null,
    nextKg:after.next?.kg,percent:Math.min(100,Math.floor(after.progress*100))}
}

export const totalLifts=['squat','bench','deadlift']
export function gymTotal(bests){
  const values=totalLifts.map(mode=>bests?.[mode]?.value||0)
  const count=values.filter(Boolean).length
  return {count,kg:count===3?values.reduce((sum,n)=>sum+n):null,values}
}
