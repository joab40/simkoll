import React, {useState} from 'react'
import {createPortal} from 'react-dom'
import {evaluationRoles, minimumAnswers} from '../shared/evaluation.js'
import {makeTickets} from './evaluation-tickets.js'
import {evaluationDate} from './evaluation-request.js'

const plusDays=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10)
function TicketSheets({sheets,until}) {
  return createPortal(<div className="ev-slips">
    {sheets.map(({role,codes})=><section key={role}>
      {codes.map(code=><div key={code}>
        <strong>Simkoll · {evaluationRoles[role]}</strong>
        <span>{location.host}/utvardering.html</span>
        <b>{code.match(/.{4}/g).join('-')}</b>
        <span>Frivilligt · Svara senast {evaluationDate(until)}</span>
        <span>Behåll koden för dig själv.</span>
      </div>)}
    </section>)}
  </div>,document.body)
}

export default function Launch({state,busy,save,cancel}) {
  const {today,groups,rounds}=state
  const [values,set]=useState({from:'',to:today,until:plusDays(today,9),groups:[]})
  const [sizes,resize]=useState({swimmer:34,coach:4})
  const [codes,store]=useState(null)
  const [making,prepare]=useState(false)
  const [error,setError]=useState('')
  const [printed,print]=useState(false)
  const [confirmed,confirm]=useState(false)
  const fields=[['from','Testperiod från',undefined,today],['to','Testperiod till',values.from,today],
    ['until','Sista svarsdag',today,plusDays(today,90)]]
  async function generate(e) {
    e.preventDefault()
    if (busy||making||codes) return
    prepare(true);setError('')
    try {store(await makeTickets(sizes))}
    catch {setError('Koderna gick inte att skapa. Kontrollera att du använder en säker anslutning och försök igen.')}
    finally {prepare(false)}
  }
  return <form className="ev-panel ev-launch" onSubmit={generate}>
    <h3>{codes?'Skriv ut och kontrollera koderna':'Förbered testperiodens enkät'}</h3>
    <p>En kod per person. Antalet koder blir underlaget för svarsfrekvensen. Kontrollera antalet i båda rollerna före utskrift.</p>
    <fieldset disabled={making||busy||!!codes}>
      <div className="ev-dates">{fields.map(([id,label,min,max])=><label key={id}>{label}
        <input type="date" required min={min} max={max} value={values[id]}
          onChange={e=>set({...values,[id]:e.target.value})}/></label>)}</div>
      <div className="ev-pair">{Object.entries(evaluationRoles).map(([role,label])=><label key={role}>{label}
        <input type="number" step="1" min={minimumAnswers[role]} max={300} required value={sizes[role]}
          onChange={e=>resize({...sizes,[role]:e.target.value})}/></label>)}</div>
      <h4>Grupper för användningsstatistiken</h4>
      <p>Välj pilotgrupperna. Deras aktivitet räknas ihop för hela testperioden, separat från enkäten. Lämna tomt för en rapport med enbart enkätsvar.</p>
      <div className="ev-actions">{groups.map(g=><label key={g.id} className="ev-check">
        <input type="checkbox" checked={values.groups.includes(g.id)} onChange={e=>set({...values,
          groups:e.target.checked?[...values.groups,g.id]:values.groups.filter(id=>id!==g.id)})}/>{g.name}
      </label>)}</div>
    </fieldset>
    {codes && <>
      <TicketSheets sheets={codes.sheets} until={values.until}/>
      <p>Koderna kan bara skrivas ut här och nu. Klipp isär, blanda inom varje roll och låt alla dra en lapp utan namnlista. Dela ut först när enkäten är öppen.</p>
      <button type="button" className="ev-btn" disabled={busy} onClick={()=>{print(true);window.print()}}>Skriv ut kodlappar</button>
      <p>Efter öppning syns en länk på startsidorna. Endast den som fått en kod kan svara. Inga mejl eller pushnotiser skickas.</p>
      <label className="ev-check"><input type="checkbox" disabled={!printed||busy} checked={confirmed} onChange={e=>confirm(e.target.checked)}/>
        Jag har sparat kodlapparna och vill öppna enkäten nu.</label>
    </>}
    {error&&<p role="alert">{error}</p>}
    <div className="ev-actions"><button className="ev-btn" type="button" disabled={busy||making} onClick={cancel}>Avbryt</button>
      {codes ? <button className="ev-cta" type="button" disabled={busy||!confirmed||!printed}
        onClick={()=>save('open',{...values,tickets:codes.tickets,id:rounds[0]?.id??null,confirm:true})}>Öppna enkäten nu</button>
        : <button className="ev-cta" type="submit" disabled={busy||making}>Skapa kodlappar</button>}
    </div>
  </form>
}
