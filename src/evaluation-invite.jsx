import React, { useEffect, useState } from 'react'
import { startVisiblePolling } from './visible-refresh.js'
import { publicEvaluation } from './evaluation-request.js'
import './evaluation.css'

export default function EvaluationInvite() {
  const [open,setOpen]=useState(false)
  useEffect(()=>{
    let mounted=true
    const stop=startVisiblePolling(async()=>{
      const data=await publicEvaluation()
      if (mounted) setOpen(data.open===true)
    },600000,{freshFor:90000})
    return ()=>{mounted=false;stop()}
  },[])
  if (!open) return null
  return <section className="ev ev-invite">
    <div><span className="ev-label">Utvärdering · Frivillig</span>
      <h2>Har du fått en enkätkod?</h2>
      <p>Berätta hur Simkoll fungerade för dig under testperioden. Cirka 5–7 minuter.</p></div>
    <a className="ev-cta" href="/utvardering.html" target="_blank" rel="noopener noreferrer">Öppna enkäten ↗</a>
  </section>
}
