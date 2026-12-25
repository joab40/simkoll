import { eventChoices, eventCode } from './legends-km-engine.js'

export const screens={
  home:'Simhallen',studio:'Avatarstudion',bag:'Simväskan',create:'Bygger avatar',
  club:'Klubbrummet',calendar:'Mina starter',team:'Övningslag',relay:'Lagkapp',start:'Startträning',
  special:'Specialträning',center:'Träningscenter',shop:'Simbutiken',academy:'Startakademin',progress:'Min utveckling',
  records:'Mina PB',trial:'Testlopp',tour:'Sverigetouren',racing:'Lopp i 3D',
}
export const refreshMs=30000
export const eventsByKey=Object.fromEntries([25,50].flatMap(pool=>eventChoices(pool)
  .filter(e=>!e.relay).map(e=>[pool+'-'+eventCode(e),{pool,distance:e.distance,stroke:e.stroke}])))

// A shared record can have several holders. Private practice times never
// affect the club list, even when the swimmer shows their PB to a coach.
export function clubRecords(people){
  const records={}
  for(const person of people){
    for(const row of person.results){
      if(row.source==='Testlopp')continue
      const old=records[row.key]
      if(old&&old.total<row.total)continue
      const record=old?.total===row.total?old:{key:row.key,total:row.total,holders:[]}
      record.holders.push({nickname:person.nickname,date:row.date,source:row.source,...(row.simulated&&{simulated:true})})
      records[row.key]=record
    }
  }
  return Object.keys(eventsByKey).flatMap(key=>records[key]||[])
}

export function personalBests(rows){
  const best=new Map()
  for(const row of rows){
    if(!Object.hasOwn(eventsByKey,row.key)||!Number.isSafeInteger(row.total)||row.total<=0)continue
    const old=best.get(row.key)
    if(!old||row.total<old.total||row.total===old.total&&row.date<old.date)best.set(row.key,row)
  }
  return Object.keys(eventsByKey).flatMap(key=>best.get(key)||[])
}
