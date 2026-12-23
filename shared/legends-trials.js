import { eventChoices, eventCode, raceSkills, swimRace } from './legends-km-engine.js'
import { wearOutfit } from './legends-player.js'

export const trialEvents=pool=>[25,50].includes(pool)?eventChoices(pool).filter(e=>!e.relay):[]
export const trialKey=(pool,event)=>pool+'-'+eventCode(event)
export const trialIntro=3.5
const limit=8

function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status})
}

// Keep the PB even when it falls out of the recent list. Times are integer
// hundredths, with one entry per length, including the start in length one.
export function withSwim(book,key,row){
  const old=book[key]
  const best=!old||row.total<old.best.total?row:old.best
  const recent=[row,...(old?.recent||[])].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,limit)
  return {...book,[key]:{best,recent}}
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
      book=withSwim(book,trialKey(meet.pool,event),{date:meet.meet_date,km:true,
        times:row.times,reactions:row.reactions,total:row.total})
    }
  }
  return book
}

export function recordsFor({tests={},km={}},key){
  const test=tests[key]?.best,meet=km[key]?.best
  const best=!test||meet?.total<=test.total?meet:test
  const recent=[...tests[key]?.recent||[],...km[key]?.recent||[]]
    .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,limit)
  return {test,meet,best,recent}
}

export function beginTrial(input,model,progress,book,id,now){
  const {pool,distance,stroke}=input
  const event=trialEvents(pool).find(e=>e.stroke===stroke&&e.distance===distance)
  check(event&&!input.relay,'Välj en individuell gren och bassäng.')
  const key=trialKey(pool,event)
  // Neutral form on every test. Repeated attempts alone never improve the
  // avatar or influence the experience and seeding used in championships.
  const athlete={model:wearOutfit(model,1),skills:raceSkills(progress)}
  const base=swimRace(event,pool,[athlete],()=>.5)
  return {id,started:now,key,event,pool,base,ghost:recordsFor(book,key).best||null}
}

// Start reaction in milliseconds after the signal, then offsets from wall
// contact. A turn changes the NEXT length so the swimmer never teleports.
export function trialScore({base},moves){
  check(Array.isArray(moves)&&moves.length===base.times.length&&
    moves.every((n,i)=>n===null||Number.isInteger(n)&&(i?Math.abs(n)<=450:n>=0&&n<=650)),
    'Kontrollera start och vändningar.')
  const times=base.times.map((time,i)=>{
    const n=moves[i]
    if(i)return time+(n===null?32:Math.round(Math.abs(n)*.08)-10)
    return time+(n===null?55:Math.round(Math.max(n,120)*.1)-23)
  })
  return {times,total:times.reduce((a,b)=>a+b,0),reactions:[base.reactions[0]+times[0]-base.times[0]]}
}

export function finishTrial(state,body,now,date){
  const attempt=state.active
  check(attempt&&attempt.id===body.id,'Testloppet är inte längre aktivt. Hämta dina tider igen.',409)
  const score=trialScore(attempt,body.moves)
  check(now-attempt.started>=score.total*10+trialIntro*1000-150,'Loppet är inte klart.')
  const result={...score,date}
  const tests=withSwim(state.tests||{},attempt.key,result)
  return {tests,last:{id:attempt.id,result}}
}
