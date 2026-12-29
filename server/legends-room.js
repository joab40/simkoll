import { randomUUID } from 'node:crypto'
import { strokes,parts } from '../shared/legends-special.js'
import { cue } from '../src/legends-cues.js'
import { moduleAllowsGroup,trainingGroupId } from '../shared/club-modules.js'
import { roomCapacity,roomCooldown,roomDefaults,roomInterval,roomReserve,roomTopics } from '../shared/legends-room.js'
import { writeAuditLog } from './audit.js'
import { validBetaProfileId as uuid } from './game-beta.js'
import { legendsAI } from './legends-dialogue.js'
import { pilotGroups } from './legends-hangout.js'
import { generateLines } from './legends-live-chat.js'
import { roomKey,readPilot,storePilot } from './legends-pilots.js'
import { stockholmDate } from './profile-auth.js'
import { supabaseRequest } from './supabase.js'
import { assistantUsageTelemetry } from './swimmer-assistant-telemetry.js'

const updated='Inställningarna har ändrats. Hämta på nytt.'
const unavailable='Avatarsamtal är inte tillgängliga just nu. Uppdatera Klubbrummet.'
const validLimits=({perPlayer,tokens})=>Number.isSafeInteger(perPlayer)&&perPlayer>=1&&perPlayer<=4&&
  Number.isSafeInteger(tokens)&&tokens>=roomReserve&&tokens<=50000
const active=(state,id)=>state?.enabled===true&&validLimits(state)&&uuid(state.config)&&state.allowed?.includes(id)
const todayEvents=state=>state?.day===stockholmDate()?state.events:[]
const involving=(events,id)=>events.filter(e=>e.pair.includes(id))
const charged=events=>events.reduce((sum,e)=>sum+(e.tokens??roomReserve),0)
function check(ok,message=unavailable,status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}
async function rows(query){
  const res=await supabaseRequest(query)
  check(res.ok,unavailable,503)
  return res.json()
}

// Limits and pending calls share a revision with the participant list.
// Turning off the pilot deletes the lines but never resets the day's spend.
export async function roomAdmin(request,actor,setting,betaGroupId,invited){
  check(actor?.role==='superadmin'&&uuid(actor.sub),'Endast superadmin kan hantera avatarsamtal.',403)
  const {action,config,enabled,allowed,perPlayer,tokens}=request.body
  const editing=action==='room-set'
  let state=await readPilot(roomKey)
  const groups=editing&&enabled===false?[]:await pilotGroups(setting,betaGroupId,invited)
  const people=groups.flatMap(g=>g.people)
  if(editing){
    check(typeof enabled==='boolean','Välj om samtalen ska vara på eller av.',400)
    if(enabled){
      check(validLimits({perPlayer,tokens}),'Välj 1–4 samtal och 2 000–50 000 tokens per dag.',400)
      check(Array.isArray(allowed)&&allowed.length>=2&&allowed.length<=roomCapacity&&new Set(allowed).size===allowed.length&&
        allowed.every(id=>uuid(id)&&people.some(p=>p.id===id)),'Välj 2–12 olika spelare från Klubbrummet.',400)
    }
    for(let i=0;i<5;i++){
      check(config===(state?.config??null),updated)
      const day=stockholmDate()
      const events=state?.day===day?state.events.map(({lines,skills,topic,starts,...e})=>e):[]
      const saved=await storePilot(roomKey,state,{enabled,config:randomUUID(),present:{},day,events,
        ...(enabled?{allowed,perPlayer,tokens}:{allowed:[],perPlayer:state?.perPlayer??roomDefaults.perPlayer,tokens:state?.tokens??roomDefaults.tokens})})
      if(saved){state=saved;break}
      check(i<4,updated)
      state=await readPilot(roomKey)
    }
    await writeAuditLog(request,{eventType:'legends_room_ai',role:'coach',details:{enabled,players:state.allowed.length,perPlayer:state.perPlayer,tokens:state.tokens}})
  }
  const events=todayEvents(state)
  const known=events.filter(e=>e.tokens!=null)
  return {enabled:state?.enabled===true,config:state?.config??null,allowed:state?.allowed||[],groups,
    tokens:state?.tokens??roomDefaults.tokens,perPlayer:state?.perPlayer??roomDefaults.perPlayer,
    model:process.env.OPENAI_LEGENDS_MODEL||'gpt-5.4-mini',today:{
      calls:events.length,ready:events.filter(e=>e.status==='ready').length,
      used:known.reduce((sum,e)=>sum+e.tokens,0),reserved:(events.length-known.length)*roomReserve,
      usd:events.every(e=>e.usd!=null)?events.reduce((sum,e)=>sum+e.usd,0):null,
      counts:Object.fromEntries(people.map(p=>[p.id,involving(events,p.id).length])),
    }}
}

