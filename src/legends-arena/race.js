import { flipTurn,turnProfile } from '../../shared/legends-turn.js'
import { underwaterProfile } from '../../shared/legends-underwater.js'
import { dolphinTiming,raceFlow,raceGain } from './underwater.js'
import { fatigueAt } from '../../shared/legends-pacing.js'
import { angleScale,backProgress,forearmAngle,sweepProgress } from '../../shared/legends-entry.js'
import { characterTraits } from '../legends-graphics/identity.js'
import { breastClock, breastKickTime, breakoutTime, crawlBreath, pulloutTime, standardTechnique, strokeClock, strokeProfile, surfaceBreath, surfaceTempo } from './technique.js'
import { swimRace, eventLabel, eventCode, lengthsFor } from '../../shared/legends-km-engine.js'
import { clubCap, huntCaps, presets, initial, options, strokeName } from '../../shared/legends-player.js'

export const intro=-4.4
export const footRelease=.118
// The front foot leaves the block at the recorded reaction (launch =
// footRelease). The hips start driving forward before that instant.
export const blockLoad=-.15
const surfaceApproach=[
  [1.46,4.7,-.83,-.06],[1.9,5.72,-.72,.17],[2.5,7.02,-.35,.17],[2.8,7.62,-.17,.095],
]
const flight=[
  [footRelease,.435,1.5,-.012],
  [.18,.723,1.518,-.016],[.30,1.226,1.46,-.13],[.52,2.01,1.114,-.496],
  [.68,2.55,.66,-.79],[.78,2.87,.33,-.779],[1.02,3.55,-.33,-.615],
  [1.17,3.947,-.61,-.325],...surfaceApproach,
]
// High hips and shoulders over the edge give the arms room to extend
// to the lip. Flex the elbows only as the weight shifts forward.
const ready=[-.438,1.608,-.39]
const trackStart=[
  [blockLoad,...ready],[-.095,-.385,1.57,-.411],[-.038,-.244,1.51,-.381],
  [.02,-.018,1.475,-.235],[.071,.211,1.473,-.09],...flight,
]
// The drill starts with the relay arm swing. Transfer the load onto the
// front leg so it reaches extension at the timed release, as in a dive.
const exchangeDrive=[
  [-4,-.23,1.66,1.29],[-1.42,-.21,1.664,1.24],[-.82,-.26,1.61,.71],
  [-.32,-.393,1.448,-.54],[-.202,-.438,1.37,-.727],
  [-.095,-.37,1.385,-.64],[-.038,-.244,1.39,-.47],
  [.02,-.018,1.42,-.26],[.071,.211,1.465,-.09],...flight,
]
export const backRelease=.226
export const openTurnRelease=.97
const runUp=2.6
// Lane numbers live in pool space. Empty lanes (DNS or hidden athletes)
// stay empty, even when the visible field contains a single swimmer.
const laneZ=(lane,count)=>((count+1)/2-lane)*2.5
function timeline(p,pool,count,strokes){
  const marks=[]
  let total=0
  for(const time of p.times)marks.push((total+=time)/100)
  return {...p,pool,strokes,marks,z:laneZ(p.lane,count),split:marks[0],finish:p.total/100,
    reaction:p.reactions[0]/100}
}
export function athleteShape(p){
  const {avatar}=p.model
  const breadth=(p.growth?.width??1)/(p.growth?.height??1)
  const size=1+((p.model.size??2)-2)*.034+(p.model.build===3?.025:0)+((p.growth?.height??1)-1)*.52
  const width=characterTraits(avatar).breadth*[1,1.02,.985,.975][p.model.build]*breadth
  const shoulder=.196*width*(1+.07*(p.build?.shoulders??0))
  return {avatar,size,width,shoulder}
}

function swimmer(p,pool,count,strokes){
  const {avatar,size,width,shoulder}=athleteShape(p)
  const tempo=p.tempo??Math.max(.7,Math.min(1.12,.93*pool*strokes.length*60/p.total+.02*(p.lane%3)))
  const meters=pool*strokes.length
  // Individual medley contains four equal sections. Relay lanes have
  // already been split into each athlete's own race.
  const strokeMeters=strokes[0]===strokes.at(-1)?meters:meters/4
  return {...timeline(p,pool,count,strokes),strokeMeters,avatar,size,width,shoulder,tempo,start:0}
}

// Only change the 3D race kit. Club swimmers race in their own colours,
// other lanes can keep their event caps. Never mutate the saved outfit.
const raceKit=model=>(model.swimClub&&!huntCaps.includes(model.cap))||!model.cap?{...model,cap:clubCap}:model

// A team has one continuous clock. Each swimmer has their own local clock
// starting on the incoming touch, including (not adding) the takeover time.
function relayLane(row,team,pool,count,strokes){
  const {lane,times,total,reactions}=row
  const entry=timeline({lane,best:row.best,name:team.name,color:team.color,crest:team.crest,times,total,reactions},pool,count,strokes)
  const n=strokes.length/4
  entry.legs=reactions.map((reaction,i)=>{
    const first=i*n,end=first+n
    // The shared KM playback supplies the visible athlete for each length.
    const {model,nickname,build,growth}=row.swimmers[first]
    const splits=times.slice(first,end)
    const leg=swimmer({model:raceKit(model),startLevel:i?0:row.startLevel,turnLevel:row.turnLevels?.[i],effort:row.efforts?.[i],name:nickname,build,growth,lane,times:splits,
      underLevels:{[strokes[first]]:row.relayUnderLevels?.[i]},
      total:splits.reduce((sum,t)=>sum+t,0),reactions:[reaction]},pool,count,strokes.slice(first,end))
    return {...leg,number:i+1,start:entry.marks[first-1]??0,exchange:i>0,fromFar:first%2===1}
  })
  return entry
}

