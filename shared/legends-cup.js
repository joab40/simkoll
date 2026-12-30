import { clubColors,lineupProblem } from './legends-club.js'
import { checkKm,dressedForMeet } from './legends-km.js'
import { swimRace } from './legends-km-engine.js'
import { initial,presets,playerCategory } from './legends-player.js'
import { validSwimClub } from './legends-swim-clubs.js'
import { cupClasses,cupEvents,cupPath,ghosts } from './legends-norrland.js'

export const slot=category=>category==='Mixed'?'mixed':'single'
export const conflict='Laget har ändrats. Hämta på nytt.'
const valid=(ok,message)=>checkKm(ok,message,400)
const compatible=(a,b)=>a.group===b.group||a.beta&&b.beta||a.shared&&b.shared

export function rosterProblem(category,ids,people){
  if(!Object.hasOwn(cupClasses,category)||!Array.isArray(ids)||ids.length<4||ids.length>8||
    new Set(ids).size!==ids.length)return 'Välj 4–8 olika simmare.'
  const players=ids.map(id=>people.find(p=>p.id===id))
  if(players.some(p=>!p))return 'En spelare är inte synlig längre. Byt ut spelaren i truppen.'
  if(!players.every(a=>players.every(b=>compatible(a,b))))return 'Alla i laget behöver kunna se varandra över gruppgränsen.'
  const classes=new Set(players.map(p=>playerCategory(p.model)))
  if(category==='Mixed'){
    if(!classes.has('Dam')||!classes.has('Herr'))return 'Mixed kräver minst en tjej och en kille.'
  }else if(classes.size!==1||!classes.has(category))return 'Välj bara '+cupClasses[category].toLowerCase()+' i den här klassen.'
  return ''
}

export function cupSquad(current,body,{me,people}){
  const {name,crest,color,members,category}=body
  checkKm(current?current.members[0]===me&&current.category===category:true,'Bara kaptenen kan ändra truppen.',403)
  const problem=rosterProblem(category,members,people)
  valid(!problem,problem)
  valid(members[0]===me,'Du behöver vara kapten i ditt lag.')
  const issue=lineupProblem([{name,color,crest,ids:members.slice(0,4)}],people,true)
  valid(!issue,issue)
  return {category,name:name.trim(),color,crest,members}
}

// Build a legal four with the most familiar available teammates first.
// Never infer that two swimmers know each other just from club membership.
export function suggestedFour(me,people,category){
  const own=people.find(p=>p.id===me)
  if(!own||own[slot(category)])return
  const peers=people.filter(p=>p.id!==me&&!p[slot(category)]&&
    (category==='Mixed'||playerCategory(p.model)===category)).sort((a,b)=>(b.talks||0)-(a.talks||0))
  for(const first of peers.filter(p=>p.talks)){
    const squad=[own,first]
    const rest=peers.filter(p=>p!==first)
    if(category==='Mixed'&&playerCategory(first.model)===playerCategory(own.model)){
      const other=rest.find(p=>playerCategory(p.model)!==playerCategory(own.model)&&squad.every(q=>compatible(p,q)))
      if(!other)continue
      squad.push(other)
    }
    for(const p of rest)if(squad.length<4&&!squad.includes(p)&&squad.every(q=>compatible(p,q)))squad.push(p)
    const ids=squad.map(p=>p.id)
    if(!rosterProblem(category,ids,people))return ids
  }
}

export function startingFour(team,people,stroke){
  const last=team.results.find(r=>r.stroke===stroke)?.ids
  if(last?.every(id=>team.members.includes(id))&&!rosterProblem(team.category,last,people))return last
  const ids=team.members.slice(0,4)
  if(team.category==='Mixed'&&rosterProblem('Mixed',ids,people)){
    const alternate=team.members.slice(4).find(id=>!rosterProblem('Mixed',[...ids.slice(0,3),id],people))
    if(alternate)ids[3]=alternate
  }
  return ids
}

