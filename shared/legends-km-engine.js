import { paceGap } from './legends-pace-gaps.js'
import { careerPace,fatigueAt,paceBand,pacingCost,raceEffort,trainingFocus } from './legends-pacing.js'
import { goalCourses,strokes as trainingStrokes,swimBenefit } from './legends-special.js'
import { strokeBonus, strokeForLeg } from './legends-splits.js'
import { playerCategory, strokeName, wearOutfit } from './legends-player.js'
import { neutralStart } from './legends-start.js'
import { startLevel } from './legends-entry.js'
import { turnLevel } from './legends-turn.js'
import { underwaterLevel } from './legends-underwater.js'
import { speedProfile } from './legends-speed.js'

export const distances={
  ...goalCourses,medley:[100,200,400],
}
export function eventChoices(pool){
  const events=[]
  for(const [stroke,meters] of Object.entries(distances)){
    for(const distance of meters){
      if(stroke!=='medley'||distance>=4*pool)events.push({stroke,distance,relay:false})
    }
  }
  for(const stroke of ['freestyle','medley']){
    for(const distance of [25,50,100])if(distance>=pool)events.push({stroke,distance,relay:true})
  }
  events.push({stroke:'freestyle',distance:200,relay:true})
  return events
}

export const eventCode=e=>(e.relay?'4x':'')+e.distance+'-'+e.stroke
export const eventLabel=e=>(e.relay?'4 × ':'')+e.distance+' m '+(e.relay&&e.stroke==='freestyle'?'fritt':strokeName(e.stroke).toLowerCase())
export function kmTime(t){
  if(t==null)return '–'
  const pad=x=>String(x).padStart(2,'0')
  const minutes=Math.floor(t/6000)
  return (minutes?minutes+':':'')+pad(Math.floor(t/100)%60)+','+pad(t%100)
}
export function lengthsFor(event,pool){
  const count=event.distance*(event.relay?4:1)/pool
  return Array.from({length:count},(_,i)=>{
    const leg=Math.floor(i*4/count)
    if(event.stroke!=='medley')return event.stroke
    return event.relay?strokeForLeg('medley',leg):['butterfly','backstroke','breaststroke','freestyle'][leg]
  })
}

// A single skill profile for a player's time trials and club championships.
export function raceSkills({scores,played,special,points,career,strokeCurve,conditioning}){
  const skills=Object.fromEntries(scores.map(s=>[s.id,s.value]))
  skills.turn=turnLevel(skills.technique,played?.turn)
  const {focus,total}=trainingFocus(points)
  skills.focus=focus
  skills.work=Math.round(total)
  if(career)skills.gap=career.gap
  if(special)skills.special=special
  if(conditioning)skills.conditioning=conditioning
  if((special||conditioning)&&strokeCurve)skills.strokeCurve=strokeCurve
  return skills
}

// Race times are fictional hundredths. The weights interpolate from the
// sprint to the distance profile; height, body type and skin never enter.
export function raceWeights(distance){
  const long=Math.min(1,Math.max(0,Math.log2(distance/50)/3))
  return {power:25-20*long,speed:30-20*long,endurance:5+35*long,line:15+10*long,
    start:15-10*long,turn:10+5*long}
}
const pace={freestyle:1490,backstroke:1610,butterfly:1560,breaststroke:1790}
const unit=x=>Math.max(0,Math.min(1,x))
function raceProfile(p,event){
  const fallback=unit(((p.level||1)-1)/100)
  const score=id=>p.skills?.[id]==null?fallback:unit(p.skills[id]/100)
  const start=score('start'),power=score('power'),line=score('line')
  const technique=score('technique'),turn=score('turn'),endurance=score('endurance')
  const speed=.45*power+.35*score('strength')+.2*technique
  const w=raceWeights(event.distance)
  const ability=(w.speed*speed+w.power*power+w.endurance*endurance+w.line*(line+technique)/2+w.start*start+w.turn*turn)/100
  const kit=[.003,event.distance<=100 ? .006 : 0,.005,event.distance>=400 ? .006 : 0][p.model.raceSuit]||0
  const focus=(p.skills?.focus??0)/100
  return {ability,start,power,turn,line,technique,endurance,kit,focus,work:p.skills?.work||0}
}

