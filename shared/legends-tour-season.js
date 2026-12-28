import { eventCode } from './legends-km-engine.js'
import { motionSnapshot } from './legends-entry.js'
import { competitionError, competitionRules, feeFor, raceWeek, standardCompetition, standardFees, validFees } from './legends-competition.js'
import { maxStarts, meetById, programme, tourMeets } from './legends-tour.js'
import { planningAddDays, planningMonday } from './weekly-planning.js'

// Group by the scheduled date, even if a late swim falls in the next season.
export const seasonId=meet=>meet.start.slice(0,4)+(meet.start.slice(5,7)<='06'?'-1':'-2')
export const seasons=[...new Set(tourMeets.map(seasonId))].map(id=>{
  const meets=tourMeets.filter(meet=>seasonId(meet)===id)
  return {id,meets,first:meets[0].start,last:meets.map(m=>m.end).sort().at(-1)}
})
export const defaultTour={
  weeklyCoins:300,recordsFrom:'',competition:standardCompetition,
  seasons:Object.fromEntries(seasons.map(({id})=>[id,{
    name:(id.endsWith('1')?'Våren ':'Hösten ')+id.slice(0,4),enabled:true,
    notice:1,grace:7,fees:standardFees,prizes:[1,2,3,4].map(()=>[20,10,5]),paused:[],
  }])),
}
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
export function tourError(value){
  const modern=value&&Object.hasOwn(value,'competition')
  if(!exact(value,modern?Object.keys(defaultTour):['weeklyCoins','seasons','recordsFrom'])||!exact(value.seasons,seasons.map(s=>s.id))||
    !integer(value.weeklyCoins,0,500))return 'Veckotaket ska vara 0–500 mynt.'
  if(modern&&competitionError(value.competition))return competitionError(value.competition)
  if(typeof value.recordsFrom!=='string'||value.recordsFrom!==''&&(!/^20\d\d-\d\d-\d\d$/.test(value.recordsFrom)||
    !Number.isFinite(Date.parse(value.recordsFrom))||new Date(value.recordsFrom).toISOString().slice(0,10)!==value.recordsFrom))
    return 'Välj ett startdatum för spelrekorden eller lämna datumet tomt för betatest.'
  for(const {id,meets} of seasons){
    const s=value.seasons[id]
    const fields=Object.keys(defaultTour.seasons[id]).map(k=>k==='fees'&&s&&Object.hasOwn(s,'gainz')?'gainz':k)
    if(!exact(s,fields)||typeof s.name!=='string'||!s.name.trim()||s.name.length>32||
      typeof s.enabled!=='boolean'||!Array.isArray(s.paused)||new Set(s.paused).size!==s.paused.length||
      !s.paused.every(k=>meets.some(m=>m.id===k)))return 'Kontrollera säsongens namn och tävlingar.'
    if(!integer(s.notice,0,6)||!integer(s.grace,0,21))return 'Välj 0–6 veckor och 0–21 extra dagar.'
    if(fields.includes('fees')?!validFees(s.fees):![5,10,15,20].includes(s.gainz))return 'Kontrollera loppets inställningar. Välj 1–50 Gainz och 0–100 XP per lopp.'
    if(!Array.isArray(s.prizes)||s.prizes.length!==4||!s.prizes.every(p=>Array.isArray(p)&&p.length===3&&
      p.every((n,i)=>integer(n,0,100)&&(!i||n<=p[i-1]))))return 'Ange 0–100 mynt per placering i fallande ordning.'
  }
  return ''
}

