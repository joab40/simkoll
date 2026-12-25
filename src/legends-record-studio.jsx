import React,{useState} from 'react'
import { editFields, recordBookError, recordEvents, recordId, recordSlot, recordLevels, rowError } from '../shared/legends-record-book.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { useStudioEditor, StudioBar } from './legends-studio-editor.jsx'
import { RecordFilters, RecordListButtons, RecordDetail, recordRows } from './legends-record-book.jsx'
import { lookupRecord } from './legends-arena/records.js'
import { downloadTemplate,readRecords } from './legends-record-import.js'
import './legends-record-studio.css'

const original={}
function ImportRecords({editor,select}){
  const [lines,setLines]=useState(null)
  const [message,tell]=useState('')
  const [reading,wait]=useState(false)
  const {value,busy,change}=editor
  async function load(e){
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    tell('');setLines(null);wait(true)
    try{setLines(await readRecords(file))}
    catch(error){tell(error.message||'Kunde inte läsa filen.')}
    finally{wait(false)}
  }
  const ids=Object.keys(lines||{})
  const proposal=lines&&{...value,...lines}
  const error=proposal&&recordBookError(proposal)
  return <details className="rc-import">
    <summary>Importera tider eller hämta Excel-mall</summary>
    <p>Mallen innehåller klubbens aktuella utkast för senior (KR) och junior (KJR). Fyll i tid som 1:02,35 och datum som ÅÅÅÅ-MM-DD. Tomma rader lämnar befintliga rekord orörda.</p>
    <p>För andra rekord kan du ändra koden till SJR, SR, NR, ER eller VR. Ange en tid per gren, klass, bassäng och kod. Använd fliken längst till vänster eller en semikolonseparerad CSV-fil.</p>
    <div className="rc-file">
      <button type="button" disabled={busy||reading} onClick={()=>downloadTemplate(value).catch(()=>tell('Kunde inte hämta mallen.'))}>Hämta Excel-mall ↓</button>
      <input type="file" accept=".xlsx,.csv" aria-label="Välj rekordfil" disabled={busy||reading} onChange={load}/>
    </div>
    {message&&<p role="status">{message}</p>}
    {reading&&<p role="status">Läser filen…</p>}
    {lines&&<>
      <h3>{ids.length===1?'En tid':ids.length+' tider'} att granska</h3>
      <div className="rc-preview">
        {ids.map(id=>{
          const {event,category,level}=recordSlot(id)
          const old=lookupRecord(event.code,category,level,value)
          const row=lines[id]
          return <div key={id}><b>{level} · {category} · {event.label} · {event.pool} m bassäng</b>
            <span>{[row.holder,row.date,row.meet,row.splits].filter(Boolean).join(' · ')}</span>
            <strong>{kmTime(old?.total)} → {row.time}</strong></div>
        })}
      </div>
      {error&&<p role="alert">{error}</p>}
      <div className="rc-file">
        <button type="button" disabled={busy} onClick={()=>setLines(null)}>Avbryt import</button>
        <button type="button" className="rb-gold" disabled={busy||!!error} onClick={()=>{
          change(proposal)
          const {event,category,level}=recordSlot(ids[0])
          select({code:event.code,category,level})
          tell((ids.length===1?'En tid inläst.':ids.length+' tider inlästa.')+' Spara utkast eller publicera när allt stämmer.')
          setLines(null)
        }}>Lägg in i utkast</button>
      </div>
    </>}
  </details>
}

export default function RecordStudio(){
  const editor=useStudioEditor('records',original)
  const {value,live,change,busy}=editor
  const [selection,select]=useState({code:'25-100-freestyle',category:'Dam',level:'KR'})
  const [preview,show]=useState(false)
  const {code,category,level}=selection
  const event=recordEvents[code]
  const key=recordId(code,category,level)
  const items=recordRows(selection,value)
  const row=items.find(r=>r.id===level)
  const current=lookupRecord(code,category,level,live)
  const base=lookupRecord(code,category,level)
  const fields=value[key]||editFields(row.total?row:null)
  const update=(name,text)=>change({...value,[key]:{...fields,[name]:text}},key+name)
  const restore=()=>{
    const next={...value}
    delete next[key]
    change(next)
  }
  const problem=recordBookError(value)
  const invalid=value[key]&&rowError(event,fields)
  const count=Object.keys(value).filter(k=>value[k]&&['KR','KJR'].includes(recordSlot(k).level)).length
  return <section className="rb-shell rc-shell" aria-label="Rekordcentralen">
    <header className="rc-title">
      <div><small>SWIM LEGENDS · TRÄNARVY</small><h2>Rekordcentralen</h2>
        <p>{count} klubbrekord i utkastet · Kortbana och långbana</p></div>
      <button type="button" disabled={!!invalid} onClick={()=>show(!preview)}>{preview?'Till redigering':'Förhandsvisa utkast →'}</button>
    </header>
    <StudioBar editor={editor} problem={problem}/>
    {!preview&&<ImportRecords editor={editor} select={select}/>}
    <RecordFilters {...{selection,select,changes:value}} locked={busy||!!invalid}/>
    <div className="rb-grid">
      <div><h3>{preview?'Utkast':'Välj rekord'} · {event.label}</h3>
        <RecordListButtons items={items} selected={level} choose={level=>select({...selection,level})} disabled={busy||!!invalid}/>
        <p>KR och KJR visas som Klubbrekord. Spelresultat och personbästan räknas separat.</p>
      </div>
      {preview?<RecordDetail event={event} row={row}/>:<fieldset disabled={busy} className="rc-editor" style={{'--rk':row.color}}>
        <div className="rb-kicker"><i/>{recordLevels[level].label}</div>
        <h3>{event.label} · {category} · {event.pool} m bassäng</h3>
        <p>I spelet nu · {kmTime(current?.total)} {current?.holder}
          {current?.url&&<> · <a href={current.url} target="_blank" rel="noreferrer">{current.source} ↗</a></>}</p>
        <div className="rc-pair">
          <label>Rekordtid<input value={fields.time} placeholder="1:02,35" maxLength={10} onChange={e=>update('time',e.target.value)}/></label>
          <label>Rekorddatum<input type="date" value={fields.date} onChange={e=>update('date',e.target.value)}/></label>
        </div>
        <label>{event.relay?'Lag':'Rekordhållare'}<input value={fields.holder} placeholder="Valfritt visningsnamn" maxLength={70} onChange={e=>update('holder',e.target.value)}/></label>
        <label>Tävling och ort<input value={fields.meet} placeholder="Valfritt" maxLength={100} onChange={e=>update('meet',e.target.value)}/></label>
        {event.meters>event.pool&&<label>Mellantider<input value={fields.splits} placeholder={event.meters/event.pool>=4?'14,12 | 29,80 | 45,62':'29,80'} maxLength={600} onChange={e=>update('splits',e.target.value)}/>
          <small>Ange passeringar från start med jämna avstånd. Utelämna sluttiden. Utan mellantider används snittfart.</small></label>}
        {invalid&&<small role="alert">{invalid}</small>}
        <small>Alla uppgifter visas för spelarna när du publicerar. Lämna namnet tomt för en anonym tid.</small>
        <div className="rc-file">
          <button type="button" disabled={!Object.hasOwn(value,key)} onClick={restore}>{base?'Återställ källtiden':'Rensa fälten'}</button>
          {base&&<button type="button" disabled={value[key]===null} onClick={()=>change({...value,[key]:null})}>Dölj tiden</button>}
        </div>
      </fieldset>}
    </div>
  </section>
}
