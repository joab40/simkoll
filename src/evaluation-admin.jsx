import React, { useEffect, useRef, useState } from 'react'
import { evaluationNotes, evaluationRoles, evaluationVersion } from '../shared/evaluation.js'
import { evaluationDate, loadEvaluation, saveEvaluation } from './evaluation-request.js'
import { EvaluationDialog } from './evaluation-survey.jsx'
import EvaluationReport, { Participation } from './evaluation-report.jsx'
import { sampleReport, sampleRound } from './evaluation-example.js'
import Launch from './evaluation-launch.jsx'
import './evaluation-admin.css'

const period = r => evaluationDate(r.from)+' – '+evaluationDate(r.to)

function ConfirmButton({title,warning,disabled,onConfirm}) {
  const [open,ask]=useState(false)
  return open ? <div className="ev-warning"><p>{warning}</p>
    <div className="ev-actions"><button className="ev-btn" disabled={disabled} onClick={()=>ask(false)}>Avbryt</button>
      <button className="ev-btn ev-danger" disabled={disabled} onClick={onConfirm}>Ja, {title.toLocaleLowerCase('sv-SE')}</button></div>
  </div> : <button className="ev-btn" disabled={disabled} onClick={()=>ask(true)}>{title}</button>
}

function ClosedRound({code,round}) {
  const [report,setReport]=useState(null)
  const [notes,setNotes]=useState({})
  const [comments,showComments]=useState(null)
  const [error,setError]=useState('')
  const [saved,notice]=useState('')
  const [busy,working]=useState(false)
  const [retry,refresh]=useState(0)
  useEffect(()=>{
    let current=true
    loadEvaluation(code,'report',round.id).then(data=>{
      if(current && data.id===round.id) {setReport(data);setNotes(data.notes)}
    }).catch(e=>{if(current)setError(e.message)})
    return ()=>{current=false}
  },[code,round.id,retry])
  async function act(action) {
    if (busy) return
    working(true);setError('');notice('')
    try {
      if (action==='comments') {
        showComments((await loadEvaluation(code,'comments',round.id)).comments)
      } else {
        const payload={id:round.id,version:round.version}
        if (action==='purge') {
          await saveEvaluation(code,action,{...payload,confirm:true})
          showComments(null);setReport({...report,removed:true})
          notice('Fritexten är raderad. Statistiken finns kvar.')
        } else {
          await saveEvaluation(code,action,{...payload,revision:report.revision,notes})
          setReport({...report,notes,revision:report.revision+1})
          notice('Bedömningen har sparats i styrelseunderlaget.')
        }
      }
    } catch(e) {setError(e.message)}
    finally {working(false)}
  }
  if (!report) return error ? <div className="ev-panel"><p role="alert">{error}</p><button className="ev-btn" onClick={()=>{setError('');refresh(retry+1)}}>Försök igen</button></div>
    : <p role="status">Hämtar rapport…</p>
  const dirty=evaluationNotes.some(([id])=>(notes[id]||'')!==(report.notes[id]||''))
  return <>
    <div className="ev-panel ev-editor">
      <details onToggle={e=>{if(!e.currentTarget.open)showComments(null)}}>
        <summary>Kommentarer till superadmin</summary>
        <p>Fritext från simmare och tränare visas separat när minst fem simmare respektive tre tränare har svarat. Texten kan ändå avslöja vem som skrev den. Ta bara med granskade teman i rapporten.</p>
        {report.removed ? <p>Fritexten har raderats.</p> : <>
          {comments===null ? <button className="ev-btn" disabled={busy} onClick={()=>act('comments')}>Läs kommentarer</button> :
            comments.length===0 ? <p>Inga kommentarer att visa.</p> :
              Object.entries(evaluationRoles).map(([role,label])=>[21,22,23].map(question=>{
                const items=comments.filter(c=>c.role===role && c.question===question)
                return items.length>0 && <section key={role+question}><h4>{label} · {['Det som fungerade','Förbättringar','Det som saknas'][question-21]}</h4>
                  {items.map((c,i)=><p className="ev-comment" key={i}>{c.text}</p>)}</section>
              }))}
          <div className="ev-actions"><ConfirmButton title="Radera fritext" disabled={busy}
            warning="Radera alla fritextsvar för båda rollerna i denna enkät? Det går inte att ångra. Siffrorna och klubbens bedömning sparas."
            onConfirm={()=>act('purge')}/></div>
        </>}
      </details>
      <details>
        <summary>Komplettera styrelseunderlaget</summary>
        <p>Sammanfatta teman utan namn, citat eller personuppgifter. De här texterna syns i rapporten när du sparar.</p>
        <div className="ev-pair">{evaluationNotes.map(([id,label])=><label key={id}>{label}
          <textarea maxLength={300} disabled={busy} rows={4} value={notes[id]||''}
            onChange={e=>{notice('');setNotes({...notes,[id]:e.target.value})}}/></label>)}</div>
        <button className="ev-cta" disabled={!dirty||busy} onClick={()=>act('notes')}>Spara bedömning</button>
      </details>
      {dirty && <p>Ändringarna är inte sparade och saknas i utskriften.</p>}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">{saved}</p>}
    </div>
    <EvaluationReport round={round} report={report}/>
  </>
}

