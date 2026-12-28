import { isTimeDate, parseTrainingTime } from './swim-times.js'
import { racePool } from './flight-record.js'

export const qualificationClasses = standards => [...new Set(standards.filter(s=>!s.event.includes('×')).map(s=>s.category))]

const strokes = new Map([
  ['frisim',['frisim','fri','fritt','fr','freestyle']],
  ['ryggsim',['ryggsim','rygg','ry','backstroke']],
  ['bröstsim',['bröstsim','bröst','br','breaststroke']],
  ['fjärilsim',['fjärilsim','fjärilssim','fjäril','fj','butterfly']],
  ['medley',['medley','individuell medley','individual medley','im']],
].flatMap(([name,aliases])=>aliases.map(alias=>[alias,name])))

export function raceName(value) {
  const match = String(value || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g,' ')
    .match(/^(?:(\d{1,2}) ?[x×] ?)?(\d{2,4}) *(.+)$/)
  if (!match) return ''
  const [,legs,distance,raw] = match
  const stroke = strokes.has(raw) ? raw : raw.replace(/^(?:meter|m) */, '')
  const label = stroke==='im' && legs ? 'IM' : strokes.get(stroke)
  if (!label || Number(distance)===0 || (legs && Number(legs)<2)) return ''
  return (legs ? legs+'×' : '')+Number(distance)+' m '+label
}

export function checkedMeet(input) {
  const title = typeof input?.title==='string' && input.title.trim()
  const {season,starts,ends,standards} = input || {}
  if (!title || title.length>120 || !Number.isInteger(season) || season<2000 || season>2100) throw new Error('Ange tävlingens namn och år.')
  if (!isTimeDate(starts) || !isTimeDate(ends) || starts>ends || ends.slice(0,4)>String(season)) throw new Error('Kontrollera kvalperiodens start och slut.')
  if (!Array.isArray(standards) || !standards.length || standards.length>1200) throw new Error('Ange 1–1 200 kvaltider.')
  const seen = new Set()
  const rows = standards.map((row,i)=>{
    const event = raceName(row?.event)
    const category = typeof row?.category==='string' && row.category.trim()
    const pool = racePool(row?.pool)
    const time = parseTrainingTime(row?.time)
    if (!category || category.length>60 || !pool || !event || !time || !/^(?:\d{1,2}:)?\d{1,3}[.,]\d{2}$/.test(String(row.time).trim())) {
      throw new Error('Kontrollera klass, gren, bassäng och tid på rad '+(i+1)+'. Ange hundradelar, t.ex. 1:02,35.')
    }
    const key = [category.toLowerCase(),event,pool].join('|')
    if (seen.has(key)) throw new Error('Dubbel kvaltid på rad '+(i+1)+'. Kontrollera klass, gren och bassäng.')
    seen.add(key)
    return {category,event,pool,time}
  })
  if (!qualificationClasses(rows).length) throw new Error('Minst en individuell gren behövs.')
  return {title,season,starts,ends,standards:rows}
}

// The results browser and Kvalkollen use the same timed finishes.
export function tempusRaceTime(result) {
  if (result.source !== 'tempus' || !isTimeDate(result.result_date) || /^(?:dsq|dns|dq|disk)/i.test(result.swim_time || '')) return null
  const time = result.result_time == null ? parseTrainingTime(result.swim_time) : Number(result.result_time)
  return Number.isSafeInteger(time) && time > 0 ? time : null
}

// Compare like courses in integer hundredths. A swimmer qualifies once per event,
// even if they beat both standards. Keep each course for the drill-down.
export function compareQualification(meet, category, results) {
  const personal = new Map(), period = new Map()
  for (const result of results) {
    const event = raceName(result.event)
    const pool = racePool(result.pool)
    const time = tempusRaceTime(result)
    if (!pool || !event || !time) continue
    const key = event+'|'+pool
    const race = {time,date:result.result_date,meet:result.competition_name}
    // Keep the first date a PB was set, even if it was equalled during qualifying.
    const pb = personal.get(key)
    if (!pb || time < pb.time || (time === pb.time && race.date < pb.date)) personal.set(key,race)
    if (race.date < meet.starts || race.date > meet.ends) continue
    if (!period.has(key) || period.get(key).time > time) period.set(key,race)
  }
  const events = new Map()
  for (const s of meet.standards) {
    if (s.category!==category || s.event.includes('×')) continue
    const key = s.event+'|'+s.pool
    const result = period.get(key)
    const diff = result ? result.time-s.time : null
    if (!events.has(s.event)) events.set(s.event,[])
    events.get(s.event).push({pool:s.pool,limit:s.time,result,diff,pb:personal.get(key)})
  }
  return [...events].map(([event,courses])=>{
    const candidates = courses.filter(c=>c.result).sort((a,b)=>a.diff/a.limit-b.diff/b.limit)
    const top = candidates[0]
    const status = !top ? 'missing' : top.diff<=0 ? 'qualified' : top.diff*100<=top.limit*3 ? 'near' : 'outside'
    return {event,status,top,courses}
  })
}