// Each leg starts afresh for relays. A change of stroke in an individual
// medley is still a turn, not a second start. One pace variation per athlete.
export function swimRace(event,pool,athletes,random=Math.random,plan='even'){
  const strokes=lengthsFor(event,pool)
  const times=[],reactions=[],efforts=[]
  const first=athletes[0]
  const pose=first&&!first.legacyClock?
    {startLevel:startLevel(first.skills,(first.level||1)-1)}:{}
  const lengths=event.distance/pool
  for(const [leg,p] of athletes.entries()){
    const s=raceProfile(p,event)
    // Record the level once per athlete. The split below already
    // includes the benefit of turn practice.
    if(lengths>1&&!first.legacyClock){
      const level=Math.round(100*s.turn)
      if(event.relay)(pose.turnLevels??=[])[leg]=level
      else pose.turnLevel=level
    }
    const legStroke=event.relay?strokes[leg*lengths]:event.stroke
    // Keep only the levels for strokes actually swum. The existing pace
    // calculation includes training credit, so the pose adds no time bonus.
    if(!p.legacyClock){
      const read=stroke=>underwaterLevel(p.skills,stroke,(p.level||1)-1)
      if(event.relay)(pose.relayUnderLevels??=[])[leg]=read(legStroke)
      else pose.underLevels=Object.fromEntries([...new Set(strokes)].map(stroke=>[stroke,read(stroke)]))
    }
    const gap=!p.legacyClock&&playerCategory(p.model)==='Dam'?paceGap(legStroke,event.distance,pool,p.skills?.gap):0
    const form=(random()-.5)*.021
    const effort=raceEffort(event.distance,s.endurance,s.focus,plan)
    efforts.push(effort)
    const {blend,fit,preference}=careerPace(s,event.distance)
    // Relay takeovers have their own clock from the incoming touch.
    const reaction=Math.round((leg?32-16*s.start:neutralStart(s.start))+12*(random()-.5))
    reactions.push(reaction)
    let saved=0
    const profiles={}
    for(let i=0;i<lengths;i++){
      const stroke=strokes[leg*lengths+i]
      const favorite=p.model.favoriteStroke
      const specialty=favorite===event.stroke||favorite===stroke ? .013 : 0
      const starts=(p.experience?.[stroke]||0)+(event.stroke==='medley'?p.experience?.medley||0:0)
      const practice=.001*Math.min(10,starts)
      const benefit=swimBenefit(p.skills?.special,stroke,event.distance,pool,i,p.skills?.strokeCurve)
      const suit=p.model.raceSuit===2&&stroke!=='breaststroke' ? .001 : s.kit
      const fraction=(i+.5)/lengths
      const load=fatigueAt(effort,fraction)
      const short=event.distance<=50
      const fatigue=short?fraction*(.018+event.distance/3000)*(1-.8*s.endurance):.146*load
      const {cost,peak}=paceBand(event,stroke,pool)
      const delta=-specialty-practice-suit+form+(random()-.5)*.008+pacingCost(effort,fraction,s.endurance)
      const base=pace[stroke]*pool/25
      const rate=1.025+cost-.165*s.ability-preference+fatigue+delta
      // A late push costs time and distance off the wall. Keep the start
      // and the changeover once per swimmer, even for an 800 m relay.
      const wall=i===0?reaction-174-38*s.power-26*s.start:-12-34*s.turn-14*s.technique+(short?0:19*load)
      // Fewer push-offs also cost time before the elite curve takes over.
      // Keep old tour replays on the clock used to calculate their placing.
      const course=pool===50&&!p.legacyClock?0.0175:0
      const ordinary=base*(rate+course)+wall-22*s.line
      const shape=!event.relay&&event.stroke==='medley'?pace[stroke]/1612.5:1
      const opening=(i?0:reaction-66-113)+113/lengths
      const elite=peak*shape*pool/25*(1.055-.067*fit+delta+fatigue*.58)+opening
      // Distribute the whole-event difference without rounding drift or changing the reaction clock.
      const offset=Math.round(gap*(i+1)/lengths)-Math.round(gap*i/lengths)
      // Carry fractional hundredths within this leg. Rounding each length's
      // improvement separately could erase small gains for an entire 1500 m.
      const before=Math.round(saved)
      saved+=benefit*(base+(peak*shape*pool/25-base)*blend)
      const raw=Math.round(ordinary+(elite-ordinary)*blend)-(Math.round(saved)-before)
      if(!(stroke in profiles))profiles[stroke]=speedProfile(p.skills,event,pool,stroke)
      const boost=profiles[stroke]
      // Protect the reaction, equipment, tactics and race-day variation.
      // Leave some influence from ordinary skills even at very high doses.
      const variable=base*(delta+.016)+(i?0:reaction-76)
      const margin=boost?Math.max(0,raw-boost.limit-variable):0
      times.push(raw+offset-(boost?Math.round(margin*(i?boost.next:boost.first)*.97):0))
    }
  }
  return {...pose,times,reactions,efforts,total:times.reduce((a,b)=>a+b,0)}
}

