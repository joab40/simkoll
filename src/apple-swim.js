import { poolWorkout } from '../shared/swim-workout.js'

// Keep the date and clock as recorded by the watch, including when travelling.
function swim(start,distance,seconds,pool){
  const match=/^(\d{4}-\d{2}-\d{2})(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?(?: ?(?:Z|[+-]\d{2}:?\d{2}))?)?$/.exec(start)
  if(!match||!Number.isFinite(Date.parse(match[1]))||new Date(match[1]).toISOString().slice(0,10)!==match[1])return
  if(!(seconds>=1&&seconds<=86400&&distance>=1&&distance<=100000))return
  return {date:match[1],time:match[2]?match[2]+':'+match[3]:'',distance:Math.round(distance),
    seconds:Math.round(seconds),pool:[25,50].includes(pool)?pool:null}
}

const decimal=text=>/^\d+(?:[,.]\d+)?$/.test(text)?Number(text.replace(',','.')):NaN
export function shortcutSwim(text){
  const fields=text.trim().split(';').map(field=>field.trim())
  const session=fields.length===3&&swim(fields[0],decimal(fields[1]),decimal(fields[2])*60)
  if(!session)throw new Error('Ange ett giltigt datum, antal meter och minuter. Exempel 2026-12-28;1500;32,5')
  return session
}

// A Health summary has no reliable split clock. Do not invent sets, rests
// or a ghost opponent. Show a clearly labelled, constant-pace illustration.
export function appleReplay(session,pool,stroke){
  const count=session.distance/pool
  if(![25,50].includes(pool)||!Number.isInteger(count)||count<1||count>2000||
    session.seconds<count||![0,1,2,3].includes(stroke))return null
  const mark=i=>Math.round(session.seconds*100*i/count)
  const rows=Array.from({length:count},(_,i)=>({type:1,stroke,ms:10*(mark(i+1)-mark(i))}))
  return {...poolWorkout(pool,rows),date:session.date,estimated:true}
}

function meters(value,unit){
  return Number(value)*({m:1,km:1000,yd:.9144,mi:1609.344})[unit]
}
function attrs(tag){
  const values=Object.create(null)
  for(const [,name,,value] of tag.matchAll(/\s([A-Za-z]+)\s*=\s*(["'])(.*?)\2/gs))values[name]=value
  return values
}

// Apple's XML also contains unrelated records, sometimes spanning gigabytes.
// Consume just the relevant tags. Never construct a DOM, resolve entities or
// keep descriptions, identifiers, source names or unrelated health samples.
export function swimReader(){
  const sessions=[]
  const tags=/<(\/?HealthData|\/?Workout|WorkoutStatistics|MetadataEntry)(?=[\s/>])/g
  let tail='',opened=false,closed=false,current=null
  function finish(){
    if(!current)return
    const {start,distance,seconds,pool}=current
    const item=swim(start,distance,seconds,pool)
    if(item){
      sessions.push(item)
      sessions.sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))
      if(sessions.length>50)sessions.pop()
    }
    current=null
  }
  function tag(name,raw){
    if(name==='HealthData'){opened=true;return}
    if(!opened||closed)return
    if(name==='/HealthData'){closed=true;return}
    if(name==='/Workout'){finish();return}
    if(name==='Workout'){
      current=null
      if(!raw.includes('HKWorkoutActivityTypeSwimming'))return
      const w=attrs(raw)
      if(w.workoutActivityType!=='HKWorkoutActivityTypeSwimming')return
      current={start:w.startDate,distance:meters(w.totalDistance,w.totalDistanceUnit),
        seconds:Number(w.duration)*({s:1,min:60,h:3600})[w.durationUnit]}
      if(/\/\s*>$/.test(raw))finish()
      return
    }
    if(!current)return
    const a=attrs(raw)
    if(name==='WorkoutStatistics'&&a.type==='HKQuantityTypeIdentifierDistanceSwimming'){
      const value=meters(a.sum,a.unit)
      if(value>0)current.distance=value
    }
    if(name==='MetadataEntry'&&['HKLapLength','HKMetadataKeyLapLength'].includes(a.key)){
      const length=/^(\d+(?:\.\d+)?)\s*(m|yd)$/.exec(a.value)
      if(length)current.pool=meters(length[1],length[2])
    }
  }
  return {
    push(chunk){
      const text=tail+chunk
      tags.lastIndex=0
      let match
      while((match=tags.exec(text))){
        const end=text.indexOf('>',tags.lastIndex)
        if(end<0){
          if(text.length-match.index>65536)throw new Error('Ogiltigt XML-format.')
          tail=text.slice(match.index)
          return
        }
        tag(match[1],text.slice(match.index,end+1))
        tags.lastIndex=end+1
      }
      // A tag name may straddle chunks. Only carry an unfinished prefix.
      const last=text.lastIndexOf('<')
      tail=last>=tags.lastIndex&&last>=0&&text.length-last<24&&!text.includes('>',last)?text.slice(last):''
    },
    finish(){
      if(!opened||!closed||current)throw new Error('Välj en fullständig export från Apple Hälsa.')
      if(!sessions.length)throw new Error('Hittade inga simpass med både tid och distans i exporten.')
      return sessions
    },
  }
}