export function legAt(p,t){
  return p.legs?.findLast(leg=>leg.start<=t)??p.legs?.[0]??p
}
export function exchangeAt(p,t){
  return p.legs?.find(leg=>leg.exchange&&t>=leg.start-runUp&&t<leg.start+2.7)
}
function relayChapters(legs,finish){
  return [[intro,'Presentation'],[-1.55,'Start'],
    ...legs.map((leg,i)=>[leg.start-runUp,'Växling '+(i+1)]),[finish-2.7,'Målgång']]
}
export function chaptersFor(race,mode){
  if(race.clip)return race.clip.chapters
  const team=race.relay&&race.swimmers.find(p=>p.lane===mode)
  return team?relayChapters(team.legs.slice(1),team.finish):race.chapters
}
export const laneTime=(race,p,time)=>p.ghost&&race.clip?.offset?time+race.clip.offset:time

export function raceField(swimmers,event,pool,lanes,round,partial=false){
  const sorted=[...swimmers].sort((a,b)=>a.total-b.total||a.lane-b.lane)
  const winner=sorted[0],finish=sorted.at(-1).finish
  const field={code:pool+'-'+eventCode(event),swimmers,sorted,winner,finish,end:finish+3,pool,lanes,round,partial,
    event:eventLabel(event),distance:event.distance,back:winner.strokes[0]==='backstroke'}
  if(event.relay){
    // The leader can change between exchanges. Never use the final winner
    // to schedule a camera cut at an earlier wall.
    const exchanges=[1,2,3].map(i=>swimmers.map(p=>p.legs[i]).sort((a,b)=>a.start-b.start)[0])
    return {...field,relay:true,distance:event.distance*4,exchanges,chapters:relayChapters(exchanges,winner.finish)}
  }
  const firstTurn=Math.min(...swimmers.map(p=>p.split))
  const chapters=[[intro,'Presentation'],[-1.55,'Start'],[.89,winner.strokes[0]==='backstroke'?'Ryggstart':'Dyk'],
    [4.3,strokeName(winner.strokes[0])]]
  if(winner.marks.length===2){
    const launch=Math.min(...swimmers.map(p=>p.split+(turnAt(p,1)?.release??.28)))
    chapters.push([firstTurn-1.07,'Vändning'],[launch,'Frånskjut'])
  }
  else if(winner.marks.length>2){
    const step=Math.ceil(winner.marks.length/4)
    for(let i=step;i<winner.marks.length;i+=step)chapters.push([winner.marks[i-1]-1,i*pool+' m'])
  }
  chapters.push([winner.finish-2.7,'Målgång'])
  return {...field,chapters}
}

// Input is the same visibility-filtered lane list as the 2D replay. There
// is no call to the simulator, no new randomness and no results write.
export function raceFromHeat({lanes,event,pool,laneCount,round,partial,techniques,venue,duel,personal}){
  const strokes=lengthsFor(event,pool)
  function fromLane(row){
    if(event.relay){
      const team=relayLane(row,event.teams[row.id],pool,laneCount,strokes)
      for(const leg of team.legs)leg.techniques=techniques
      return team
    }
    const {model,nickname,build,growth,exhausted}=row.swimmers[0]
    return swimmer({model:raceKit(model),startLevel:row.startLevel,turnLevel:row.turnLevel,exhausted,effort:row.efforts?.[0],name:nickname,build,growth,techniques:row.techniques??techniques,best:row.best,ghost:row.ghost,chase:row.chase,lane:row.lane,times:row.times,
      underLevels:row.underLevels,total:row.total,reactions:row.reactions},pool,laneCount,strokes)
  }
  const swimmers=lanes.map(fromLane).sort((a,b)=>a.lane-b.lane)
  const race=raceField(swimmers,event,pool,laneCount,round,partial)
  const chase=swimmers.find(p=>p.chase)
  if(chase)race.chase=chase.chase
  if(duel)race.duel=true
  if(personal)race.personal=fromLane(personal)
  if(venue)race.venue=venue
  return race
}

// Fixed studio examples are independent of real meets.
const event={stroke:'freestyle',distance:50,relay:false}
const entries=[
  {avatar:4,lane:4,tempo:1.04,skills:{strength:88,power:94,endurance:53,start:86,turn:54,technique:62,line:57}},
  {avatar:1,lane:5,tempo:1.063,skills:{strength:72,power:72,endurance:82,start:68,turn:93,technique:82,line:86}},
  {avatar:0,lane:3,skills:{strength:70,power:81,endurance:89,start:92,turn:70,technique:75,line:72}},
  {avatar:2,lane:6,skills:{strength:64,power:71,endurance:94,start:74,turn:86,technique:79,line:91}},
  {avatar:3,lane:2,skills:{strength:86,power:68,endurance:80,start:84,turn:72,technique:64,line:75}},
]
const examples=entries.map(p=>{
  const model={...initial,...presets[p.avatar],raceSuit:1,favoriteStroke:'freestyle',
    cap:[3,13,12,4,14][p.avatar],goggles:[1,2,3,5,4][p.avatar],position:1}
  // Technique demonstrations compare the same kick phases on a fixed clock.
  const skills={...p.skills,gap:0}
  const timing=swimRace(event,25,[{...p,skills,model}],()=>.5)
  return swimmer({...p,skills,...timing,underLevels:undefined,model,name:options.avatar[p.avatar]},25,8,['freestyle','freestyle'])
})
export const duel=raceField(examples.slice(0,2),event,25,8,'Final')
export const studio=raceField([...examples].sort((a,b)=>a.lane-b.lane),event,25,8,'Final')
export function relayExample(stroke,distance,pool){
  const teams=[{name:'Hajarna',color:0,crest:0},{name:'Blixtarna',color:1,crest:1}]
  const event={relay:true,stroke,distance,teams}
  const lanes=[[0,3,2,4],[1,2,4,0]].map((ids,id)=>{
    const people=ids.map(avatar=>examples.find(p=>p.avatar===avatar))
    const swimmers=people.flatMap(p=>Array(distance/pool).fill({...p,nickname:p.name}))
    return {lane:4+id,id,swimmers,...swimRace(event,pool,people,()=>.5)}
  })
  return raceFromHeat({lanes,event,pool,laneCount:8,round:'Testlopp'})
}
export const {swimmers,winner,finish,end,chapters}=duel
export const turn=swimmers[0].split
export const clamp=x=>Math.min(1,Math.max(0,x))
export const mix=(a,b,t)=>a+(b-a)*t
export function ramp(x,a,b){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}

