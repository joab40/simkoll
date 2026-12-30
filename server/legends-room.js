import { randomUUID } from 'node:crypto'
import { suggestedFour } from '../shared/legends-cup.js'
import { playerCategory } from '../shared/legends-player.js'
import { strokes,parts } from '../shared/legends-special.js'
import { cue } from '../src/legends-cues.js'
import { moduleAllowsGroup,trainingGroupId } from '../shared/club-modules.js'
import { offlineDays,roomCapacity,roomCooldown,roomDefaults,roomInterval,roomReserve,roomTopics } from '../shared/legends-room.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { loadClubSettings } from './club-modules.js'
import { writeAuditLog } from './audit.js'
import { validBetaProfileId as uuid } from './game-beta.js'
import { legendsAI } from './legends-dialogue.js'
import { canHangout,pilotGroups } from './legends-hangout.js'
import { techniqueLog } from './legends-learning.js'
import { changeFavorites,disclosures,friendship,ownFavorites,retainSocial,sceneLines,shareFavorites,validFavorites } from './legends-favorites.js'
import { generateLines } from './legends-live-chat.js'
import { roomKey,readPilot,storePilot } from './legends-pilots.js'
import { stockholmDate } from './profile-auth.js'
import { supabaseRequest } from './supabase.js'
import { roomMember as active,mutual,permission,permitted,keepPauses,validLimits } from './legends-room-policy.js'
import { assistantUsageTelemetry } from './swimmer-assistant-telemetry.js'

const updated='Inställningarna har ändrats. Hämta på nytt.'
const unavailable='Avatarsamtal är inte tillgängliga just nu. Uppdatera Klubbrummet.'
const todayEvents=state=>state?.day===stockholmDate()?state.events:[]
const involving=(events,id)=>events.filter(e=>e.pair.includes(id))
const charged=events=>events.reduce((sum,e)=>sum+(e.tokens??roomReserve),0)
const withoutScene=({lines,skills,topic,starts,shares,...attempt})=>attempt
const canShow=(state,e)=>!e.automatic||state.offline===true&&e.automatic===state.config&&e.pair.every(id=>permitted(state,id,e.at))
function forDay(state,day){
  if(state.day===day)return state
  // Keep the last day's automatic scenes for swimmers returning after
  // midnight. Never carry yesterday's charges into today's budget.
  const previous=state.day===planningAddDays(day,-1)
    ?state.events.filter(e=>e.automatic&&e.lines&&canShow(state,e)):[]
  return {...state,day,previous,events:[]}
}
function check(ok,message=unavailable,status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}
async function rows(query){
  const res=await supabaseRequest(query)
  check(res.ok,unavailable,503)
  return res.json()
}

// Only superadmins can see the log for the current participants. Never
// return a conversation, or resolve a former member's nickname here.
async function learningLog(state,people){
  const visible=new Map(people.filter(p=>active(state,p.id)).map(p=>[p.id,p.nickname]))
  if(!visible.size)return []
  const players=await rows('swim_legends_players?club_key=in.('+[...visible.keys()].join(',')+')&select=club_key,lessons:training_state->techniqueMemory')
  return players.filter(p=>visible.has(p.club_key)).flatMap(p=>techniqueLog(p.lessons,id=>visible.get(id))
    .map(lesson=>({...lesson,learner:visible.get(p.club_key)})))
}

// A roster extension never grants a new player access to an existing pair's
// scenes. Only completed, previously visible conversations can be retained.
function extendRoom(state,day,config){
  const daily=forDay(state,day)
  const keep=e=>e.status==='ready'&&e.lines&&e.pair.every(id=>active(state,id))&&canShow(state,e)
  const carry=e=>e.automatic?{...e,automatic:config}:e
  return {events:daily.events.map(e=>keep(e)?carry(e):withoutScene(e)),
    previous:(daily.previous||[]).filter(keep).map(carry)}
}

