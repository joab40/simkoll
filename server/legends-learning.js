import { lessonKey,lessonLength,tenths } from '../shared/legends-learning.js'
import { strokes,parts } from '../shared/legends-special.js'

// Project only named game exercises and the three corresponding receipts.
// The private peer key, IDs, transcript and unrelated training stay behind.
export function techniqueLog(memory,lookup=()=>undefined){
  if(!memory)return []
  const entries=[]
  for(const stroke of strokes)for(const part of parts){
    const lesson=memory[lessonKey(stroke,part)]
    if(!Number.isSafeInteger(lesson?.at)||!Array.isArray(lesson.uses))continue
    const uses=lesson.uses.slice(0,lessonLength).map(({at,kind,base,extra})=>({at,kind,base,extra}))
    const peer=lookup(lesson.from,stroke,part)
    entries.push({stroke,part,at:lesson.at,automatic:lesson.automatic===true,...(peer&&{peer}),uses,
      remaining:lessonLength-uses.length})
  }
  return entries.sort((a,b)=>(b.uses.at(-1)?.at??b.at)-(a.uses.at(-1)?.at??a.at))
}

const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'})

// Use the post-workout receipts even when the profile card was the place
// the swimmer started the workout, and the room was read before it.
export function myLessons(memory,room,today){
  if(!memory)return []
  const peers=new Map(room?.lessons?.map(l=>[lessonKey(l.stroke,l.part),l.peer]))
  const lessons=techniqueLog(memory,(_,stroke,part)=>peers.get(lessonKey(stroke,part)))
  for(const lesson of lessons){
    const earned=lesson.uses.reduce((sum,use)=>sum+(localDay.format(use.at)===today?use.extra:0),0)
    if(earned)lesson.earnedToday=tenths(earned)
  }
  return lessons
}
