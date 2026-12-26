import { levelAt,creditLevels,careerRules,careerStage } from '../../shared/legends-levels.js'
import { raceCredit } from '../../shared/legends-history.js'
import { stages,trainingFocus } from '../../shared/legends-pacing.js'
import { novaBuild } from './nova/build.js'
import { weeklyBudget } from '../../shared/legends-training.js'
import { poolKicks } from '../../shared/legends-special.js'

// Fictional, repeatable training weeks for the coach's sandbox. There is
// deliberately no link to a swimmer's measurements, attendance or account.
export const monthsMax=24
export const disciplines={
  sprint:{label:'Sprint',area:'swim',mix:{fifteen:.6,launch:.4}},
  distance:{label:'Distans',area:'swim',mix:{distance:1}},
  technique:{label:'Teknik',area:'swim',mix:{glide:.6,turn:.4}},
  // Keep the historical distribution of logged gym sessions. Game sets
  // are credited to the chosen exercise, including deadlift.
  gym:{label:'Gym',area:'strength',mix:{squat:.4,pullup:.35,bench:.25,deadlift:0}},
  land:{label:'Landträning',area:'dryland',mix:{jump:.4,rope:.25,core:.35,pushup:0,crunch:0,handstand:0}},
}
export const plans={
  all:{label:'Allround',week:{sprint:1,distance:2,technique:1,gym:1,land:1}},
  sprint:{label:'Sprint',week:{sprint:3,distance:0,technique:1,gym:2,land:2}},
  distance:{label:'Distans',week:{sprint:0,distance:3,technique:1,gym:0,land:1}},
  gym:{label:'Styrka',week:{sprint:1,distance:0,technique:1,gym:2,land:1}},
}
// The same XP can lead to different skills, even within a single station.
export const skills={
  strength:{label:'Styrka',weights:{deadlift:1.05,bench:1.1,pullup:1,squat:1,core:.4,jump:.1,pushup:.75,crunch:.4,handstand:.3}},
  power:{label:'Explosivitet',weights:{jump:1,rope:.65,launch:.8,fifteen:.45,squat:.5,deadlift:.45,bench:.2,turn:.3}},
  endurance:{label:'Uthållighet',weights:{distance:1,rope:.5,core:.12,pullup:.1,pushup:.32,crunch:.2}},
  line:{label:'Vattenläge',weights:{glide:1,turn:.5,core:1,crunch:.85,handstand:1,distance:.2,fifteen:.35}},
  start:{label:'Starter',weights:{launch:1,fifteen:.7,jump:.65,rope:.2,squat:.35,deadlift:.3}},
  technique:{label:'Teknik',weights:{turn:1,glide:.9,distance:.25,fifteen:.35,pullup:.15}},
}
export const ranks=stages
export const trainingXp=energy=>energy*.4
export const gameXp=gainz=>gainz*.6
const curve=x=>-Math.expm1(-x)
const clamp=(x,max)=>Number.isFinite(x)?Math.max(0,Math.min(x,max)):0
const quantity=n=>clamp(n,Number.MAX_SAFE_INTEGER)

function careerXp(training,game,{goalXp=0,raceXp=0,gearBonus=0,raceGainz=0}){
  return goalXp+raceXp+Math.round(trainingXp(training)+gameXp(game-clamp(gearBonus+raceGainz,game)))
}