// Cubic interpolation through timed key poses, with the tangents in seconds.
export function track(t,frames){
  if(t<=frames[0][0])return frames[0].slice(1)
  const i=frames.findIndex(f=>t<f[0])
  if(i<0)return frames.at(-1).slice(1)
  const a=frames[Math.max(i-2,0)],b=frames[i-1],c=frames[i],d=frames[Math.min(i+1,frames.length-1)]
  const dt=c[0]-b[0],u=(t-b[0])/dt
  return b.slice(1).map((v,n)=>{
    const j=n+1
    return mix(v,c[j],u*u*(3-2*u))+dt*u*(1-u)*((1-u)*(c[j]-a[j])/(c[0]-a[0])-u*(d[j]-v)/(d[0]-b[0]))
  })
}

const back=stroke=>stroke==='backstroke'
function tumble(stroke,next){return stroke===next&&flipTurn(stroke)}
export function turnAt(p,i,settings){
  if(!i||p.turnLevel==null||p.legacyMotion)return null
  const stroke=p.strokes[i]
  return turnProfile(tumble(p.strokes[i-1],stroke),p.turnLevel,settings??p.technique??p.techniques?.[stroke])
}
export function lengthAt(p,t){
  const next=p.marks.findIndex(at=>at>t)
  return next<0?p.marks.length-1:next
}
// Cut to a different athlete on the free-swimming part of each length.
// Use a single clock for the cuts so seeking always selects the same lane.
export function cameraSwimmer(race,mode,t){
  const {swimmers,winner}=race
  // An isolated relay replay still carries the full heat's winner and
  // exchange schedule. Its camera must always follow the visible lane.
  if(swimmers.length===1)return swimmers[0]
  const lane=mode==='tv'||mode==='under'&&race.clip?race.followLane:mode
  const picked=swimmers.find(p=>p.lane===lane)
  if(picked)return picked
  const exchange=race.exchanges?.find(leg=>t>=leg.start-runUp&&t<leg.start+3.6)
  if(exchange)return swimmers.find(p=>p.lane===exchange.lane)
  const i=lengthAt(winner,t),into=t-(winner.marks[i-1]??0)
  if(mode==='wide'||t>=winner.finish-4.5||t>=winner.marks[i]-3.7)return winner
  if(i>0&&into<5.4)return winner
  const offset=Math.max(0,Math.floor((into-3)/6))
  return swimmers[(Math.floor((swimmers.length-1)/2)+i+offset)%swimmers.length]
}
export function phaseAt(p,t){
  if(t< -1.6)return 'Presentation'
  if(t<0)return 'På era platser'
  if(t<p.reaction)return 'Startsignal'
  if(t<p.reaction+.84)return back(p.strokes[0])?'Ryggstart':'Dyk'
  if(t>=p.finish)return 'I mål'
  if(p.legs){
    const next=exchangeAt(p,t)
    if(next)return 'Växling '+(next.number-1)
    const leg=legAt(p,t)
    return phaseAt(leg,t-leg.start)
  }
  const i=lengthAt(p,t)
  const {start,origin,kickoff,pull,turn}=sectionPlan(p,i)
  const elapsed=t-start
  if(turn&&elapsed<turn.plant)return 'Vändning'
  if(i && elapsed<(turn?turn.release+.25:.55))return 'Frånskjut'
  if(elapsed<origin){
    if(pull && elapsed>=kickoff)return elapsed<pull?'Fjärilskick':elapsed<pull+1.6?'Svaldrag':'Glid'
    return 'Undervatten'
  }
  if(elapsed<origin+.38)return 'Uppgång'
  if(t>p.finish-3)return 'Upplopp'
  if(t>=p.marks[i]-1.1)return tumble(p.strokes[i],p.strokes[i+1])?'Voltvändning':'Vändning'
  return strokeName(p.strokes[i])
}

