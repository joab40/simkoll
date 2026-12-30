import { supabaseRequest } from './supabase.js'
import { stockholmDate } from './profile-auth.js'
import { checkKm } from '../shared/legends-km.js'
import { levelRules,careerRules } from '../shared/legends-levels.js'
import { playerCategory } from '../shared/legends-player.js'
import { cupSquad,cupRace,cupReplay,conflict,rosterProblem,trainExchanges } from '../shared/legends-cup.js'
import { cupEvents } from '../shared/legends-norrland.js'
import { roomMember,mutual } from './legends-room-policy.js'
import { friendship } from './legends-favorites.js'

const table='swim_legends_cup_teams?'
async function rows(path,method='GET',values){
  const res=await supabaseRequest(path,{method,...(method!=='GET'&&{
    headers:{Prefer:'return=representation'},body:JSON.stringify(values)})})
  if(!res.ok){
    const error=await res.json().catch(()=>({}))
    checkKm(!['42P01','PGRST205'].includes(error?.code),'Norrlandscupen behöver SQL 218.',503)
    checkKm(error?.code!=='23505','En simmare har redan ett lag i den klassen. Hämta på nytt.')
    checkKm(error?.code!=='23514',conflict)
    checkKm(false,'Kunde inte nå Norrlandscupen. Försök igen.',503)
  }
  return res.json()
}

// Only publish team records, never other teams' swimmers or race logs.
async function opponents(ids,people,teams){
  const rivals=[]
  const keys=[...ids].filter(key=>key&&!teams.some(t=>t.id===key))
  for(let i=0;i<keys.length;i+=75){
    const batch=await rows(table+'select=id,name,category,members,stats,color,crest&id=in.('+keys.slice(i,i+75).join(',')+')')
    for(const {id,name,color,crest,category,members,stats} of batch){
      if(!teams.some(t=>t.category===category)||rosterProblem(category,members,people))continue
      const records=Object.fromEntries(Object.keys(cupEvents).filter(k=>stats[k]?.best).map(k=>[k,{best:stats[k].best}]))
      if(Object.keys(records).length)rivals.push({id,name,color,crest,category,stats:records})
    }
  }
  return rivals
}

function visibleGhost(ghost,rivals){
  if(!ghost.avatar||rivals.some(t=>'team-'+t.id===ghost.id))return ghost
  return {avatar:true,name:'Avatarlag',index:0,crest:0,color:0,total:ghost.total,source:'PB'}
}

// Team starters can remember a race even when a teammate launched it.
// The home card only needs the swimmer's own leg and anonymous team times.
export async function cupDay(me,date){
  const filter=encodeURIComponent(JSON.stringify([{date,ids:[me]}]))
  const teams=await rows(table+'members=cs.{'+me+'}&results=cs.'+filter+'&select=results')
  const races=teams.flatMap(t=>t.results).filter(r=>r.date===date&&r.ids.includes(me))
  const race=races.find(r=>r.spirit?.gain)||races.find(r=>r.best)||races[0]
  if(!race)return
  const leg=race.ids.indexOf(me)
  return {stroke:race.stroke,leg:leg+1,total:race.entries[0].total,best:race.best,
    ...(race.spirit?.gain&&{gain:race.spirit.gain,mine:race.spirit.leg===leg})}
}