const raceEvent=stroke=>({distance:100,stroke,relay:true})
function ghostRoster(ghost,category){
  const avatars=category==='Mixed'?[2,1,0,3]:category==='Dam'?[0,2,0,2]:[1,3,1,3]
  return avatars.map((avatar,i)=>({id:'ghost-'+i,nickname:ghost.name+' · '+(i+1),level:101,
    model:{...initial,...presets[avatar],cap:1+ghost.index%5,color:ghost.index%6,goggles:2,position:1,
      ...(validSwimClub(ghost.id)&&{swimClub:ghost.id})}}))
}

// Only the final time is sourced. Scale cumulative distances to avoid a
// rounding error on the last touch and preserve the medley stroke pattern.
function ghostRace(event,ghost,roster){
  const race=swimRace(event,25,roster,()=>.5)
  let elapsed=0,previous=0
  const times=race.times.map(t=>{
    elapsed+=t
    const clock=Math.round(elapsed*ghost.total/race.total)
    const split=clock-previous
    previous=clock
    return split
  })
  return {...race,times,total:ghost.total}
}

// One team session per Stockholm day. Times are hundredths per handoff.
export function exchanges(team){
  const {level=0,day,by}=team.stats.exchanges||{}
  return {level,day,by,time:60-5*level}
}

export function trainExchanges(team,{me,people,date}){
  checkKm(team.members.includes(me),'Du tillhör inte laget.',403)
  const problem=rosterProblem(team.category,team.members,people)
  valid(!problem,problem)
  const {level,day}=exchanges(team)
  checkKm(level<8,'Laget har redan nått 0,20 s per växling.')
  checkKm(day!==date,'Laget har redan tränat växlingar idag.')
  return {stats:{...team.stats,exchanges:{level:level+1,day:date,by:me}}}
}

export function avatarTarget(team,stroke){
  const total=team.stats[stroke]?.best
  if(Number.isSafeInteger(total)&&total>0)return {avatar:true,id:'team-'+team.id,index:0,
    name:team.name,color:team.color,crest:team.crest,source:'PB',total}
}

export function cupStandings(team,rivals,stroke){
  const own=avatarTarget(team,stroke)
  const rows=[...ghosts(team.category,stroke),...rivals.filter(t=>t.category===team.category&&t.id!==team.id)
    .map(t=>avatarTarget(t,stroke)).filter(Boolean)]
  if(own)rows.push({...own,own:true})
  let rank=0
  return rows.sort((a,b)=>a.total-b.total).map((row,i)=>{
    if(!i||row.total!==rows[i-1].total)rank=i+1
    return {...row,rank}
  })
}

function relayEffects(ours,team,ids,visits,random){
  const {time}=exchanges(team)
  for(let leg=1;leg<4;leg++){
    ours.times[leg*4]+=time-ours.reactions[leg]
    ours.reactions[leg]=time
  }
  // Six pairs, at most three meetings each. Only the aggregate is saved.
  let bonds=0
  ids.forEach((a,i)=>ids.slice(i+1).forEach(b=>{bonds+=Math.min(3,visits(a,b))}))
  const chance=Math.round(20*bonds/18)
  const spirit={chance}
  if(chance&&random()*100<chance){
    const leg=Math.floor(random()*4),gain=100+Math.floor(random()*101)
    for(let i=0;i<4;i++)ours.times[leg*4+i]-=Math.floor(gain*(i+1)/4)-Math.floor(gain*i/4)
    Object.assign(spirit,{leg,gain})
  }
  ours.total=ours.times.reduce((a,b)=>a+b,0)
  return spirit
}

