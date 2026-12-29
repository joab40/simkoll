import { trainingGroupId,moduleAllowsGroup } from '../shared/club-modules.js'
import { wearOutfit } from '../shared/legends-player.js'
import { trialEvents,trialKey } from '../shared/legends-trials.js'
import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { betaScope,memberRows } from './legends-club.js'
import { clock,competitions } from './legends-duels.js'
import { queueCategoryPush } from './web-push.js'

const table='swim_legends_challenges?'
const valid=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
const now=()=>encodeURIComponent(new Date().toISOString())
function check(ok,message='Utmaningen är inte längre tillgänglig. Uppdatera listan.',status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}
async function request(path,method,values){
  const res=await supabaseRequest(path,method?{method,headers:{Prefer:'return=representation'},body:JSON.stringify(values)}:{})
  if(res.status===429)check(false,'Ta en paus från inbjudningar till den här kompisen. Försök igen senare.',429)
  if(res.status===409)check(false,'Det kan redan finnas en utmaning i den här grenen. Uppdatera listan.')
  check(res.ok,'Kunde inte nå kompisduellerna. Be tränaren kontrollera SQL 203.',503)
  return res.json()
}
function peer(row){
  const {outfits,...model}=wearOutfit(row.model,1)
  return {id:row.club_key,nickname:row.nickname,level:row.club_stats?.level||1,model}
}
async function eligible(group,invited,ids){
  if(!ids.length)return new Map()
  const members=await memberRows(group,invited,'club_duels,club_group,duel_push,',
    '&club_duels=eq.true&club_key=in.('+ids.join(',')+')')
  return new Map(members.filter(m=>m.club_duels&&m.club_group===group&&ids.includes(m.club_key)).map(m=>[m.club_key,m]))
}
function course(body){
  const event=trialEvents(body.pool).find(e=>e.stroke===body.stroke&&e.distance===body.distance)
  check(event&&!body.relay&&body.meetId===undefined,'Välj en individuell gren och bassäng.',400)
  return event
}
async function send(mine,group,invited,body,team){
  const {pool,distance,stroke,opponentId}=body
  const event=course(body)
  const sender=mine.club_key
  check(valid(opponentId)&&sender!==opponentId,'Välj en simmarkompis.',400)
  const key=trialKey(pool,event)
  const together=team?.has(opponentId)
  check(mine.club_duels||together)
  const [roster,km]=await Promise.all([mine.club_duels?eligible(group,invited,[opponentId]):null,competitions(sender)])
  const regular=roster?.has(opponentId)
  check(regular||together)
  // Match Mina PB, but retain only the movement clock, never taps, rewards or other opponents.
  const state=mine.trial_state
  const best=[km[key],state.tourBook?.[key],state.tests?.[key]].map(r=>clock(r?.best,distance/pool))
    .filter(Boolean).sort((a,b)=>a.total-b.total)[0]
  check(best&&best.total===body.total,'Kontrollera ditt aktuella spel-PB och försök igen.')
  const [row]=await request(table+'select=id,expires_at','POST',{
    sender,recipient:opponentId,club_group:regular?group:betaScope,pool,distance,stroke,clock:best,
  })
  check(row?.id)
  if(regular)queueCategoryPush({category:'legendsChallenge',id:row.id})
  return {sent:row.id,expires:row.expires_at}
}

// Recheck current group and consent on entry. The opponent's time is
// the invitation's frozen clock even if a faster PB has since been set.
export async function challengeOpponent(player,trainingGroup,invited,body,social){
  const group=trainingGroupId(trainingGroup)
  const {challengeId,opponentId,pool,distance,stroke}=body
  course(body)
  check(valid(challengeId)&&valid(opponentId)&&opponentId!==player.club_key,'Välj en utmaning.',400)
  check(group&&player.club_group===group)
  const team=await social?.team?.(player.club_key)
  const together=team?.has(opponentId)
  check(player.club_duels||together)
  const scope=together?player.club_duels?'in.('+group+','+betaScope+')':'eq.'+betaScope:'eq.'+group
  const [row]=await request(table+'id=eq.'+challengeId+'&recipient=eq.'+player.club_key+'&sender=eq.'+opponentId+
    '&club_group='+scope+'&status=eq.pending&expires_at=gt.'+now()+'&select=pool,distance,stroke,clock,club_group')
  check(row&&row.pool===pool&&row.distance===distance&&row.stroke===stroke)
  const score=clock(row.clock,distance/pool)
  check(score&&score.total===body.opponentTotal)
  const beta=row.club_group===betaScope
  const other=beta?team?.get(opponentId):player.club_duels&&(await eligible(group,invited,[opponentId])).get(opponentId)
  check(other)
  const {build,growth}=other.club_stats||{}
  return {...peer(other),build,growth,total:score.total,score,...(beta&&{together:true})}
}

