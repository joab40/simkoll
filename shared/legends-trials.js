import { defaultCareer,careerStage } from './legends-levels.js'
import { playerCategory, wearOutfit } from './legends-player.js'
import { raceSuitStatus } from './legends-tech-suits.js'
import { competitionAward,raceWeek,socialAward,socialTerms,standardCompetition } from './legends-competition.js'
import { eventChoices, eventCode, trialPace } from './legends-km-engine.js'
import { logSwim, raceId, startTerms, tourLog } from './legends-tour-season.js'
import { tourEntry, tourResult } from './legends-tour.js'
import { strategies } from './legends-pacing.js'
import { startTapEffect } from './legends-start.js'
import { motionSnapshot } from './legends-entry.js'
import { issueChase } from './legends-chase.js'

export const trialEvents=pool=>[25,50].includes(pool)?eventChoices(pool).filter(e=>!e.relay):[]
export const trialKey=(pool,event)=>pool+'-'+eventCode(event)
export const trialIntro=3.5
const limit=8

function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status})
}

// Stage bests are lightweight milestones. Keep the full replay for the
// all-time best and recent races only. Never infer a stage for an old time.
function mergeStages(left={},right={}){
  const stages={...left}
  for(const [stage,row] of Object.entries(right)){
    if(!stages[stage]||row.total<stages[stage].total)stages[stage]=row
  }
  return stages
}
export function stageRecords(book,key){
  return mergeStages(book.tests?.[key]?.stages,book.km?.[key]?.stages)
}

// Keep the PB even when it falls out of the recent list. Times are integer
// hundredths, with one entry per length, including the start in length one.
export function withSwim(book,key,row){
  const old=book[key]
  const best=!old||row.total<old.best.total?row:old.best
  const recent=[row,...(old?.recent||[])].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,limit)
  const stages=row.stage?mergeStages(old?.stages,{[row.stage]:{total:row.total,date:row.date,
    ...(row.km&&{km:true}),...(row.simulated&&{simulated:true})}}):old?.stages
  return {...book,[key]:{best,recent,...(stages&&{stages})}}
}

// The tour is private to the career and never written to the club's KM.
export function combinedMeets(km,tourBook){
  let combined=km
  for(const [key,{best,recent,stages}] of Object.entries(tourBook||{})){
    if(!combined[key])combined={...combined,[key]:tourBook[key]}
    else{
      if(!recent.some(r=>r.id===best.id))combined=withSwim(combined,key,best)
      for(const row of [...recent].reverse())combined=withSwim(combined,key,row)
      if(stages)combined[key].stages=mergeStages(combined[key].stages,stages)
    }
  }
  return combined
}

export function competitionBook(meets,clubKey){
  let book={}
  if(!clubKey)return book
  for(const meet of meets){
    if(!['racing','finished'].includes(meet.status))continue
    for(const heat of meet.heats){
      const event=meet.events[heat.event]
      if(!heat.done||!event||event.relay)continue
      const row=heat.entries.find(p=>p.id===clubKey)
      if(!row||row.dns||!row.total||row.times?.length!==event.distance/meet.pool||
        row.reactions?.length!==1||row.times.reduce((a,b)=>a+b,0)!==row.total)continue
      book=withSwim(book,trialKey(meet.pool,event),{date:meet.meet_date,km:true,...(row.stage&&{stage:row.stage}),
        ...version(heat),...motionSnapshot(row),...(row.efforts&&{efforts:row.efforts}),times:row.times,reactions:row.reactions,total:row.total})
    }
  }
  return book
}

// One trial response can include every event and its older PB opponents.
// Share one copy of each movement profile across all its results.
export function trialRows(data){
  const rows=[data.active,data.result,data.opponent?.score,...Object.values(data.tour?.log||{})]
  for(const book of [data.tests,data.km,data.book?.tests,data.book?.km]){
    for(const entry of Object.values(book||{}))rows.push(entry.best,...(entry.recent||[]))
  }
  return rows.flatMap(row=>row?.ghost?[row,row.ghost]:row?[row]:[])
}
export function attachTrialTechniques(data){
  if(data?.techniqueVersions){
    for(const row of trialRows(data)){
      const profile=data.techniqueVersions[row.techniqueRevision]
      if(profile)row.techniques=profile
    }
  }
  return data
}

