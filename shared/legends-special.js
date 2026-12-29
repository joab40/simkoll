import { recordGainz } from './legends-history.js'
import { lessonReward,tenths,useLesson } from './legends-learning.js'

export const raceClasses={Dam:'Tjejer',Herr:'Killar'}
// Historical profiles, heats and tour results may still include the age band.
export const raceCategory=id=>typeof id==='string'?/^(Dam|Herr)(?:-junior|-senior)?$/.exec(id)?.[1]:undefined
export const classLabel=id=>raceClasses[raceCategory(id)]||'Öppen klass'
export const figureLabel=id=>({Dam:'Tjej',Herr:'Kille'})[raceCategory(id)]??'Öppen'
// Older active races keep the reference line that applied when they started.
export const recordClass=(id,stage)=>({category:raceCategory(id)||'Dam',level:(stage?stage!=='senior':id?.endsWith('-junior'))?'KJR':id?'KR':'SR'})
export const strokes=['freestyle','breaststroke','backstroke','butterfly']
export const goalCourses={
  freestyle:[50,100,200,400,800,1500],backstroke:[50,100,200],breaststroke:[50,100,200],butterfly:[50,100,200],
}
export const directions={record:'Slå rekord',time:'Nå en måltid',all:'Utveckla alla simsätt',avatar:'Ha kul med min avatar',friends:'Hänga med kompisar'}
export function activeGoal(data,favorite){
  const goal=data?.ambition
  if(goal&&goal.kind!=='time')return goal
  const times=data?.strokeGoals
  const stroke=goal?.stroke||(times?.[favorite]?favorite:strokes.find(s=>times?.[s]))
  if(times?.[stroke])return {kind:'time',stroke,...times[stroke]}
}
export const specialties={
  start:{label:'Start',mode:'launch',energy:5},
  under:{label:'Undervattensarbete',mode:'glide',energy:5},
  kick:{label:'Benspark',mode:'jump',energy:10},
  timing:{label:'Tajming',mode:'fifteen',energy:10},
  turn:{label:'Vändning',mode:'turn',energy:5},
  trial:{label:'Testlopp i 3D',mode:'fifteen',energy:5},
  // Kept for older studio publications. Relay rewards now live in Tävlingar.
  relay:{label:'Lagkapp med övningslag',mode:'launch',energy:0},
}
export const parts=['start','under','kick','timing','turn']
export const speedDefaults={focus:100,gym:100,land:100,transfer:6}
const defaultCurve={pace:100,freestyle:100,breaststroke:100,backstroke:100,butterfly:100,speed:speedDefaults}
export const defaultSpecial={
  ...Object.fromEntries(Object.entries(specialties).map(([k,v])=>[k,{energy:v.energy,gainz:k==='relay'?10:v.energy}])),
  favorite:{bonus:20,changes:1},
  curve:defaultCurve,
}
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
export function specialError(config){
  if(!object(config)||Object.keys(config).some(k=>!Object.hasOwn(defaultSpecial,k)))return 'Kontrollera träningsreglerna.'
  // Published price lists from before self-service changes have no favorite key.
  if(Object.hasOwn(config,'favorite')){
    const f=config.favorite
    if(!object(f)||Object.keys(f).length!==2||!Number.isInteger(f.bonus)||f.bonus<0||f.bonus>100||
      !Number.isInteger(f.changes)||f.changes<0||f.changes>7)return 'Välj 0–100 % bonus och 0–7 byten per vecka.'
  }
  if(Object.hasOwn(config,'curve')){
    const c=config.curve
    if(!object(c)||Object.keys(c).some(k=>!Object.hasOwn(defaultCurve,k))||!Number.isInteger(c.pace)||c.pace<50||c.pace>150||
      !strokes.every(id=>Number.isInteger(c[id])&&c[id]>=0&&c[id]<=125))
      return 'Välj 50–150 % för utvecklingstakten och 0–125 % för tidsvinsten.'
    if(Object.hasOwn(c,'speed')&&(!object(c.speed)||Object.keys(c.speed).length!==4||
      !Object.keys(speedDefaults).every(id=>Number.isInteger(c.speed[id])&&c.speed[id]>=0&&c.speed[id]<=(id==='transfer'?25:200))))
      return 'Välj 0–200 % för fartbonusarna och 0–25 % för överföring till andra simsätt.'
  }
  for(const [id,{label}] of Object.entries(specialties)){
    const row=config[id]
    if(!object(row)||Object.keys(row).length!==2||![row.energy,row.gainz].every((n,i)=>Number.isInteger(n)&&n>=(id==='relay'&&!i?0:1)&&n<=25))
      return label+' behöver 1–25 energi och Gainz.'
  }
}
export function specialRules(config){
  if(specialError(config))return defaultSpecial
  if(config.favorite&&config.curve?.speed&&!config.relay.energy)return config
  return {...defaultSpecial,...config,relay:defaultSpecial.relay,curve:{...defaultCurve,...config.curve}}
}