// Limits and pending calls share a revision with the participant list.
// Turning off the pilot deletes the lines but never resets the day's spend.
export async function roomAdmin(request,actor,setting,betaGroupId,invited,togetherAvailable=false,learning=false){
  check(actor?.role==='superadmin'&&uuid(actor.sub),'Endast superadmin kan hantera avatarsamtal.',403)
  const {action,config,enabled,allowed,perPlayer,tokens,offline=false,betaAcross=false,betaAutomatic=false,betaTogether=false}=request.body
  const editing=action==='room-set'
  let state=await readPilot(roomKey)
  const groups=editing&&enabled===false?[]:await pilotGroups(setting,betaGroupId,invited)
  const people=groups.flatMap(g=>g.people)
  if(editing){
    check(typeof enabled==='boolean','Välj om samtalen ska vara på eller av.',400)
    if(enabled){
      check([offline,betaAcross,betaAutomatic,betaTogether].every(value=>typeof value==='boolean')&&(!betaAutomatic||offline),
        'Kontrollera valen för betatestet och automatiska samtal.',400)
      check(!betaTogether||togetherAvailable,'Kör SQL 216 för att spela tillsammans över gruppgränserna.',503)
      check(!betaTogether||!betaGroupId,'Välj Enskilda simmare för ett gemensamt betatest.',400)
      check(!betaTogether||betaAcross,'Öppna betagruppen för att spela tillsammans.',400)
      check(!betaTogether||learning||allowed?.length<=3,'Kör SQL 217 för att välja fler än tre spelare.',400)
      check(validLimits({perPlayer,tokens}),'Välj 1–4 samtal och 2 000–50 000 tokens per dag.',400)
      check(Array.isArray(allowed)&&allowed.length>=2&&allowed.length<=roomCapacity&&new Set(allowed).size===allowed.length&&
        allowed.every(id=>uuid(id)&&people.some(p=>p.id===id)),'Välj 2–12 olika spelare från Klubbrummet.',400)
    }
    for(let i=0;i<5;i++){
      check(config===(state?.config??null),updated)
      const day=stockholmDate()
      const events=state?.day===day?state.events.map(withoutScene):[]
      const nextConfig=randomUUID()
      const expanding=enabled&&state?.enabled&&state.betaAutomatic&&betaAutomatic&&state.offline&&
        state.betaAcross===betaAcross&&state.betaTogether===betaTogether&&state.allowed.length<allowed.length&&
        state.allowed.every(id=>allowed.includes(id))
      // Preserve learned gestures for unchanged pairs, never an old session.
      const games={}
      if(enabled&&betaTogether)for(const [key,game] of Object.entries(state?.games||{})){
        if(game.config!==state.config||!game.pair.every(id=>allowed.includes(id)))continue
        const {session,...progress}=game
        games[key]={...progress,config:nextConfig}
      }
      const saved=await storePilot(roomKey,state,{enabled,offline:enabled&&offline,config:nextConfig,present:{},day,
        ...(expanding?extendRoom(state,day,nextConfig):{events}),
        ...(enabled&&retainSocial(state,allowed,nextConfig)),
        ...(Object.keys(games).length&&{games}),
        betaAcross:enabled&&betaAcross,betaTogether:enabled&&betaTogether,betaAutomatic:enabled&&betaAutomatic,
        ...keepPauses(state,enabled?allowed:state?.allowed||[],nextConfig),
        ...(enabled?{allowed,perPlayer,tokens}:{allowed:[],perPlayer:state?.perPlayer??roomDefaults.perPlayer,tokens:state?.tokens??roomDefaults.tokens})})
      if(saved){state=saved;break}
      check(i<4,updated)
      state=await readPilot(roomKey)
    }
    await writeAuditLog(request,{eventType:'legends_room_ai',role:'coach',details:{enabled,offline:state.offline,betaAcross:state.betaAcross,betaTogether:state.betaTogether,betaAutomatic:state.betaAutomatic,players:state.allowed.length,perPlayer:state.perPlayer,tokens:state.tokens}})
  }
  const events=todayEvents(state)
  const known=events.filter(e=>e.tokens!=null)
  return {enabled:state?.enabled===true,config:state?.config??null,allowed:state?.allowed||[],groups,
    learning,...(learning&&{learningLog:await learningLog(state,people).catch(()=>null)}),
    togetherAvailable,singleGroup:!!betaGroupId,betaTogether:togetherAvailable&&!betaGroupId&&state?.enabled===true&&state.betaTogether===true,
    betaAcross:state?.enabled===true&&state.betaAcross===true,betaAutomatic:state?.enabled===true&&state.betaAutomatic===true,
    offline:state?.offline===true,scheduled:!!process.env.CRON_SECRET,
    opted:people.filter(p=>permitted(state,p.id,Date.now())).length,
    tokens:state?.tokens??roomDefaults.tokens,perPlayer:state?.perPlayer??roomDefaults.perPlayer,
    model:process.env.OPENAI_LEGENDS_MODEL||'gpt-5.4-mini',today:{
      calls:events.length,ready:events.filter(e=>e.status==='ready').length,
      automatic:events.filter(e=>e.automatic).length,
      used:known.reduce((sum,e)=>sum+e.tokens,0),reserved:(events.length-known.length)*roomReserve,
      usd:events.every(e=>e.usd!=null)?events.reduce((sum,e)=>sum+e.usd,0):null,
      counts:Object.fromEntries(people.map(p=>[p.id,involving(events,p.id).length])),
    }}
}

