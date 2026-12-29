import { trainingGroupId } from '../shared/club-modules.js'
import { readPilot,roomKey } from './legends-pilots.js'
import { betaHangouts,betaHangoutMove,canHangout,hangoutMove,hangoutView } from './legends-hangout.js'
import { betaScope,betaVisitors,clubAvatar,friendRows,memberRows } from './legends-club.js'
import { supabaseRequest } from './supabase.js'

function check(ok,message='Kompisen är inte kvar i gruppen.',status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}
async function request(path,method,body){
  const res=await supabaseRequest(path,method?{method,headers:{Prefer:'return=representation'},body:JSON.stringify(body)}:{})
  if(res.status===429)check(false,'Du kan vinka en gång per halvminut.',429)
  if(res.status===409)check(false)
  check(res.ok,'Kunde inte hämta kompisarna. Kontrollera SQL 206.',503)
  return res.json()
}

export async function legendsWorld(profileId,trainingGroup,body,filter,invited,hangout,social){
  const group=trainingGroupId(trainingGroup)
  const {action,recipient}=body
  const path='swim_legends_players?profile_id=eq.'+encodeURIComponent(profileId)+filter
  const [mine]=await request(path+'&select=club_key,club_group'+(social?',club_friends':''))
  check(mine,'Öppna spelet igen med rätt simmare.')
  if(!group||mine.club_group!==group){
    check(action==='world-open','Gå med i Klubbrummet först.')
    return {joined:false,people:[]}
  }
  const me=mine.club_key
  const now=Date.now()
  if(action==='world-presence'){
    check(typeof body.visible==='boolean','Välj synlighet.',400)
    const saved=await request(path+'&club_key=eq.'+me+'&club_group=eq.'+group+'&select=club_key',
      'PATCH',{map_until:body.visible?new Date(now+45000).toISOString():null})
    check(saved.length===1,'Uppdatera kartan och försök igen.')
    return {visible:body.visible}
  }
  const team=await social?.team?.(me)
  async function participants(fields){
    const [local,others,room]=await Promise.all([memberRows(group,invited,fields),
      mine.club_friends===true?friendRows(group,invited,social):[],
      social&&invited?.length?(social.room?.()??readPilot(roomKey,true)):null])
    const members=[...local,...others]
    if(team){
      const ids=new Set(members.map(p=>p.club_key))
      for(const [id,p] of team)if(p.club_group!==group&&!ids.has(id))members.push({...p,otherGroup:p.groupName})
      return members
    }
    return members.concat(await betaVisitors(room,me,group,invited,social,members))
  }
  if(action==='world-hangout'){
    if(team){
      const room=await social.room()
      if(body.config===room.config){
        const rows=await participants()
        check(!canHangout(hangout,group,me,rows)||!hangout.pair.includes(body.recipient))
        return betaHangoutMove(room,team,group,me,rows,body)
      }
    }
    check(hangout?.enabled===true,'Simhäng är avstängt.',403)
    return hangoutMove(hangout,group,me,await participants(),body)
  }
  if(action==='world-wave'){
    check(typeof recipient==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(recipient)&&recipient!==me,
      'Välj en simmarkompis.',400)
    const across=team?.has(recipient)&&team.get(recipient).club_group!==group
    if(!across){
      const peers=await memberRows(group,invited,'','&club_key=eq.'+recipient)
      check(peers.some(p=>p.club_key===recipient))
    }
    const [wave]=await request('swim_legends_waves?select=id','POST',{sender:me,recipient,club_group:across?betaScope:group})
    check(wave?.id)
    return {sent:true}
  }
  const [rows,waves]=await Promise.all([
    participants('club_duels,map_until,'),
    request('swim_legends_waves?recipient=eq.'+me+'&club_group='+(team?'in.('+group+','+betaScope+')':'eq.'+group)+
      '&expires_at=gt.'+encodeURIComponent(new Date(now).toISOString())+'&select=sender,id'),
  ])
  check(rows.some(p=>p.club_key===me),'Uppdatera kartan och försök igen.')
  const greetings=new Map(waves.map(w=>[w.sender,w.id]))
  const people=rows.filter(p=>p.club_key!==me).map(p=>{
    const teammate=team?.get(p.club_key)
    if(teammate)return {...clubAvatar(p),together:true,duels:true,here:Date.parse(teammate.map_until)>now,wave:greetings.get(p.club_key)}
    return {...clubAvatar(p),...(p.otherGroup?
      {duels:p.club_friend_duels===true}:
      {duels:!!p.club_duels,here:Date.parse(p.map_until)>now,wave:greetings.get(p.club_key)})}
  })
  const room=await hangoutView(hangout,group,me,rows)
  if(team){
    const games=await betaHangouts(await social.room(),team,group,me,rows,room)
    if(room)games.push(room)
    if(games.length)return {joined:true,people,hangouts:games}
  }
  return {joined:true,people,...(room&&{hangout:room})}
}