export function roomInvitation(state,id){
  if(active(state,id))return {config:state.config,perPlayer:state.perPlayer}
}
// Highest recorded special Gainz, across all strokes. Do not invent a
// speciality for a new player or share the underlying scores with anyone.
export function bestTrick(special){
  let best=0,skill=null
  for(const stroke of strokes)for(const part of parts){
    const value=special?.[stroke]?.[part]
    if(Number.isFinite(value)&&value>best){best=value;skill={stroke,part}}
  }
  return skill
}
export function roomMemories(state,id){
  if(!active(state,id))return {}
  const events=involving(todayEvents(state),id).filter(e=>e.lines)
  if(!events.length)return {}
  const tips=events.map(e=>e.skills[1-e.pair.indexOf(id)]).filter(Boolean)
  const shared=events.map(e=>e.skills[e.pair.indexOf(id)]).find(Boolean)
  return {talks:events.length,tips,shared,topics:events.filter(e=>!e.skills.some(Boolean)).map(e=>e.topic)}
}

const speakers=['a1','b1','a2','b2']
const prompt=[
  'Skriv fyra korta svenska repliker mellan två påhittade simavatarer i ett spel för barn.',
  'A och B delar sina spelknep med varandra, eller visar en gest. Följ ämnet i ordningen a1 b1 a2 b2. Avsluta med ett vänligt skämt.',
  'Högst 65 tecken per replik utan namn eller rubrik. Använd bara bokstäver, mellanslag och enkla skiljetecken.',
  'Inga personuppgifter, privata frågor, kontaktförsök, länkar, kroppsvärderingar, råd, retande, press eller köp.',
].join(' ')

function subject({skills,topic}){
  if(!skills.some(Boolean))return roomTopics[topic].prompt
  return skills.map((skill,i)=>{
    const role=i?'B':'A'
    if(!skill)return role+' är nyfiken på kompisens knep.'
    const [label,,steps]=cue(skill.stroke,skill.part)
    return role+' tipsar om '+label+' i spelet. '+steps.join(', ')+'.'
  }).join(' ')
}

