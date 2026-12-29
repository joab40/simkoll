import { checkKm,roundNames } from './legends-km.js'
import { eventLabel,kmTime } from './legends-km-engine.js'

// A lane number, team index or display name is only meaningful in its
// own heat. Goals and comparisons follow the four club keys in race order.
export const discipline=r=>[r.kind,r.pool,r.distance,r.stroke].join('-')
export const seriesKey=r=>[discipline(r),...r.team.ids].join(':')
export const resultKey=(id,heat,lane)=>id+':'+heat+':'+lane
export const formatLabel=r=>eventLabel({...r,relay:true})+' · '+(r.kind==='km'?
  r.pool+' m bassäng':r.kind==='week'?'Veckans lagkapp':'Veckans lagkapp · simulerad')

const sum=a=>a.reduce((s,n)=>s+n,0)
const positive=n=>Number.isSafeInteger(n)&&n>0
const validTeam=(team,members)=>team?.ids?.length===4&&new Set(team.ids).size===4&&team.ids.every(id=>members.has(id))

// Return compact results only. Fetch the authorized race snapshot on demand
// through the same endpoint used by the normal KM replay.
export function relayResults(meets,boards,people){
  const results=[]
  const completed=new Map(meets.map(m=>[m.id,m.updated_at||'']))
  for(const meet of meets){
    if(!['finished','racing'].includes(meet.status))continue
    const members=new Set(people.filter(p=>meet.club_wide?p.friends:meet.group_ids.includes(p.group)).map(p=>p.id))
    meet.heats.forEach((heat,index)=>{
      const event=meet.events[heat.event]
      if(!heat.done||!event?.relay)return
      const {distance,stroke}=event
      for(const row of heat.entries){
        const team=event.teams[row.id]
        if(row.dns||!positive(row.total)||!validTeam(team,members))continue
        const n=distance/meet.pool
        if(row.times?.length!==4*n||!row.times.every(positive)||sum(row.times)!==row.total)continue
        const splits=team.ids.map((_,i)=>sum(row.times.slice(i*n,(i+1)*n)))
        const changes=row.reactions?.length===4&&row.reactions.every(positive)?row.reactions.slice(1):null
        if(!changes)continue
        const round=roundNames[heat.round]+(heat.round==='final'?'':' '+heat.number)
        results.push({key:resultKey(meet.id,index,row.lane),kind:'km',meetId:meet.id,heat:index,lane:row.lane,
          team,date:meet.meet_date,title:meet.title,round,pool:meet.pool,distance,stroke,splits,changes,total:row.total})
      }
    })
  }
  for(const board of boards){
    if(!board.published)continue
    const members=new Set(people.filter(p=>board.club_wide?p.friends:p.group===board.group_id).map(p=>p.id))
    board.teams.forEach((team,i)=>{
      if(!validTeam(team,members))return
      // Weekly races use each swimmer's best completed attempt. No wall
      // reaction is recorded in this game, so never synthesize one.
      const splits=team.ids.map(id=>Math.min(...(board.swims[id]||[]).map(a=>a.time).filter(positive)))
      if(!splits.every(positive))return
      results.push({key:['week',board.group_id,board.week_start,i].join(':'),kind:board.simulated?'sim':'week',
        team,date:board.week_start,title:'Veckans lagkapp',round:board.simulated?'Simulerad':'Spelad',
        pool:25,distance:25,stroke:board.event,splits,total:sum(splits),changes:null})
    })
  }
  return results.sort((a,b)=>a.date.localeCompare(b.date)||
    (completed.get(a.meetId)||'').localeCompare(completed.get(b.meetId)||'')||
    String(a.meetId).localeCompare(String(b.meetId))||
    (a.heat??0)-(b.heat??0)||a.key.localeCompare(b.key))
}

export const goalLabels={exchange:'Samlad växlingstid',spread:'Skillnad mellan växlingarna',total:'Sluttid'}
export const goalMetrics=r=>r.changes?['exchange','spread','total']:['total']
export function relayValue(r,metric){
  if(metric==='total')return r.total
  if(typeof metric==='number')return (r.changes||r.splits)[metric]
  if(!r.changes)return null
  return metric==='spread'?Math.max(...r.changes)-Math.min(...r.changes):sum(r.changes)
}
export const goalTime=(n,metric)=>metric==='total'?kmTime(n):(n/100).toFixed(2).replace('.',',')
export function parseGoal(text){
  const hit=/^(?:(\d{1,2}):)?(\d{1,4})(?:[,.](\d{1,2}))?$/.exec(text.trim())
  if(!hit||hit[1]&&Number(hit[2])>=60)return null
  return Number(hit[1]||0)*6000+Number(hit[2])*100+Number((hit[3]||'').padEnd(2,'0'))
}

export function checkedGoals(result,input){
  checkKm(input&&typeof input==='object'&&!Array.isArray(input),'Kontrollera lagmålen.',400)
  const metrics=goalMetrics(result)
  for(const [metric,n] of Object.entries(input)){
    const max=metric==='total'?599999:metric==='exchange'?300:100
    checkKm(metrics.includes(metric)&&Number.isSafeInteger(n)&&n>=(metric==='spread'?0:1)&&n<=max,
      'Kontrollera tiden för lagmålet. Ange sekunder med högst två decimaler.',400)
  }
  return {...input}
}

export function groupResults(results){
  const map=new Map()
  for(const row of results){
    const key=seriesKey(row)
    if(!map.has(key))map.set(key,[])
    map.get(key).push(row)
  }
  return [...map.values()].sort((a,b)=>b.at(-1).date.localeCompare(a.at(-1).date))
}
export function lineupNote(current,other){
  if(discipline(current)!==discipline(other)||seriesKey(current)===seriesKey(other))return ''
  const shared=current.team.ids.filter(id=>other.team.ids.includes(id)).length
  if(shared===4)return 'Annan sträckordning'
  if(current.team.name.toLowerCase()===other.team.name.toLowerCase())return 'Ändrad laguppställning'
  return ''
}
