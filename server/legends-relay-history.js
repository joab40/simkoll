import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { checkKm } from '../shared/legends-km.js'
import { publishedRounds } from './legends-season.js'
import { checkedGoals,discipline,relayResults,seriesKey } from '../shared/legends-relay-history.js'

const table='swim_legends_relay_goals?'
const conflict='Lagmålen har ändrats. Hämta historiken igen.'
const unavailable='Lagmålen kunde inte hämtas. Försök igen.'
async function goalRows(response){
  if(!response.ok){
    if(response.status===409)checkKm(false,conflict)
    const error=await response.json().catch(()=>({}))
    if(['42P01','PGRST205'].includes(error?.code))return null
    checkKm(false,unavailable,503)
  }
  checkKm(!response.truncated,unavailable,503)
  return response.json()
}
const pgArray=values=>'{'+values.join(',')+'}'

export async function relayHistory({scope,people,me,coach,body,read,allowed,social,visibility=''}){
  const [meets,boards,series]=await Promise.all([
    read('swim_legends_championships?'+allowed+'&status=in.(finished,racing)'+
      '&select=id,group_ids,title,meet_date,updated_at,status,pool,events,heats&order=meet_date,id'),
    read('swim_legends_relays?group_id=in.('+scope.join(',')+')&published=eq.true'+visibility+
      '&select=group_id,week_start,teams,event,simulated,published,swims'+(social?',club_wide':'')+'&order=week_start,group_id'),
    publishedRounds(scope,social,visibility)
  ])
  const results=relayResults([...meets,...series],boards,people)
  const groups=new Map(people.map(p=>[p.id,p.group]))
  const teamGroups=r=>[...new Set(r.team.ids.map(id=>groups.get(id)))].sort()
  if(body.action==='km-goal'){
    checkKm(coach,'Endast tränare kan ändra lagmålen.',403)
    // Derive the target group, ordered roster and discipline from an
    // accessible, completed result. Never accept these from the caller.
    const result=results.find(r=>r.key===body.resultKey)
    checkKm(result,'Laguppställningen är inte längre tillgänglig.',404)
    const targets=checkedGoals(result,body.targets)
    const version=body.revision
    checkKm(Number.isSafeInteger(version)&&version>=0,conflict)
    const group_ids=teamGroups(result),members=result.team.ids,code=discipline(result)
    const identity={group_ids,members,discipline:code}
    const path=version?'group_ids=eq.'+pgArray(group_ids)+'&members=eq.'+pgArray(members)+
      '&discipline=eq.'+code+'&revision=eq.'+version+'&':''
    const rows=await goalRows(await supabaseRequest(table+path+'select=targets,revision',{
      method:version?'PATCH':'POST',headers:{Prefer:'return=representation'},
      body:JSON.stringify({...(version?{}:identity),targets,revision:version+1,updated_at:new Date().toISOString()})
    }))
    checkKm(rows,'Lagmålen behöver SQL 190.',503)
    checkKm(rows.length===1,conflict)
    return {targets:rows[0].targets,revision:rows[0].revision}
  }
  const eligible=new Map(results.filter(r=>coach||r.team.ids.includes(me)).map(r=>[seriesKey(r),r]))
  const goals={}
  let goalError=''
  if(eligible.size){
    try{
      const saved=await goalRows(await analyticsRows(table+'group_ids=cd.'+pgArray(scope)+
        '&select=group_ids,members,discipline,targets,revision&order=group_ids,members,discipline'))
      if(!saved)goalError=coach?'För att spara gemensamma lagmål behövs SQL 190.':'Lagmålen är inte tillgängliga ännu.'
      for(const row of saved||[]){
        const key=[row.discipline,...row.members].join(':')
        const result=eligible.get(key)
        if(result&&teamGroups(result).join()===row.group_ids.join()){
          goals[key]={targets:row.targets,revision:row.revision}
        }
      }
    }catch{goalError=unavailable}
  }
  const used=new Set(results.flatMap(r=>r.team.ids))
  return {results,me,goals,goalError,people:people.filter(p=>used.has(p.id)).map(({id,nickname,model})=>({id,nickname,model}))}
}
