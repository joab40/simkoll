import { eventChoices, eventCode, eventLabel, kmTime } from './legends-km-engine.js'

export const recordLevels = {
  KR:  { label:'Klubbrekord · Senior', color:'#ffce55' },
  KJR: { label:'Klubbrekord · Junior', color:'#53e7b6' },
  SJR: { label:'Svenskt juniorrekord', color:'#8ac8ff' },
  SR:  { label:'Svenskt rekord', color:'#ffdf52' },
  NR:  { label:'Nordiskt rekord', color:'#41e6fb' },
  ER:  { label:'Europarekord', color:'#bfabff' },
  VR:  { label:'Världsrekord', color:'#ff8092' },
}
export const levels=Object.keys(recordLevels)
export const classes=['Dam','Herr']
export const recordId=(code,category,level)=>[code,category,level].join('|')
export const recordEvents=Object.fromEntries([25,50].flatMap(pool=>[
  ...eventChoices(pool),{relay:true,distance:200,stroke:'freestyle'},
].map(event=>{
  const code=pool+'-'+eventCode(event)
  return [code,{...event,code,pool,meters:event.distance*(event.relay?4:1),label:eventLabel(event)}]
})))

export function recordSlot(id){
  const [code,category,level]=id.split('|')
  if(!Object.hasOwn(recordEvents,code)||!classes.includes(category)||!levels.includes(level)||
    recordId(code,category,level)!==id)return null
  return {event:recordEvents[code],category,level}
}

// Times and cumulative wall touches are hundredths. No conversions across courses.
export function parseRecordTime(s){
  if(typeof s!=='string')return null
  const m=s.trim().match(/^(?:(\d{1,2}):)?(\d{1,2})(?:[,.](\d{1,2}))?$/)
  if(!m||(m[1]&&Number(m[2])>=60))return null
  return (Number(m[1]||0)*60+Number(m[2]))*100+Number((m[3]||'').padEnd(2,'0'))||null
}

export function recordSplits(s){
  return s?.trim()?s.trim().split(/\s*\|\s*|\s+/).map(parseRecordTime):[]
}

const text=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s)
const swedishDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'})
export function rowError(event,row){
  if(!row||typeof row!=='object'||Array.isArray(row)||
    Object.keys(row).some(k=>!['time','holder','date','meet','splits'].includes(k))||
    !text(row.time,10)||!text(row.holder,70)||!text(row.date,10)||!text(row.meet,100)||!text(row.splits,600))
    return 'Kontrollera fälten och textlängderna.'
  const total=parseRecordTime(row.time)
  if(!total||total<event.meters*25||total>event.meters*600)return 'Kontrollera sluttiden. Använd t.ex. 58,24 eller 1:02,35.'
  if(row.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.date))||
    new Date(row.date).toISOString().slice(0,10)!==row.date||row.date<'1800-01-01'||
    row.date>swedishDate.format(new Date())))return 'Ange ett giltigt rekorddatum fram till idag.'
  const marks=recordSplits(row.splits)
  const step=event.meters/(marks.length+1)
  if(marks.length&&(step%event.pool||marks.some((t,i)=>!t||t<=(marks[i-1]||0)||t>=total)))
    return 'Ange stigande passeringstider med jämna avstånd vid väggarna. Utelämna sluttiden.'
  return ''
}

export function recordBookError(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return 'Ogiltig rekordlista.'
  if(new TextEncoder().encode(JSON.stringify(value)).length>220000)return 'Rekordlistan är för stor.'
  for(const [id,row] of Object.entries(value)){
    const slot=recordSlot(id)
    if(!slot)return 'Okänd gren, bassäng, klass eller rekordtyp.'
    if(row===null)continue // explicit suppression of a reference in the snapshot
    const error=rowError(slot.event,row)
    if(error)return [slot.event.label,slot.event.pool+' m',slot.category,slot.level,error].join(' · ')
  }
  return ''
}

export const emptyRecord={time:'',holder:'',date:'',meet:'',splits:''}
export function editFields(row){
  return row?{time:kmTime(row.total),holder:row.holder,date:row.date,meet:row.meet,splits:row.splits.map(kmTime).join(' | ')}:emptyRecord
}
