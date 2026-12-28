import React, { useEffect, useRef, useState } from 'react'
import { evaluationNotes, evaluationRoles, evaluationVersion } from '../shared/evaluation.js'
import { evaluationDate, loadEvaluation, saveEvaluation } from './evaluation-request.js'
import { EvaluationDialog } from './evaluation-survey.jsx'
import EvaluationReport, { Participation } from './evaluation-report.jsx'
import { sampleReport, sampleRound } from './evaluation-example.js'
import { moduleActive } from '../shared/club-modules.js'
import Delivery from './evaluation-delivery.jsx'
import './evaluation-admin.css'

const period = r => evaluationDate(r.from)+' – '+evaluationDate(r.to)

function ConfirmButton({title,warning,disabled,onConfirm}) {
  const [open,ask]=useState(false)
  return open ? <div className="ev-warning"><p>{warning}</p>
    <div className="ev-actions"><button className="ev-btn" disabled={disabled} onClick={()=>ask(false)}>Avbryt</button>
      <button className="ev-btn ev-danger" disabled={disabled} onClick={onConfirm}>Ja, {title.toLocaleLowerCase('sv-SE')}</button></div>
  </div> : <button className="ev-btn" disabled={disabled} onClick={()=>ask(true)}>{title}</button>
}

function RemoveRound({round,report,disabled,save}) {
  const [confirmation,setConfirmation]=useState('')
  const target='#'+round.seq
  return <details>
    <summary className="ev-remove">Radera omgång</summary>
    <p>Du raderar hela omgång {target} · {round.title||period(round)}. Rapport, samtliga svar, fritext, bedömning, mottagarlista och samlad statistik försvinner permanent. Andra omgångar och träningsdata finns kvar.</p>
    <label>Skriv {target} för att bekräfta
      <input type="text" autoComplete="off" disabled={disabled} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/>
    </label>
    <ConfirmButton title="Radera omgång" disabled={disabled||confirmation!==target}
      warning={'Radera omgång '+target+' med alla svar? Det går inte att ångra.'}
      onConfirm={()=>save('delete',{id:round.id,revision:report.revision,seq:round.seq,confirm:true})}/>
  </details>
}

