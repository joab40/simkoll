import React, { useEffect, useRef, useState } from 'react'
import { makeJumpClip } from './jump-clip.js'
import { apiRequest } from './api-request.js'
import { reviewWindows, reviewProposal, reviewSheet, videoProposal } from './jump-review.js'

export function Frame({frame}) {
  const ref = useRef(null)
  const {image} = frame
  useEffect(()=>{ ref.current.getContext('2d').putImageData(image,0,0) }, [image])
  return <canvas ref={ref} width={image.width} height={image.height}/>
}

const reasons = {
  feet:'Båda fötterna behöver synas i bild.',
  floor:'Det är svårt att se var fötterna möter golvet. Prova en annan golvlinje.',
  blur:'Bilderna är suddiga. Prova bättre ljus och håll mobilen stilla.',
  transition:'Övergången mellan luft och golv syns inte tydligt. Kontrollera dina markeringar.',
}

export default function JumpAI({onBusy,canReviewImages,frames,marks,floor,code,profileId,approved,onApply,measurement,onManual}) {
  const [preview,setPreview] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [reply,setReply] = useState(null)
  const controller = useRef(null)
  const panel = useRef(null)
  const suggestion = useRef(null)
  useEffect(()=>{
    onBusy(busy)
    return ()=>onBusy(false)
  },[busy,onBusy])
  useEffect(()=>()=>controller.current?.abort(),[])
  useEffect(()=>{
    if (reply && suggestion.current) suggestion.current.scrollIntoView({block:'start'})
    else if (preview || error) panel.current?.scrollIntoView({block:'nearest'})
  },[preview,reply,error])
  // Video analysis is independent of manual marks. A sheet review is tied to them.
  useEffect(()=>{
    if (preview?.sheets && (preview.marks!==marks || preview.floor!==floor)) {
      setPreview(null); setReply(null); setError('')
    }
  },[marks,floor,preview])
  if (!approved) return <p className="jump-note">AI-granskning kräver godkännande för personlig AI-analys på simmarkortet.</p>
  function prepare() {
    try {
      const starts = reviewWindows(frames,marks)
      setPreview({marks,floor,starts,sheets:starts.map(start=>reviewSheet(frames,start,floor))})
      setError('')
    } catch {
      setError('Det gick inte att skapa bildserierna. Kontrollera golvlinjen och markeringarna.')
    }
  }
  async function prepareClip() {
    if (controller.current) return
    const abort = new AbortController()
    controller.current = abort
    setBusy(true)
    setError('')
    try {
      const movie = await makeJumpClip(frames,abort.signal)
      if (!abort.signal.aborted) setPreview(movie)
    } catch {
      if (!abort.signal.aborted) setError('Kunde inte skapa en MP4-film på den här enheten. Prova bildgranskning eller kontrollera hoppet manuellt.')
    } finally {
      controller.current = null
      if (!abort.signal.aborted) setBusy(false)
    }
  }
  const clip = preview?.clip
  async function send() {
    if (controller.current) return
    const abort = new AbortController()
    controller.current = abort
    setBusy(true)
    setError('')
    try {
      const media = clip
        ? {action:'jump-video-review',video:clip.split(',')[1],videoConfirmed:true,frameSheets:preview.frameSheets}
        : {action:'jump-review',sheets:preview.sheets}
      const data = await apiRequest('/api/analytics',code,{
        method:'POST',signal:abort.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...media,profileId,selfTest:!profileId,confirmed:true}),
      })
      if (!abort.signal.aborted) setReply(data)
    } catch (e) {
      if (!abort.signal.aborted) setError(e.status ? e.message : 'Kontrollera anslutningen och försök igen.')
    } finally {
      controller.current = null
      if (!abort.signal.aborted) setBusy(false)
    }
  }
  const proposal = !reply ? null : clip
    ? videoProposal(frames,preview.sourceIndices,reply.clipFrames)
    : reviewProposal(frames,preview.starts,reply)
  const same = proposal?.marks.every((m,i)=>m===marks[i])
  return <section className="jump-ai" ref={panel} aria-label="AI-granskning">
    {!preview ? <div className={canReviewImages ? 'jump-pair' : ''}>
      {canReviewImages && <button disabled={busy} onClick={prepare}>Bildgranskning<small>16 utsnitt · Mini</small></button>}
      <button disabled={busy} aria-busy={busy} onClick={prepareClip}>{busy ? 'Skapar film…' : 'Videoanalys'}<small>GPT-6.3 Astra</small></button>
    </div> : <>
      {clip ? <>
        <strong>Videoanalys · GPT-6.3 Astra</strong>
        <video playsInline muted controls src={clip} aria-label="Ljudlös film för Astra"/>
        {reply ? <div role="status" ref={suggestion}>
          {proposal ? <div className="jump-suggestion">
            <small>Astras förslag · Kontrollera bilderna</small>
            <b>{proposal.cm.toFixed(1).replace('.',',')} cm · {proposal.ms} ms</b>
            <div className="jump-pair">
              {proposal.marks.map((i,n)=><div key={n}>
                <Frame frame={frames[i]}/>
                <small>{n ? 'Markkontakt' : 'I luften'} · Bild {i+1}</small>
              </div>)}
            </div>
            {same ? <p>Bilderna stämmer med dina markeringar.</p> :
              <button onClick={()=>onApply(proposal.marks)}>Använd bilderna och kontrollera</button>}
          </div> : <div className="jump-suggestion">
            {measurement && <>
              <small>Från dina befintliga markeringar</small>
              <b>{measurement.cm.toFixed(1).replace('.',',')} cm · {measurement.ms} ms</b>
            </>}
            <p>{reply.clipFrames
              ? 'Tiden mellan Astras bildförslag gick inte att mäta tillförlitligt.'
              : 'Astra kunde inte säkert välja bilder för både frånskjut och landning.'}</p>
            <button onClick={onManual}>{measurement ? 'Kontrollera markeringarna' : 'Markera hoppet manuellt'}</button>
          </div>}
          <p><strong>Frånskjut</strong> {reply.takeoff}</p>
          <p><strong>Landning</strong> {reply.landing}</p>
          <p><strong>Nästa försök</strong> {reply.tip}</p>
          {reply.costUsd != null && <small>Beräknad kostnad utifrån tokenåtgången · {reply.costUsd.toFixed(3).replace('.',',')} USD</small>}
          {reply.deletionPending && <p>Radering kunde inte bekräftas. Filen har en timmes giltighetstid.</p>}
        </div> : <>
          <p>OpenAI får hela klippet utan ljud{preview.frameSheets && ' och numrerade utsnitt av bildrutorna i samma klipp'}. Astra föreslår bilder för frånskjut och landning när det går. Du kontrollerar höjden innan du sparar.</p>
          <p>Simkoll begär radering efter analysen. Filen har en timmes giltighetstid.</p>
          <small>Prisexempel · 0,08 USD vid 5 000 in-token och 1 000 ut-token. Kostnaden varierar.</small>
          <p>{profileId ? 'Kontrollera att du får dela hela filmen och att ingen annan syns.' : 'Skicka bara ditt eget hopp. Kontrollera att ingen annan syns.'}</p>
          <button onClick={send} disabled={busy} aria-busy={busy}>{busy ? 'Astra granskar filmen…' : 'Godkänn och skicka filmen till OpenAI'}</button>
        </>}
      </> : <>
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
      </>}
      {!busy && <button onClick={()=>{setPreview(null);setReply(null);setError('')}}>{reply ? (clip ? 'Stäng analys' : 'Behåll mina markeringar') : 'Avbryt'}</button>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>
}
