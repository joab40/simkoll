import { classes, levels, recordEvents, recordId, rowError, recordBookError } from '../shared/legends-record-book.js'
import { kmTime } from '../shared/legends-km-engine.js'

const headers=['Bassäng','Klass','Gren','Rekord','Tid','Namn','Datum','Tävling','Mellantider']
const events=Object.values(recordEvents)
const norm=s=>String(s??'').trim().toLowerCase().replace(/×/g,'x').replace(/\s/g,'')
export function clubTemplate(value){
  const rows=[headers]
  for(const event of events)for(const category of classes)for(const level of ['KR','KJR']){
    const row=value[recordId(event.code,category,level)]
    rows.push([event.pool,category,event.label,level,row?.time||'',row?.holder||'',row?.date||'',row?.meet||'',row?.splits||''])
  }
  return rows
}

export function importRows(rows){
  const [header,...rest]=rows
  if(!header||headers.some((name,i)=>norm(header[i])!==norm(name)))throw new Error('Använd kolumnerna från Excel-mallen i samma ordning.')
  const added={}
  rest.forEach((cells,i)=>{
    const fail=text=>{throw new Error('Rad '+(i+2)+' · '+text)}
    const [pool,sex,discipline,type,rawTime,holder,date,meet,splits]=Array.from({length:headers.length},(_,j)=>String(cells[j]??'').trim())
    if(!rawTime){
      if(holder||date||meet||splits)fail('Sluttid saknas.')
      return
    }
    const category=classes.find(c=>[c,c==='Dam'?'Damer':'Herrar'].map(norm).includes(norm(sex)))
    const event=events.find(e=>e.pool===Number(norm(pool).replace(/m$/,''))&&norm(e.label)===norm(discipline))
    const level=type.toUpperCase()
    if(!event||!category||!levels.includes(level))fail('Kontrollera bassäng, klass, gren och rekordtyp.')
    const key=recordId(event.code,category,level)
    if(added[key])fail('Dubblett i samma klass, gren, bassäng och rekordtyp.')
    // Excel stores clock times as a fraction of a day. CSV values stay text.
    const time=typeof cells[4]==='number'&&cells[4]>0&&cells[4]<1?kmTime(Math.round(cells[4]*8640000)):rawTime
    const row={time,holder,date,meet,splits}
    const problem=rowError(event,row)
    if(problem)fail(problem)
    added[key]=row
  })
  if(!Object.keys(added).length)throw new Error('Fyll i minst en tid i mallen.')
  const problem=recordBookError(added)
  if(problem)throw new Error(problem)
  return added
}

export async function readRecords(file){
  if(file.size>1024*1024||!/\.(xlsx|csv)$/i.test(file.name))throw new Error('Välj en Excel- eller CSV-fil på högst 1 MB.')
  const {read,utils,SSF}=await import('xlsx')
  const csv=/\.csv$/i.test(file.name)
  const book=read(csv?await file.text():await file.arrayBuffer(),{...(csv&&{type:'string',FS:';'}),raw:true,sheets:0,sheetRows:702})
  const sheet=book.Sheets[book.SheetNames[0]]
  if(!sheet?.['!ref'])throw new Error('Första bladet är tomt.')
  const range=utils.decode_range(sheet['!fullref']||sheet['!ref'])
  if(range.e.r>700||range.e.c>20)throw new Error('Använd mallen och högst 700 rader.')
  const rows=utils.sheet_to_json(sheet,{header:1,defval:'',blankrows:true})
  for(const row of rows)if(typeof row[6]==='number')row[6]=SSF.format('yyyy-mm-dd',row[6],{date1904:book.Workbook?.WBProps?.date1904})
  return importRows(rows)
}

export async function downloadTemplate(value){
  const {utils,writeFile}=await import('xlsx')
  const sheet=utils.aoa_to_sheet(clubTemplate(value))
  sheet['!cols']=[12,10,26,10,14,30,16,34,50].map(wch=>({wch}))
  // Keep the text entered by a coach intact, including leading zeroes.
  for(const [cell,item] of Object.entries(sheet))if(/^[EI]\d+$/.test(cell))item.z='@'
  const book=utils.book_new()
  utils.book_append_sheet(book,sheet,'Klubbrekord')
  writeFile(book,'Klubbrekord.xlsx')
}
