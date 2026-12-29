import { stockholmDate } from './profile-auth.js'
import { randomUUID } from 'node:crypto'
import { hangoutRounds,meetingsToLearn,questionsFor } from '../shared/legends-hangout.js'
import { inBetaGroup } from './legends-room-policy.js'
import { hangoutKey,roomKey,readPilot,storePilot } from './legends-pilots.js'
import { validBetaProfileId as uuid } from './game-beta.js'
import { memberRows } from './legends-club.js'
import { coachGroups } from './legends-km.js'
import { writeAuditLog } from './audit.js'

const changed='Simhäng har ändrats. Hämta på nytt.'
function check(ok,message=changed,status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}

const store=(previous,next)=>storePilot(hangoutKey,previous,next)
const latest=()=>readPilot(hangoutKey)

export async function pilotGroups(setting,betaGroupId,invited){
  const active=await coachGroups(setting,betaGroupId,invited)
  return (await Promise.all(active.map(async({id,name})=>{
    const rows=await memberRows(id,betaGroupId?null:invited,'club_friends,')
    return {id,name,people:rows.map(p=>({id:p.club_key,nickname:p.nickname,across:p.club_friends===true}))}
  }))).filter(g=>g.people.length)
}

export async function hangoutAdmin(request,actor,setting,betaGroupId,invited,current,togetherAvailable){
  check(actor?.role==='superadmin'&&uuid(actor.sub),'Endast superadmin kan hantera Simhäng.',403)
  const {action,enabled,pair,config}=request.body
  const editing=action==='hangout-set'
  if(editing){
    check(typeof enabled==='boolean','Välj om Simhäng ska vara på eller av.',400)
    check(config===(current?.config??null))
  }
  let groups=[],together=[]
  // Disabling must still work when a player or their training group has left.
  if(!editing||enabled){
    groups=await pilotGroups(setting,betaGroupId,invited)
    if(groups.length>1||togetherAvailable){
      const room=await readPilot(roomKey,true)
      for(const group of groups)for(const p of group.people)if(inBetaGroup(room,p.id))p.betaAcross=true
      if(togetherAvailable&&room?.betaTogether===true&&room.allowed?.length<=3)
        together=groups.flatMap(g=>g.people.filter(p=>p.betaAcross).map(p=>p.id))
    }
  }
  if(editing){
    const next={enabled,config:randomUUID()}
    if(enabled){
      check(!current?.enabled,'Stäng av det förra paret först.')
      check(Array.isArray(pair)&&pair.length===2&&pair.every(uuid)&&pair[0]!==pair[1],'Välj två olika klubbkompisar.',400)
      check(!pair.every(id=>together.includes(id)),'De spelar redan Simhäng i betagruppen.',400)
      const hosts=pair.map(id=>groups.find(g=>g.people.some(p=>p.id===id)))
      const both=key=>hosts.every((g,i)=>g.people.some(p=>p.id===pair[i]&&p[key]))
      check(hosts.every(Boolean)&&(hosts[0]===hosts[1]||both('across')||both('betaAcross')),
        'Båda behöver vara med i Klubbrummet och synliga för varandra.',403)
      Object.assign(next,{groups:hosts.map(g=>g.id),pair})
    }
    let saved=await store(current,next)
    if(!saved&&!enabled){
      const updated=await latest()
      if(updated&&updated.config===config)saved=await store(updated,next)
    }
    check(saved)
    await writeAuditLog(request,{eventType:'legends_hangout',role:'coach',details:{enabled}})
    current=saved
  }
  return {enabled:current?.enabled===true,config:current?.config??null,groups,...(current?.enabled&&{pair:current.pair}),
    ...(together.length>=2&&{together})}
}

export function canHangout(state,group,me,rows){
  return state?.enabled===true&&uuid(state.config)&&Array.isArray(state.groups)&&Array.isArray(state.pair)&&
    state.pair.length===2&&state.pair.every(uuid)&&state.pair[0]!==state.pair[1]&&state.pair.includes(me)&&
    state.groups[state.pair.indexOf(me)]===group&&
    state.pair.every((id,i)=>rows?.some(p=>(p.club_key??p.id)===id&&(p.club_group??p.group??group)===state.groups[i]))
}

function view(state,group,me,rows,now){
  if(!canHangout(state,group,me,rows))return
  const i=state.pair.indexOf(me)
  const base={config:state.config,peer:state.pair[1-i],meetings:state.meetings||0}
  if(state.gestures)base.learned=[state.gestures[i],state.gestures[1-i]]
  const s=state.session
  if(!s||s.until<=now){
    const until=s?s.until+60000:state.waitUntil
    return until>now?{...base,status:'cooldown',expiresAt:until}:{...base,status:'ready'}
  }
  const room={...base,sessionId:s.id,expiresAt:s.until,edition:s.edition??0}
  if(!s.accepted)return {...room,status:s.sender===i?'waiting':'incoming'}
  const mine=s.picks[i]
  // Never reveal the peer's choice until the caller has also answered.
  const theirs=s.picks[1-i].slice(0,mine.length)
  return {...room,status:theirs.length===hangoutRounds.length?'done':'playing',mine,theirs,
    optedIn:!!s.learn?.[i],counted:!!s.learn?.every(Boolean)}
}

