import { calendarRows } from './legends-tour-calendar.js'
import { eventChoices, swimRace } from './legends-km-engine.js'
import { recordGainz } from './legends-history.js'
import { planningMonday } from './weekly-planning.js'

// The uploaded programme has no start lists, qualifying times or events.
// These are game tiers, fictional opponents and a choice of game events.
export const classes=['Klubb','Distrikt','Nationell','Elit']
export const maxStarts=3
function tier(name,scope,ages){
  if(/riksfinal|Swedish Grand Prix/i.test(name))return 4
  if(/knatte|utmanaren|\bKM\b|lördag morgon|mikro|microsim/i.test(name)||ages==='0-12')return 1
  if(/\bDM\b|regionalt gp|\bNUSS\b/i.test(name))return 3
  return {District:2,National:3,International:4}[scope]
}
export const tourMeets=calendarRows.map(([id,name,city,scope,start,end,pool,ages,status])=>{
  const level=tier(name,scope,ages)
  const venue=/^(Bollnäs|Borlänge|Iggesund|Kvissleby|Luleå|Sandviken|Skellefteå|Sundsvall|Söderhamn|Örnsköldsvik)$/.test(city)?'norr':
    /^(Visby|Göteborg|Helsingborg|Karlshamn|Kalmar|Karlskrona|Lomma|Malmö|Ängelholm|Uddevalla|Kungsbacka|Norrtälje|Vellinge)$/.test(city)?'kust':'stad'
  return {id,name,city,scope,start,end,ages,status,level,venue,pool:pool??(level===4?50:25),assumed:!pool}
})
export const meetById=id=>tourMeets.find(meet=>meet.id===id)
export function programme(meet){
  const sprint=/sprint/i.test(meet.name),long=/^Distans/i.test(meet.name)
  return eventChoices(meet.pool).filter(e=>!e.relay&&
    (long?e.distance>=200:sprint?e.distance<=100:e.distance<=400))
}
export const prizes=level=>[5+level*5,3+level*3,1+level*2]
export const gainzPerStart=5

// Fixed opponents across retries. The client never sets times or payouts.
export function tourEntry(id,event,pool,ledger={},pace){
  const meet=meetById(id)
  if(!meet||meet.pool!==pool||!programme(meet).some(e=>e.stroke===event.stroke&&e.distance===event.distance))
    throw Object.assign(new Error('Välj en gren i tävlingens spelprogram.'),{status:400})
  const past=ledger[id]||[]
  if(past.length>=maxStarts||past.some(r=>r.stroke===event.stroke&&r.distance===event.distance))
    throw Object.assign(new Error('Starten är redan gjord eller tävlingen är avslutad.'),{status:409})
  const rank=[0,1,7,18,38][meet.level]
  const rivals=['Mika','Noel','Sam'].map((nickname,i)=>{
    const avatar=(Number(id.slice(-3))+i)%5
    const model={raceSuit:0,raceClass:pace?.category}
    const level=rank+[0,4,10][i]
    const form=.28+((avatar*7+i*19+event.distance)%46)/100
    const figures=pace?.category==='Dam'?[0,2]:[1,3,4]
    return {nickname,avatar:pace?figures[avatar%figures.length]:avatar,...swimRace(event,pool,[{model,level,legacyClock:!pace,skills:{gap:pace?.gap}}],()=>form)}
  })
  return {id,venue:meet.venue,rivals,...(pace&&{pace})}
}

export function tourResult(entry,event,total){
  const place=1+entry.rivals.filter(r=>r.total<total).length
  const payout=(entry.terms?.prizes||prizes(meetById(entry.id).level))[place-1]||0
  const coins=Math.min(payout,entry.terms?.remaining??payout)
  const mode=event.distance>=200?'distance':event.distance===50?'launch':'turn'
  return {stroke:event.stroke,distance:event.distance,total,place,coins,mode,gainz:entry.terms?.gainz??gainzPerStart,...(coins<payout&&{capped:true})}
}

export function awardStart(state,award,date){
  const {mode,gainz,coins}=award
  return {...state,prizeCoins:(state.prizeCoins||0)+coins,
    gainz:{...state.gainz,[mode]:(state.gainz?.[mode]||0)+gainz},
    history:recordGainz({...state,week:planningMonday(date)},mode,gainz)}
}