export const tourDay=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
export const shortDate=date=>new Date(date+'T12:00Z').toLocaleDateString('sv-SE',{day:'numeric',month:'short',timeZone:'Europe/Stockholm'})
export const raceId=(id,event)=>id+'/'+eventCode(event)
export function calendarPhase(meet,today,config=defaultTour){
  const rules=config.seasons[seasonId(meet)]
  const prepare=planningMonday(meet.start)
  // Drafts can temporarily be outside the input bounds while typing.
  // Preview safely until tourError allows the coach to save.
  const opens=planningAddDays(prepare,-7*Math.max(0,Math.min(rules.notice,6)))
  const {wholeWeek}=competitionRules(config)
  const first=wholeWeek?prepare:meet.start
  const last=wholeWeek?planningAddDays(planningMonday(meet.end),6):meet.end
  const closes=planningAddDays(last,Math.max(0,Math.min(rules.grace,21)))
  const status=today>closes?'Arkiverad':!rules.enabled||rules.paused.includes(meet.id)?'Pausad':
    today<opens?'Kommande':today<prepare?'Anmälan':today<first?'Förberedelser':
    today>last?'Extradagar':today<meet.start||today>meet.end?'Tävlingsvecka':'Tävlingsdag'
  const canPlan=!['Arkiverad','Pausad','Kommande'].includes(status)
  return {opens,prepare,first,closes,status,rules,canPlan,canRace:canPlan&&today>=first}
}
export function coinsLeft(log,today,config){
  const monday=planningMonday(today)
  const earned=Object.values(log||{}).reduce((sum,r)=>sum+(r.date>=monday&&r.date<=today?r.coins:0),0)
  return Math.max(0,config.weeklyCoins-earned)
}

function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status})
}
export function planTour(state,{meetId,events},today,config){
  const meet=meetById(meetId)
  check(meet&&Array.isArray(events),'Välj en tävling och grenar.')
  const past=state.ledger?.[meetId]||[]
  const codes=programme(meet).map(eventCode)
  check(events.length+past.length<=maxStarts&&new Set(events).size===events.length&&
    events.every(code=>codes.includes(code)&&!past.some(r=>eventCode(r)===code)),'Välj högst tre olika grenar per tävling.')
  const plans={...state.plans}
  if(events.length){
    check(calendarPhase(meet,today,config).canPlan,'Anmälan är stängd. Hämta kalendern igen.',409)
    const previous=plans[meetId]
    const early=events.filter(code=>today<meet.start||previous?.early?.includes(code))
    plans[meetId]={events:[...events],date:today,...(early.length&&{early})}
  }else delete plans[meetId]
  // A new plan supersedes any abandoned attempt in this career.
  const next={...state,plans}
  delete next.active
  return next
}

export function startTerms(state,meetId,event,today,config){
  const meet=meetById(meetId)
  check(meet,'Välj en tävling.')
  const {canRace,rules}=calendarPhase(meet,today,config)
  check(canRace,'Tävlingen är inte öppen för start. Hämta kalendern igen.',409)
  const plan=state.plans?.[meetId]
  check(plan?.events.includes(eventCode(event)),'Anmäl grenen i kalendern före start.',409)
  const {monday,left,bonusLeft}=raceWeek(state.ledger,today,config,state.socialStarts)
  const {starts,podium,bonuses}=competitionRules(config)
  const pbUsed=Object.entries(state.ledger||{}).some(([id,rows])=>meetById(id)?.pool===meet.pool&&
    rows.some(a=>a.personal&&a.played>=monday&&a.played<=today&&eventCode(a)===eventCode(event)))
  const fee=feeFor(rules,event.distance)
  return {date:today,planned:plan.date<meet.start||!!plan.early?.includes(eventCode(event)),
    fee,starts,limited:!left,pbUsed,bonusLeft,podium,bonuses,prizes:rules.prizes[meet.level-1],
    remaining:coinsLeft(state.tourLog,today,config)}
}

// Retain splits independently of the rolling PB history. For old saves
// only use actual stored results, never invent reaction or wall times.
export function logSwim(row){
  const {times,reactions,moves,date,techniqueRevision,award,ghost,total}=row
  return {times,reactions,moves,date,total,...motionSnapshot(row),...(award.stage&&{stage:award.stage,pace:award.pace}),...(row.simulated&&{simulated:true}),...(row.efforts&&{efforts:row.efforts}),coins:award.coins,pb:!ghost||total<ghost.total,
    ...(techniqueRevision&&{techniqueRevision})}
}
export function tourLog(state){
  const log={...state.tourLog}
  for(const entry of Object.values(state.tourBook||{})){
    for(const row of [entry.best,...entry.recent]){
      if(row?.meetId&&row.award)log[raceId(row.meetId,row.award)]??=logSwim(row)
    }
  }
  return log
}

export function tourView(state,today,config){
  return {today,config,plans:state.plans||{},log:tourLog(state),targets:state.targets||{}}
}