export function recordsFor({tests={},km={}},key){
  const test=tests[key]?.best,meet=km[key]?.best
  const best=!test||meet?.total<=test.total?meet:test
  const recent=[...tests[key]?.recent||[],...km[key]?.recent||[]]
    .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,limit)
  return {test,meet,best,recent}
}

// Retain the actual opponent even after a new PB or when the old record
// leaves the recent list. Never nest another race's history in a ghost.
const version=row=>row.techniqueRevision?{techniqueRevision:row.techniqueRevision}:{}
function reference(row){
  if(!row)return null
  const {times,total,reactions,date,km,moves}=row
  return {...version(row),...motionSnapshot(row),...(row.simulated&&{simulated:true}),...(row.efforts&&{efforts:row.efforts}),times,total,reactions,date,...(km&&{km}),...(row.meetId&&{meetId:row.meetId}),...(moves&&{moves})}
}

export function beginTrial(input,model,progress,book,id,now){
  const {pool,distance,stroke}=input
  const event=trialEvents(pool).find(e=>e.stroke===stroke&&e.distance===distance)
  check(event&&!input.relay,'Välj en individuell gren och bassäng.')
  const key=trialKey(pool,event)
  let chase
  if(input.chase!==undefined){
    check(!book.duel&&input.meetId===undefined&&input.opponentId===undefined&&input.challengeId===undefined&&!input.price,
      'Rekordjakten är ett fristående, gratis testlopp.')
    chase=issueChase(input.chase,event,pool,key,book)
  }
  // Neutral form on every test. Only authenticated duels and tour races
  // compete for a reward. A plain test never consumes a start.
  const {plan='even'}=input
  check(typeof plan==='string'&&Object.hasOwn(strategies,plan)&&(distance>=100||plan==='even'),'Välj en giltig loppstrategi.')
  const base=trialPace(event,pool,model,progress,plan)
  const tech=raceSuitStatus(wearOutfit(model,1),book.wallet)
  if(tech?.compression){
    // At most 0.2% on the swimming clock. Never change reaction times,
    // tap scores or an archived replay. Carry rounding across lengths.
    let elapsed=0,saved=0
    base.times=base.times.map(time=>{
      elapsed+=time
      const total=Math.round(elapsed*.002*tech.compression/100)
      const adjusted=time-(total-saved)
      saved=total
      return adjusted
    })
    base.total-=saved
  }
  const {stage=careerStage(progress.level),career=defaultCareer}=progress
  const raceClass=playerCategory(model)
  const stageBest=stageRecords(book,key)[stage]?.total
  const tour=input.meetId===undefined?null:tourEntry(input.meetId,event,pool,book.ledger,{category:raceClass,gap:career.gap})
  if(tour){
    check(book.tour?.today,'Hämta kalendern igen.',409)
    const {today,config}=book.tour
    tour.qualify=career.qualify
    tour.terms=startTerms(book,tour.id,event,today,config)
  }
  const duel=book.duel&&socialTerms('duel',book.tour.today,book.tour.config)
  return {id,started:now,key,event,pool,base,raceClass,stage,...(stageBest&&{stageBest}),...(tour&&{tour}),...(duel&&{duel}),
    ...(tech&&{tech}),...(chase&&{chase}),ghost:reference(recordsFor(book,key).best)}
}

// Hundredths attributed to the tap alone. Reuse exactly the same rounding
// in the analysis and the simulator as in the actual timed race.
export function tapEffect(n,index){
  if(index)return n===null?32:Math.round(Math.abs(n)*.08)-10
  return startTapEffect(n)
}

