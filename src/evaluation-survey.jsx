import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { applies, evaluationAnswers, evaluationPages, evaluationRoles, minimumAnswers } from '../shared/evaluation.js'
import { submitEvaluation, evaluationDate } from './evaluation-request.js'
import './evaluation.css'

function answerText(q,value) {
  if (value===undefined) return 'Överhoppad'
  if (q.multiple) return value.map(i=>q.options[i]).join(', ')
  return q.options?.[value] ?? (value.trim()||'Överhoppad')
}

function Question({q,answers,change}) {
  const value=answers[q.id]
  const selected=q.multiple ? value??[] : [value]
  const exclusive=q.options?.length-1
  function select(index) {
    if (!q.multiple) return change(q.id,index)
    const next=selected.includes(index) ? selected.filter(v=>v!==index)
      : index===exclusive ? [index] : [...selected.filter(v=>v!==exclusive),index]
    change(q.id,next.length?next:undefined)
  }
  return <fieldset className="ev-question">
    <legend>{q.text}
      {q.required && <small>Välj ett svar för att gå vidare</small>}
      {q.multiple && <small>{q.limit?'Välj högst tre · '+selected.length+' av 3 valda':'Du kan välja flera svar'}</small>}
    </legend>
    {q.options ? <div className={'ev-options'+(q.scale?' ev-scale':'')}>
      {q.options.map((label,i)=><label key={label} className={selected.includes(i)?'ev-picked':''}>
        <input type={q.multiple?'checkbox':'radio'} name={'question-'+q.id} checked={selected.includes(i)}
          disabled={!!q.limit&&selected.length>=q.limit&&!selected.includes(i)&&i!==exclusive} onChange={()=>select(i)}/>
        {q.scale&&i<5 ? <><b>{i+1}</b><span>{['Inte alls','Ganska dåligt','Delvis','Ganska bra','Helt'][i]}</span></> : label}
      </label>)}
      {!q.required && value!==undefined && <button type="button" className="ev-link" onClick={()=>change(q.id,undefined)}>Rensa val</button>}
    </div> : <>
      <textarea aria-label={q.text} rows={3} maxLength={400} value={value??''} placeholder="Frivilligt" onChange={e=>change(q.id,e.target.value)}/>
      <div className="ev-text-hint"><small>Utelämna namn, hälsouppgifter och sådant som kan avslöja vem du är.</small>
        <small>{value?.length??0}/400</small></div>
    </>}
  </fieldset>
}

function PrivacyChoice({signed,choose,disabled}) {
  return <fieldset className="ev-question ev-privacy" disabled={disabled}>
    <legend>Hur vill du svara?</legend>
    <div className="ev-options">
      <label className={!signed?'ev-picked':''}><input type="radio" name="privacy" checked={!signed} onChange={()=>choose(false)}/>Svara anonymt</label>
      <label className={signed?'ev-picked':''}><input type="radio" name="privacy" checked={signed} onChange={()=>choose(true)}/>Visa mitt namn vid kommentarer</label>
    </div>
    <p>{signed?'Superadmin ser ditt profilnamn vid dina fritextsvar. Siffrorna i rapporten är alltid utan namn.':
      'Ditt namn sparas inte med svaren. Undvik detaljer som gör att någon känner igen dig i fritexten.'}</p>
  </fieldset>
}

