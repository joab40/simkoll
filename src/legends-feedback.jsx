import React, { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import { feedbackArea, feedbackAreas, feedbackKinds, feedbackLimit } from '../shared/legends-feedback.js'
import './legends-feedback.css'

const prompts = {
  feedback:['Vad tycker du?', 'Vad var roligt eller svårt att förstå?'],
  idea:['Vad skulle du vilja lägga till?', 'Berätta om din idé och hur den skulle fungera.'],
  bug:['Vad gick fel?', 'Vad gjorde du precis innan? Vad hände och vad väntade du dig?'],
}

function Icon({ kind }) {
  const paths = {
    feedback:'M6 17H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-7l-6 4z M7 8h10M7 12h6',
    idea:'M9 17c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9z M10 21h4 M12 16v-5l-2-2m2 2 2-2',
    bug:'M6 14v-3a6 6 0 0 1 12 0v3a6 6 0 0 1-12 0z M6 10h12 M12 10v10 M9 5 7 2m8 3 2-3 M6 9 3 6m3 7H2m5 4-4 3M18 9l3-3m-3 7h4m-5 4 4 3',
    sent:'M3 12l6 6L21 6',
  }
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
    strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind]}/></svg>
}

export default function BetaFeedback({ save, screen }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)
  function show() {
    setSent(false)
    if (!draft?.message.trim()) {
      setDraft({ kind:'feedback', area:feedbackArea(screen?.current ?? 'entry'), message:'', blocking:false })
      request.current = null
    }
    setOpen(true)
  }
  function close() {
    setOpen(false)
    setError('')
  }
  function change(fields) {
    request.current = null
    setError('')
    setDraft({ ...draft, ...fields })
  }
  async function submit(event) {
    event.preventDefault()
    if (busy || !draft.message.trim()) return
    setBusy(true)
    setError('')
    try {
      request.current ??= crypto.randomUUID()
      const result = await save({ action:'beta-feedback', requestId:request.current, ...draft, message:draft.message.trim() })
      if (!result.sent) throw new Error()
      setSent(true)
      setDraft(null)
    } catch (e) {
      setError(e.status ? e.message : 'Kunde inte bekräfta att meddelandet kom fram. Din text finns kvar. Försök igen.')
    } finally { setBusy(false) }
  }
  return <>
    <button className="sl-beta-trigger" type="button" aria-haspopup="dialog" aria-label="Beta – ge feedback eller rapportera en bugg" onClick={show}>
      <b>Beta</b><Icon kind="feedback"/><span>Feedback<span> &amp; buggar</span></span>
    </button>
    {open && createPortal(<ChatReadDialog className="sl-feedback-dialog" eyebrow="Swim Legends · Beta"
      title={sent ? 'Tack för hjälpen!' : 'Feedback & buggar'} closeLabel="Stäng feedback" onClose={close}>
      {sent ? <div className="sl-feedback-sent" role="status">
        <Icon kind="sent"/>
        <p>Ditt meddelande har skickats till tränarna.</p>
        <button type="button" onClick={close}>Tillbaka till spelet</button>
      </div> : <form onSubmit={submit}>
        <div className="sl-feedback-kinds" role="group" aria-label="Typ av meddelande">
          {Object.entries(feedbackKinds).map(([key, label]) => <button key={key} type="button" disabled={busy}
            aria-pressed={draft.kind === key} onClick={() => change({ kind:key, blocking:key === 'bug' && draft.blocking })}>
            <Icon kind={key}/>{label}
          </button>)}
        </div>
        <label>Var i spelet?
          <select value={draft.area} disabled={busy} onChange={e => change({ area:e.target.value })}>
            {Object.entries(feedbackAreas).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>{prompts[draft.kind][0]}
          <textarea required maxLength={feedbackLimit} disabled={busy} rows={4} placeholder={prompts[draft.kind][1]}
            value={draft.message} onChange={e => change({ message:e.target.value })}/>
          <small aria-hidden="true">{draft.message.length} / {feedbackLimit}</small>
        </label>
        {draft.kind === 'bug' && <label className="sl-feedback-block">
          <input type="checkbox" checked={draft.blocking} disabled={busy} onChange={e => change({ blocking:e.target.checked })}/>
          Jag kan inte spela vidare
        </label>}
        <p>Tränarna ser meddelandet utan ditt namn. Undvik att skriva personuppgifter.</p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy || !draft.message.trim()}>{busy ? 'Skickar…' :
          draft.kind === 'bug' ? 'Skicka buggrapport' : draft.kind === 'idea' ? 'Skicka idé' : 'Skicka feedback'}
          <span aria-hidden="true"> →</span>
        </button>
      </form>}
    </ChatReadDialog>, document.body)}
  </>
}
