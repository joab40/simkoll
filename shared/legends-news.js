import { aquaPoints } from './legends-aqua.js'
import { clubEvents } from './legends-club.js'
import { statuses } from './legends-km.js'
import { eventsByKey } from './legends-monitor.js'
import { raceCategory,recordClass } from './legends-special.js'
import { tourMeets } from './legends-tour.js'
import { calendarPhase } from './legends-tour-season.js'
import { planningAddDays,planningMonday } from './weekly-planning.js'
import { wearOutfit } from './legends-player.js'

// Keep the home strip in the same order as the club feed. Only the featured
// swimmers' public club outfits are needed, never the roster or saved looks.
export function newsPreview({today,stories,events},me,modelFor){
  const items=stories.slice(0,events.length?2:3).map(({id,...story})=>{
    const {outfits,...model}=wearOutfit(modelFor(id),2)
    return {story,model,mine:me===id}
  })
  for(const event of events.slice(0,3-items.length))items.push({event})
  return {today,items}
}

// Compare the avatar with published lines, never change the record book.
// A qualified junior may also have raced against the senior line.
function clubLine(race,lookup){
  const {key,raceClass,stage,total}=race
  if(!raceCategory(raceClass))return
  const {category,level}=recordClass(raceClass,stage)
  const levels=stage==='junior'&&race.seniorStart?['KR','KJR']:[level]
  const lines=levels.flatMap(id=>{
    const time=lookup(key,category,id)
    if(!time||(total-time)*100>time)return []
    return [{level:id,time,gap:total-time}]
  })
  // Prefer a beaten line over a near miss, then the fastest qualifying line.
  return lines.sort((a,b)=>Math.sign(a.gap)-Math.sign(b.gap)||
    (a.gap>0?b.time-a.time:a.time-b.time))[0]
}

export function clubHighlights(people,today,lookup){
  const since=planningAddDays(today,-29)
  const stories=[]
  for(const {id,nickname,results} of people){
    // Both sources store dates, not the order of races on the same day.
    // Use the fastest swim that day, and include older PBs in the baseline.
    const best=new Map(),daily=new Set()
    let top
    const races=results.filter(r=>Object.hasOwn(eventsByKey,r.key)&&r.source!=='Testlopp'&&
      Number.isSafeInteger(r.total)&&r.total>0&&r.date<=today)
      .sort((a,b)=>a.date.localeCompare(b.date)||a.total-b.total)
    for(const race of races){
      const {key,date,source,total,place,simulated}=race
      const slot=key+'/'+(raceCategory(race.raceClass)||'open')
      if(daily.has(slot+'/'+date))continue
      daily.add(slot+'/'+date)
      const previous=best.get(slot)
      const improved=!previous||total<previous
      if(improved)best.set(slot,total)
      if(date<since)continue
      const story={id,nickname,key,date,source,total,points:aquaPoints(race)}
      if(simulated)story.simulated=true
      if([1,2,3].includes(place))story.place=place
      if(improved&&previous)story.improvement=previous-total
      if(improved){
        const line=clubLine(race,lookup)
        if(line)story.line=line
      }
      if(story.line||story.improvement||story.place)stories.push(story)
      if(story.points!=null&&(!top||story.points>=top.points))top=story
    }
    // Make room for a swimmer's strongest performance even without a medal.
    if(top){
      top.bestAqua=true
      if(!top.line&&!top.improvement&&!top.place)stories.push(top)
    }
  }
  const rank=s=>s.line?.gap<0?5:s.line?.gap===0?4:s.line?3:s.improvement?2:s.place===1?1:0
  return stories.sort((a,b)=>b.date.localeCompare(a.date)||rank(b)-rank(a)||
    b.points-a.points||a.nickname.localeCompare(b.nickname,'sv')).slice(0,60)
}

export function clubAgenda(today,meets,relay,config){
  const events=[]
  const week=planningMonday(today)
  if(relay?.published&&!relay.simulated&&relay.week_start===week&&Object.hasOwn(clubEvents,relay.event)){
    events.push({kind:'relay',title:clubEvents[relay.event],date:planningAddDays(week,6)})
  }
  const championships=meets.filter(m=>['open','seeded','racing'].includes(m.status)&&
    (m.meet_date>=today||m.status==='racing')).sort((a,b)=>a.meet_date.localeCompare(b.meet_date))
  for(const m of championships.slice(0,3)){
    events.push({kind:'km',id:m.id,title:m.title,date:m.meet_date,pool:m.pool,venue:m.venue,
      status:m.status==='open'&&m.entry_mode==='self'?'Anmälan öppen':statuses[m.status]})
  }
  const tour=[]
  for(const meet of tourMeets){
    const phase=calendarPhase(meet,today,config)
    if(phase.status==='Pausad'||phase.status==='Arkiverad')continue
    tour.push({kind:'tour',id:meet.id,title:meet.name,date:meet.start,end:meet.end,pool:meet.pool,venue:meet.city,
      status:phase.status,...(phase.canRace&&{closes:phase.closes})})
  }
  // A busy competition week should not crowd out the next meets.
  events.push(...tour.filter(m=>m.closes).slice(0,2),...tour.filter(m=>!m.closes).slice(0,3))
  return events.sort((a,b)=>a.date.localeCompare(b.date))
}
