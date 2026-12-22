import { dressedForMeet,runMeet,seedMeet,checkKm } from '../shared/legends-km.js'
import { checkedGoals,relayResults,seriesKey } from '../shared/legends-relay-history.js'
import { planningAddDays } from '../shared/weekly-planning.js'

// In-memory history for the two practice surfaces. Stored heat results,
// including the original arena example, are reused on every comparison.
export function historyExample(people,me,example,meets=new Map(),race){
  const archive=new Map()
  const goals={}
  const relay=example?.events.find(e=>e.relay)
  const titles=['Vintercupen','Klubbkampen','Sprintcupen','KM • omgång 1','KM • omgång 2','Simkoll Open']
  for(let i=0;example&&i<6;i++){
    const fixture={...example,id:'history-'+i,title:titles[i],format:'direct',events:[relay],
      meet_date:planningAddDays(example.meet_date,(i-(race?5:6))*28)}
    const roster=people.map((p,j)=>({...p,skills:{...p.skills,start:30+8*i+j%4*3}}))
    let state=72+i
    const random=()=>((state=(state*16807)%2147483647)/2147483647)
    const meet=runMeet(seedMeet(fixture,roster),roster,0,true,random)
    if(race&&i===5){
      meet.title='Arenastudion'
      meet.heats[0].entries=race.swimmers.map(({total,times,lane,reactions},id)=>({id,total,times,lane,reactions}))
    }
    archive.set(meet.id,meet)
  }
  return body=>{
    if(body.action==='km-get'){
      const meet=archive.get(body.id)||meets.get(body.id)
      return {people:dressedForMeet(people,meet),meet}
    }
    const results=relayResults([...archive.values(),...meets.values()],[],people)
    if(body.action==='km-history')return {results,me,people,goals:{...goals}}
    checkKm(!me&&body.action==='km-goal','Bara tränaren kan sätta mål.',403)
    const result=results.find(r=>r.key===body.resultKey)
    checkKm(result)
    const key=seriesKey(result)
    checkKm(body.revision===(goals[key]?.revision??0))
    return goals[key]={targets:checkedGoals(result,body.targets),revision:body.revision+1}
  }
}

export function studioHistory(race){
  const people=[]
  const teams=race.swimmers.map(({name,color,crest,legs})=>{
    const ids=legs.map(leg=>{
      const id='demo-'+people.length
      people.push({id,nickname:leg.name,model:leg.model,group:'arena',level:76})
      return id
    })
    return {name,color,crest,ids}
  })
  const stroke=race.back?'medley':'freestyle'
  const fixture={status:'open',pool:race.pool,lanes:race.lanes,group_ids:['arena'],
    meet_date:new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'}),
    events:[{relay:true,stroke,distance:race.distance/4,teams}]}
  return {request:historyExample(people,null,fixture,new Map(),race),coach:true,demo:true}
}