// Invert the same lane track as motion(). Visual timing is derived from
// the recorded split. Changing a movement never retimes the race.
export function loadAt(p,t){
  return fatigueAt(p.effort,t/p.finish)
}
export function sectionPlan(p,i,settings){
  const stroke=p.strokes[i]
  const s=settings??{...standardTechnique,...(p.technique??p.techniques?.[stroke])}
  const start=i?p.marks[i-1]:p.reaction-(p.exchange?footRelease:0)
  const open=i>0&&!tumble(p.strokes[i-1],stroke)
  const touch=i===p.marks.length-1||!tumble(stroke,p.strokes[i+1])
  const strain=loadAt(p,start)
  const turn=turnAt(p,i,s)
  // Redistribute the saved split around the wall. A quicker release and
  // more horizontal speed carry the hips further by the end of the glide.
  const carry=turn?((open?.845:.22)-turn.release)*2.5+
    .68*(turn.velocity*Math.cos(turn.angle*Math.PI/180)-3.4):0
  const from=i?(open?6.24:7.27)-.63*strain+carry:7.62
  const out=touch?.52:1.15
  const into=p.pool-(touch?2.15:1.95)
  const secondsPerMeter=(p.marks[i]-start-out-2.8)/(into-from)
  const at=distance=>2.8+(distance-from)*secondsPerMeter
  const release=turn?turn.release+.24:!i?1.02:open?openTurnRelease:.46
  const breast=stroke==='breaststroke'&&!p.legacyMotion
  const wait=breast&&turn?Math.max(0,release-breastKickTime(i,s)):0
  const pull=breast?pulloutTime(i,s)+wait:0
  // Target the crown of the head, not the centre of the pelvis.
  let origin=p.legacyMotion?breakoutTime(p.avatar,i):breast?pull+2.12+s.glide:
    Math.min(at(13.45),Math.max(2.8,at(s.breakout-.82*p.size-.9*strain)+s.glide))
  const level=p.underLevels?.[stroke]
  const underwater=level!=null&&!p.legacyMotion&&!p.breakoutDrill?underwaterProfile(level,s):null
  const returnAt=at(p.pool-5)
  const span=origin-release
  let beats=breast?1:Math.min(Math.floor(span*2.6),s.beats||Math.max(1,Math.round(span*s.kick)))
  let hz=breast?0:Math.max(beats/span,s.kick)
  let kickoff=breast?breastKickTime(i,s)+wait:origin-beats/hz
  let flow
  if(underwater&&beats>0&&returnAt>origin+.9){
    // Keep the separate breaststroke pullout clock after a two-hand turn.
    if(!breast)({origin,beats,hz,kickoff}=dolphinTiming(underwater,1/secondsPerMeter,origin,release,beats,s.kick))
    flow=raceFlow(underwater,1/secondsPerMeter,origin,kickoff,beats,hz,pull,returnAt)
  }
  function crossing(d){
    if(!flow)return start+at(d)
    let a=2.8,b=returnAt
    for(let j=0;j<28;j++){
      const t=(a+b)/2
      if(from+(t-2.8)/secondsPerMeter+raceGain(flow,t)<d)a=t
      else b=t
    }
    return start+(a+b)/2
  }
  return {start,origin,beats,hz,kickoff,pull,from,into,out,strain,open,turn,underwater,flow,secondsPerMeter,
    inFive:start+returnAt,get outTen(){return crossing(10)},get outFifteen(){return crossing(15)}}
}

// Keep the hip inside leg reach while the feet bear weight. After release,
// project the drive along the selected line, then join the fixed lane clock.
function wallPath(since,turn,from,drill){
  const {flip,plant,contact,release,velocity}=turn
  const pitch=-turn.angle*Math.PI/180
  const start=flip?.555:.61
  const extended=(flip?.046:.055)+.889*Math.cos(pitch)
  if(since<plant)return track(since*turn.speed,[
    [0,1.303,-.125,Math.PI-.065],[.2,.96,-.27,2.42],
    [.43,.64,-.43,1.32],[.625,start,-.54,.18],
  ])
  if(since<release){
    const f=(since-plant)/contact
    const load=ramp(f,0,1)
    return [mix(start,extended,f*f),mix(flip?-.48:-.54,-.605,load),mix(flip?0:.18,pitch,load)]
  }
  const dt=since-release
  // The final tap changes the direction of travel only once the feet
  // have left the pad. No pose jump when the player locks the angle.
  const angle=drill?mix(pitch,-drill.angle*Math.PI/180,ramp(dt,0,.1)):pitch
  const speed=velocity*(drill?.power??1)*Math.cos(angle)
  const coast=dt-.36,span=2.8-release-.36
  const f=clamp(coast/span)
  // Cubic Hermite with the same initial speed as the free glide.
  const distance=dt<=.36?extended+speed*dt:
    mix(extended+speed*.36,from,ramp(f,0,1))+span*f*(1-f)*(speed*(1-f)-1.9*f)
  return [distance,-.605+Math.min(distance-extended,1.95)*Math.tan(angle),angle]
}

// Invert the linear surface track to find the final five metres, then
// integrate a short cadence ramp. This stays deterministic on seeks.
const sprintTime=(seconds)=>{
  const t=Math.max(0,seconds)
  return .18*(t<.3?t*t/.6:t-.15)
}