export default function EvaluationAdmin({code}) {
  const [state,setState]=useState(null)
  const [busy,working]=useState(false)
  const [error,setError]=useState('')
  const [preview,test]=useState(null)
  const [launch,configure]=useState(false)
  const [selected,select]=useState('')
  const [demo,example]=useState(false)
  const generation=useRef(0)
  async function read() {
    const current=++generation.current
    working(true);setError('')
    try {
      const data=await loadEvaluation(code,'manage')
      if (current!==generation.current) return
      setState(data);select(data.rounds[0]?.id||'');example(false)
    } catch(e) {if (current===generation.current) setError(e.message)}
    finally {if (current===generation.current) working(false)}
  }
  useEffect(()=>{read();return ()=>{generation.current++}},[code])
  async function save(action,params) {
    if (busy) return
    working(true);setError('')
    try {
      await saveEvaluation(code,action,{version:evaluationVersion,...params})
      configure(false);setState(null)
      await read()
    } catch(e){setError(e.message);working(false)}
  }
  const rounds=state?.rounds||[]
  const round=rounds.find(r=>r.id===selected)
  const active=rounds[0] && !rounds[0].closed
  const available=state&&!state.installationRequired
  return <section className="ev ev-admin">
    <header className="ev-line">
      <div><span className="ev-label">Simkoll · Superadmin</span><h1>Utvärdering</h1></div>
      <button className="ev-btn" disabled={busy||launch} onClick={read}>Uppdatera</button>
    </header>
    <div className="ev-head">
      <span className="ev-label">{state ? active?'Öppen till '+evaluationDate(rounds[0].until):'Stängd för svar' : 'Enkät för klubben'}</span>
      <h2>Hur fungerade Simkoll?</h2>
      <p>15 påståenden och 8 frågor om användning, hinder och nästa termin. Den som aldrig har provat får 5 frågor. Testa båda enkäterna utan att spara.</p>
      <div className="ev-actions">
        {Object.entries(evaluationRoles).map(([role,name])=><button type="button" className="ev-btn" key={role} onClick={()=>test(role)}>Prova som {name.toLowerCase()}</button>)}
        <button type="button" className="ev-btn" disabled={launch} aria-pressed={demo}
          onClick={()=>example(!demo)}>{demo?'Till min utvärdering':'Visa exempelrapport'}</button>
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    {preview && <EvaluationDialog preview invitation={{role:preview}} onDismiss={()=>test(null)}/>}
    {demo ? <EvaluationReport key="example" report={sampleReport} round={sampleRound} demo/> : <>
      {state?.installationRequired && <p className="ev-warning">Enkäten är stängd. Installera SQL 208 för att kunna öppna den. Förhandsvisningen fungerar redan nu.</p>}
      {!state && busy && <p role="status">Kontrollerar enkätens status…</p>}
      {available && !active && (launch ? <Launch state={state} save={save} busy={busy} cancel={()=>{configure(false);setError('')}}/> :
        <section className="ev-panel ev-line">
          <div><h3>{round?'En ny omgång':'Förbered pilotenkäten'}</h3>
            <p>Välj testperiod, antal deltagare och pilotgrupper.</p></div>
          <button type="button" className="ev-cta" disabled={busy} onClick={()=>configure(true)}>Förbered enkät →</button>
        </section>)}
      {!launch && !!rounds.length && <div className="ev-line ev-selector">
        <label>Testperiod <select value={selected} disabled={busy} onChange={e=>select(e.target.value)}>
          {rounds.map((r,i)=><option value={r.id} key={r.id}>#{rounds.length-i} · {period(r)} · {r.closed?'Stängd':'Öppen'}</option>)}
        </select></label>
      </div>}
      {!launch && round && (round.closed ? <ClosedRound code={code} round={round} key={round.id}/> :
        <section className="ev-panel" key={round.id}>
          <h3>Svar hittills</h3><Participation round={round}/>
          <p>Resultat visas efter stängning. En fråga behöver minst fem bedömbara simmarsvar eller tre tränarsvar för att visas för respektive roll. Enkäten stänger automatiskt vid dagens slut den {evaluationDate(round.until)}.</p>
          <ConfirmButton title="Stäng enkäten" disabled={busy} warning="Stäng nu och lås resultatet? Det går inte att öppna samma enkät igen."
            onConfirm={()=>save('close',{id:round.id,confirm:true})}/>
        </section>)}
      {!launch && <details className="ev-panel">
        <summary>Så genomför ni utvärderingen</summary>
        <h4>Före öppning</h4>
        <p>Prova formuleringarna med 2–3 ungdomar. Kontrollera antal deltagare, testperiod och grupper. Kom överens om hur ni ska tolka målen i exempelrapporten före första svaret.</p>
        <h4>Under insamlingen</h4>
        <p>Låt gärna en annan vuxen dela ut slumpade engångskoder utan att anteckna vem som fick vilken. Erbjud också en lapp till den som sällan loggar in. Alla svarar enskilt och frivilligt på /utvardering.html. Inga belöningar delas ut.</p>
        <h4>Efteråt</h4>
        <p>Superadmin kan läsa resultat och separat fritext när minst fem simmare respektive tre tränare har svarat. Tränarna är få. Dela enbart granskade teman med styrelsen och radera fritexten när ni är klara.</p>
        <p>Bjud in 4–6 frivilliga till samtal via en separat förfrågan. Be om exempel på vad de gjort annorlunda, vilken återkoppling de fått och om något känts jobbigt. Upprepa samma frågor om ett halvår.</p>
      </details>}
    </>}
  </section>
}
