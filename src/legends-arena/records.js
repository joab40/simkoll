import snapshot from './record-snapshot.json' with {type:'json'}
import { laneTrack } from './telemetry.js'
import { chaseLine } from './chase.js'
import { levels,recordId,recordLevels,recordSlot,parseRecordTime,recordSplits,rowError } from '../../shared/legends-record-book.js'

// The bundled snapshot is immutable. A revision only contains the club's edits.
// Values are [hundredths, holder, date, meet/place, source name or Tempus ID].
export const snapshotDate='2026-12-25'
export const sources={
  SR:'https://www.tempusopen.se/records/swimming',
  VR:'https://www.worldaquatics.com/swimming/records',
  ER:'https://europeanaquatics.org/sports/swimming/swimming-records/',
}
function origin(source){
  if(typeof source==='number')return {source:'Tempus Open',url:'https://www.tempusopen.se/records/'+source}
  const name={World:'world',Europe:'European',Nordic:'Nordic',Sweden:'Swedish'}[source]
  return {source:'Wikipedia',url:'https://en.wikipedia.org/wiki/List_of_'+name+'_records_in_swimming'}
}
export function lookupRecord(code,category,level,changes={}){
  const key=recordId(code,category,level)
  const slot=recordSlot(key)
  if(!slot)return null
  const base={code,category,id:level,...recordLevels[level]}
  if(Object.hasOwn(changes,key)){
    const row=changes[key]
    if(!row||rowError(slot.event,row))return null
    return {...base,holder:row.holder,meet:row.meet,date:row.date,total:parseRecordTime(row.time),
      splits:recordSplits(row.splits),source:'Rekordcentralen'}
  }
  if(!snapshot[key])return null
  const [total,holder,date,meet,source]=snapshot[key]
  return {...base,total,holder,date,meet,splits:[],...origin(source)}
}

export function recordsFor(code,category,changes){
  const entries=levels.map(level=>[level,lookupRecord(code,category,level,changes)?.total??null])
  return entries.some(([,t])=>t)?Object.fromEntries(entries):{}
}

// Interpolate only between known wall touches. Never manufacture a start,
// a reaction time or a detailed pace profile from the finishing time.
export function recordLine(row,distance){
  if(!row?.splits?.length)return row
  const times=[0,...row.splits,row.total]
  return {...row,track:{points:times.map((t,i)=>({t:t/100,d:i*distance/(times.length-1)}))}}
}

export function relayBests(results,heat){
  const {event,pool,meetId,heatIndex,lanes}=heat
  const bests={}
  let club
  const found=results.some(r=>r.meetId===meetId&&r.heat===heatIndex)
  for(const row of results){
    if(!found&&(!heat.meetDate||row.date>=heat.meetDate))continue
    if(row.meetId===meetId&&row.heat===heatIndex)break
    if(row.kind!=='km'||row.pool!==pool||row.distance!==event.distance||row.stroke!==event.stroke)continue
    if(!club||row.total<club)club=row.total
    for(const lane of lanes){
      const team=event.teams[lane.id]
      if(team.ids.every((id,i)=>row.team.ids[i]===id)){
        bests[lane.lane]=Math.min(bests[lane.lane]??Infinity,row.total)
      }
    }
  }
  return {bests,club}
}

export function duelLine(track){
  return {id:'PB 5',label:'Kompisens PB',color:'#ff9b43',total:track.p.total,track}
}

export function referenceLines(race,tracks,focus,refs,category,changes){
  const ghost=race.personal?laneTrack(race.personal):tracks.find(t=>t.p.ghost&&!t.p.chase)
  const chase=tracks.find(t=>t.p.chase)
  const total=ghost?.p.total??refs?.bests?.[focus.lane]??focus.best
  const local=race.relay?'Lagbästa':'Personbästa'
  return [
    {id:'PB',label:local,color:'#4dffa1',total,track:ghost,offset:chase?0:race.clip?.offset},
    ...(race.duel?[duelLine(tracks.find(t=>t.p.lane===5))]:[]),
    {id:'SPEL',label:race.relay?'Bästa synliga lagtid':'Spelrekord',color:'#67b4ff',total:refs?.club},
    ...levels.map(id=>chase&&id===race.chase.id&&category===race.chase.category?chaseLine(chase,race.clip?.offset):
      recordLine(lookupRecord(race.code,category,id,changes),race.distance)??{id,...recordLevels[id]}),
  ]
}