export function cupRace(team,body,{me,people,date,techniqueRevision,random=Math.random,rival,visits=()=>0}){
  const {stroke,mode,opponent,ids}=body
  checkKm(team.members.includes(me),'Du tillhör inte laget.',403)
  valid(Object.hasOwn(cupEvents,stroke)&&['cup','direct'].includes(mode),'Välj gren och tävlingsform.')
  const field=ghosts(team.category,stroke)
  const ghost=field.find(g=>g.id===opponent)||
    (mode==='direct'&&rival&&rival.id!==team.id&&rival.category===team.category&&
      opponent==='team-'+rival.id&&avatarTarget(rival,stroke))
  valid(ghost,'Den klubben saknar tid i grenen.')
  if(ghost.avatar)checkKm(ghost.total===body.target,conflict)
  const stats=team.stats[stroke]||{round:0,starts:0,wins:0}
  const stage=cupPath(field)[stats.round]
  if(mode==='cup')checkKm(stage?.id===opponent,conflict)
  const problem=rosterProblem(team.category,team.members,people)
  valid(!problem,problem)
  valid(Array.isArray(ids)&&ids.length===4&&ids.every(id=>team.members.includes(id)),'Välj fyra simmare ur truppen.')
  const invalid=rosterProblem(team.category,ids,people)
  valid(!invalid,invalid)
  const squad=ids.map(id=>people.find(p=>p.id===id))
  const event=raceEvent(stroke)
  const ours=swimRace(event,25,squad,random)
  const spirit=relayEffects(ours,team,ids,visits,random)
  const theirs=ghostRace(event,ghost,ghostRoster(ghost,team.category))
  const win=ours.total<theirs.total
  const medal=mode==='cup'&&win?stage.medal:null
  const best=!stats.best||ours.total<stats.best
  const next={round:stats.round+Number(!!medal),starts:stats.starts+1,wins:stats.wins+Number(win),
    best:best?ours.total:stats.best}
  const looks=squad.map(({model,build,growth})=>{
    const {outfits,...kit}=model
    return {model:kit,...(build&&growth?{build,growth}:{})}
  })
  const badge={name:team.name,color:team.color,crest:team.crest}
  const race={stroke,mode,ghost,ids,looks,date,techniqueRevision,medal,best,badge,spirit,startedBy:me,number:team.revision+1,
    entries:[{...ours,id:0,lane:2},{...theirs,id:1,lane:3}]}
  // Preserve the eight most recent replays per event, independently of PBs.
  return {stats:{...team.stats,[stroke]:next},results:[race,...team.results.filter(r=>r.stroke===stroke).slice(0,7),
    ...team.results.filter(r=>r.stroke!==stroke)]}
}

// One lap per 25 m. The relay clock includes the first start and every
// handoff once. Never add reaction time a second time to a split.
export function relaySplits(entry){
  let clock=0
  return entry.reactions.map((reaction,i)=>{
    const start=clock
    const laps=entry.times.slice(4*i,4*i+4).map(time=>{
      clock+=time
      return {time,elapsed:clock-start}
    })
    return {reaction,laps,split:clock-start,clock}
  })
}

export function cupReplay(team,race,people){
  const {ghost,ids,looks,entries,stroke,date,number,techniqueRevision}=race
  const rivals=ghostRoster(ghost,team.category)
  const teams=[{...race.badge,ids},
    {name:ghost.name,color:ghost.color??ghost.index%clubColors.length,crest:ghost.crest??0,ids:rivals.map(p=>p.id)}]
  const event={...raceEvent(stroke),teams}
  const heat={event:0,round:'direct',number:1,done:true,entries,techniqueRevision}
  const meet={id:'cup-'+team.id+'-'+number,title:race.badge.name+' mot '+ghost.name,meet_date:date,
    group_ids:['norrland'],pool:25,lanes:4,events:[event],heats:[heat]}
  const lineup=Object.fromEntries(ids.map((id,i)=>[id,{look:looks[i]}]))
  const swimmers=dressedForMeet(people.filter(p=>ids.includes(p.id)),{lineup})
  const starter=team.members.includes(race.startedBy)&&people.find(p=>p.id===race.startedBy)
  return {meet,ghost,startedBy:starter?.nickname,spirit:race.spirit,medal:race.medal,best:race.best,people:[...swimmers,...rivals].map(({id,nickname,model,level,build,growth})=>({id,nickname,model,level,build,growth}))}
}