// Evaluate each length in local coordinates, mirroring it at alternate
// walls. The dive, push-off and finish keep their physical dimensions in
// either pool. Only the free swimming portion stretches to fit the split.
export function motion(p,t){
  const i=lengthAt(p,t),stroke=p.strokes[i]
  // The race clock records the last foot leaving the block (or wall).
  // Begin extension before that mark, easing back to the original underwater
  // clock by entry. Relay exchanges already include this lead in sectionPlan.
  const release=t-p.reaction,done=t-p.finish
  const lead=back(p.strokes[0])?backRelease:footRelease
  const launch=release+(p.exchange?footRelease:lead*(1-ramp(release,0,1.02)))
  const since=i?t-p.marks[i-1]:p.exchange?launch:release
  const until=p.marks[i]-t
  const last=i===p.marks.length-1
  const returning=(i%2===1)!==Boolean(p.fromFar),dir=returning?-1:1
  const set=p.exchange?ramp(launch,-1.42,-.125):ramp(t,-1.85,-.56)
  const wall=i&&since<until?since:last?-Infinity:-until
  let flip=i&&since<until?tumble(p.strokes[i-1],stroke)?since:Infinity:
    tumble(stroke,p.strokes[i+1])?-until:-Infinity
  const openTurn=i>0&&!tumble(p.strokes[i-1],stroke)
  const touch=last||!tumble(stroke,p.strokes[i+1])
  const backStart=!i&&back(stroke)
  const blockStart=!i&&!backStart&&!p.exchange&&!p.legacyMotion
  const settings={...standardTechnique,...(p.technique??p.techniques?.[stroke])}
  const plan=sectionPlan(p,i,settings)
  const finish=last?p.finishDrill:null
  const drill=i===1?p.breakoutDrill:null
  if(drill){
    plan.kickoff=drill.kickoff
    plan.pull=drill.pull
    plan.origin=drill.origin
  }
  const {from,into,out,origin,turn}=plan
  const underwater=drill?.profile??plan.underwater
  const steering=i===1?p.turnDrill:null
  // All joints use the same incoming clock. A short rotation starts later
  // relative to the split and reaches the pad at exactly the same instant.
  const entry=!touch&&until<3?turnAt(p,i+1,settings):null
  if(entry&&flip>=-1.15){
    settings.tuck=entry.tuck
    flip=flip>=-entry.rotation?flip*entry.speed:mix(-1.15,-.74,(flip+1.15)/(1.15-entry.rotation))
  }else if(turn)settings.tuck=turn.tuck
  // Accelerate the fold and rotation within the fixed wall window.
  // Both ends and the instant of contact stay exactly on the split.
  const rate=settings.turnSpeed/100-1
  const rotate=(time,period)=>Math.abs(time)>=period?time:time+rate*time*(1-ramp(Math.abs(time),0,period))
  const pivot=turn&&openTurn?since<turn.plant?since*turn.speed:
    .625+.295*(since-turn.plant)/turn.contact:rotate(since,.94)
  const somersault=p.turnLevel!=null&&!p.legacyMotion?flip:rotate(flip,1.15)
  let distance,y,pitch,roll=back(stroke)?-Math.PI:0,fold=0
  if(backStart&&launch<2.8){
    ;[distance,y,pitch]=track(launch,[
      [-2,.64,-.42,2.1],[-.65,.45,-.293,1.8],[0,.45,-.293,1.8],
      [.19,.76,-.065,.97],[.38,1.41,.25,.13],[.67,2.23,.19,-.22],
      [1.1,3.54,-.54,-.34],[1.68,5.1,-.73,.09],[2.8,7.62,-.17,.095],
    ])
  }else if(p.exchangeDrill&&launch<2.8){
    ;[distance,y,pitch]=track(launch,exchangeDrive)
  }else if(p.exchange&&launch<0){
    ;[distance,y,pitch]=track(launch,[
      [-4,-.23,1.66,1.29],[-1.42,-.21,1.664,1.24],[-.82,-.26,1.61,.71],
      [-.32,-.393,1.448,-.54],[-.14,-.457,1.355,-.75],[0,-.408,1.42,-.72],
    ])
  }else if(blockStart&&launch>=blockLoad&&launch<2.8){
    ;[distance,y,pitch]=track(launch,trackStart)
  }else if(launch<0){
    const [x0,y0,lean]=blockStart?ready:[-.408,1.42,-.72]
    distance=mix(-.27,x0,set)
    y=mix(1.69,y0,set)-.055*Math.sin(set*Math.PI)+.006*Math.sin(5*t)*(1-set)
    pitch=mix(1.55,lean,set)-.08*Math.sin(set*Math.PI)
  }else if(launch<2.8){
    ;[distance,y,pitch]=track(launch,[
      [0,-.408,1.42,-.72],[.17,.08,1.49,-.26],[.31,.73,1.45,-.08],
      [.53,1.72,1.14,-.27],[.78,2.77,.33,-.46],[1.02,3.55,-.33,-.39],...surfaceApproach,
    ])
  }else if(since<2.8){
    if(turn){
      ;[distance,y,pitch]=wallPath(since,turn,from,steering)
      if(openTurn){
        fold=ramp(pivot,.035,.43)*(1-ramp(pivot,.61,.92))
        roll=mix(back(p.strokes[i-1])?0:-Math.PI,roll,ramp(pivot,.22,.92))
      }else{
        fold=1-ramp(since,0,turn.release)
        roll=mix(-Math.PI,roll,ramp(since,turn.release,turn.release+.56-.22*turn.u))
      }
    }else if(openTurn){
      ;[distance,y,pitch]=track(since,[[0,1.303,-.125,Math.PI-.065],[.2,.96,-.27,2.42],
        [.43,.64,-.43,1.32],[.66,.68,-.54,.21],[1.01,1.71,-.68,.04],
        [1.6,3.58-.24*plan.strain,-.61,.14],[2.8,from,-.135,.064]])
      fold=ramp(pivot,.035,.43)*(1-ramp(pivot,.61,.92))
      pitch+=(pivot-since)*-3.1
      const startRoll=back(p.strokes[i-1])?0:-Math.PI
      roll=mix(startRoll,roll,ramp(pivot,.22,.93))
    }else{
      ;[distance,y,pitch]=track(since,[
        [0,.555,-.48,0],[.22,.94,-.57,.14],[.5,1.86,-.71,.15],
        [1.2,3.87-.13*plan.strain,-.78,.07],[1.8,5.26-.32*plan.strain,-.61,.14],
        [2.5,6.7-.56*plan.strain,-.25,.16],[2.8,from,-.135,.064],
      ])
      fold=1-ramp(since,0,.235)
      roll=mix(-Math.PI,roll,ramp(since,.1,1.02))
    }
  }else if(until>out){
    distance=mix(from,into,(since-2.8)/(since+until-out-2.8))
    y=mix(-.17,-.135,ramp(launch,2.8,3.24))
    pitch=mix(.095,.064,ramp(launch,2.8,3.24))
  }else if(!touch){
    let gap
    ;[gap,y,pitch]=track(flip,[
      [-1.15,1.95,-.135,.064],[-.81,1.36,-.14,-.09],[-.59,1,-.18,-.71],
      [-.4,.79,-.205,-1.66],[-.18,.63,-.34,-2.76],[0,.555,-.48,-Math.PI],
    ])
    distance=p.pool-gap
    fold=ramp(somersault,-.74,-.32)
  }else{
    let gap
    ;[gap,y,pitch]=track(-until,[[-.52,2.15,-.135,.064],[0,1.303,-.125,.065],[.2,1.075,-.255,.32],
      [.59,.67,-.455,1.05],[1,.54,-.48,1.41],[1.6,.59,-.44,1.39],[3,.57,-.46,1.38]])
    distance=p.pool-gap
  }
  if(back(stroke))roll*=1-ramp(flip,-1.68,-.87)*(flip<0?1:0)-ramp(done,.07,.87)
  const rad=Math.PI/180
  // Raise the pelvis as the arms sweep overhead. Tilt the rib cage
  // toward entry while the trailing legs are still clearing the water.
  const arch=backStart?ramp(launch,.11,.39)*(1-ramp(launch,.49,.79)):0
  y+=.126*arch
  pitch-=.195*arch
  // Keep archived starts without a recorded level on their original path.
  // The earlier hip extension pivots around the feet while still on the wall.
  const backLevel=backStart&&!p.exchange&&!p.legacyMotion&&p.startLevel!=null&&launch<1.53?
    backProgress(p.startLevel,settings):null
  let footTarget
  if(backLevel!=null&&launch<.46){
    const lift=settings.backLift*backLevel/100
    const drive=ramp(launch,.046,backRelease)*(1-ramp(launch,.24,.46))
    y+=(lift-.016)*drive
    distance-=.5*lift*drive
    pitch-=1.5*lift*drive
  }
  // Fade angle offsets out at the contact planes. Position along the
  // lane is determined exclusively by the original race clock.
  let alignment=0,armBend=0
  if((blockStart||backStart)&&!p.legacyMotion&&launch<1.54){
    // Both paths use the same pose. The player can steer the entry in
    // practice, after the feet have left the block or wall.
    const scale=angleScale(backStart,settings)
    const angle=p.drill?.angle??scale.target
    const steer=backStart?ramp(launch,.31,.47)*(1-ramp(launch,.66,1.06)):
      ramp(launch,.36,.5)*(1-ramp(launch,.85,1.32))
    pitch=mix(pitch,-angle*rad,steer)
    // Stack the hands again before the first dolphin kick reaches the chest.
    alignment=steer*(1-ramp(launch,.84,1.02))
    if(backStart){
      // Roll around the raised hips. Leave room for the arms to finish
      // sweeping overhead before the fingertips pierce the surface.
      const arm=forearmAngle(scale,angle)
      armBend=(arm-angle)*rad*alignment
      const reach=.514*Math.sin(angle*rad)+.76*Math.sin(arm*rad)
      const rise=ramp(launch,backRelease,.46)*(1-ramp(launch,.46,.91))
      y+=(reach-.29)*rise
      if(backLevel!=null){
        // A lower drive delays trunk rotation. All levels converge on the
        // selected trunk and forearm angles before the hands reach the water.
        const late=(1-settings.backLift*backLevel/11)*ramp(launch,backRelease,.37)*(1-ramp(launch,.37,.47))
        y-=.154*late
        pitch+=.209*late+.097*ramp(launch,.315,.411)*(1-ramp(launch,.411,.49))
        // Estimate where the hands enter from the horizontal reach and
        // the hips' travel during descent. Actual contacts come from the rig.
        const span=.514*Math.cos(angle*rad)+.76*Math.cos(arm*rad)
        const handTarget=1.94+span-.21*(reach-.86)
        footTarget=handTarget-(31-settings.backFollow*backLevel)/100-.004*Math.abs(angle-scale.target)
      }
    }
    // Let the heels follow the hands before levelling out under water.
    if(blockStart)y+=.14*ramp(launch,.86,1.16)*(1-ramp(launch,1.21,1.54))
  }else if(i){
    const release=openTurn?openTurnRelease:.364
    if(!turn)pitch+=rad*settings.push*ramp(since,release,release+.29)*(1-ramp(since,release+.34,release+.9))
    if(openTurn)roll+=(settings.pivot-100)*.009*Math.sin(Math.PI*ramp(turn?pivot:since,.12,.87))
    if(turn)alignment=(1-turn.u)*.7*ramp(since,turn.plant,turn.release)*(1-ramp(since,turn.release+.04,turn.release+.42))
  }
  const legacy=!!p.legacyMotion
  const crawl=stroke==='freestyle'&&!legacy
  const profile=legacy?null:strokeProfile(stroke,p.strokeMeters??p.pool*p.strokes.length)
  // Hold cadence within each length. This keeps the final reach and clock
  // continuous when the athlete changes breathing rhythm after a wall.
  const fatigue=loadAt(p,t)
  const finishDrive=p.effort?.plan==='finish'?ramp(i/p.marks.length,.52,.86):0
  const tempo=legacy?p.tempo*({breaststroke:.69,butterfly:.82,backstroke:.9}[stroke]||1):
    surfaceTempo(p.tempo,profile,settings)*(1-.064*plan.strain+.068*finishDrive)
  const breast=stroke==='breaststroke'&&!legacy
  const fly=stroke==='butterfly'&&!legacy
  const glide=legacy?0:settings.glide
  const elapsed=since-glide
  // Settle into a deep streamline and rise gradually into the first
  // catch. Blend after the entry arc and before the approach to the wall.
  if(!legacy){
    const deep=turn?turn.release+.84:i?openTurn?1.31:1.04:1.54
    const weight=ramp(since,deep-(turn?.48:.52),deep)*(1-ramp(-until,-1.8,-1.15))
    // The approach to the surface is independent of the first arm catch.
    const surface=drill?.rise??origin
    const riseTime=underwater?1.54+.62*underwater.u:1.85
    const rise=ramp(since,Math.max(deep,surface-riseTime),surface+.26)
    const settle=ramp(since,surface-.39,surface+.32)
    y=mix(y,mix(-settings.depth/100,-.135,rise),weight)
    const ascent=(underwater?underwater.angle*rad:.16)*Math.sin(Math.PI*rise)
    pitch=mix(pitch,.064*settle+ascent,weight)
  }
  const steadyClock=(drill?.strokeTime??(since-origin))*tempo
  if(drill)distance=drill.distance??(distance-drill.loss)
  else if(plan.flow)distance+=raceGain(plan.flow,since)
  if(finish)distance=p.pool-1.303-finish.distance
  const breakout=legacy?ramp(elapsed,i?1.95:2.1,i?2.75:2.98):ramp(since,drill?origin:origin-.095,origin+.36)
  const swim=breakout*(1-ramp(entry?flip:-until,touch?-.69:-1.16,touch?-.21:-.71))
  // The chosen first side determines which arm breaks streamline first.
  const mirror=crawl && !finish && ((settings.first%2===1)!==(settings.side<0))
  const finishCrawl=crawl && last
  // Only steer the short practice clip after foot contact. Preserve the
  // approach, hand placement and rotation from the actual race.
  if(steering&&turn){
    plan.kickoff=Math.max(plan.kickoff,turn.release+.37)
    settings.line=0
  }else if(steering){
    // Hold the streamline through the freeze frame, before the first kick.
    plan.kickoff=Math.max(plan.kickoff,1.3)
    settings.line=0
    if(!openTurn&&!back(stroke))roll=mix(roll,0,ramp(since,.3,.67))
    const release=openTurn?openTurnRelease:.364
    const steer=ramp(since,release-.04,release+.17)*(1-ramp(since,release+.56,release+1.24))
    const angle=-p.turnDrill.angle*rad
    const travel=Math.max(0,distance-1.42)
    const glide=travel*p.turnDrill.power
    distance+=steer*(glide*Math.cos(angle)-travel)
    y=mix(y,-.63+glide*Math.sin(angle),steer)
    pitch=mix(pitch,angle,steer)
  }
  const gap=p.pool-distance
  const charge=finishCrawl?ramp(gap,5,4.35):0
  const runIn=finishCrawl?out+(5-(p.pool-into))*(since+until-out-2.8)/(into-from):0
  const extra=finishCrawl?sprintTime(runIn-until)*tempo:0
  const finishCycles=finishCrawl?sprintTime(runIn-.21)*tempo:0
  // Finish simultaneous strokes together. Ease the final cycle into
  // extension so the hands, chest, breath and legs stay in phase.
  const together=breast||fly
  const left=until-.21
  const lengthStart=i?p.marks[i-1]:p.reaction-(p.exchange?footRelease:0)
  const predicted=(p.marks[i]-lengthStart-origin-.21)*tempo
  const settle=together && touch?(Math.round(predicted)-predicted)*ramp(left,1.8,.05):0
  const cycles=finish?.cycle??(steadyClock+settle)
  // Keep the flutter kick running even when a late tap holds the arms.
  const beat=finish?(together?cycles:finish.kicks):cycles+extra
  const legCycles=beat-(legacy?0:settings.kickDelay*tempo)
  const kickClock=breast?breastClock(legCycles,profile,settings):legCycles
  const clock=breast?breastClock(cycles,profile,settings):
    mix(strokeClock(cycles,profile,settings),cycles,charge)+(finish?0:extra)
  const interval=plan.strain>.36?2:profile?.interval
  const air=crawl?crawlBreath(clock,settings,interval):null
  const breathingRoom=finish?0:finishCrawl?ramp(gap,5,5.65):1
  const breath=swim*(back(stroke)?0:crawl?air.amount*breathingRoom:together?surfaceBreath(stroke,clock,tempo,settings):stroke==='freestyle'?ramp(Math.cos((clock-.596)*Math.PI),.56,.98):
    ramp(Math.cos((clock-.4-settings.breathAt*tempo)*2*Math.PI),-.23,.94))
  const lateral=crawl?air.side*breath*settings.head*Math.PI/180:0
  const crawlRoll=crawl?(mirror?-1:1)*swim*profile.roll*settings.rotation/100*Math.cos((clock-.11)*2*Math.PI):0
  // On the back the shoulder of the entering arm rolls down, while
  // the other shoulder clears the surface for the straight recovery.
  const rollingIn=back(stroke) && flip<0?ramp(flip,-1.75,-1.36):0
  const backRoll=back(stroke)&&!legacy?-(1-rollingIn)*swim*profile.roll*settings.rotation/100*Math.cos((clock-.12)*2*Math.PI):0
  if(legacy&&(stroke==='freestyle'||back(stroke)))roll+=swim*.54*settings.rotation/100*Math.cos((clock-.12)*2*Math.PI)
  else roll+=crawlRoll+backRoll
  // Crawl rolls around the spine. Only the simultaneous strokes rise
  // to breathe. Gliding longer delays the ascent, never the finish.
  // Move the chest with an early or late breath so that the chin
  // still clears the water at the peak of inhalation.
  const pullPhase=clock-.43-settings.breathAt*tempo*.72
  const offset=pullPhase-Math.round(pullPhase)
  // The chest accelerates up as the hands sweep in, then travels forward
  // into the kick. Anchor the apex to the breath without moving the clock.
  const rise=breast?ramp(Math.abs(offset),offset<0?.27:.265,0):0
  const insweep=swim*rise*(1+.55*(1-rise))
  const exit=fly?swim*ramp(Math.cos((clock-.48)*2*Math.PI),-.36,.995):0
  // Drive the chest up during the pull, then travel forward into a flat
  // line. An unbreathed butterfly cycle still clears both shoulders.
  if(!together)y+=swim*(back(stroke)&&!legacy?.004:.013)*Math.sin(clock*4*Math.PI)
  else y+=.024*exit+.016*breath
  if(legacy)y+=.066*breath
  if(legacy)y-=glide*.36*ramp(since,1.3,2.4)*(1-ramp(elapsed,2.5,3.35))
  y+=swim*settings.hips/100
  pitch+=swim*(.041+(profile?.incline??0))
  if(crawl)y+=.022*swim
  if(legacy)pitch+=.084*breath
  if(breast){
    // Pivot through the thorax, keeping the hips and heels in the water.
    pitch+=.85*insweep*settings.lift/100-.046*swim
    y+=.053*insweep
  }
  let flyLift=0
  if(fly){
    // Let the sternum clear the bow wave on both pulls. A breathing
    // stroke pivots further forward, without lifting the whole pelvis.
    const chestRise=exit+(1-exit)*breath
    const recovery=swim*ramp(Math.cos((clock-.696)*2*Math.PI),.17,1)
    flyLift=.094*chestRise+.19*breath+.055*recovery
    pitch+=flyLift-.07*swim
    y+=.026*chestRise+.004*breath+.014*recovery
  }
  if(back(stroke)&&!legacy){
    pitch-=.062*swim
    y+=.056*swim
  }
  const effort=swim*fatigue*(1-.55*charge)
  // Rotate around the upper chest so hips and feet settle lower while
  // the breathing side of the face still clears the surface.
  y-=.035*effort
  pitch+=.063*effort
  settings.legs*=1-.19*effort
  settings.lift*=1-.095*effort
  const pullout=breast?since-plan.pull:undefined
  const singleKick=breast?since-plan.kickoff:undefined
  // Wait for the feet to leave the wall, including the longer open turn.
  const kickoff=!i ? 1.02 : openTurn&&!legacy ? openTurnRelease : .46
  const buildup=legacy&&i ? .45 : .35
  const dolphin=stroke==='breaststroke'?0:legacy?ramp(since,kickoff,kickoff+buildup)*(1-ramp(elapsed,i?1.93:2.15,i?2.72:2.96)):
    (drill?.dolphin??ramp(since,plan.kickoff,plan.kickoff+.23))*(1-breakout)
  const pulse=drill?.pulse??(legacy?t*12+p.lane:(since-plan.kickoff)*plan.hz*2*Math.PI)
  if(legacy)pitch+=dolphin*Math.sin(pulse)*.085
  pitch+=rad*settings.line*ramp(since,turn?turn.release+.36:i?.91:1.04,turn?turn.release+.94:1.48)*(1-ramp(since,origin-.47,origin))
  if(legacy&&stroke==='butterfly'){
    pitch+=swim*.15*settings.wave/100*Math.sin(clock*4*Math.PI-.51)
    y+=swim*.0015*(settings.hipWave-100)*Math.sin(clock*4*Math.PI-1.6)
  }
  // Keep the deep tuck separate from foot contact and wall extension.
  const curl=legacy?0:ramp(somersault,-.79,-.49)*(1-ramp(somersault,-.35,-.14))*settings.tuck/100
  const sweep=blockStart?sweepProgress(p.startLevel,settings):0
  return {fatigue,effort,settings,sweep,backLevel,footTarget,pivot,origin,singleKick,insweep,underwater,exchange:p.exchange,x:returning?p.pool-distance:distance,y,z:p.z,pitch,roll,set,fold,launch,flip,done,alignment,armBend,
    returning,swim,breath,flyLift,clock,steadyClock,kickClock,profile,charge,finishCycles,tempo,dolphin,pulse,
    lateral,crawlRoll,backRoll,rollingIn,arch,curl,pullout,legPull:drill?.legPull,legacy,mirror,dir,stroke,backStart,blockStart,wall,until,since,
    distance,gap,openTurn,turn,touch,entrySpeed:entry?.speed,padReach:finish?.extension,index:i,previous:p.strokes[i-1]}
}

// Fixed-clock reference poses remain available without a level. The
// technique editor uses a common test level across all five avatars.
export function techniqueSwimmer(avatar,stroke,look,distance=50,turnLevel,underLevel){
  const underLevels=underLevel==null?undefined:Object.fromEntries([...new Set(lengthsFor({stroke,distance},25))].map(key=>[key,underLevel]))
  const example={...examples.find(p=>p.avatar===avatar),underLevels}
  if(stroke==='freestyle' && distance===50)return look?swimmer({...example,turnLevel,model:{...look,position:1}},25,8,example.strokes):{...example,turnLevel}
  const race={stroke,distance,relay:false}
  const timing=swimRace(race,25,[example],()=>.5)
  return swimmer({...example,...timing,turnLevel,underLevels,tempo:undefined,model:look?{...look,position:1}:example.model},25,8,lengthsFor(race,25))
}