// Benspark and upphopp share an exercise balance. Preserve the actual base
// credit from now on. Older totals only retain kicks including favorite bonuses.
export function poolKicks({poolKickGainz,special,played,gainz}){
  return Math.min((played||gainz)?.jump||0,poolKickGainz??strokes.reduce((n,id)=>n+(special?.[id]?.kick||0),0))
}

// Keep fractions per stroke in 1/400 Gainz. A medley specialist shares the
// percentage equally across the four strokes, including at odd studio rates.
export const specialtyPercent=(favorite,bonus)=>favorite==='medley'?bonus/4:favorite?bonus:0
export function favoriteRate(favorite,stroke,config){
  if(!strokes.includes(stroke)||(favorite!==stroke&&favorite!=='medley'))return 0
  return specialtyPercent(favorite,specialRules(config).favorite.bonus)
}
const bonusUnits=(state,stroke,gainz,rate)=>(state.strokeRemainders?.[stroke]||0)+gainz*rate*4
export const strokeBonus=(state,stroke,gainz,rate=0)=>Math.floor(bonusUnits(state,stroke,gainz,rate)/400)

// Only write to the new snapshot. Never change base exercise Gainz or XP.
export function addStroke(next,stroke,part,gainz,rate=0){
  const units=bonusUnits(next,stroke,gainz,rate)
  const bonus=Math.floor(units/400)
  const previous=next.special?.[stroke]||{}
  next.special={...next.special,[stroke]:{...previous,[part]:tenths((previous[part]||0)+gainz+bonus)}}
  if(rate)next.strokeRemainders={...next.strokeRemainders,[stroke]:units%400}
  return bonus
}
export function strokeReceipt(state,stroke,price,part='timing'){
  const lesson=lessonReward(state,stroke,part,price.gainz)
  const bonus=strokeBonus(state,stroke,price.gainz,price.rate)
  return {stroke,...price,...(bonus&&{strokeBonus:bonus}),...(lesson&&{lesson})}
}
function check(ok,message,status=400){if(!ok)throw Object.assign(new Error(message),{status})}
export function trainingPrice(config,kind,consent,available,favorite,stroke){
  if(!consent)return null
  const p=specialRules(config)[kind]
  check(Object.hasOwn(specialties,kind)&&consent.energy===p.energy&&consent.gainz===p.gainz,'Träningspriset har ändrats. Öppna spelet igen.',409)
  check(available>=p.energy,'Du behöver mer energi. Välj fri övning eller hämta ditt saldo igen.',409)
  const rate=favoriteRate(favorite,stroke,config)
  return {...p,...(rate&&{rate})}
}
export const totalStroke=(special,stroke)=>tenths(parts.reduce((sum,id)=>sum+(special?.[stroke]?.[id]||0),0))
export const strokeTotals=special=>Object.fromEntries(strokes.map(id=>[id,totalStroke(special,id)]))
export const strokeLevel=total=>1+Math.floor(total/100)
export const savedSeconds=hundredths=>(hundredths/100).toFixed(2).replace('.',',')+' s'
// Levels and hundredths saved for balanced training on a beginner's 50 m
// breaststroke in a short course. Each part earns its share continuously.
export const curveAnchors=[[1,0],[5,70],[10,130],[20,200],[30,240],[50,280]]
const ceiling=300
export function skillCurve(n,pace=100){
  const level=1+Math.max(0,n)*pace/100/(100/parts.length)
  for(let i=1;i<curveAnchors.length;i++){
    const [to,end]=curveAnchors[i]
    if(level>to)continue
    const [from,start]=curveAnchors[i-1]
    return (start+(end-start)*(level-from)/(to-from))/ceiling
  }
  const [last,value]=curveAnchors.at(-1)
  return 1-(1-value/ceiling)*Math.exp(-(level-last)/10)
}
export function swimBenefit(special,stroke,distance,pool,lengthIndex,curve=defaultCurve){
  const gained=special?.[stroke]
  if(!gained)return 0
  // A bounded effect specific to this stroke and the actual number of walls.
  const sprint=Math.min(1,50/distance)
  const turns=lengthIndex===undefined?Math.max(0,1-pool/distance):Number(lengthIndex>0)
  const credit=id=>skillCurve(gained[id]||0,curve.pace)
  // Two 17.90 s lengths with weights .8 and 1.0 respectively. Taper
  // the relative advantage on longer races so endurance still matters.
  const scale=ceiling/(3580*.9)*(curve[stroke]/100)*(.5+.5*sprint)
  return scale*(.2*sprint*credit('start')+.18*credit('under')+
    .22*credit('kick')+(.4-.2*sprint)*credit('timing')+.2*turns*credit('turn'))
}
export function weakest(special,stroke){
  return parts.reduce((pick,id)=>(special?.[stroke]?.[id]||0)<(special?.[stroke]?.[pick]||0)?id:pick)
}

