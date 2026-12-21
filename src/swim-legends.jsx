import React, { useEffect, useRef, useState } from 'react'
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

// Vite remembers preload attempts, including failed stylesheets. Keep that
// failure until a reload so reopening the card cannot launch an unstyled game.
let careerModule
function loadCareer() {
  return careerModule ??= import('./legends-career.jsx').catch(() => null)
}

export function LegendsBeta({ code, profileId, refresh, withPoll }) {
  const [game, setGame] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const closeGuard = useRef(null)
  const playerUrl = legendsUrl + '&player=' + encodeURIComponent(profileId)
  function close() {
    if (!closeGuard.current || closeGuard.current()) setGame(null)
  }
  async function save(body) {
    return apiRequest(playerUrl, code, {
      method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),
    })
  }
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function open() {
    setPending(true); setError('')
    try {
      const [data, module] = await Promise.all([apiRequest(playerUrl, code), loadCareer()])
      if (!Object.hasOwn(data, 'player')) throw new Error('Ditt spelkonto kunde inte läsas. Försök igen.')
      if (!module) { setLoadFailed(true); return }
      setGame({ Career:module.default, player:data.player })
    } catch (e) {
      setError(e.message)
      if (e.status === 403) refresh()
    } finally { setPending(false) }
  }
  return <div className="legends-invite">
    {!withPoll && <img src="/swim-legends-studio.jpg" alt="" loading="lazy" />}
    <div className="legends-copy">
      {!withPoll && <>
        <h3>Din simmare i Swim Legends</h3>
        <p>Skapa din simmare, träna i träningscentret och kör lagkapp på 4 × 25 m.</p>
      </>}
      {loadFailed ? <>
        <p role="alert">Spelet kunde inte laddas. Ladda om Simkoll och öppna spelet igen.</p>
        <div className="legends-ballot-actions">
          <button type="button" onClick={() => window.location.reload()}>Ladda om Simkoll</button>
        </div>
      </> : <button className="primary-button" type="button" onClick={open} disabled={pending}>
        {pending ? 'Öppnar…' : 'Spela Swim Legends Test →'}
      </button>}
      {error && <p role="alert">{error}</p>}
    </div>
    {game && createPortal(<ChatReadDialog title="Swim Legends" eyebrow="Betatest" className="legends-dialog"
      closeLabel="Stäng Swim Legends" onClose={close}>
      <game.Career accountId={'swimmer-' + profileId} initialPlayer={game.player} save={save}
        closeGuard={closeGuard} onRevoked={refresh} />
    </ChatReadDialog>, document.body)}
  </div>
}

export function LegendsPreview({ description, images, choice, onVote, busy, error, onRetry, total }) {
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
          'Du kan ändra ditt svar.' : 'Tränarna ser bara antalet röster per svar.'}</p>}
    </div>
    {zoom && <ChatReadDialog title="Swim Legends" className="legends-zoom" closeLabel="Stäng bilden" onClose={() => setZoom(false)}>
      <img src={gallery[active]} alt={alt} />{controls}
    </ChatReadDialog>}
  </section>
}

// Keep the draft and pending save alive when the voter closes the dialog.
function Suggestion({ code, preview, refresh }) {
  const [saved, setSaved] = useState(preview.suggestion ?? '')
  const [draft, setDraft] = useState(saved)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(text) {
    if (pending) return
    setPending(true); setError(null); setMessage('')
    try {
      const result = await sendLegends(code, {action:'suggest', revision:preview.revision, suggestion:text})
      setSaved(result.suggestion)
      setDraft(result.suggestion)
      setOpen(false)
      setMessage(result.suggestion ? 'Tack för din idé!' : 'Förslaget är borttaget. Din röst är kvar.')
    } catch (e) { setError(e) }
    finally { setPending(false) }
  }
  return <>
    <button className="legends-feedback-button" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {saved ? 'Mitt förslag' : 'Lämna förslag'}
    </button>
    <span className="sr-only" role="status">{message}</span>
    {open && createPortal(<ChatReadDialog title="Din idé" className="legends-poll-dialog"
      closeLabel="Stäng förslaget" onClose={() => setOpen(false)}>
      <div className="legends-suggestion">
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
      </div>
    </ChatReadDialog>, document.body)}
  </>
}

export function LegendsVote({ code, preview, refresh, active }) {
  const [open, setOpen] = useState(false)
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
      setOpen(false)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const total = preview.total + (choice && !preview.choice ? 1 : 0)
  return <div className="legends-ballot">
    <button type="button" className="legends-ballot-art" onClick={() => setOpen(true)} aria-label="Visa spelidén" aria-haspopup="dialog">
      {images ? <img src={images[0] || '/swim-legends-studio.jpg'} draggable="false" alt="" loading="lazy" decoding="async" /> : 'Swim Legends'}
    </button>
    <div className="legends-ballot-summary">
      <small>Spelidé · {total} {total === 1 ? 'röst' : 'röster'}</small>
      <h3 role="status">{choice ? '✓ Ditt svar: ' + LEGENDS_CHOICES[choice] : 'Vill du spela Swim Legends?'}</h3>
      <div className="legends-ballot-actions">
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
          {choice ? 'Ändra svar' : 'Läs mer och rösta →'}
        </button>
        {choice && typeof preview.suggestion === 'string' && <Suggestion code={code} preview={preview} refresh={refresh} />}
      </div>
    </div>
    {open && createPortal(<ChatReadDialog title="Swim Legends" className="legends-poll-dialog"
      closeLabel="Stäng omröstningen" onClose={() => setOpen(false)}>
      <LegendsPreview description={preview.description} images={images} choice={choice} onVote={vote} total={total}
        busy={busy || !images} error={error} onRetry={() => { setError(''); setRetry(n => n+1); refresh() }} />
    </ChatReadDialog>, document.body)}
  </div>
}
