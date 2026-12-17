import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { reviewWindows, reviewProposal, reviewSheet } from './jump-review.js'

const reasons = {
  feet:'Båda fötterna behöver synas i bild.',
  floor:'Det är svårt att se var fötterna möter golvet. Prova en annan golvlinje.',
  blur:'Bilderna är suddiga. Prova bättre ljus och håll mobilen stilla.',
  transition:'Övergången mellan luft och golv syns inte tydligt. Kontrollera dina markeringar.',
}

export default function JumpAI({frames,marks,floor,code,profileId,approved,onApply}) {
  const [preview,setPreview] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [reply,setReply] = useState(null)
  const controller = useRef(null)
  const panel = useRef(null)
  useEffect(()=>()=>controller.current?.abort(),[])
  useEffect(()=>{
    if (preview || error) panel.current?.scrollIntoView({block:'nearest'})
  },[preview,reply,error])
  if (!approved) return <p className="jump-note">AI-granskning kräver godkännande för personlig AI-analys på simmarkortet.</p>
  function prepare() {
    try {
      const starts = reviewWindows(frames,marks)
      setPreview({starts,sheets:starts.map(start=>reviewSheet(frames,start,floor))})
      setError('')
    } catch {
      setError('Det gick inte att skapa bildserierna. Kontrollera golvlinjen och markeringarna.')
    }
  }
  async function send() {
    if (controller.current) return
    const abort = new AbortController()
    controller.current = abort
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest('/api/analytics',code,{
        method:'POST',signal:abort.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'jump-review',sheets:preview.sheets,profileId,selfTest:!profileId,confirmed:true}),
      })
      if (!abort.signal.aborted) setReply(data)
    } catch (e) {
      if (!abort.signal.aborted) setError(e.status ? e.message : 'Kontrollera anslutningen och försök igen.')
    } finally {
      controller.current = null
      if (!abort.signal.aborted) setBusy(false)
    }
  }
  const proposal = reply && reviewProposal(frames,preview.starts,reply)
  const same = proposal?.marks.every((m,i)=>m===marks[i])
  return <section className="jump-ai" ref={panel} aria-label="AI-granskning">
    {!preview ? <button onClick={prepare}>✧ Granska hoppet med AI</button> : <>
      <strong>AI-granskning · Frånskjut och landning</strong>
      <div className="jump-pair">{preview.sheets.map((src,i)=>
        <img key={i} src={src} alt={i ? 'Åtta bilder kring landning' : 'Åtta bilder kring frånskjut'}/>)}</div>
      {reply ? <div role="status">
        {!proposal ? <p>Osäker bedömning. {reasons[reply.issue] || 'Kontrollera bilderna manuellt.'}</p> :
          same ? <p>AI föreslår samma två bilder som du har markerat.</p> : <>
            <p>AI föreslår bild {reply.takeoff} för frånskjut och bild {reply.landing} för landning i serierna ovan.</p>
            <b>{proposal.cm.toFixed(1).replace('.',',')} cm · {proposal.ms} ms</b>
            <button onClick={()=>onApply(proposal.marks)}>Använd AI-förslaget</button>
          </>}
      </div> : <>
        <p>Endast de här 16 utsnitten skickas till OpenAI. Kontrollera att bara fötter, ben och golv syns.</p>
        <p>{profileId ? 'Skicka bara om du har tillåtelse att dela bilderna.' : 'I Snabbtest får du bara skicka bilder av ditt eget hopp.'}</p>
        <button onClick={send} disabled={busy} aria-busy={busy}>{busy ? 'Granskar bilderna…' : profileId ? 'Godkänn och skicka till OpenAI' : 'Det är mitt hopp · Skicka till OpenAI'}</button>
      </>}
      {!busy && <button onClick={()=>{setPreview(null);setReply(null);setError('')}}>{reply ? 'Behåll mina markeringar' : 'Avbryt'}</button>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>
}