function ClosedRound({code,round,save,updating}) {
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
        <p>Fritext från simmare och tränare visas separat när minst fem simmare respektive tre tränare har svarat. Bara den som valt att signera får sitt namn vid texten. Även en anonym kommentar kan innehålla igenkännbara detaljer. Ta bara med granskade teman i rapporten.</p>
        {report.removed ? <p>Fritexten har raderats.</p> : <>
          {comments===null ? <button className="ev-btn" disabled={busy} onClick={()=>act('comments')}>Läs kommentarer</button> :
            comments.length===0 ? <p>Inga kommentarer att visa.</p> :
              Object.entries(evaluationRoles).map(([role,label])=>[21,22,23].map(question=>{
                const items=comments.filter(c=>c.role===role && c.question===question)
                return items.length>0 && <section key={role+question}><h4>{label} · {round.forms?.[role]?.[question-1]||['Det som fungerade','Förbättringar','Det som saknas'][question-21]}</h4>
                  {items.map((c,i)=><p className="ev-comment" key={i}><strong>{c.author||'Anonym'}</strong>{c.text}</p>)}</section>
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
      {round.seq && <RemoveRound round={round} report={report} disabled={busy||updating||dirty} save={save}/>}
      {dirty && <p>Ändringarna är inte sparade och saknas i utskriften.</p>}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">{saved}</p>}
    </div>
    <EvaluationReport round={round} report={report}/>
  </>
}

export default function EvaluationAdmin({code,setting}) {
  const [state,setState]=useState(null)
  const [busy,working]=useState(false)
  const [error,setError]=useState('')
  const [preview,test]=useState(null)
  const [launch,configure]=useState(false)
  const [notice,announce]=useState('')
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
  function prepare(mode) {
    configure(mode);setError('');announce('')
  }
  async function save(action,params) {
    if (busy) return
    working(true);setError('')
    try {
      const data=await saveEvaluation(code,action,{version:evaluationVersion,...params})
      announce(({
        'send-test':'Testkortet visas på '+data.count+' '+(data.count===1?'konto':'konton')+' till och med '+evaluationDate(data.until)+'. Frågorna har sparats som utkast.',
        'stop-test':'Testutskicket är raderat. Frågorna finns kvar som utkast.',
        'save-template':'Omgångens namn och frågor är sparade som ditt utkast. Inga inbjudningar har skickats.',
        'open-selected':'Enkäten är öppen. De valda mottagarna ser en viktig notis på startsidan.',
        close:'Enkäten är stängd. Rapporten är sparad i arkivet.',
        delete:'Omgången och alla tillhörande svar har raderats.',
      })[action]||'')
      configure(false);setState(null)
      await read()
    } catch(e){setError(e.message);working(false)}
  }
  const rounds=state?.rounds||[]
  const round=rounds.find(r=>r.id===selected)
  const active=rounds[0] && !rounds[0].closed
  const enabled=moduleActive(setting)
  const tests=state?.tests||[]
  const canSend=state?.moduleReady && enabled && !active && !tests.length
  return <section className="ev ev-admin">
    <header className="ev-line">
      <div><span className="ev-label">Simkoll · Superadmin</span><h1>Utvärdering av Simkoll</h1></div>
      <button className="ev-btn" disabled={busy||launch} onClick={read}>Uppdatera</button>
    </header>
    {!launch && <div className="ev-head">
      <span className="ev-label">{state ? !enabled?'Modulen avstängd':active?'Öppen till '+evaluationDate(rounds[0].until):'Stängd för svar' : 'Enkät för klubben'}</span>
      <h2>Hur fungerade Simkoll?</h2>
      <p>Prova standardfrågorna eller se ett exempel på styrelsens rapport. Simmare och tränare har varsin enkät med upp till 23 frågor.</p>
      <div className="ev-actions">
        {Object.entries(evaluationRoles).map(([role,name])=><button type="button" className="ev-btn" key={role} onClick={()=>test(role)}>Prova som {name.toLowerCase()}</button>)}
        <button type="button" className="ev-btn" aria-pressed={demo}
          onClick={()=>example(!demo)}>{demo?'Till min utvärdering':'Visa exempelrapport'}</button>
      </div>
    </div>}
    {error && !launch && <p role="alert">{error}</p>}
    {notice && !demo && <p className="ev-saved" role="status">{notice}</p>}
    {preview && <EvaluationDialog preview invitation={{role:preview}} onDismiss={()=>test(null)}/>}
    {demo ? <EvaluationReport key="example" report={sampleReport} round={sampleRound} demo/> : <>
      {!state && busy && <p role="status">Kontrollerar enkätens status…</p>}
      {state && !state.moduleReady && <p className="ev-warning">Installera SQL 211 och därefter SQL 212 för att kunna bjuda in deltagare. Förhandsvisningen fungerar redan nu.</p>}
      {!enabled && <section className="ev-panel">
        <h3>Modulen är avstängd</h3>
        <p>Du kan läsa sparade rapporter här. För att göra ett utskick, välj grupper under <b>Inställningar → Moduler → Utvärdering av Simkoll</b>. Du väljer mottagare här efteråt. Aktiveringen skickar ingenting.</p>
      </section>}
      {!launch && !!tests.length && <section className="ev-panel">
        <span className="ev-label">Testutskick · Inga svar sparas</span>
        <h3>Testet visas för {tests.length} {tests.length===1?'person':'personer'}</h3>
        <ul>{tests.map(t=><li key={t.id}>{t.name} · till och med {evaluationDate(t.until)}</li>)}</ul>
        <p>Radera testet när ni är klara. Då kan du använda samma frågor för en ny omgång.</p>
        <ConfirmButton title="Radera testutskick" disabled={busy}
          warning="Ta bort testkortet från de här kontona? Dina frågor sparas som utkast."
          onConfirm={()=>save('stop-test',{ids:tests.map(t=>t.id),confirm:true})}/>
      </section>}
      {!launch && canSend && <section className="ev-options-grid">
        <article className="ev-panel">
          <span className="ev-label">Test · 1–3 simmare</span>
          <h3>Prova i liten grupp</h3>
          <p>Välj simmare eller ditt testkonto. De får ett testkort i sju dagar och kan prova flera gånger. Inga svar sparas.</p>
          <button type="button" className="ev-btn" disabled={busy} onClick={()=>prepare('test')}>Skicka test →</button>
        </article>
        <article className="ev-panel">
          <span className="ev-label">Insamling · Sparad rapport</span>
          <h3>Bjud in till enkäten</h3>
          <p>Välj alla simmare, flera grupper eller enskilda personer. Lägg till tränare om du vill. Du granskar alltid listan före utskick.</p>
          <button type="button" className="ev-cta" disabled={busy} onClick={()=>prepare('direct')}>Välj mottagare →</button>
        </article>
      </section>}
      {canSend && launch && <Delivery state={state} code={code} error={error} source={launch==='copy'?round:null}
        testing={launch==='test'} save={save} cancel={()=>prepare(false)} busy={busy}/>}
      {!launch && state?.rounds?.length === 0 && !state.installationRequired && <section className="ev-panel">
        <h3>Inga sparade rapporter ännu</h3>
        <p>Den första rapporten visas här när en enkätomgång har stängts. Testutskick sparar inga svar och skapar ingen rapport.</p>
      </section>}
      {!launch && !!rounds.length && <div className="ev-line ev-selector">
        <label>Omgångar och rapporter <select value={selected} disabled={busy} onChange={e=>{announce('');setError('');select(e.target.value)}}>
          {rounds.map((r,i)=><option value={r.id} key={r.id}>#{r.seq??rounds.length-i} · {r.title?r.title+' · ':''}{period(r)} · {r.closed?'Stängd':'Öppen'}</option>)}
        </select></label>
        {active && round?.closed && <button className="ev-btn" onClick={()=>select(rounds[0].id)}>Visa pågående omgång</button>}
        {canSend && round?.closed && <button className="ev-btn" disabled={busy} onClick={()=>prepare('copy')}>Gör om utvärderingen →</button>}
      </div>}
      {!launch && round && (round.closed ? <ClosedRound code={code} round={round} key={round.id} save={save} updating={busy}/> :
        <section className="ev-panel" key={round.id}>
          <h3>{round.title||'Svar hittills'}</h3><Participation round={round}/>
          <p>{state.delivery && 'Vill du rätta en fråga? Stäng omgången och välj ”Gör om utvärderingen”. Den nya rapporten börjar på noll. '}Resultat visas efter stängning. En fråga behöver minst fem bedömbara simmarsvar eller tre tränarsvar för att visas för respektive roll. Enkäten stänger automatiskt vid dagens slut den {evaluationDate(round.until)}.</p>
          <ConfirmButton title="Stäng enkäten" disabled={busy} warning="Stäng nu och lås resultatet? Det går inte att öppna samma enkät igen."
            onConfirm={()=>save('close',{id:round.id,confirm:true})}/>
        </section>)}
      {!launch && <details className="ev-panel">
        <summary>Så genomför ni utvärderingen</summary>
        <h4>Före öppning</h4>
        <p>Prova formuleringarna med 2–3 ungdomar. Kontrollera antal deltagare, testperiod och grupper. Kom överens om hur ni ska tolka målen i exempelrapporten före första svaret.</p>
        <h4>Under insamlingen</h4>
        <p>Valda mottagare får ett kort i Simkoll. När någon har svarat försvinner kortet. Mottagarlistan sparas separat så att den kan återanvändas. Du ser antalet svar per roll. Anonymt svar är förvalt. Deltagaren kan välja att visa sitt namn vid fritexten för superadmin. Deltagandet är frivilligt och ger inga belöningar.</p>
        <h4>Efteråt</h4>
        <p>Superadmin kan läsa resultat och separat fritext när minst fem simmare respektive tre tränare har svarat. Tränarna är få. Dela enbart granskade teman med styrelsen och radera fritexten när ni är klara.</p>
        <p>Bjud in 4–6 frivilliga till samtal via en separat förfrågan. Be om exempel på vad de gjort annorlunda, vilken återkoppling de fått och om något känts jobbigt. Upprepa samma frågor om ett halvår.</p>
      </details>}
    </>}
  </section>
}