// Raw tap in milliseconds after the signal, then offsets from wall
// contact. A turn changes the NEXT length so the swimmer never teleports.
export function trialScore({base},moves){
  check(Array.isArray(moves)&&moves.length===base.times.length&&
    moves.every((n,i)=>n===null||Number.isInteger(n)&&(i?Math.abs(n)<=450:n>=0&&n<=650)),
    'Kontrollera start och vändningar.')
  const times=base.times.map((time,i)=>time+tapEffect(moves[i],i))
  return {...motionSnapshot(base),...(base.efforts&&{efforts:base.efforts}),times,total:times.reduce((a,b)=>a+b,0),reactions:[base.reactions[0]+times[0]-base.times[0]]}
}

// Skill, strategy and fatigue are already in the saved pace. Only vary the
// timing here. Seed from the issued attempt so retries use the same inputs.
function simulatedMoves({id,base}){
  let seed=0
  for(const c of id)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
  return base.times.map((_,i)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const roll=seed/4294967296
    if(!i)return Math.round(200+50*roll) // Perfect starts require 120 ms.
    // Alternate early/late errors outside the perfect window (<100 ms).
    return (roll<.5?-1:1)*Math.round(110+70*Math.abs(2*roll-1))
  })
}

export function finishTrial(state,body,now,date,socialStarts){
  const attempt=state.active
  check(attempt&&attempt.id===body.id,'Testloppet är inte längre aktivt. Hämta dina tider igen.',409)
  const simulated=body.simulate===true
  check(!simulated||body.moves===undefined,'Ett simulerat lopp kan inte ha egna tryck.')
  const moves=simulated?simulatedMoves(attempt):body.moves
  const score=trialScore(attempt,moves)
  check(now-attempt.started>=(simulated?0:score.total*10+trialIntro*1000-150),'Loppet är inte klart.')
  const result={...score,...version(attempt),date:attempt.tour?.terms?.date??date,id:attempt.id,
    ...(attempt.tech&&{tech:{id:attempt.tech.id,left:Math.max(0,attempt.tech.left-1),compression:attempt.tech.compression}}),
    moves:[...moves],...(simulated&&{simulated:true}),...(attempt.chase&&{chase:attempt.chase}),ghost:reference(attempt.ghost)}
  if(attempt.stage){
    result.stage=attempt.stage
    if(!attempt.stageBest||score.total<attempt.stageBest)result.stagePB=attempt.stageBest?'improved':'first'
  }
  const {active,tests={},ledger,tourBook,...rest}=state
  const last={id:attempt.id,result}
  const played=moves.some(n=>n!==null)
  if(attempt.duel){
    check(now-active.started<=7200000,'Duellen har gått ut. Starta en ny duell.',409)
    result.duel=socialAward(attempt.duel,attempt.event,ledger,socialStarts,played)
  }
  if(!attempt.tour)return {...rest,tests:withSwim(tests,attempt.key,result),last,...(ledger&&{ledger,tourBook})}
  const meetId=attempt.tour.id
  const {terms}=active.tour
  check(terms&&now-active.started<=7200000,'Starten har gått ut. Öppna kalendern igen.',409)
  const placed=tourResult(attempt.tour,attempt.event,score.total)
  // Older races already in the water retain the offer they started with.
  const limited=terms.limited||!raceWeek(ledger,terms.date,{competition:{starts:terms.starts??standardCompetition.starts}},socialStarts).left
  const earned=terms.fee?competitionAward(placed,{...terms,limited},attempt.ghost,played):placed
  const award={...(attempt.stage&&{stage:attempt.stage,pace:attempt.tour.pace}),
    ...(terms.seniorStart&&{seniorStart:true}),...(attempt.raceClass&&{raceClass:attempt.raceClass}),...earned,played:terms.date,...(simulated&&{simulated:true})}
  Object.assign(result,{km:true,meetId,award})
  const log=tourLog(state)
  log[raceId(meetId,award)]={...logSwim(result),date:terms.date,planned:terms.planned}
  const plans={...state.plans}
  const plan=plans[meetId]
  const events=plan.events.filter(code=>code!==eventCode(award))
  if(events.length)plans[meetId]={...plan,events}
  else delete plans[meetId]
  return {tests,last,plans,...(state.targets&&{targets:state.targets}),tourLog:log,tourBook:withSwim(tourBook||{},attempt.key,result),
    ledger:{...ledger,[meetId]:[...(ledger?.[meetId]||[]),award]}}
}
