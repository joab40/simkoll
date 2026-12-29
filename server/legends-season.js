import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { stockholmDate } from './profile-auth.js'
import { checkKm } from '../shared/legends-km.js'
import { seasonChange,seasonConflict,seasonMeet,seasonReplay,seasonView } from '../shared/legends-season.js'

const table='swim_legends_relay_seasons?'
const fields='id,group_id,title,first_date,interval_weeks,status,revision'
const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const scopeFor=scope=>'group_id=in.('+scope.join(',')+')'
const missing='Lagkappsserien behöver SQL 191.'
async function rows(response,optional=false){
  if(response.status===409)checkKm(false,seasonConflict)
  if(!response.ok){
    const error=await response.json().catch(()=>({}))
    if(['42P01','PGRST205'].includes(error?.code)){
      if(optional)return []
      checkKm(false,missing,503)
    }
  }
  checkKm(response.ok&&!response.truncated,'Kunde inte hämta lagkappsserien. Försök igen.',503)
  return response.json()
}

// Use the same disciplines and ordered club keys as KM. Load the frozen
// outfits only when someone actually opens a replay.
export async function publishedRounds(scope,social,visibility=''){
  const list=await rows(await analyticsRows(table+scopeFor(scope)+visibility+
    '&status=neq.draft&select=id,title,group_id,rounds'+(social?',club_wide':'')+'&order=first_date,id'),true)
  return list.flatMap(s=>s.rounds.flatMap((r,i)=>r.published?[seasonMeet(s,i)]:[]))
}

export async function seasons({studio,body,groups,people,me,coach,read,latestTeams,social,visibility=''}){
  const {action}=body
  const replay=action==='km-get'
  const [,id,index]=replay?body.id.match(/^season-([a-f0-9-]+)-(\d{1,2})$/)||[]:[null,body.id]
  const scope=groups.map(g=>g.id)
  const allowed=scopeFor(scope)+visibility+(coach?'':'&status=neq.draft')
  const columns=fields+(social?',club_wide':'')
  checkKm(social||body.settings?.club_wide!==true,'Kör SQL 215 för blandade lag.',503)
  const today=stockholmDate()
  const data={today,groups,me,people:people.map(({skills,friends,...person})=>coach&&social?{...person,friends}:person),...(coach&&social&&{canMix:true})}
  const preview=action==='km-season-list'
  const creating=id==null&&['km-season-save','km-season-open'].includes(action)
  if(!coach)checkKm(replay||preview||['km-season-get','km-season-challenge','km-season-accept'].includes(action),'Endast tränaren kan arrangera serien.',403)
  async function breaks(){
    const dates=await read('planning_week_types?'+scopeFor(coach?scope:[current.group_id])+
      '&week_type=eq.rest&select=group_id,week_start&order=group_id,week_start')
    return Object.fromEntries(scope.map(id=>[id,dates.filter(d=>d.group_id===id).map(d=>d.week_start)]))
  }
  if(preview){
    const [seasons,off,weekly]=await Promise.all([
      analyticsRows(table+allowed+'&select='+columns+'&order=first_date.desc,id').then(result=>rows(result)),
      coach?breaks():null,coach?latestTeams():undefined
    ])
    return {...data,seasons,breaks:off,weekly}
  }
  let current
  if(!creating){
    checkKm(typeof id==='string'&&idPattern.test(id),'Välj en serie.',400)
    const snapshots=replay||action==='km-season-run'
    const [saved]=await rows(await supabaseRequest(table+allowed+'&id=eq.'+id+'&select='+columns+',teams,rounds'+(snapshots?',looks':'')))
    checkKm(saved&&scope.includes(saved.group_id)&&(coach||saved.status!=='draft'),'Serien är inte tillgänglig.',404)
    current=saved
  }
  if(replay){
    const r=current.rounds[Number(index)]
    checkKm(r?.result&&(coach||r.published),'Reprisen är inte tillgänglig.',404)
    return seasonReplay(current,Number(index),people)
  }
  const filter=current?'id=eq.'+id+'&revision=eq.'+current.revision:''
  const headers={Prefer:'return=representation'}
  if(action==='km-season-delete'){
    checkKm(current.status==='draft'&&body.revision===current.revision,seasonConflict)
    const result=await rows(await supabaseRequest(table+filter+'&status=eq.draft&select=id',{method:'DELETE',headers}))
    checkKm(result.length===1,seasonConflict)
    return {deleted:true}
  }
  const group=['km-season-save','km-season-open'].includes(action)?body.settings?.group_id:current.group_id
  checkKm(scope.includes(group),'Välj en aktiv grupp.',403)
  const [dates,weekly]=await Promise.all([breaks(),coach&&(current?.status==='draft'||action==='km-season-save')?
    latestTeams():undefined])
  const off=dates[group]
  const present=s=>({...data,off,weekly,breaks:s.status==='draft'?dates:undefined,season:seasonView(s,people,coach)})
  if(action==='km-season-get')return present(current)
  const changes=seasonChange(current,body,{coach,groups,me,people,off,today})
  if(social&&['km-season-save','km-season-open'].includes(action))changes.club_wide=body.settings.club_wide===true
  if(action==='km-season-run'&&studio?.technique)changes.rounds.forEach((round,i)=>{
    if(!current.rounds[i]?.result&&round.result)for(const heat of round.result.heats)heat.techniqueRevision=studio.technique.revision
  })
  const [next]=await rows(await supabaseRequest(table+filter,{
    method:current?'PATCH':'POST',headers,body:JSON.stringify({...changes,revision:(current?.revision||0)+1,updated_at:new Date().toISOString()})
  }))
  checkKm(next,seasonConflict)
  return present(next)
}
