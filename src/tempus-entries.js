import { normalizeLicense } from '../shared/competition-license.js'

const tidy = s => String(s || '').replace(/\s+/g,' ').trim()
const attr = (node,key) => tidy(node?.getAttribute(key))
const teamName = value => tidy(value).match(/\blag\s*(\d+)\s*$/i)?.[1] || tidy(value)
const time = value => !value || /^(NT|00:00:00\.00)$/i.test(value) ? '' : value.replace(/^00:(?=\d\d:)/,'')
const pool = course => ({SCM:'25 m',LCM:'50 m',SCY:'25 yd'})[course] || ''
const fail = message => { throw new Error(message) }
export const nameKey = name => tidy(name).normalize('NFC').toLocaleLowerCase('sv').replace(/[,.-]/g,' ').split(/\s+/).filter(Boolean).sort().join(' ')

function finish(meta, events, people) {
  const swimmers = [...people].filter(p=>p.starts.length)
  if (!meta.title || !swimmers.length || !events.size) fail('Inga anmälda starter hittades. Välj Tempus anmälningsfil för en klubb.')
  if (new Set([...events.values()].map(e=>e.no)).size !== events.size) fail('Flera grenar har samma nummer. Kontrollera grenprogrammet.')
  return {...meta, events:[...events.values()].sort((a,b)=>a.no-b.no), swimmers}
}

export function parseLef(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) fail('Filen innehåller otillåtna XML-deklarationer.')
  const doc = new DOMParser().parseFromString(xml,'application/xml')
  if (doc.querySelector('parsererror') || doc.querySelectorAll('MEET').length!==1 || doc.querySelectorAll('CLUB').length!==1)
    fail('Välj en LEF-fil med en tävling och en klubb.')
  const meet = doc.querySelector('MEET')
  const events = new Map(), people = new Map(), days = []
  for (const session of meet.querySelectorAll('SESSION')) {
    const day = attr(session,'date')
    days.push(day)
    for (const e of session.querySelectorAll('EVENT')) {
      const style=e.querySelector('SWIMSTYLE'), id=attr(e,'eventid')
      const legs=Number(attr(style,'relaycount')||1)
      if (!id || events.has(id) || !style) fail('Kontrollera grenarna i LEF-filen.')
      const stroke = ({FREE:'frisim',BACK:'ryggsim',BREAST:'bröstsim',FLY:'fjärilsim',MEDLEY:'medley'})[attr(style,'stroke')]
      events.set(id,{no:Number(attr(e,'number')),session:attr(session,'number'),day,legs,
        label:attr(style,'name') || (legs>1 ? legs+'×' : '')+attr(style,'distance')+' m '+(stroke||attr(style,'stroke'))})
    }
  }
  function entry(row,team='',leg=0) {
    const event=events.get(attr(row,'eventid'))
    if (!event || Boolean(team)!==(event.legs>1) || leg>event.legs) fail('En start saknar giltigt grennummer eller lag.')
    return {no:event.no,time:time(attr(row,'entrytime')),pool:pool(attr(row.querySelector(':scope > MEETINFO'),'course')),team,leg}
  }
  for(const a of meet.querySelectorAll('ATHLETE')) {
    const id=attr(a,'athleteid')
    if(!id || people.has(id)) fail('Kontrollera simmarnas id i filen.')
    people.set(id,{name:tidy(attr(a,'firstname')+' '+attr(a,'lastname')),license:normalizeLicense(attr(a,'license')),
      starts:Array.from(a.querySelectorAll('ENTRY'), row=>entry(row))})
  }
  let emptyTeams=0
  for(const relay of meet.querySelectorAll('RELAY')) for (const row of relay.querySelectorAll('ENTRY')) {
    const team=teamName(attr(relay,'name'))
    const positions=row.querySelectorAll('RELAYPOSITION')
    if(!positions.length) emptyTeams++
    for(const pos of positions) {
      const person=people.get(attr(pos,'athleteid')), leg=Number(attr(pos,'number'))
      if (!person || !team || !leg) fail('En lagkappssträcka saknar lag, simmare eller ordning.')
      person.starts.push(entry(row,team,leg))
    }
  }
  days.sort()
  return finish({title:attr(meet,'name'),city:attr(meet,'city'),course:pool(attr(meet,'course')),start:days[0],end:days.at(-1),source:'lef',emptyTeams},events,people.values())
}

