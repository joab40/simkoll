import { raceFromHeat } from './race.js'
import { seriesKey } from '../../shared/legends-relay-history.js'

// Use the existing authorized KM read for both sides. A withdrawal between
// opening history and requesting a replay makes that lane unavailable.
function historicalLane(result,{meet,people}){
  const heat=meet.heats[result.heat]
  const event=meet.events[heat?.event]
  const row=heat?.entries.find(entry=>entry.lane===result.lane)
  const team=event?.teams?.[row?.id]
  const swimmers=team?.ids.map(id=>people.find(p=>p.id===id))
  if(meet.id!==result.meetId||!heat?.done||!team||row.dns||row.total!==result.total||
    seriesKey({...event,kind:'km',pool:meet.pool,team})!==seriesKey(result)||!swimmers.every(Boolean)||
    !result.changes.every((n,i)=>n===row.reactions?.[i+1])){
    throw new Error('Laget är inte längre tillgängligt för repris. Uppdatera historiken.')
  }
  const lane={...row,swimmers:swimmers.flatMap(person=>Array(event.distance/meet.pool).fill(person))}
  return raceFromHeat({lanes:[lane],event,techniques:heat.techniques,pool:meet.pool,laneCount:meet.lanes,round:result.round})
}

export async function replayPair(request,a,b){
  if(!a.changes||!b.changes||a.key===b.key||seriesKey(a)!==seriesKey(b))throw new Error('Välj två jämförbara KM-lopp.')
  const fetchMeet=id=>request({action:'km-get',id})
  const first=fetchMeet(a.meetId)
  const snapshots=await Promise.all([first,a.meetId===b.meetId?first:fetchMeet(b.meetId)])
  return [a,b].map((r,i)=>{
    const race=historicalLane(r,snapshots[i])
    return {race,key:r.key,team:race.swimmers[0]}
  })
}