// One progression curve for the personal career and the coach's sandbox.
// Each completed pass provides base credit. Mini-games and tour races
// direct further development to the corresponding exercise.
export function careerProgress({real={},played={},special,poolKickGainz,gearBonus=0,goalXp=0,raceXp=0,raceGainz=0,skillAdjustments={}}={}, {grow=true,effects={},levels,strokeCurve}={}){
  const points={},visual={},gainz={},experience={}
  let training=0,game=0
  for(const [id,{mix}] of Object.entries(disciplines)){
    const base=quantity(real[id])
    training+=base
    const effect=clamp(effects[id]??100,150)/100
    points[id]=0
    for(const [exercise,weight] of Object.entries(mix)){
      const earned=quantity(played[exercise])
      game+=earned
      const value=trainingXp(base)*weight+gameXp(earned)
      experience[exercise]=value
      points[id]+=value
      gainz[exercise]=value*effect
    }
    visual[id]=points[id]*effect
  }
  const scores=Object.entries(skills).map(([id,{label,weights}])=>{
    const dose=Object.entries(weights).reduce((sum,[key,weight])=>sum+experience[key]*weight,0)
    const earned=100*curve(dose/4200)
    const adjustment=skillAdjustments[id]||0
    const progress=clamp(earned+adjustment,100)
    return {id,label,value:Math.round(progress),progress,...(adjustment&&{earned,adjustment})}
  })
  // Map turns and core work to the leg and trunk contours. Slow the
  // existing Gainz curve down to career scale, independently of scores.
  gainz.jump+=gainz.turn*.45
  gainz.pullup+=gainz.glide*.2+(gainz.core+gainz.crunch)*.15+gainz.handstand*.36
  gainz.bench+=gainz.pushup*.6
  const trained=novaBuild(Object.fromEntries(Object.entries(gainz).map(([key,n])=>[key,n/18])))
  // Mini-game energy and tour Gainz advance the career. Gear bonuses
  // improve the skill above and retain XP only under the old rules.
  // A paid race sets its own XP. Its Gainz still train the skills above.
  const xp=careerXp(training,game,{goalXp,raceXp,gearBonus,raceGainz})
  const build={...trained,total:xp}
  // Career progress replaces elapsed time so a rest week never shrinks the figure.
  const height=grow?1+.13*curve(xp/10600):1
  const breadth=.055*curve((visual.gym+.45*visual.sprint)/3500)-.048*curve(visual.distance/3500)
  const {level}=levelAt(xp,levels)
  const gym=points.gym,land=Math.max(0,points.land-gameXp(poolKicks({poolKickGainz,special,played})))
  return {build,stage:careerStage(level,levels),career:careerRules(levels),profile:trainingFocus(points),...(special&&{special}),...(gym||land?{conditioning:{gym,land}}:{}),...(strokeCurve&&{strokeCurve}),growth:{height,width:height*(1+breadth)},scores,level,xp,points,goalXp,
    rank:ranks.findLast(([min])=>level>=min)[1],nextRank:ranks.find(([min])=>level<min),
    gainz:Math.round(game),training:Math.round(training),played}
}

// The wallet needs the training total only. Focus distribution changes
// skill scores but never XP, so completing a workout needs no diary fetch.
export function awardCareer(state,training,levels,revision){
  let game=0
  for(const {mix} of Object.values(disciplines)){
    for(const mode of Object.keys(mix))game+=quantity(state.gainz?.[mode])
  }
  const xp=careerXp(training,game,{gearBonus:state.gearBonus,goalXp:state.goalBonus?.xp,...raceCredit(state)})
  return creditLevels(state,xp,levels,revision)
}

// Four weeks per month and targets of 4/2/2 sessions. All simulated energy
// is used in the corresponding exercises without equipment bonuses.
export function simulate(week,month,options){
  const weeks=clamp(month,monthsMax)*4
  const targets={swim:4,strength:2,dryland:2}
  const totals={swim:0,strength:0,dryland:0}
  const counts={},real={},played={}
  for(const [id,{area}] of Object.entries(disciplines)){
    counts[id]=clamp(week[id],targets[area])
    totals[area]+=counts[id]
  }
  const budget=weeklyBudget(Object.fromEntries(Object.entries(totals).map(([id,done])=>[id,{done,target:done?targets[id]:0}])))
  for(const [id,{area,mix}] of Object.entries(disciplines)){
    real[id]=weeks*budget[area]*counts[id]/Math.max(1,totals[area])
    for(const [exercise,weight] of Object.entries(mix))played[exercise]=real[id]*weight
  }
  return careerProgress({real,played},options)
}
