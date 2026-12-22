import { novaBuild } from './nova/build.js'

// Fictional, repeatable training weeks for the coach's sandbox. There is
// deliberately no link to a swimmer's measurements, attendance or account.
export const monthsMax=24
export const disciplines={
  sprint:{label:'Sprint',area:'swim',mix:{fifteen:.6,launch:.4}},
  distance:{label:'Distans',area:'swim',mix:{distance:1}},
  technique:{label:'Teknik',area:'swim',mix:{glide:.6,turn:.4}},
  gym:{label:'Gym',area:'strength',mix:{squat:.4,pullup:.35,bench:.25}},
  land:{label:'Landträning',area:'dryland',mix:{jump:.4,rope:.25,core:.35}},
}
export const plans={
  all:{label:'Allround',week:{sprint:1,distance:2,technique:1,gym:1,land:1}},
  sprint:{label:'Sprint',week:{sprint:3,distance:0,technique:1,gym:2,land:2}},
  distance:{label:'Distans',week:{sprint:0,distance:3,technique:1,gym:0,land:1}},
  gym:{label:'Styrka',week:{sprint:1,distance:0,technique:1,gym:2,land:1}},
}
export const skills={
  strength:{label:'Styrka',weights:{gym:1,land:.18}},
  power:{label:'Explosivitet',weights:{land:.7,sprint:.55,gym:.25}},
  endurance:{label:'Uthållighet',weights:{distance:1,land:.12}},
  line:{label:'Vattenläge',weights:{technique:.8,land:.35,distance:.2}},
  start:{label:'Starter',weights:{sprint:.7,land:.4,gym:.18}},
  technique:{label:'Teknik',weights:{technique:1,distance:.25,sprint:.12}},
}
const ranks=[[100,'Icon'],[80,'Legend'],[50,'Elit'],[25,'Utmanare'],[10,'Talang'],[1,'Rookie']]
const curve=x=>-Math.expm1(-x)
const clamp=(x,max)=>Number.isFinite(x)?Math.max(0,Math.min(x,max)):0

// The simulator assumes 4 weeks per month and targets of 4/2/2 sessions.
// Split the capped swim energy between its three disciplines. Assume all
// available energy is used, with no purchases, reserve or equipment bonuses.
export function simulate(week,month,{grow=true,effects={}}={}){
  const weeks=clamp(month,monthsMax)*4
  const targets={swim:4,strength:2,dryland:2}
  const totals={swim:0,strength:0,dryland:0}
  const counts={},points={},visual={},gainz={}
  for(const [id,{area}] of Object.entries(disciplines)){
    counts[id]=clamp(week[id],targets[area])
    totals[area]+=counts[id]
  }
  let total=0
  for(const [id,{area,mix}] of Object.entries(disciplines)){
    const amount=weeks*100*counts[id]/Math.max(targets[area],totals[area])
    points[id]=amount
    total+=amount
    visual[id]=amount*clamp(effects[id]??100,150)/100
    for(const [exercise,weight] of Object.entries(mix)){
      gainz[exercise]=(gainz[exercise]||0)+visual[id]*weight
    }
  }
  const scores=Object.entries(skills).map(([id,{label,weights}])=>{
    const dose=Object.entries(weights).reduce((sum,[key,weight])=>sum+points[key]*weight,0)
    return {id,label,value:Math.round(100*curve(dose/4200))}
  })
  // Map turns and core work to the leg and trunk contours. Slow the
  // existing Gainz curve down to career scale, independently of scores.
  gainz.jump+=gainz.turn*.45
  gainz.pullup+=gainz.glide*.2+gainz.core*.15
  const trained=novaBuild(Object.fromEntries(Object.entries(gainz).map(([key,n])=>[key,n/18])))
  const build={...trained,total:Math.round(total)}
  const activity=weeks?Math.min(1,total/(weeks*100)):0
  const height=grow?1+.13*curve(weeks/53)*activity:1
  const breadth=.055*curve((visual.gym+.45*visual.sprint)/3500)-.048*curve(visual.distance/3500)
  const level=1+Math.floor(build.total/250)
  return {build,growth:{height,width:height*(1+breadth)},scores,level,
    rank:ranks.find(([min])=>level>=min)[1],gainz:build.total}
}