// The exercise ledger owns training XP.
export function trainStroke(state,view,price,stroke,kind,now=Date.now(),source=kind==='trial'?'trial':'special'){
  const {energy,gainz}=price
  check(view.energy>=energy,'Energin räcker inte längre.',409)
  const part=kind==='trial'?'timing':kind
  const mode=specialties[kind].mode
  const used=Math.min(view.reserve,energy)
  const next={...state,reserve:{shared:view.reserve-used},spent:{shared:Object.values(state.spent||{}).reduce((sum,n)=>sum+n,0)+energy-used},
    gainz:{...view.gainz,[mode]:(view.gainz[mode]||0)+gainz},history:recordGainz(state,mode,gainz)}
  if(mode==='jump')next.poolKickGainz=poolKicks(state)+gainz
  addStroke(next,stroke,part,gainz,price.rate)
  useLesson(next,stroke,part,gainz,source,now)
  return next
}

export function targetFor(stroke,part,i){
  const variant=strokes.indexOf(stroke)
  const beat=parts.indexOf(part)
  return {period:1750+90*variant+80*beat,center:[.33,.68,.49,.79,.41,.59][(i+variant+2*beat)%6]}
}

export function specialAction(state,view,body,now,newId,config){
  const {action,stroke,part}=body
  const validCourse=()=>strokes.includes(stroke)&&[25,50].includes(body.pool)&&goalCourses[stroke].includes(body.distance)
  if(action==='special-direction'){
    const {kind,distance,pool,record}=body
    check(['all','friends','avatar','record'].includes(kind),'Välj en inriktning.')
    if(kind==='record')check(validCourse()&&['club','SR','VR'].includes(record),'Välj en giltig rekordgren.')
    return {next:{...state,ambition:kind==='record'?{kind,stroke,distance,pool,record}:{kind}}}
  }
  if(action==='special-goal'){
    const {distance,pool,time}=body
    check(validCourse()&&
      (time===null||(Number.isInteger(time)&&time>=25*distance&&time<=600*distance)),'Kontrollera gren och måltid.')
    const goals={...state.strokeGoals}
    if(time===null)delete goals[stroke]
    else goals[stroke]={distance,pool,time}
    const next={...state,strokeGoals:goals}
    if(time)next.ambition={kind:'time',stroke}
    else if(state.ambition?.kind==='time'&&state.ambition.stroke===stroke)delete next.ambition
    return {next}
  }
  if(action==='special-start'){
    check(strokes.includes(stroke)&&parts.includes(part),'Välj simsätt och moment.')
    const price=trainingPrice(config,part,body.price,view.energy,view.favoriteStroke,stroke)
    check(price,'Välj ett träningspass.')
    const sprint=part==='start'&&body.sprint===true
    const specialRound={id:newId,part,stroke,price,start:now,...(sprint&&{sprint})}
    return {next:{...state,specialRound},roundId:newId}
  }
  const round=state.specialRound
  check(action==='special-end'&&round&&!round.sprint&&body.roundId===round.id,'Passet är inte aktivt längre.',409)
  const {moves}=body
  check(Array.isArray(moves)&&moves.length===3&&moves.every((ms,i)=>Number.isInteger(ms)&&ms>=0&&
    ms<=targetFor(round.stroke,round.part,i).period),'Kontrollera försöken.')
  const elapsed=now-round.start
  check(elapsed>=Math.max(300,moves.reduce((a,b)=>a+b,0)-180)&&elapsed<7200000,'Kontrollera passets tid.')
  const next=trainStroke(state,view,round.price,round.stroke,round.part,now)
  delete next.specialRound
  const hits=moves.filter((ms,i)=>{
    const {period,center}=targetFor(round.stroke,round.part,i)
    return Math.abs(ms/period-center)<=.105
  }).length
  const result={id:round.id,...strokeReceipt(state,round.stroke,round.price,round.part),part:round.part,hits}
  return {next:{...next,specialReceipt:result},result}
}