export function tourHeadline(ledger={},plans={},today=tourDay(),config=defaultTour){
  const open=tourMeets.filter(m=>(ledger[m.id]?.length||0)<maxStarts&&calendarPhase(m,today,config).canPlan)
  const upcoming=open.find(m=>plans[m.id]?.events.length)||open.find(m=>m.start<=today&&m.end>=today)||
    open.find(m=>calendarPhase(m,today,config).canRace)||open.find(m=>m.start>=today)||open[0]||tourMeets.find(m=>m.start>today&&calendarPhase(m,today,config).status==='Kommande')
  const rows=Object.values(ledger).flat()
  return {meetId:upcoming?.id,today,planned:plans[upcoming?.id]?.events||[],races:rows.length,
    medals:[1,2,3].map(p=>rows.filter(r=>r.place===p).length)}
}

export function setTourGoal(state,{season,target}){
  const found=seasons.find(s=>s.id===season)
  check(found&&integer(target,1,found.meets.length),'Välj ett antal tävlingar som ingår i säsongen.')
  const next={...state,targets:{...state.targets,[season]:target}}
  delete next.active
  return next
}

export function careerRows(ledger,log){
  return tourMeets.flatMap(meet=>(ledger[meet.id]||[]).map(award=>{
    const id=raceId(meet.id,award)
    const swim=log[id]
    return {id,award,meet,swim,key:meet.pool+'-'+eventCode(award),date:swim?.date||meet.start}
  })).sort((a,b)=>a.date.localeCompare(b.date))
}
const count=(rows,pick)=>new Set(rows.map(pick)).size
export const turnGap=row=>{
  const taps=row.swim?.moves?.slice(1)
  if(!taps?.length||taps.includes(null))return null
  return Math.round(taps.reduce((sum,n)=>sum+Math.abs(n),0)/taps.length)
}
export function seasonStats(rows,season){
  const visited=[...new Set(rows.map(r=>r.meet.city).filter(c=>c!=='Ort saknas'))]
  const starts=new Map()
  let improved=false
  for(const row of rows){
    const time=row.swim?.reactions?.[0]
    if(time==null)continue
    if(time<starts.get(row.key))improved=true
    else if(!starts.has(row.key))starts.set(row.key,time)
  }
  const meets=count(rows,r=>r.meet.id)
  const pbs=rows.filter(r=>r.swim?.pb).length
  const strokes=count(rows.filter(r=>r.award.stroke!=='medley'),r=>r.award.stroke)
  const planned=count(rows.filter(r=>r.swim?.planned),r=>r.meet.id)
  const medals=[1,2,3].map(p=>rows.filter(r=>r.award.place===p).length)
  // A partial season (e.g. just the December opener) should only
  // offer badges that can actually be earned in its programme.
  const available=season?.meets||tourMeets
  const planningTarget=Math.min(3,available.length)
  const pbTarget=Math.min(5,maxStarts*available.length)
  const badges=[
    ['Tävlingsdebut','Gå i mål i ett lopp.',Math.min(1,meets),1,'flag'],
    count(available.filter(m=>m.city!=='Ort saknas'),m=>m.city)>=5&&['Upptäckaren','Tävla på fem orter.',visited.length,5,'map'],
    maxStarts*available.length>=4&&['Mångsidig','Simma alla fyra simsätten var för sig.',strokes,4,'waves'],
    available.length>1&&['Startspecialisten','Förbättra reaktionen i samma gren och bassänglängd.',Number(improved),1,'bolt'],
    ['Personlig utveckling','Sätt '+pbTarget+' PB i spelet under touren.',pbs,pbTarget,'star'],
    ['Planeraren',planningTarget===1?'Anmäl dig i förväg och simma loppet.':'Anmäl dig i förväg och delta i '+planningTarget+' tävlingar.',planned,planningTarget,'calendar'],
    available.some(m=>m.level===4)&&['Mästerskapsdebut','Gå i mål på elitnivå.',Number(rows.some(r=>r.meet.level===4)),1,'cup'],
  ].filter(Boolean)
  return {meets,visited,pbs,medals,badges,coins:rows.reduce((sum,r)=>sum+r.award.coins,0)}
}