// No captain can retrieve another team's roster by guessing its ID. Recheck
// room access for every request, including requests for historical races.
export async function norrlandCup({body,people,me,studio,social}){
  const {action,id}=body
  checkKm(me&&people.some(p=>p.id===me),'Gå med i Klubbrummet först.',403)
  const mine='members=cs.{'+me+'}'
  const teams=await rows(table+mine+'&order=id')
  const date=stockholmDate()
  const current=teams.find(t=>t.id===id)
  const visible=new Set(people.map(p=>p.id))
  const allowed=r=>r.ids.every(key=>visible.has(key)&&current.members.includes(key))
  if(action==='km-cup-list'){
    const occupied=new Map(),keys=new Set()
    const leaderboard=body.standings===true||teams.some(t=>t.results.some(r=>r.ghost.avatar))
    for(let i=0;i<people.length;i+=75){
      const ids=people.slice(i,i+75).map(p=>p.id)
      for(const row of await rows('swim_legends_cup_slots?select=player,mixed,team&player=in.('+ids.join(',')+')')){
        if(leaderboard)keys.add(row.team)
        const flags=occupied.get(row.player)||{}
        flags[row.mixed?'mixed':'single']=true
        occupied.set(row.player,flags)
      }
    }
    const rivals=await opponents(keys,people,teams)
    const state=people.find(p=>p.id===me).noChat?null:await social?.room?.()
    const member=p=>({club_key:p.id,club_group:p.group,club_friends:p.shared})
    const self=member(people.find(p=>p.id===me))
    return {me,today:date,...(body.standings===true&&{rivals}),people:people.map(p=>{
      const talks=!p.noChat&&roomMember(state,me)&&roomMember(state,p.id)&&mutual(state,self,member(p))&&friendship(state,me,p.id)?.visits
      return {id:p.id,nickname:p.nickname,model:{raceClass:playerCategory(p.model)},group:p.group,
        beta:p.beta,shared:p.shared,...occupied.get(p.id),...(talks&&{talks})}
    }),teams:teams.map(team=>{
      const members=team.members.map(key=>visible.has(key)?key:null)
      const memberKey=key=>key&&members.includes(key)?key:undefined
      const {exchanges,...stats}=team.stats||{}
      if(exchanges)stats.exchanges={...exchanges,by:memberKey(exchanges.by)}
      const results=team.results.filter(r=>r.ids.every(key=>key&&members.includes(key)))
        .map(({stroke,mode,ghost,ids,date,medal,best,number,entries,spirit,startedBy})=>({
          stroke,mode,ghost:visibleGhost(ghost,rivals),ids,date,medal,best,number,spirit,
          startedBy:memberKey(startedBy),total:entries[0].total,
        }))
      return {...team,members,stats,results}
    })}
  }
  const creating=action==='km-cup-create'
  if(!creating){
    checkKm(current&&current.members.includes(me),'Du tillhör inte det laget längre.',403)
    checkKm(current.revision===body.revision,conflict)
  }
  const path=creating?table:table+mine+'&id=eq.'+current.id+'&revision=eq.'+current.revision
  const keep=members=>current.results.filter(r=>r.ids.every(key=>members.includes(key)))
  let values,method=creating?'POST':'PATCH'
  switch(action){
    case 'km-cup-create':
    case 'km-cup-edit':
      values=cupSquad(creating?null:current,body,{me,people})
      if(!creating)values.results=keep(values.members)
      break
    case 'km-cup-leave':{
      const members=current.members.filter(key=>key!==me)
      if(!members.length)method='DELETE'
      else values={members,results:keep(members)}
      break
    }
    case 'km-cup-replay':{
      const race=current.results.find(r=>r.number===body.number)
      checkKm(race&&allowed(race),'Reprisen är inte tillgänglig längre.')
      const rivals=race.ghost.avatar?await opponents([race.ghost.id.slice(5)],people,[current]):[]
      return cupReplay(current,{...race,ghost:visibleGhost(race.ghost,rivals)},people)
    }
    case 'km-cup-train':
      values=trainExchanges(current,{me,people,date})
      break
    case 'km-cup-race':{
      let rival
      if(typeof body.opponent==='string'&&body.opponent.startsWith('team-')){
        const key=body.opponent.slice(5)
        checkKm(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(key),conflict)
        rival=(await opponents([key],people,[current]))[0]
        checkKm(rival,conflict)
      }
      const state=await social?.room?.()
      const participants=new Set(people.filter(p=>!p.noChat&&roomMember(state,p.id)).map(p=>p.id))
      const visits=(a,b)=>participants.has(a)&&participants.has(b)?friendship(state,a,b)?.visits||0:0
      const gap=careerRules(levelRules(studio?.levels?.value)).gap
      const athletes=people.map(p=>({...p,skills:{...p.skills,gap}}))
      values=cupRace(current,body,{me,people:athletes,date,rival,visits,techniqueRevision:studio?.technique?.revision})
      break
    }
    default:checkKm(false,'Okänd cupåtgärd.',400)
  }
  if(method==='PATCH')values.revision=current.revision+1
  const [saved]=await rows(path,method,values)
  checkKm(saved,conflict)
  if(action!=='km-cup-race')return {id:saved.id}
  // Reuse the validated starters and opponent, only after the race was saved.
  const replay=body.withReplay===true?cupReplay(current,values.results[0],people):null
  return {id:saved.id,number:saved.revision,...replay}
}