// One moderated completion. The model sees only authored game cues, never a
// swimmer name, ID, previous conversation, health record or avatar memory.
async function perform(request,profileId,event,ai){
  let measured={}
  try{
    const {reply}=await generateLines(request,profileId,{speakers,prompt,usageFeature:'legends_club_scene',
      input:subject(event),maxOutput:400,
      validate:reply=>speakers.every(k=>/^[\p{L}\p{M} ,.!?…’'–-]{1,75}$/u.test(reply[k])),
      observe:(model,response)=>{
        const stats=assistantUsageTelemetry(model,response)
        if(stats.usageKnown)measured={tokens:stats.totalTokens,usd:stats.estimatedCostUsd}
      }},ai)
    return {...measured,lines:speakers.map(k=>reply[k])}
  }catch{return measured}
}

const recent=(e,now)=>now-e.at<roomCooldown
function result(state,me,eligible,now){
  const events=involving(state.events,me)
  const last=events.findLast(e=>e.pair.every(id=>eligible.has(id))&&e.lines)
  const pending=events.some(e=>e.status==='pending'&&now-e.at<40000)
  const noNewPeer=state.allowed.every(id=>id===me||events.some(e=>e.pair.includes(id))||
    involving(state.events,id).length>=state.perPlayer)
  const limit=noNewPeer||events.length>=state.perPlayer||charged(state.events)+roomReserve>state.tokens||state.events.length>=24
  const failed=events.at(-1)?.status==='failed'||events.at(-1)?.status==='pending'&&!pending
  return {count:events.length,pending,limit,failed,
    ...(last&&{scene:{id:last.id,pair:last.pair,topic:last.topic,skills:last.skills,lines:last.lines,starts:last.starts,now}})}
}

// The selected club keys are opaque. Resolve them against the CURRENT active
// profiles, beta, groups and mutual visibility before pairing or replaying.
async function participants(state,profile,group,filter,setting,betaGroupId,invited){
  const [mine]=await rows('swim_legends_players?profile_id=eq.'+profile.id+filter+'&select=club_key,club_group,club_friends')
  check(mine?.club_group===group&&active(state,mine.club_key),unavailable,403)
  const me=mine.club_key
  const [groups,players]=await Promise.all([
    rows('training_groups?active=eq.true&select=id'),
    rows('swim_legends_players?club_key=in.('+state.allowed.join(',')+')&select=profile_id,club_key,club_group,club_friends,special:training_state->special,profiles!inner(training_group,assistant_enabled)'+
      '&profiles.active=eq.true&profiles.approval_status=eq.approved&profiles.is_test_profile=eq.false&profiles.terms_accepted_at=not.is.null'),
  ])
  const eligible=new Set(players.filter(p=>state.allowed.includes(p.club_key)&&
    p.profiles&&p.profiles.assistant_enabled!==false&&p.club_group&&trainingGroupId(p.profiles.training_group)===p.club_group&&
    (betaGroupId?p.club_group===betaGroupId:invited.includes(p.profile_id))&&groups.some(g=>g.id===p.club_group)&&
    moduleAllowsGroup(setting,p.club_group)&&(p.club_group===group||mine.club_friends===true&&p.club_friends===true)).map(p=>p.club_key))
  check(eligible.has(me),unavailable,403)
  const skills=new Map(players.filter(p=>eligible.has(p.club_key)).map(p=>[p.club_key,bestTrick(p.special)]))
  return {me,eligible,skills}
}

function partner(state,eligible,me,now){
  const {events,present,perPlayer,tokens}=state
  if(events.length>=24||charged(events)+roomReserve>tokens)return
  const available=id=>{
    const previous=involving(events,id)
    return previous.length<perPlayer&&!previous.some(e=>recent(e,now))
  }
  if(!available(me))return
  const previous=involving(events,me)
  return [...eligible].filter(id=>id!==me&&present[id]?.until>now&&available(id)&&
    !previous.some(e=>e.pair.includes(id))).sort((a,b)=>present[a].entered-present[b].entered)[0]
}

async function settle(event,output,config){
  for(let i=0;i<6;i++){
    const state=await readPilot(roomKey)
    if(!state?.events.some(e=>e.id===event.id))return
    const reveal=state.enabled&&state.config===config&&state.day===stockholmDate()
    const {lines,...cost}=output
    const events=state.events.map(e=>e.id===event.id?{...e,...cost,status:lines?'ready':'failed',
      ...(lines&&reveal&&{lines,starts:Date.now()+roomInterval+1000})}:e)
    const saved=await storePilot(roomKey,state,{...state,events})
    if(saved)return reveal?saved:null
  }
}

// A visible visit is opt-in. Merely opening the club or the map never sends
// an AI request. A claim survives errors, concurrent tabs and reconfiguration.
export async function visitRoom(request,profile,group,filter,setting,betaGroupId,invited){
  const {config,visit,move}=request.body
  check(uuid(visit)&&uuid(config)&&['enter','stay','leave'].includes(move),'Ogiltigt besök.',400)
  let state=await readPilot(roomKey)
  check(state?.enabled&&state.config===config)
  const {me,eligible,skills}=await participants(state,profile,group,filter,setting,betaGroupId,invited)
  let ai
  for(let i=0;i<6;i++){
    const now=Date.now(),day=stockholmDate()
    check(state?.config===config&&active(state,me))
    const events=state.day===day?[...state.events]:[]
    const present={...state.present}
    if(move==='leave'){
      if(present[me]?.visit!==visit)return {}
      delete present[me]
    }else{
      const current=present[me]
      if(move==='stay')check(current?.visit===visit&&current.until>now,'Besöket är avslutat. Välj att vara med igen.')
      present[me]={visit,entered:move==='enter'?now:current.entered,until:now+roomInterval*5}
    }
    const next={...state,day,events,present}
    const other=move==='stay'&&partner(next,eligible,me,now)
    let event
    if(other){
      ai??=await legendsAI(roomReserve)
      if(Date.now()-now>=roomInterval||stockholmDate()!==day)continue
      const topic=(Math.floor(now/86400000)+events.length)%roomTopics.length
      event={id:randomUUID(),pair:[me,other],skills:[skills.get(me),skills.get(other)],at:now,topic,status:'pending'}
      events.push(event)
    }
    const saved=await storePilot(roomKey,state,next)
    if(!saved){state=await readPilot(roomKey);continue}
    if(move==='leave')return {}
    if(!event)return result(saved,me,eligible,now)
    const done=await settle(event,await perform(request,profile.id,event,ai),config)
    check(done)
    return result(done,me,eligible,Date.now())
  }
  check(false,'Rummet är upptaget. Försök igen.')
}