// Preserve column positions (including indented relay members) across page breaks.
export function parseTempusRows(rows) {
  const text = row => tidy(row.map(cell=>cell.text).join(' '))
  const header = rows.find(row=>text(row).includes('Grennr') && text(row).includes('Grennamn'))
  if (!header || !rows.some(row=>/^Anmälda simmare/i.test(text(row)))) fail('Välj Tempus text-PDF ”Anmälda simmare”. Skannade sidor kan inte läsas här.')
  const columns = ['Namn','Född','Grennr','Grennamn','Anmälningstid','Bassäng','Nivå'].map(label=>header.find(c=>c.text===label)?.x)
  if(columns.some(x=>x==null)) fail('Kolumnerna i PDF-filen känns inte igen.')
  const location=text(rows[1]).match(/^(.*?),\s*(\d{4}-\d\d-\d\d)/)
  const people=new Map(),events=new Map()
  let owner, relay
  function person(name,year) {
    const key=nameKey(name)+'|'+year
    if(!people.has(key))people.set(key,{name,license:'',starts:[]})
    return people.get(key)
  }
  for(const row of rows.slice(rows.indexOf(header)+1)) {
    const cells=columns.map((x,i)=>text(row.filter(c=>c.x>=x-3 && c.x<(columns[i+1]??Infinity)-3)))
    const [name,year,number,label,seed,course]=cells
    if(number==='Grennr') continue
    const no=Number(number)
    if(no && label) {
      const legs=Number(label.match(/^(\d+)\s*[x×]/i)?.[1]||1)
      const event={no,label,legs,session:'',day:''}
      if(events.has(no) && events.get(no).label!==label)fail('Olika grenar har samma nummer i PDF-filen.')
      events.set(no,event)
      const start={no,time:time(seed),pool:course.replace(/^(\d+)m$/,'$1 m'),team:'',leg:0}
      if(legs>1) {
        if(!name)fail('Lagnamn saknas i PDF-filen.')
        relay={...start,team:teamName(name)}
        owner=null
      } else {
        relay=null
        if(name) {
          owner=person(name,year)
          if(owner.individual)fail('Två simmare har samma namn och födelseår. Använd LEF för säker matchning.')
          owner.individual=true
        }
        if(!owner)fail('En gren saknar simmare i PDF-filen.')
        owner.starts.push(start)
      }
    } else if (relay && name && /^\d{4}$/.test(year)) {
      if(++relay.leg>events.get(relay.no).legs)fail('Kontrollera sträckordningen i PDF-filen.')
      person(name,year).starts.push({...relay})
    } else if(number || label || seed || year) fail('En rad kunde inte läsas. Kontrollera PDF-filen eller välj LEF.')
  }
  return finish({source:'pdf',title:text(rows[0]),city:location?.[1]||'',start:location?.[2]||'',end:location?.[2]||'',course:''},events,people.values())
}

export async function readEntries(file) {
  if(!file || file.size>12000000) fail('Välj en fil under 12 MB.')
  if(/\.lef$/i.test(file.name))return parseLef(await file.text())
  if(!/\.pdf$/i.test(file.name))fail('Välj LEF eller PDF.')
  const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc=(await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true})
  try {
    const doc=await task.promise
    if(doc.numPages>100)fail('Välj en fil på högst 100 sidor.')
    const rows=[]
    for(let i=1;i<=doc.numPages;i++){
      const page=await doc.getPage(i), lines=new Map()
      for(const item of (await page.getTextContent()).items){
        if(!item.str?.trim())continue
        const y=Math.round(item.transform[5])
        if(!lines.has(y))lines.set(y,[])
        lines.get(y).push({x:item.transform[4],text:tidy(item.str)})
      }
      if(!lines.size)fail('En sida saknar text. Använd LEF i stället.')
      for(const y of [...lines.keys()].sort((a,b)=>b-a))rows.push(lines.get(y).sort((a,b)=>a.x-b.x))
      page.cleanup()
    }
    return parseTempusRows(rows)
  } finally { await task.destroy() }
}
