import React, { createContext, useContext, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import { InfoImages } from './coach-info-images.jsx'
import { useCommunityChannel } from './use-community-channel.js'
import { formatFeedDate } from './community-date.js'
import { infoImageLabel } from '../shared/coach-info-images.js'
import './message-confirmations.css'

const Inbox = createContext(null)
const keyFor = item => (item.thread ? 'private:' : 'group:') + item.id

export function ImportantMessages({ code, request, channel, children }) {
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(null)
  const [failure, setFailure] = useState(null)
  const saving = useRef(false)
  const pending = channel.data?.pending || []
  const confirmed = channel.data?.confirmed || []
  const index = pending.findIndex(item => keyFor(item) === selected)
  const current = pending[index]
  const refresh = () => channel.refresh({force:true}).catch(() => {})
  async function confirm(item) {
    if (saving.current) return
    const key = keyFor(item)
    saving.current = true
    setBusy(key)
    setFailure(null)
    try {
      const result = await request('/api/community', code, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({action:'confirm-important-message', kind:item.thread ? 'private' : 'group', messageId:item.id}),
      })
      if (!result.ok) throw new Error('Försök igen.')
      channel.setData(data => ({
        ...data,
        pending:(data.pending || []).filter(row => keyFor(row) !== key),
        confirmed:[...new Set([...(data.confirmed || []),key])],
      }))
      setSelected(null)
    } catch (error) {
      setFailure({key, text:error.message || 'Kunde inte bekräfta. Försök igen.'})
      refresh()
    } finally { saving.current = false; setBusy(null) }
  }
  return <Inbox.Provider value={{pending,confirmed,busy,failure,confirm}}>
    {channel.data?.confirmationError && <p className="important-error" role="status">Kunde inte uppdatera bekräftelser. <button className="text-button" type="button" onClick={refresh}>Försök igen</button></p>}
    {pending.length > 0 && <button className="important-pin" type="button" aria-haspopup="dialog" onClick={() => setSelected(keyFor(pending[0]))}>
      <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 3h10l-1 8 3 3v2H5v-2l3-3zM12 16v6"/>
      </svg>
      <span><strong>Viktigt · {pending.length} att bekräfta</strong>
        <span>{pending[0].thread ? '🔒 Privat · ' : ''}{pending[0].content}</span></span>
      <b>Läs →</b>
    </button>}
    {current && <ChatReadDialog title={current.thread ? 'Privat från tränarna' : 'Viktigt från tränarna'}
      eyebrow={formatFeedDate(current.createdAt)} className="important-dialog" closeLabel="Stäng meddelandet" onClose={() => setSelected(null)}>
      {pending.length > 1 && <div className="info-album-nav">
        <button type="button" disabled={!index || !!busy} onClick={() => setSelected(keyFor(pending[index-1]))}>← Föregående</button>
        <strong>{index+1} / {pending.length}</strong>
        <button type="button" disabled={index===pending.length-1 || !!busy} onClick={() => setSelected(keyFor(pending[index+1]))}>Nästa →</button>
      </div>}
      {(!current.imageCount || current.content !== infoImageLabel(current.imageCount)) && <p className="important-body">{current.content}</p>}
      {current.imageCount > 0 && <InfoImages key={selected} item={current} code={code} request={request} active />}
      <MessageConfirmation item={current}/>
    </ChatReadDialog>}
    {children}
  </Inbox.Provider>
}

function ConfirmationDetails({item, code, request, onClose}) {
  const channel = useCommunityChannel({ code, request, channel:'confirmationDetails=' + encodeURIComponent(item.id) + '&kind=' + (item.thread ? 'private' : 'group') })
  const data = channel.data
  return createPortal(<ChatReadDialog title={data ? `Bekräftat av ${data.confirmedCount} av ${data.recipientCount}` : 'Bekräftelser'}
    eyebrow={formatFeedDate(item.createdAt)} onClose={onClose} closeLabel="Stäng bekräftelselistan">
    {channel.error ? <p role="status">Listan kunde inte uppdateras. <button type="button" className="text-button"
      onClick={() => channel.refresh({force:true}).catch(() => {})}>Försök igen</button></p>
      : !data ? <p role="status">Hämtar bekräftelser…</p>
      : !data.recipientCount ? <p>Inga aktiva mottagare kvar för meddelandet.</p>
      : !data.missing.length ? <p>Alla mottagare har bekräftat.</p>
      : <><h3>Väntar på bekräftelse · {data.missing.length}</h3>
        <ul>{data.missing.map(person => <li key={person.id}><span aria-hidden="true">{person.emoji || '🏊'}</span>{person.displayName}</li>)}</ul></>}
    <p className="info-read-dialog-note">Här räknas bara de som själva tryckt på ”Jag har läst och förstått”.</p>
  </ChatReadDialog>, document.body)
}

export function MessageConfirmation({item, coach, code, request}) {
  const inbox = useContext(Inbox)
  const [open, setOpen] = useState(false)
  const key = keyFor(item)
  if (coach) return <>
    <button className="important-action" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>Visa bekräftelser →</button>
    {open && <ConfirmationDetails {...{item,code,request}} onClose={() => setOpen(false)} />}
  </>
  if (inbox?.confirmed.includes(key)) return <span className="important-confirmed">✓ Du har bekräftat</span>
  if (!inbox?.pending.some(message => keyFor(message) === key)) return null
  return <>
    <button className="important-action" type="button" disabled={!!inbox.busy} aria-busy={inbox.busy === key}
      onClick={() => inbox.confirm(item)}>{inbox.busy === key ? 'Bekräftar…' : 'Jag har läst och förstått'}</button>
    {inbox.failure?.key === key && <p role="alert">{inbox.failure.text}</p>}
  </>
}
