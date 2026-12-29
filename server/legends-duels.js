import { trainingGroupId } from '../shared/club-modules.js'
import { motionSnapshot } from '../shared/legends-entry.js'
import { wearOutfit } from '../shared/legends-player.js'
import { competitionBook, trialEvents, trialKey } from '../shared/legends-trials.js'
import { analyticsRows } from './analytics-rows.js'
import { friendRows,memberRows,teamRows } from './legends-club.js'

function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status})
}

// Scope results to the private career, including after a club change. A
// reset replaces the club key. Only the player's own splits leave the server.
export async function competitions(key){
  const filter=encodeURIComponent(JSON.stringify([{done:true,entries:[{id:key}]}]))
  const response=await analyticsRows('swim_legends_championships?status=in.(racing,finished)&heats=cs.'+filter+
    '&select=meet_date,status,events,heats,pool&order=meet_date.desc,id')
  check(response.ok&&!response.truncated,'Kunde inte hämta dina KM-tider. Försök igen.',503)
  return competitionBook(await response.json(),key)
}

// Only a clock and its movement profile are needed on lane five. Do not copy
// taps, awards, the PB's previous ghost, dates or any other career history.
export function clock(row,lengths){
  if(!Array.isArray(row?.times)||row.times.length!==lengths||!Array.isArray(row.reactions)||row.reactions.length!==1||
    !Number.isSafeInteger(row.reactions[0])||row.reactions[0]<=0||
    !row.times.every(t=>Number.isSafeInteger(t)&&t>0)||row.times.reduce((a,b)=>a+b,0)!==row.total)return null
  const {times,total,reactions,efforts,techniqueRevision}=row
  return {times,total,reactions,...motionSnapshot(row),...(techniqueRevision&&{techniqueRevision}),
    ...(Array.isArray(efforts)&&efforts.length===1&&efforts[0]&&{efforts:[{plan:efforts[0].plan,load:efforts[0].load}]})}
}

// The list only offers totals. Fetch the selected clock again at race entry,
// even for a rematch. Membership, eligibility and consent can all change.
export async function duelOpponents(player,trainingGroup,invited,body,social){
  const group=trainingGroupId(trainingGroup)
  const {pool,distance,stroke,opponentId}=body
  const event=trialEvents(pool).find(e=>e.distance===distance&&e.stroke===stroke)
  const starting=body.action==='trial-start'
  const unavailable='Utmaningen är inte längre tillgänglig. Hämta gruppen igen.'
  check(event&&!body.relay&&body.meetId===undefined,'Välj en individuell gren och bassäng.')
  if(starting)check(typeof opponentId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(opponentId)
    &&opponentId!==player.club_key,'Välj en simmarkompis.')
  if(!group||player.club_group!==group){
    check(!starting,unavailable,409)
    return {joined:false,people:[]}
  }
  const key=trialKey(pool,event)
  const path='->'+encodeURIComponent(JSON.stringify(key))+'->best'
  const fields='test:trial_state->tests'+path+',tour:trial_state->tourBook'+path+','
  const filter='&club_key='+(starting?'eq.'+opponentId:'neq.'+player.club_key)
  const peers=(await memberRows(group,invited,'club_duels,club_group,'+fields,'&club_duels=eq.true'+filter)).filter(p=>
    p.club_duels===true&&p.club_group===group&&p.club_key!==player.club_key&&(!starting||p.club_key===opponentId))
  if(player.club_friends===true){
    const others=await friendRows(group,invited,social,fields,'&club_friend_duels=eq.true'+filter)
    peers.push(...others.filter(p=>p.club_friend_duels===true&&p.club_key!==player.club_key&&(!starting||p.club_key===opponentId)))
  }
  const team=await social?.team?.(player.club_key)
  if(team){
    const teammates=await teamRows(team,group,invited,fields,p=>p.club_key!==player.club_key&&(!starting||p.club_key===opponentId))
    for(const teammate of teammates){
      const index=peers.findIndex(p=>p.club_key===teammate.club_key)
      if(index===-1)peers.push(teammate)
      else peers[index]=teammate
    }
  }
  const people=[]
  if(peers.length){
    const groups=[...new Set(peers.map(p=>p.club_group))].join(',')
    const select=encodeURIComponent(JSON.stringify([{distance,stroke}]))
    const response=await analyticsRows('swim_legends_championships?status=in.(racing,finished)&pool=eq.'+pool+
      '&group_ids=ov.{'+groups+'}&events=cs.'+select+'&select=meet_date,status,events,heats,pool&order=meet_date.desc,id')
    check(response.ok&&!response.truncated,'Kunde inte hämta gruppens speltider. Försök igen.',503)
    const meets=await response.json()
    for(const peer of peers){
      const km=competitionBook(meets,peer.club_key)[key]?.best
      const score=[km,peer.tour,peer.test].map(r=>clock(r,distance/pool)).filter(Boolean).sort((a,b)=>a.total-b.total)[0]
      if(!score&&(starting||!body.includeInvites||!peer.together&&(peer.otherGroup||!player.club_duels)))continue
      const {level=1,build,growth}=peer.club_stats||{}
      const {outfits,...model}=wearOutfit(peer.model,1)
      const person={id:peer.club_key,nickname:peer.nickname,level,model,total:score?.total??null,...(peer.together&&{together:true}),...(peer.otherGroup&&{otherGroup:peer.otherGroup})}
      if(starting){
        check(body.opponentTotal===score.total,'Kompisens PB har ändrats. Välj tid igen.',409)
        return {...person,build,growth,score}
      }
      people.push(person)
    }
  }
  check(!starting,unavailable,409)
  return {joined:true,people,...(body.includeInvites&&{sharing:!!player.club_duels||!!team})}
}
