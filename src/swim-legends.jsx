import React, { useEffect, useState } from 'react'
import { LEGENDS_CHOICES } from '../shared/swim-legends.js'
import { apiRequest } from './api-request.js'
import ChatReadDialog from './chat-read-dialog.jsx'
import './swim-legends.css'

export const legendsUrl = '/api/points?legends=true'
export const sendLegends = (code, body) => apiRequest(legendsUrl, code, {
  method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),
})

export function useLegendsPreview(code, enabled) {
  const [preview, setPreview] = useState(null)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    if (!enabled) { setPreview(null); return }
    const controller = new AbortController()
    apiRequest(legendsUrl, code, { signal:controller.signal }).then(data => {
      if (!controller.signal.aborted) setPreview(data.preview)
    }).catch(() => { if (!controller.signal.aborted) setPreview(null) })
    return () => controller.abort()
  }, [code, enabled, revision])
  return [enabled ? preview : null, () => refresh(n => n + 1)]
}

export function LegendsPreview({ description, images, choice, onVote, busy, error, onRetry, total }) {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(false)
  const gallery = images?.length ? images : ['/swim-legends.jpg']
  const active = index < gallery.length ? index : 0
  const alt = images?.length ? 'Swim Legends, bild ' + (active + 1) : 'Swim Legends med två simmaravatarer vid bassängen'
  const controls = gallery.length > 1 && <div className="legends-gallery">
    {gallery.map((_, i) => <button key={i} type="button" aria-pressed={i === active} onClick={() => setIndex(i)}>Bild {i + 1}</button>)}
  </div>
  return <section className="legends-preview" aria-label="Swim Legends">
    {images ? <button className="legends-cover" type="button" aria-label="Förstora bild" onClick={() => setZoom(true)}>
      <img loading="lazy" decoding="async" src={gallery[active]} alt={alt} /><span aria-hidden="true">⤢</span>
    </button> : <div className="legends-placeholder">Swim Legends</div>}
    {controls}
    <div className="legends-copy">
      <small>Spelidé · Swim Legends{total > 0 && (' · ' + total + (total === 1 ? ' röst' : ' röster'))}</small>
      <p>{description}</p>
      <h3>Vill du spela Swim Legends?</h3>
      <div className="legends-answers" role="group" aria-label="Rösta om Swim Legends">
        {Object.entries(LEGENDS_CHOICES).map(([id, label]) => <button key={id} type="button"
          disabled={!onVote || busy} aria-pressed={choice === id} onClick={() => onVote(id)}>
          {choice === id && '✓ '}{label}
        </button>)}
      </div>
      {error ? <p role="alert">{error} {onRetry && <button type="button" onClick={onRetry}>Hämta igen</button>}</p> :
        <p role="status">{!onVote ? 'Exempel · Inga röster sparas här.' : !images ? 'Hämtar bilder…' : busy ? 'Sparar din röst…' : choice ?
          'Tack! Du kan ändra ditt svar.' : 'Tränarna ser bara antalet röster per svar.'}</p>}
    </div>
    {zoom && <ChatReadDialog title="Swim Legends" className="legends-zoom" closeLabel="Stäng bilden" onClose={() => setZoom(false)}>
      <img src={gallery[active]} alt={alt} />{controls}
    </ChatReadDialog>}
  </section>
}

export function LegendsVote({ code, preview, refresh, active }) {
  const [images, setImages] = useState(preview.imageCount ? null : [])
  const [choice, setChoice] = useState(preview.choice)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!active || images) return
    const controller = new AbortController()
    apiRequest(legendsUrl + '&images=' + preview.revision, code, {signal:controller.signal}).then(data => {
      if (controller.signal.aborted) return
      if (data.images) setImages(data.images)
      else refresh()
    }).catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [active, images, code, preview.revision, retry])
  async function vote(answer) {
    if (busy || choice === answer) return
    setBusy(true); setError('')
    try {
      const result = await sendLegends(code, {action:'vote', revision:preview.revision, choice:answer})
      setChoice(result.choice)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <LegendsPreview description={preview.description} images={images} choice={choice} onVote={vote}
    total={preview.total + (choice && !preview.choice ? 1 : 0)}
    busy={busy || !images} error={error} onRetry={() => { setError(''); setRetry(n => n+1); refresh() }} />
}