// Same neutral form, race outfit and skills for test races and sprint practice.
export function trialPace(event,pool,model,progress,plan){
  return neutralPace(event,pool,{model,skills:raceSkills(progress)},plan)
}
// Compare the same athlete twice. Keep ordinary skills, suit, favorite,
// form and pacing identical, even when a drill also gave general Gainz.
export function trainingTime(stroke,distance,pool,model,progress){
  const event={stroke,distance,relay:false}
  const baseline=trialPace(event,pool,model,{...progress,special:{...progress.special,[stroke]:undefined}},'even').total
  const current=trialPace(event,pool,model,progress,'even').total
  return {baseline,current,saved:baseline-current}
}
export const strokeSavings=(model,progress)=>Object.fromEntries(trainingStrokes.map(stroke=>
  [stroke,progress.special?.[stroke]?trainingTime(stroke,50,25,model,progress).saved:0]))
function neutralPace(event,pool,person,plan){
  const athlete={...person,model:wearOutfit(person.model,1)}
  return swimRace(event,pool,[athlete],()=>.5,plan)
}

// An all-out 25 m uses the opening split, with no energy held back for
// the second length. Replace the race specialty with the displayed bonus.
export function sprintBase(stroke,person){
  const athlete={...person,model:{...person.model,favoriteStroke:undefined}}
  const {times}=neutralPace({stroke,distance:50,relay:false},25,athlete)
  return Math.round(times[0]*.983)
}
export function sprint25(marker,stroke,model,progress,bonus=strokeBonus(model.favoriteStroke,stroke,true)){
  const sprint=sprintBase(stroke,{model,skills:raceSkills(progress)})
  const penalty=Math.round(350*Math.abs(marker-.5))
  return sprint-bonus+penalty
}