export async function hangoutView(state,group,me,rows){
  const now=Date.now()
  const room=view(state,group,me,rows,now)
  if(room&&state.session?.until<=now){
    const {session,...rest}=state
    await store(state,{...rest,waitUntil:session.until+60000}).catch(()=>{})
  }
  return room
}

function applyMove(state,group,me,rows,body,now){
  const room=view(state,group,me,rows,now)
  check(room,'Simhäng är inte tillgängligt.',403)
  check(room.peer===body.recipient&&room.config===body.config&&(room.sessionId??null)===(body.sessionId??null))
  const i=state.pair.indexOf(me)
  const {session,...next}=state
  const {move,round,pick}=body
  if(move==='invite'){
    check(room.status==='ready')
    next.session={id:randomUUID(),edition:room.meetings,sender:i,until:now+90000,accepted:false}
  }else if(move==='accept'){
    check(room.status==='incoming')
    next.session={...session,accepted:true,until:now+240000,picks:[[],[]]}
  }else if(move==='learn'){
    check(room.status==='done'&&!room.optedIn&&room.meetings<meetingsToLearn)
    const learn=[...(session.learn||[false,false])]
    learn[i]=true
    next.session={...session,learn}
    if(learn.every(Boolean)){
      next.meetings=room.meetings+1
      next.metOn=stockholmDate()
      // Only a fixed celebratory pose crosses to the other avatar. Never
      // transfer private chat, profile preferences or the other answers.
      if(next.meetings===meetingsToLearn)
        next.gestures=session.picks.map((_,n)=>hangoutRounds.at(-1).poses[session.picks[1-n].at(-1)])
    }
  }else if(move==='forget'){
    check(room.meetings>0)
    delete next.meetings
    delete next.metOn
    delete next.gestures
    if(session)next.waitUntil=now+60000
  }else if(move==='leave'){
    check(!!room.sessionId)
    next.waitUntil=now+60000
  }else{
    check(move==='pick'&&room.status==='playing'&&room.mine.length===room.theirs.length&&
      round===room.mine.length&&round<hangoutRounds.length)
    check(Number.isInteger(pick)&&pick>=0&&pick<questionsFor(session.edition)[round].answers.length,'Välj en replik.',400)
    next.session={...session,picks:session.picks.map((list,n)=>n===i?[...list,pick]:list)}
  }
  return next
}

export async function hangoutMove(state,group,me,rows,body,retry=true){
  const now=Date.now()
  const next=applyMove(state,group,me,rows,body,now)
  const saved=await store(state,next)
  // Two swimmers can answer at once. Revalidate sender, round, room and
  // config before merging the second choice or honouring a simultaneous exit.
  if(!saved&&retry&&['pick','learn','leave','forget'].includes(body.move))
    return hangoutMove(await latest(),group,me,rows,body,false)
  check(saved)
  return {hangout:view(saved,group,me,rows,now)}
}

// Up to three sessions, one per pair. Only the two participants see their
// choices. The room revision prevents a late move restoring a removed player.
function betaGame(room,team,me,peer){
  const pair=[me,peer].sort()
  const key=pair.join('/')
  const game=room.games?.[key]
  const current=game?.config===room.config?game:{}
  return {key,state:{...current,enabled:true,pair,groups:pair.map(id=>team.get(id).club_group),config:room.config}}
}

export async function betaHangouts(room,team,group,me,rows,existing){
  const now=Date.now(),views=[]
  let cleanup
  for(const id of team.keys()){
    if(id===me||id===existing?.peer)continue
    const {key,state}=betaGame(room,team,me,id)
    const item=view(state,group,me,rows,now)
    if(item)views.push(item)
    if(state.session?.until<=now){
      const {session,...rest}=state
      cleanup??={...room.games}
      cleanup[key]={...rest,waitUntil:session.until+60000}
    }
  }
  if(cleanup)await storePilot(roomKey,room,{...room,games:cleanup}).catch(()=>{})
  return views
}

export async function betaHangoutMove(room,team,group,me,rows,body){
  const peer=body.recipient
  check(peer!==me&&team.has(peer),'Välj en kompis i betagruppen.',403)
  for(let attempt=0;attempt<3;attempt++){
    check(inBetaGroup(room,me)&&inBetaGroup(room,peer)&&room.betaTogether===true&&room.config===body.config)
    const now=Date.now()
    const {key,state}=betaGame(room,team,me,peer)
    const next=applyMove(state,group,me,rows,body,now)
    const saved=await storePilot(roomKey,room,{...room,games:{...room.games,[key]:next}})
    if(saved)return {hangout:view(next,group,me,rows,now)}
    room=await readPilot(roomKey)
  }
  check(false)
}
