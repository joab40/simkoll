import React, { useEffect, useState } from 'react'
import { LEGENDS_CHOICES, LEGENDS_SUGGESTION_LIMIT } from '../shared/swim-legends.js'
import { apiRequest } from './api-request.js'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import './swim-legends.css'

export const legendsUrl = '/api/points?legends=true'
export const sendLegends = (code, body) => apiRequest(legendsUrl, code, {
  method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),
})

export function useLegendsPreview(code, enabled, profileId) {
  const [preview, setPreview] = useState(null)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    if (!enabled) { setPreview(null); return }
    const controller = new AbortController()
    apiRequest(legendsUrl, code, { signal:controller.signal }).then(data => {
      if (!controller.signal.aborted) setPreview({ profileId, data:data.preview, beta:data.beta === true })
    }).catch(() => { if (!controller.signal.aborted) setPreview(null) })
    return () => controller.abort()
  }, [code, enabled, revision, profileId])
  const current = enabled && preview?.profileId === profileId ? preview : null
  return [current?.data, () => refresh(n => n + 1), current?.beta]
}

export function LegendsBeta({ code, profileId, refresh, withPoll }) {
  const [studio, setStudio] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function open() {
    setPending(true); setError('')
    try {
      const data = await apiRequest(legendsUrl + '&studio=true', code)
      if (!data.beta) throw new Error('Betatestet är inte öppet för din grupp.')
      const {default:Avatar} = await import('./legends-avatar.jsx')
      setStudio(<Avatar accountId={'swimmer-' + profileId} beta />)
    } catch (e) {
      setError(e.message)
      if (e.status === 403) refresh()
    } finally { setPending(false) }
  }
  return <div className="legends-invite">
    {!withPoll && <img src="/swim-legends-studio.jpg" alt="" loading="lazy" />}
    <div className="legends-copy">
      <small>Swim Legends · Beta</small>
      <h3>Skapa din simmare</h3>
      <p>Prova dräkter och utrustning. Din figur sparas i den här webbläsaren.</p>
      <button className="primary-button" type="button" onClick={open} disabled={pending}>
        {pending ? 'Öppnar…' : 'Öppna Avatarstudion →'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
    {studio && createPortal(<ChatReadDialog title="Swim Legends" eyebrow="Betatest" className="legends-dialog"
      closeLabel="Stäng Avatarstudion" onClose={() => setStudio(null)}>{studio}</ChatReadDialog>, document.body)}
  </div>
}

export function LegendsPreview({ description, images, choice, onVote, busy, error, onRetry, total, children }) {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(false)
  const gallery = images?.length ? images : ['/swim-legends-studio.jpg']
  const active = index < gallery.length ? index : 0
  const alt = images?.length ? 'Swim Legends, bild ' + (active + 1) : 'Swim Legends med fyra juniorer från Sverige, Japan, Brasilien och Finland vid bassängen'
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
          'Tack! Du kan ändra ditt svar.' : children ? 'Rösta för att lämna ett eget förslag.' : 'Tränarna ser bara antalet röster per svar.'}</p>}
      {choice && children}
    </div>
    {zoom && <ChatReadDialog title="Swim Legends" className="legends-zoom" closeLabel="Stäng bilden" onClose={() => setZoom(false)}>
      <img src={gallery[active]} alt={alt} />{controls}
    </ChatReadDialog>}
  </section>
}

function Suggestion({ code, preview, refresh }) {
  const [saved, setSaved] = useState(preview.suggestion)
  const [draft, setDraft] = useState(saved)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState('')
  async function submit(text) {
    if (pending) return
    setPending(true); setError(null); setMessage('')
    try {
      const result = await sendLegends(code, {action:'suggest', revision:preview.revision, suggestion:text})
      setSaved(result.suggestion)
      setDraft(result.suggestion)
      setMessage(result.suggestion ? 'Tack för din idé!' : 'Förslaget är borttaget. Din röst är kvar.')
    } catch (e) { setError(e) }
    finally { setPending(false) }
  }
  return <div className="legends-suggestion">
    <label>Vad vill du ha med i spelet? <span>Frivilligt</span>
      <textarea maxLength={LEGENDS_SUGGESTION_LIMIT} rows={3} disabled={pending} value={draft}
        placeholder="Jag skulle vilja tävla i lagkapp med mina kompisar…"
        onChange={event => { setDraft(event.target.value); setMessage(''); setError(null) }} />
    </label>
    <div><small>Tränarna ser texten utan namn. Undvik personuppgifter.</small>
      <span>{draft.length}/{LEGENDS_SUGGESTION_LIMIT}</span></div>
    <div>
      {saved && <button type="button" disabled={pending} onClick={() => submit('')}>Ta bort förslag</button>}
      <button type="button" disabled={pending || !draft.trim() || draft.trim() === saved} onClick={() => submit(draft.trim())}>
        {pending ? 'Sparar…' : !saved ? 'Skicka förslag' : saved === draft.trim() ? '✓ Sparat' : 'Spara ändringar'}
      </button>
    </div>
    {error && <p role="alert">{error.message} {error.status === 409 && <button type="button" onClick={refresh}>Hämta igen</button>}</p>}
    {message && <p role="status">{message}</p>}
  </div>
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
    busy={busy || !images} error={error} onRetry={() => { setError(''); setRetry(n => n+1); refresh() }}>
    {typeof preview.suggestion === 'string' && <Suggestion code={code} preview={preview} refresh={refresh} />}
  </LegendsPreview>
}
