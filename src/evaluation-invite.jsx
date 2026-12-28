import React, { useEffect, useState } from 'react'
import { deferredExport } from './deferred-panel.jsx'
import { startVisiblePolling } from './visible-refresh.js'
import { evaluationDate, loadEvaluation } from './evaluation-request.js'
import './evaluation.css'

const Survey=deferredExport(()=>import('./evaluation-survey.jsx'),'EvaluationDialog','Öppnar enkäten…')

export default function EvaluationInvite({code}) {
  const [card,setCard]=useState(null)
  const [answering,show]=useState(false)
  useEffect(()=>{
    if (answering) return
    let mounted=true
    const stop=startVisiblePolling(async()=>{
      const data=await loadEvaluation(code,'invitation')
      if (mounted) setCard(data.invitation || (data.paper?{paper:true}:null))
    },120000,{freshFor:20000})
    return ()=>{mounted=false;stop()}
  },[code,answering])
  if (!card) return null
  return <section className="ev ev-invite" aria-label="Utvärdering av Simkoll">
    <div className="ev-invite-body">
      <span className="ev-notice"><b aria-hidden="true">!</b> Viktig notis</span>
      <span className="ev-label">{card.test?'Testutskick':'Utvärdering · Frivillig'}</span>
      <h2>{card.paper?'Har du fått en enkätkod?':card.title}</h2>
      <p>{card.paper?'Berätta hur Simkoll fungerade för dig under testperioden. Cirka 5–7 minuter.':
        card.test?'Inga svar sparas. Prova så många gånger du vill till och med '+evaluationDate(card.until)+'.':
          'Svara senast '+evaluationDate(card.until)+' · Cirka 5–7 minuter'}</p>
    </div>
    {card.paper ? <a className="ev-cta" href="/utvardering.html" target="_blank" rel="noopener noreferrer">Öppna enkäten ↗</a> :
      <button type="button" className="ev-cta" onClick={()=>show(true)}>{card.test?'Prova enkäten':'Svara på enkäten'} →</button>}
    {answering && <Survey invitation={card} onDismiss={done=>{
      if (done && !card.test) setCard(null)
      show(false)
    }}/>}
  </section>
}
