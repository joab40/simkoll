import { landModes } from './legends-venues.js'
import { gymModes,defaultGym } from './legends-gym.js'
import { strengthen,strengthProgress } from './legends-strength.js'
import { activeGoal,addStroke,favoriteRate,parts,poolKicks,strokeBonus,strokes,specialRules,specialties } from './legends-special.js'
import { recordGainz } from './legends-history.js'
import { lessonBonus,useLesson } from './legends-learning.js'

export const focuses={mixed:'Blandat',gym:'Gym',land:'Land',swim:'Simsätt'}

// The same planner runs on screen and again inside the revision-guarded
// server action. Allocate complete exercises. Leave any remainder untouched.
export function coachPlan(view,{focus,stroke,budget,lead}){
  const goal=focus==='goal'?activeGoal(view,view.favoriteStroke):null
  if((focus==='goal'?goal?.stroke!==stroke:!Object.hasOwn(focuses,focus))||!strokes.includes(stroke)||!Number.isSafeInteger(budget)||
    budget<1||budget>view.energy)return null
  const prices=specialRules(view.specialPrices)
  const gym=view.gym||defaultGym
  if(!gym.progression.simulation)return null
  const options=[]
  function offer(group,mode,part){
    if(!goal&&focus!=='mixed'&&focus!==group)return
    if(goal&&part==='turn'&&goal.distance<=goal.pool)return
    const {energy,gainz}=part?prices[part]:{energy:5,gainz:5}
    const existing=part?view.special?.[stroke]?.[part]:view.gainz?.[mode]
    const today=group==='gym'?strengthProgress(mode,view,gym).sets:0
    options.push({group,mode,part,energy,gainz,existing:existing||0,today,sets:0})
  }
  for(const id of Object.keys(gymModes))offer('gym',id)
  for(const id of landModes)offer('land',id)
  for(const id of parts)offer('swim',specialties[id].mode,id)
  const first=goal&&options.find(row=>(row.part||row.mode)===lead&&row.energy<=budget)
  if(lead!=null&&!first)return null
  let left=budget,gainz=0
  const spent={gym:0,land:0,swim:0}
  // For a race goal aim for three parts swimming to one each of gym and
  // dryland. Within each group, rotate and count today's manual lifts too.
  const weight=row=>goal&&row.group==='swim'?3:1
  const prefer=(row,pick)=>{
    const balance=spent[row.group]/weight(row)-spent[pick.group]/weight(pick)
    if(balance)return balance<0
    if(goal&&row.group!==pick.group&&row.group==='swim')return true
    if(row.group!==pick.group)return false
    const difference=row.today+row.sets-pick.today-pick.sets
    if(difference)return difference<0
    return row.existing<pick.existing
  }
  const rows=[]
  while(left){
    let pick=left===budget?first:null
    if(!pick)for(const row of options){
      if(row.energy>left)continue
      if(!pick||prefer(row,pick))pick=row
    }
    if(!pick)break
    if(!pick.sets)rows.push(pick)
    pick.sets++
    left-=pick.energy
    spent[pick.group]+=pick.energy
    gainz+=pick.gainz
  }
  const lines=rows.map(({mode,group,part,sets,energy,gainz})=>{
    const row={mode,group,part,sets,energy:energy*sets,gainz:gainz*sets}
    const extra=part&&lessonBonus(view,stroke,part,row.gainz)
    if(extra)row.lessonBonus=extra
    if(group==='gym'){
      const {earned,unlocked,nextKg,percent}=strengthen(view,mode,gym,{sets,simulated:true})
      Object.assign(row,{earned,unlocked,nextKg,percent})
    }
    return row
  })
  const rate=spent.swim&&favoriteRate(view.favoriteStroke,stroke,prices)
  const swim=lines.reduce((sum,row)=>sum+(row.part?row.gainz:0),0)
  const extra=rate?{rate,strokeBonus:strokeBonus(view,stroke,swim,rate)}:null
  const quote=[stroke,focus,budget,lines]
  if(extra)quote.push(extra)
  return {lines,energy:budget-left,gainz,...extra,quote:JSON.stringify(quote)}
}

// No fake reps, scoring, PB attempts or gear bonuses. Swim skills describe
// the same credit as the exercise ledger and never pay a second XP reward.
export function simulateTraining(state,view,request,now=Date.now()){
  if(view.gym?.progression.simulation===false)throw Object.assign(new Error('Tränaren har stängt av simulering. Hämta träningen igen.'),{status:409})
  const plan=coachPlan(view,request)
  if(!plan?.energy)throw Object.assign(new Error('Välj en budget som räcker till en övning.'),{status:400})
  if(plan.quote!==request.quote)throw Object.assign(new Error('Förslaget har ändrats. Hämta ett nytt förslag.'),{status:409})
  const used=Math.min(view.reserve,plan.energy)
  const spent=Object.values(state.spent||{}).reduce((a,b)=>a+b,0)
  const next={...state,reserve:{shared:view.reserve-used},spent:{shared:spent+plan.energy-used},gainz:{...view.gainz}}
  const {stroke}=request
  for(const {mode,part,group,gainz,sets} of plan.lines){
    next.history=recordGainz(next,mode,gainz)
    next.gainz[mode]=(next.gainz[mode]||0)+gainz
    if(group==='gym'){
      next.strength=strengthen({...view,strength:next.strength},mode,view.gym||defaultGym,{sets,simulated:true}).strength
    }
    if(mode==='jump')next.poolKickGainz=(next.poolKickGainz??poolKicks(state))+(part?gainz:0)
    if(part){
      addStroke(next,stroke,part,gainz,plan.rate)
      // Several sets of one exercise in the same plan are one training pass.
      useLesson(next,stroke,part,gainz,'coach',now)
    }
  }
  return {next,plan}
}