export function roomInvitation(state,id){
  if(!active(state,id))return
  const grant=permission(state,id)
  const offline=state.betaAutomatic===true?{managed:true,paused:grant?.until===0}:{until:grant?.until||0}
  const favorites=ownFavorites(state,id)
  return {config:state.config,perPlayer:state.perPlayer,...(favorites.revision&&{favorites}),...(state.offline===true&&{
    offline:{revision:grant?.revision??null,...offline}})}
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
  const events=involving(todayEvents(state),id).filter(e=>!e.automatic&&e.lines)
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
    const {reply}=await generateLines(request,profileId,{speakers,prompt,usageFeature:event.automatic?'legends_club_offline':'legends_club_scene',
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
  const last=events.findLast(e=>e.pair.every(id=>eligible.has(id))&&e.lines&&canShow(state,e))
  const pending=events.some(e=>e.status==='pending'&&now-e.at<40000)
  const noNewPeer=state.allowed.every(id=>id===me||events.some(e=>e.pair.includes(id))||
    involving(state.events,id).length>=state.perPlayer)
  const limit=noNewPeer||events.length>=state.perPlayer||charged(state.events)+roomReserve>state.tokens||state.events.length>=24
  const failed=events.at(-1)?.status==='failed'||events.at(-1)?.status==='pending'&&!pending
  return {count:events.length,pending,limit,failed,
    ...(last&&{scene:{id:last.id,pair:last.pair,topic:last.topic,skills:last.skills,lines:sceneLines(state,last),starts:last.starts,now}})}
}

// The selected club keys are opaque. Resolve them against the CURRENT active
// profiles, beta, groups and mutual visibility before pairing or replaying.
async function currentPlayers(state,setting,betaGroupId,invited,withSkills=true,withModel=false){
  const [groups,players]=await Promise.all([
    rows('training_groups?active=eq.true&select=id'),
    rows('swim_legends_players?club_key=in.('+state.allowed.join(',')+')&select=profile_id,club_key,club_group,nickname,club_friends,'+
      (withSkills?'special:training_state->special,':'')+(withModel?'model,':'')+'profiles!inner(training_group,assistant_enabled)'+
      '&profiles.active=eq.true&profiles.approval_status=eq.approved&profiles.is_test_profile=eq.false&profiles.terms_accepted_at=not.is.null'),
  ])
  return players.filter(p=>active(state,p.club_key)&&
    p.profiles&&p.profiles.assistant_enabled!==false&&p.club_group&&trainingGroupId(p.profiles.training_group)===p.club_group&&
    (betaGroupId?p.club_group===betaGroupId:invited.includes(p.profile_id))&&groups.some(g=>g.id===p.club_group)&&
    moduleAllowsGroup(setting,p.club_group))
}

// Derive the notebook at read time. A permanent technique belongs to its
// learner, but a name, gesture or encounter requires mutual visibility now.
// Never persist a second copy of a conversation or return club keys.
export async function roomNotebook(state,player,setting,betaGroupId,invited,manual){
  const me=player.club_key
  const friends=new Map()
  const people=active(state,me)?await currentPlayers(state,setting,betaGroupId,invited,false):[]
  const mine=people.find(p=>p.club_key===me)
  const peers=people.filter(p=>p!==mine&&p.nickname&&mutual(state,mine,p))
  const friend=id=>{
    const peer=peers.find(p=>p.club_key===id)
    if(!peer)return
    if(!friends.has(id)){
      const name=peer.nickname
      const ambiguous=peers.some(p=>p!==peer&&p.nickname.toLowerCase()===name.toLowerCase())
      friends.set(id,{name,...(ambiguous&&{ambiguous:true})})
    }
    return friends.get(id)
  }
  const lessons=techniqueLog(player.lessons,id=>friend(id)?.name)
    .map(({stroke,part,remaining,peer})=>({stroke,part,remaining,...(peer&&{peer})}))
  if(mine){
    for(const peer of peers){
      const memory=friendship(state,me,peer.club_key)
      if(memory)Object.assign(friend(peer.club_key),memory)
    }
    const daily=forDay(state,stockholmDate())
    for(const event of [...(daily.previous||[]),...daily.events]){
      if(event.status!=='ready'||event.lines?.length!==4||!event.pair.includes(me)||!canShow(state,event))continue
      const i=event.pair.indexOf(me)
      const peer=friend(event.pair[1-i])
      if(!peer)continue
      const other=event.skills[1-i],own=event.skills[i]
      if(other)peer.tip=cue(other.stroke,other.part)[0]
      if(own)peer.shared=cue(own.stroke,own.part)[0]
      if(!own&&!other)peer.topic=roomTopics[event.topic]?.name
    }
    const games=state.betaTogether?Object.values(state.games||{}).filter(g=>g.config===state.config):[]
    for(const game of [...games,manual]){
      if(!game?.meetings||!canHangout(game,mine.club_group,me,people))continue
      const i=game.pair.indexOf(me),peer=friend(game.pair[1-i])
      if(!peer)continue
      peer.meetings=game.meetings
      if(game.gestures?.[i])peer.gesture=game.gestures[i]
    }
  }
  return {lessons,friends:[...friends.values()],...(mine&&{favorites:ownFavorites(state,me)})}
}
async function ownKey(state,profile,group,filter){
  const [mine]=await rows('swim_legends_players?profile_id=eq.'+profile.id+filter+'&select=club_key,club_group')
  check(mine?.club_group===group&&active(state,mine.club_key),unavailable,403)
  return mine.club_key
}
async function participants(state,profile,group,filter,setting,betaGroupId,invited){
  const me=await ownKey(state,profile,group,filter)
  const players=await currentPlayers(state,setting,betaGroupId,invited)
  const mine=players.find(p=>p.club_key===me)
  const eligible=new Set(players.filter(p=>mutual(state,mine,p)).map(p=>p.club_key))
  check(eligible.has(me),unavailable,403)
  const skills=new Map(players.filter(p=>eligible.has(p.club_key)).map(p=>[p.club_key,bestTrick(p.special)]))
  return {me,eligible,skills}
}

const hasBudget=state=>state.events.length<24&&charged(state.events)+roomReserve<=state.tokens
function available(state,id,now){
  const previous=involving(state.events,id)
  return previous.length<state.perPlayer&&!previous.some(e=>recent(e,now))
}
function partner(state,eligible,me,now){
  const {events,present}=state
  if(!hasBudget(state)||!available(state,me,now))return
  const previous=involving(events,me)
  return [...eligible].filter(id=>id!==me&&present[id]?.until>now&&available(state,id,now)&&
    !previous.some(e=>e.pair.includes(id))).sort((a,b)=>present[a].entered-present[b].entered)[0]
}

async function settle(event,output,atStart){
  for(let i=0;i<6;i++){
    const state=await readPilot(roomKey)
    const pending=state?.events.find(e=>e.id===event.id&&e.status==='pending')
    if(!pending)return
    const reveal=pending.skills&&state.enabled&&state.config===atStart.config&&state.day===stockholmDate()&&canShow(state,event)
    const {lines,...cost}=output
    const events=state.events.map(e=>e.id===event.id?{...e,...cost,status:lines&&reveal?'ready':'failed',
      ...(lines&&reveal&&{lines,starts:Date.now()+roomInterval+1000})}:e)
    const next={...state,events}
    const saved=await storePilot(roomKey,state,lines&&reveal?shareFavorites(next,event,atStart):next)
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
    const daily=forDay(state,day)
    const events=[...daily.events]
    const present={...state.present}
    if(move==='leave'){
      if(present[me]?.visit!==visit)return {}
      delete present[me]
    }else{
      const current=present[me]
      if(move==='stay')check(current?.visit===visit&&current.until>now,'Besöket är avslutat. Välj att vara med igen.')
      present[me]={visit,entered:move==='enter'?now:current.entered,until:now+roomInterval*5}
    }
    const next={...daily,events,present}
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
    const done=await settle(event,await perform(request,profile.id,event,ai),saved)
    check(done)
    return result(done,me,eligible,Date.now())
  }
  check(false,'Rummet är upptaget. Försök igen.')
}
export async function setRoomFavorites(request,profile,group,filter){
  const {config,revision,values}=request.body
  check(uuid(config)&&validFavorites(values),'Välj en favorit ur listan.',400)
  let state=await readPilot(roomKey)
  const me=await ownKey(state,profile,group,filter)
  for(let i=0;i<6;i++){
    check(state?.config===config&&active(state,me))
    check(ownFavorites(state,me).revision===revision,'Dina favoriter har ändrats. Öppna vyn igen.')
    const saved=await storePilot(roomKey,state,changeFavorites(state,me,values))
    if(saved)return ownFavorites(saved,me)
    state=await readPilot(roomKey)
  }
  check(false,updated)
}

// In the beta this pauses or resumes automatic conversations. In the regular
// mode a grant expires after seven days. A stale tab cannot revoke a pause.
export async function setRoomPermission(request,profile,group,filter){
  const {config,revision,enabled}=request.body
  check(uuid(config)&&typeof enabled==='boolean','Välj om avataren får träffa kompisar.',400)
  let state=await readPilot(roomKey)
  check(state?.offline===true&&state.config===config)
  const me=await ownKey(state,profile,group,filter)
  for(let i=0;i<6;i++){
    check(state?.config===config&&state.offline===true&&active(state,me))
    const current=permission(state,me)
    check(revision===(current?.revision??null),updated)
    const grant={config,revision:randomUUID(),until:!enabled?0:state.betaAutomatic===true?null:Date.now()+offlineDays*86400000}
    const next={...state,grants:{...state.grants,[me]:grant}}
    if(!enabled){
      next.events=state.events.map(e=>{
        if(!e.pair.includes(me))return e
        if(e.automatic)return withoutScene(e)
        const {shares,...live}=e
        return live
      })
      next.previous=state.previous?.filter(e=>!e.pair.includes(me))
      if(state.social)Object.assign(next,retainSocial(state,state.allowed.filter(id=>id!==me),config))
    }
    const saved=await storePilot(roomKey,state,next)
    if(saved)return roomInvitation(saved,me).offline
    state=await readPilot(roomKey)
  }
  check(false,updated)
}

// Resolve nicknames only at read time, after checking both current memberships.
// Neither the model nor a third player gets the names or the conversation.
export async function roomDay(state,id,setting,betaGroupId,invited,techniqueMemory){
  if(!active(state,id))return {}
  const daily=forDay(state,stockholmDate())
  const scenes=[...daily.events,...(daily.previous||[])]
    .filter(e=>e.lines&&e.pair.includes(id)&&canShow(state,e))
  if(!scenes.length&&!techniqueMemory&&!state.social)return {}
  const people=await currentPlayers(state,setting,betaGroupId,invited,false,true)
  const mine=people.find(p=>p.club_key===id)
  const peer=e=>people.find(p=>p.club_key===e.pair[1-e.pair.indexOf(id)])
  const visible=scenes.filter(e=>mutual(state,mine,peer(e)))
  const memories=roomMemories({...daily,events:visible},id)
  const friends=[]
  const familiar=[]
  for(const other of people){
    if(other===mine||!mutual(state,mine,other)||!other.nickname)continue
    const memory=friendship(state,id,other.club_key)
    if(!memory)continue
    familiar.push({id:other.club_key,name:other.nickname,visits:memory.visits})
    if(!memory.likes&&!memory.sharedLikes)continue
    const scene=visible.find(e=>e.pair.includes(other.club_key)&&e.shares)
    const [a,b]=scene?disclosures(state,scene):[]
    const first=scene?.pair[0]===id
    friends.push({peer:other.nickname,...memory,...(scene&&{
      yesterday:!daily.events.includes(scene),heard:first?b:a,said:first?a:b})})
  }
  if(friends.length)memories.friends=friends
  // A hint, never a registration. Ignore the optional cup before SQL 218.
  if(familiar.length&&mine?.model&&people.length>=4){
    const slots=await rows('swim_legends_cup_slots?select=player,mixed&player=in.('+people.map(p=>p.club_key).join(',')+')').catch(()=>null)
    if(slots&&!slots.some(s=>s.player===id)){
      const roster=people.filter(p=>p.model&&mutual(state,mine,p)).map(p=>({
        id:p.club_key,group:p.club_group,model:p.model,beta:state.betaTogether===true,shared:p.club_friends===true,
        talks:familiar.find(f=>f.id===p.club_key)?.visits,
        single:slots.some(s=>s.player===p.club_key&&!s.mixed),mixed:slots.some(s=>s.player===p.club_key&&s.mixed),
      }))
      const four=suggestedFour(id,roster,'Mixed')||suggestedFour(id,roster,playerCategory(mine.model))
      if(four)memories.cupFriend=familiar.find(f=>f.id===four[1]).name
    }
  }
  if(techniqueMemory)memories.lessons=techniqueLog(techniqueMemory,key=>
    people.find(p=>p.club_key===key&&mutual(state,mine,p))?.nickname)
  const event=visible.find(e=>e.automatic)
  if(!event)return memories
  const i=event.pair.indexOf(id)
  const yesterday=!daily.events.includes(event)
  return {...memories,talks:(memories.talks||0)+Number(!yesterday),
    conversation:{yesterday,peer:peer(event).nickname,first:i===0,lines:sceneLines(state,event),
      tip:event.skills[1-i],shared:event.skills[i],topic:event.topic}}
}

// Rotate the order daily. One automatic attempt per avatar, even on failure.
// The live room and background job use the same event list and token wallet.
function automaticPair(state,players,now){
  const waiting=players.filter(p=>permitted(state,p.club_key,now)&&available(state,p.club_key,now)&&
    !involving(state.events,p.club_key).some(e=>e.automatic))
  if(waiting.length<2)return
  waiting.sort((a,b)=>a.club_key.localeCompare(b.club_key))
  const day=Math.floor(Date.parse(state.day)/86400000)
  const pool=waiting.slice(day%waiting.length).concat(waiting.slice(0,day%waiting.length))
  for(const a of pool){
    const peers=pool.filter(b=>a!==b&&mutual(state,a,b)&&
      !state.events.some(e=>e.pair.includes(a.club_key)&&e.pair.includes(b.club_key)))
    // With three participants, rotate AB → BC → CA. Rotating both indices
    // would otherwise pick AB and then BA on consecutive days.
    if(peers.length)return [a,peers[pool.length===3?0:day%peers.length]]
  }
}

async function automaticAttempt(config,day,requestedPair){
  for(let i=0;i<6;i++){
    const state=await readPilot(roomKey)
    if(!state?.enabled||!state.offline||state.config!==config||day!==stockholmDate())return
    const next=forDay(state,day)
    if(next!==state){
      // Prune old conversations even on days with no eligible pairs.
      await storePilot(roomKey,state,next)
      continue
    }
    if(!hasBudget(state))return
    const now=Date.now()
    if(state.allowed.filter(id=>permitted(state,id,now)).length<2)return
    const {modules,betaGroupId,betaProfileIds,legendsSocial,studio}=await loadClubSettings({
      includeLegendsBeta:true,includeLegendsDialogue:true})
    if(!legendsSocial||studio?.dialogue?.value?.enabled===false)return
    const players=await currentPlayers(state,modules.legends,betaGroupId,betaProfileIds)
    // Narrow the candidate list on every retry. If either player is no
    // longer eligible, a targeted run must never spend a third player's turn.
    const candidates=requestedPair?players.filter(p=>requestedPair.includes(p.club_key)):players
    const pair=automaticPair(state,candidates,now)
    if(!pair)return
    const ai=await legendsAI(roomReserve)
    const at=Date.now()
    if(at-now>=roomInterval||!pair.every(p=>permitted(state,p.club_key,at))||day!==stockholmDate())continue
    const event={id:randomUUID(),automatic:config,pair:pair.map(p=>p.club_key),skills:pair.map(p=>bestTrick(p.special)),
      at,topic:(Math.floor(at/86400000)+state.events.length)%roomTopics.length,status:'pending'}
    const saved=await storePilot(roomKey,state,{...state,events:[...state.events,event]})
    if(!saved)continue
    // A single shared exchange is billed once, to the opening avatar. Never
    // forward a scheduler's token or a coach's identity to the usage logger.
    const output=await perform({headers:{}},pair[0].profile_id,event,ai)
    const result=await settle(event,output,saved)
    return {ready:!!(result&&output.lines)}
  }
  check(false,'Rummet är upptaget. Försök igen.')
}

export async function runOfflineRoom(manualConfig,requestedPair){
  const state=await readPilot(roomKey)
  const manual=manualConfig!==undefined
  if(manual)check(uuid(manualConfig)&&state?.config===manualConfig&&state?.enabled&&state.offline===true,updated)
  if(requestedPair!==undefined){
    check(manual&&Array.isArray(requestedPair)&&requestedPair.length===2&&new Set(requestedPair).size===2&&
      requestedPair.every(id=>active(state,id)),'Välj två olika deltagare som ingår i testet.',400)
  }
  const summary={attempts:0,ready:0}
  if(!state?.enabled||state.offline!==true)return summary
  const day=stockholmDate()
  for(let i=0;i<(manual?1:roomCapacity/2);i++){
    const attempt=await automaticAttempt(state.config,day,requestedPair)
    if(!attempt)break
    summary.attempts++
    if(attempt.ready)summary.ready++
  }
  return summary
}
