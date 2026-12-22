import { analyticsRows } from './analytics-rows.js'
import { canReadCompetition } from './competition-participation.js'
import { stockholmDate } from './profile-auth.js'
import { isSubmittedCompetitionEntry } from '../shared/competition-entry-status.js'
import { TIME_STROKES } from '../shared/swim-times.js'

// No calendar records are copied into the game. A coach only gets heats for
// members who joined this room. Swimmers get their own entries, even if solo.
export async function calendarHeats(profiles){
  const today=stockholmDate()
  const entries=new Map()
  const members=new Map(profiles.map(p=>[p.id,p]))
  const ids=[...members.keys()]
  for(let i=0;i<ids.length;i+=75){
    const query='competition_entries?profile_id=in.('+ids.slice(i,i+75).join(',')+')&status=in.(submitted,approved)'+
      '&select=profile_id,status,competition_id,competition_calendar!inner(title,start_date,end_date,target_groups,participant_overrides),'+
      'competition_events!inner(id,competition_id,event_order,event_number,item_type,label,distance_meters,stroke)'+
      '&competition_calendar.end_date=gte.'+today+'&competition_events.item_type=eq.race&order=id.asc'
    const result=await analyticsRows(query)
    if(!result.ok||result.truncated)throw Object.assign(new Error('Kunde inte hämta tävlingskalendern. Försök igen.'),{status:503})
    for(const row of await result.json()){
      const {competition_calendar:meet,competition_events:event,competition_id:meetId}=row
      const swimmer=members.get(row.profile_id)
      if(!swimmer || !isSubmittedCompetitionEntry(row) || !canReadCompetition(meet,'swimmer',swimmer) ||
        meet.end_date<today || event?.competition_id!==meetId || event.item_type!=='race')continue
      const distance=event.distance_meters
      const stroke=Object.keys(TIME_STROKES).find(s=>TIME_STROKES[s]===event.stroke)
      if(!stroke || !Number.isInteger(distance) || distance<25 || distance>1500 || distance%(stroke==='medley'?100:25) ||
        /lagkapp|relay|\d\s*[x×]\s*\d/i.test(event.label))continue
      if(!entries.has(event.id))entries.set(event.id,{id:event.id,title:meet.title,start:meet.start_date,end:meet.end_date,
        number:event.event_number,order:event.event_order,stroke,distance,ids:[]})
      entries.get(event.id).ids.push(swimmer.clubKey)
    }
  }
  return [...entries.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title,'sv')||a.order-b.order)
}