// Fastest seed in the centre, then alternate right and left. Spread the
// fastest qualifiers across heats, with the strongest heat swimming last.
function middleLane(index,lanes){
  return lanes/2+(index%2?(index+1)/2:-index/2)
}
function makeHeat(event,round,number,entries,lanes){
  return {event,round,number,entries:entries.map((entry,i)=>({...entry,lane:middleLane(i,lanes)})).sort((a,b)=>a.lane-b.lane)}
}
const bySeed=(a,b)=>(a.seed??Infinity)-(b.seed??Infinity)||(a.rank??0)-(b.rank??0)
export function seedProgramme(meet,people,history={}){
  const members=new Map(people.map(p=>[p.id,p]))
  return meet.events.flatMap((e,event)=>{
    const ids=e.relay?e.teams.map((_,i)=>i):e.ids
    const key=meet.pool+'-'+eventCode(e)
    const sorted=ids.map((id,rank)=>{
      const team=e.relay?e.teams[id].ids:[id]
      const estimated=swimRace(e,meet.pool,team.map(k=>members.get(k)),()=>.5).total
      return {id,rank,estimated,seed:history[key]?.[id]?.best??null}
    }).sort((a,b)=>a.seed||b.seed?bySeed(a,b):a.estimated-b.estimated||a.rank-b.rank)
    const count=Math.ceil(sorted.length/meet.lanes)
    const qualify=meet.format==='qualify'&&count>1
    const rows=Array.from({length:count},()=>[])
    sorted.forEach(({id,seed},i)=>{
      const heat=qualify?i%count:Math.floor(i/meet.lanes)
      rows[heat].push({id,seed})
    })
    // Avoid a lone swimmer in the slowest timed final.
    if(!qualify&&count>1&&rows.at(-1).length===1)rows.at(-1).unshift(rows.at(-2).pop())
    return rows.reverse().map((row,i)=>makeHeat(event,qualify?'qualify':'direct',i+1,row,meet.lanes))
  })
}
export function placings(heats){
  const results=heats.filter(h=>h.done).flatMap(h=>h.entries).filter(row=>row.total)
    .sort((a,b)=>a.total-b.total||bySeed(a,b)||a.lane-b.lane)
  return results.map(row=>({...row,place:1+results.findIndex(r=>r.total===row.total)}))
}

export function simulateNext(meet,people,random=Math.random){
  const members=new Map(people.map(p=>[p.id,p]))
  const heats=meet.heats.slice()
  const index=heats.findIndex(h=>!h.done)
  if(index<0)throw Object.assign(new Error('Alla heat är redan avgjorda.'),{status:409})
  const heat=heats[index],event=meet.events[heat.event]
  const key=meet.pool+'-'+eventCode(event)
  const records={...meet.records,[key]:{...meet.records?.[key]}}
  const entries=heat.entries.map(entry=>{
    const ids=event.relay?event.teams[entry.id].ids:[entry.id]
    const swimmers=ids.map(id=>members.get(id))
    if(swimmers.some(p=>!p))return {...entry,dns:true}
    const result=swimRace(event,meet.pool,swimmers,random)
    const groups=swimmers.map(p=>playerCategory(p.model))
    const raceClass=groups.every(Boolean)?new Set(groups).size===1?groups[0]:'mixed':null
    if(!event.relay&&swimmers[0].stage)result.stage=swimmers[0].stage
    if(raceClass)result.raceClass=raceClass
    if(event.relay)return {...entry,...result}
    const saved=records[key][entry.id]
    const best=Math.min((heat.round==='final'?entry.previous:entry.seed)??Infinity,saved?.best??Infinity)
    records[key][entry.id]={...(result.stage&&{stage:result.stage}),...(raceClass&&{raceClass}),best:Math.min(result.total,saved?.best??Infinity),starts:(saved?.starts||0)+1}
    return {...entry,...result,pb:Number.isFinite(best)&&result.total<best}
  })
  heats[index]={...heat,entries,done:true}
  if(heat.round==='qualify'&&heats[index+1]?.event!==heat.event){
    const results=placings(heats.filter(h=>h.event===heat.event))
    const finalists=results.slice(0,meet.lanes).map(row=>({id:row.id,seed:row.total,previous:row.seed}))
    if(finalists.length)heats.splice(index+1,0,makeHeat(heat.event,'final',1,finalists,meet.lanes))
  }
  return {...meet,heats,records,status:heats.every(h=>h.done)?'finished':'racing'}
}
