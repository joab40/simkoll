import { strokeForLeg } from './legends-splits.js'
import { sprintBase } from './legends-km-engine.js'

export const maxAttempts=3
export const clubEvents={freestyle:'4 × 25 m fritt',medley:'4 × 25 m medley'}
export const clubColors=['#60edff','#ffdb62','#c6a1ff','#66f4bc','#ff97a8','#ffb67a']
export const crests=['Haj','Blixt','Stjärna','Våg','Flamma','Krona']
const defaults=['Hajarna','Blixtarna','Stjärnorna','Vågorna','Eldfenorna','Kronorna']
export const maxTeams=32

export function newTeam(i){
  return {name:defaults[i] || 'Lag '+(i+1),color:i%clubColors.length,crest:i%crests.length,ids:[null,null,null,null]}
}

// Deal by level in alternating directions so the top seeds are split up.
// The coach can adjust the uneven last row and choose any reserves.
export function distribute(people,teams,week){
  const next=teams.map(t=>({...t,ids:[null,null,null,null]}))
  const n=next.length
  // Rotate spare places before seeding. A new player shouldn't always sit out.
  const first=week && people.length>4*n ? Math.floor(Date.parse(week)/604800000)%people.length : 0
  const sorted=people.slice(first).concat(people.slice(0,first)).slice(0,n*4).sort((a,b)=>b.level-a.level)
  sorted.forEach(({id},i)=>{
    const leg=Math.floor(i/n)
    next[leg%2 ? n-1-i%n : i%n].ids[leg]=id
  })
  return next
}

export function assign(teams,from,to){
  const next=teams.map(t=>({...t,ids:t.ids.slice()}))
  if(from.team!=null)next[from.team].ids[from.leg]=to.id
  if(to.team!=null)next[to.team].ids[to.leg]=from.id
  return next
}

export function lineupProblem(teams,people,publish){
  if(!Array.isArray(teams)||!teams.length||teams.length>maxTeams)return 'Välj mellan 1 och 32 lag.'
  const members=new Set(people.map(p=>p.id))
  const names=new Set()
  for(const team of teams){
    if(!team||typeof team.name!=='string'||!/^([\p{L}\p{N}][\p{L}\p{M}\p{N} ._’'&-]{0,21})$/u.test(team.name.trim()))return 'Ge varje lag ett namn på 1–22 tecken.'
    const name=team.name.trim().toLowerCase()
    if(names.has(name))return 'Lagen behöver olika namn.'
    names.add(name)
    if(!Number.isInteger(team.color)||!clubColors[team.color]||!Number.isInteger(team.crest)||!crests[team.crest]||
      !Array.isArray(team.ids)||team.ids.length!==4)return 'Kontrollera lagets färg, märke och fyra sträckor.'
    for(const id of team.ids){
      if(id===null){
        if(publish)return 'Fyll alla fyra sträckor i varje lag före publicering.'
      }else if(!members.delete(id))return 'En simmare saknas eller är vald flera gånger. Kontrollera lagen.'
    }
  }
  return ''
}

export function placement(teams,id){
  for(const [team,row] of teams.entries()){
    const leg=row.ids.indexOf(id)
    if(leg!==-1)return {team,leg}
  }
  return null
}

export function standings(teams,splits){
  return teams.map((team,index)=>{
    const times=team.ids.map(id=>splits[id]||0)
    return {team,index,times,done:times.filter(Boolean).length,total:times.every(Boolean)?times.reduce((a,b)=>a+b,0):null}
  }).sort((a,b)=>(a.total??Infinity)-(b.total??Infinity)||b.done-a.done||a.index-b.index)
}

// A clean start, a controlled breakout and the touch are worth up to
// 5 seconds together. Career progress and stroke affinity are deliberately small.
export function relayBonus(level,favorite,event,leg){
  return Math.min(30,Math.max(0,level-1))+(favorite && (favorite===event || favorite===strokeForLeg(event,leg))?20:0)
}
export const phases=['Start','Glid','Målgång']
export function clubMarker(ms,pace,step){
  const phase=ms/(pace-step*90)%2
  return 1-Math.abs(phase-1)
}
// Keep an in-progress relay on its original clock, including substitutions.
// A new round freezes its benchmark before the first tap.
export function relayClock(person,event,leg,legacy=false){
  const favorite=person.model.favoriteStroke
  if(legacy)return {bonus:relayBonus(person.level,favorite,event,leg)}
  const stroke=strokeForLeg(event,leg)
  return {benchmark:person.benchmarks?.[stroke]??sprintBase(stroke,person),bonus:relayBonus(1,favorite,event,leg)}
}
export function clubSplit(taps,{pace,bonus,benchmark=1300}){
  const error=taps.reduce((sum,ms,i)=>sum+Math.abs(.5-clubMarker(ms,pace,i)),0)
  return benchmark+Math.round(error*500/1.5)-bonus
}

export function replayAt(times,tick){
  let leg=0
  while(leg<times.length-1 && tick>=times[leg])tick-=times[leg++]
  return {leg,progress:Math.min(1,tick/times[leg])}
}

// Game hundredths only. The same athlete swims the same heat in the
// preview and when published, independent of lane or team ordering.
function simulatedLength(person,stroke,event,seed,relayLeg){
  let state=17
  for(const char of seed+'-'+person.id)state=(Math.imul(state,31)+char.charCodeAt(0))>>>0
  const variance=(Math.imul(state^(state>>>16),2654435761)>>>0)%131
  if(relayLeg!=null){
    const {benchmark,bonus}=relayClock(person,event,relayLeg)
    return benchmark-bonus+variance
  }
  const bonus=relayBonus(person.level,person.model.favoriteStroke,stroke,0)
  return 1360+({freestyle:0,backstroke:85,breaststroke:155,butterfly:60})[stroke]+variance-
    (event==='medley'&&person.model.favoriteStroke==='medley'?bonus+20:bonus)
}

export function simulateRelay(teams,event,people,week){
  const members=new Map(people.map(p=>[p.id,p]))
  const splits={}
  for(const team of teams)team.ids.forEach((id,leg)=>{
    const stroke=strokeForLeg(event,leg)
    splits[id]=simulatedLength(members.get(id),stroke,event,week+stroke,leg)
  })
  return splits
}

export function individualHeat(people,{id,distance,stroke}){
  const count=distance/25
  // Individual medley opens with butterfly, relay medley with backstroke.
  const strokes=Array.from({length:count},(_,i)=>stroke==='medley'?
    ['butterfly','backstroke','breaststroke','freestyle'][Math.floor(i*4/count)]:stroke)
  return people.map(person=>{
    const times=strokes.map((style,i)=>simulatedLength(person,style,stroke,id+'-'+i)+Math.round(Math.min(i*6,110)))
    return {person,times,strokes,total:times.reduce((a,b)=>a+b,0)}
  })
}