async function inbox(me,group,invited,badge,team,regular){
  const incoming='and(recipient.eq.'+me+',status.eq.pending,expires_at.gt.'+now()+')'
  const sent='and(sender.eq.'+me+',status.eq.pending,expires_at.gt.'+now()+')'
  const recent='finished_at.gt.'+encodeURIComponent(new Date(Date.now()-30*86400000).toISOString())
  const results='and(status.eq.finished,'+recent+','+(badge?'sender.eq.'+me:'or(sender.eq.'+me+',recipient.eq.'+me+')')+')'
  const select=badge?'sender,recipient':'id,sender,recipient,status,pool,stroke,distance,total:clock->total,expires_at,created_at,finished_at,result,seen'
  const groups=team?regular?'in.('+group+','+betaScope+')':'eq.'+betaScope:'eq.'+group
  const query='club_group='+groups+'&or=('+incoming+','+results+(badge?'':','+sent)+')'+
    (badge?'&seen=eq.false':'')+'&select='+(team?'club_group,':'')+select+'&order=created_at.desc,id'
  const response=await analyticsRows(table+query)
  check(response.ok&&!response.truncated,'Kunde inte hämta dina utmaningar. Försök igen.',503)
  const rows=await response.json()
  const other=r=>r.sender===me?r.recipient:r.sender
  const ids=regular?[...new Set(rows.filter(r=>r.club_group!==betaScope).map(other))]:[]
  const members=new Map()
  for(let i=0;i<ids.length;i+=60){
    const peers=await eligible(group,invited,ids.slice(i,i+60))
    for(const [id,p] of peers)members.set(id,p)
  }
  const visible=rows.filter(r=>r.club_group===betaScope?team?.has(other(r)):members.has(other(r)))
  for(const row of visible)if(row.club_group===betaScope)members.set(other(row),team.get(other(row)))
  if(badge)return visible.length
  // Return each portrait once even when friends have many completed events.
  const people=Object.fromEntries([...members].map(([id,m])=>[id,{...peer(m),...(team?.has(id)&&{together:true})}]))
  const items=visible.map(r=>({
    id:r.id,peer:other(r),pool:r.pool,stroke:r.stroke,distance:r.distance,total:r.total,
    incoming:r.recipient===me,unread:!r.seen&&(r.status==='pending'?r.recipient===me:r.sender===me),
    expires:r.expires_at,date:r.finished_at||r.created_at,result:r.result,
  }))
  return {items,people}
}

export async function challenges(profileId,trainingGroup,body,filter,invited,social){
  const group=trainingGroupId(trainingGroup)
  const {action,id}=body
  const path='swim_legends_players?profile_id=eq.'+encodeURIComponent(profileId)+filter
  const [mine]=await request(path+'&select=club_key,club_group,club_duels,duel_push'+(action==='challenge-send'?',trial_state':''))
  const joined=!!group&&mine?.club_group===group
  const team=joined&&await social?.team?.(mine.club_key)
  const regular=joined&&!!mine.club_duels
  const sharing=regular||!!team
  if(action==='challenge-badge')return {count:sharing?await inbox(mine.club_key,group,invited,true,team,regular):0}
  if(action==='challenge-open')return {joined,sharing,push:regular&&!!mine.duel_push,...(team&&{betaTogether:true,betaOnly:!regular}),
    ...(sharing?await inbox(mine.club_key,group,invited,false,team,regular):{items:[],people:{}})}
  check(sharing,'Aktivera delning av spel-PB i Klubbrummet först.')
  const me=mine.club_key
  if(action==='challenge-send')return send(mine,group,invited,body,team)
  if(action==='challenge-push'){
    check(regular)
    check(typeof body.enabled==='boolean','Välj om du vill ha pushnotiser.',400)
    const saved=await request(path+'&club_key=eq.'+me+'&club_group=eq.'+group+'&club_duels=eq.true&select=duel_push',
      'PATCH',{duel_push:body.enabled})
    check(saved.length===1)
    return {push:saved[0].duel_push}
  }
  const decline=action==='challenge-decline'
  check(valid(id)&&(decline||action==='challenge-read'),'Välj en utmaning.',400)
  const target=table+'id=eq.'+id+'&select=id&club_group=eq.'
  const accept='recipient.eq.'+me+',status.eq.pending,expires_at.gt.'+now()
  const scope=decline?'&and=('+accept+')':'&or=(and('+accept+'),and(sender.eq.'+me+',status.eq.finished))'
  const change=condition=>request(target+condition+scope,'PATCH',decline?{status:'declined',seen:true}:{seen:true})
  let saved=regular?await change(group):[]
  if(!saved.length&&team){
    const keys='in.('+[...team.keys()].join(',')+')'
    saved=await change(betaScope+'&sender='+keys+'&recipient='+keys)
  }
  check(saved.length===1)
  return {id}
}

// Resolve the recipient server-side at delivery, after rechecking both
// careers and the current beta audience. Never trust a browser-supplied ID.
export async function challengeDevices(event,{modules,betaGroupId,betaProfileIds}){
  if(!valid(event.id))return []
  const finished=event.category==='legendsResult'
  const [row]=await request(table+'id=eq.'+event.id+'&seen=eq.false&status=eq.'+
    (finished?'finished':'pending&expires_at=gt.'+now())+'&select=sender,recipient,club_group')
  const group=row?.club_group
  if(!group||group===betaScope||!moduleAllowsGroup(modules.legends,group)||(betaGroupId&&betaGroupId!==group))return []
  const [active,members]=await Promise.all([request('training_groups?active=eq.true&id=eq.'+group+'&select=id'),
    eligible(group,betaGroupId?null:betaProfileIds,[row.sender,row.recipient])])
  const recipient=members.get(finished?row.sender:row.recipient)
  if(!active.length||members.size!==2||!recipient?.duel_push)return []
  const devices=await request('push_subscriptions?private_messages=eq.true&profile_id=eq.'+recipient.profile_id+'&select=id,profile_id,subscription')
  return devices.filter(d=>d.profile_id===recipient.profile_id)
}