export function EvaluationDialog({invitation,code,preview=false,onDismiss}) {
  const {role,from,to,test} = invitation
  const [answers,setAnswers]=useState({})
  const [signed,sign]=useState(false)
  const hasComments=[21,22,23].some(id=>answers[id]?.trim())
  const [page,setPage]=useState(0)
  const [review,setReview]=useState(false)
  const [done,setDone]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [exit,setExit]=useState(false)
  const dialog=useRef(null),content=useRef(null)
  const pages=evaluationPages(role,answers,invitation.questions)
  const questions=pages[page]
  const last=page===pages.length-1
  const ok=questions.every(q=>!q.required || answers[q.id]!==undefined)
  const title=done ? (test?'Testet är klart':preview?'Förhandsvisningen är klar':'Tack för dina svar!') : exit ? 'Avsluta utan att skicka?'
    : review ? 'Stämmer dina svar?' : ({
      1:'Din erfarenhet',2:'Funktioner och hinder',3:'Hinder',4:'Så fungerar Simkoll',
      8:role==='coach'?'Ditt tränararbete':'Din träning',12:'Kontakt och återkoppling',
      14:role==='coach'?'Mål och arbetstid':'Motivation och egna val',
      17:'Trygghet och press',19:'Nästa termin',21:'Med egna ord',22:'Med egna ord',
    })[questions[0].id]
  useEffect(()=>{
    const node=dialog.current
    node.showModal()
    return ()=>node.close()
  },[])
  useEffect(()=>{content.current.scrollTop=0;content.current.focus({preventScroll:true})},[page,done,review,exit])
  function change(id,value) {
    setAnswers(prev=>{
      const next={...prev,[id]:value}
      if (value===undefined) delete next[id]
      if (id===1 && value===0) for(const key of Object.keys(next)) if (!applies(Number(key),next)) delete next[key]
      return next
    })
    setError('')
  }
  function dismiss() {
    if (busy) return
    if (exit) setExit(false)
    else if (!done && !preview && Object.keys(answers).length) setExit(true)
    else onDismiss(done)
  }
  async function submit() {
    if (preview) {setDone(true);return}
    const payload=evaluationAnswers(role,answers)
    if (!payload || busy) return
    if (test) {setDone(true);return}
    setBusy(true);setError('')
    try {
      const result=await submitEvaluation(code,invitation,payload,signed && hasComments)
      if (!result.submitted) throw new Error('Ditt svar kunde inte bekräftas. Försök igen.')
      setDone(result.already?'already':true)
    } catch (e) {setError(e.message)}
    finally {setBusy(false)}
  }
  return createPortal(<dialog className="ev ev-dialog" aria-labelledby="ev-title" ref={dialog} onCancel={e=>{e.preventDefault();dismiss()}}>
    <header>
      <div className="ev-line"><span className="ev-label">{test?'Testutskick':preview?'Förhandsvisning':'Utvärdering'} · {evaluationRoles[role]}</span>
        <button type="button" className="ev-x" aria-label="Stäng" disabled={busy} onClick={dismiss}>×</button></div>
      <div className="ev-line"><h2 aria-live="polite" id="ev-title">{title}</h2>
        {!exit&&!done&&<b>{review?'Granska':(page+1)+' / '+pages.length}</b>}</div>
      {!done&&!exit&&<div className="ev-track">{pages.map((_,i)=><span key={i} className={i<=page?'ev-complete':''}/>)}</div>}
    </header>
    <div ref={content} tabIndex={-1} className="ev-scroll">
      {done ? <p role="status">{test?'Inga svar sparades. Du kan göra om testet så länge testkortet finns kvar.':preview?'Inga svar har sparats.':done==='already'?'Du har redan svarat. Ditt första svar gäller.':'Ditt svar är registrerat. Styrelsen får en sammanställning efter att enkäten stängt.'}</p>
        : exit ? <p>Dina val och kommentarer försvinner om du avslutar nu.</p>
        : review ? <>
          <p>Kontrollera dina val. {preview||test?'Du provar enkäten utan att spara.':'När du har skickat går svaren inte att ändra.'}</p>
          {hasComments ? <PrivacyChoice signed={signed} choose={sign} disabled={busy}/> :
            <p className="ev-intro">Du lämnar ingen kommentar. Dina val räknas ihop anonymt.</p>}
          {pages.map((items,index)=><section className="ev-review" key={index}>
            <div className="ev-line"><strong>Del {index+1}</strong><button type="button" className="ev-link" disabled={busy} onClick={()=>{setReview(false);setPage(index);setError('')}}>Ändra del {index+1}</button></div>
            {items.map(q=><p key={q.id}>{q.text}<b>{answerText(q,answers[q.id])}</b></p>)}
          </section>)}
        </> : <>
          {page===0 && <div className="ev-intro">
            <strong>{invitation.title||'Hur fungerade Simkoll för dig?'}</strong>
            {test && <p><b>Du testar enkäten. Dina svar stannar här i webbläsaren och ingår aldrig i rapporten.</b></p>}
            <p>{from&&to?'Testperiod '+evaluationDate(from)+' – '+evaluationDate(to)+'. ':''}Styrelsen ska besluta om nästa termin. Det är frivilligt att svara. Även du som aldrig provade kan hjälpa till.</p>
            <p>Det tar cirka 5–7 minuter. Det finns inga rätt eller fel svar. {role==='swimmer'?'Det du svarar påverkar varken träning, tävlingar eller tränarens bedömning.':'Beskriv gärna också det som fungerat dåligt.'}</p>
            <PrivacyChoice signed={signed} choose={sign} disabled={busy}/>
            <p>Kontot används för att visa inbjudan och låta dig svara en gång. En fråga visas i rapporten när minst {minimumAnswers[role]} {role==='coach'?'tränare':'simmare'} har bedömt den. Superadmin kan läsa fritext efter stängning när minst lika många har svarat.</p>
          </div>}
          {questions[0].scale && <p className="ev-intro">Hur väl stämmer påståendena för dig? Du kan hoppa över en fråga.</p>}
          {!questions[0].options && <p className="ev-intro">Kommentarer är frivilliga. {signed?'Superadmin ser ditt namn vid kommentarerna.':'Du svarar anonymt.'} Du kan ändra ditt val när du granskar svaren.</p>}
          {questions.map(q=><Question key={q.id} q={q} answers={answers} change={change}/>)}
        </>}
    </div>
    <footer>
      {error && <p role="alert">{error}</p>}
      <div className="ev-line">
        {done ? <>
          {test && <button className="ev-btn" onClick={()=>{setAnswers({});sign(false);setPage(0);setReview(false);setDone(false)}}>Gör om testet</button>}
          <button className="ev-cta" onClick={dismiss}>Stäng</button></> : exit ? <>
          <button className="ev-btn" onClick={()=>onDismiss(false)}>Avsluta</button><button className="ev-cta" onClick={()=>setExit(false)}>Fortsätt svara</button>
        </> : <>
          <button className="ev-btn" disabled={busy} onClick={()=>review?setReview(false):page?setPage(page-1):dismiss()}>{page || review?'Tillbaka':'Avbryt'}</button>
          {review ? <button type="button" className="ev-cta" disabled={busy} onClick={submit}>{busy?'Skickar…':test?'Skicka testsvar':preview?'Avsluta testet':'Skicka mina svar'}</button>
            : <button type="button" className="ev-cta" disabled={!ok} onClick={()=>last?setReview(true):setPage(page+1)}>{last?'Granska':'Nästa'} →</button>}
        </>}
      </div>
    </footer>
  </dialog>,document.body)
}
