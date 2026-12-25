import { useState } from 'react'
import { apiRequest } from './api-request.js'

export function AppFeedbackCard({ code, coach = false }) {
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ rating: 0, bestArea: '', improveArea: '', featureRequest: '', comment: '' })
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))
  async function submit(event) {
    event.preventDefault()
    if (!form.rating || saving) return
    setSaving(true)
    setError('')
    try {
      await apiRequest('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'app-feedback', ...form }) })
      setSent(true)
    } catch (reason) { setError(reason.message) }
    finally { setSaving(false) }
  }
  if (sent) return <section className="app-feedback-card compact" role="status">
    <span aria-hidden="true">✓</span><div><strong>Tack för feedbacken!</strong><small>Den hjälper oss att göra Simkoll bättre.</small></div>
  </section>
  return <section className={`app-feedback-card${open ? ' open' : ''}`}>
    <button type="button" className="app-feedback-trigger" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span aria-hidden="true">{coach ? '💬' : <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7.5 18.5 3 21V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v5.5a5 5 0 0 1-5 5z" />
        <path strokeWidth="2.6" d="M8 11h0m4 0h0m4 0h0" />
      </svg>}</span>
      <div><strong>Hur kan vi göra Simkoll bättre?</strong><small>{coach ? 'Tränarfeedback · tar mindre än en minut.' : 'Tar mindre än en minut'}</small></div>
      <b aria-hidden="true">{coach ? (open ? '×' : '→') : <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>}</b>
    </button>
    {open && <form onSubmit={submit} className="app-feedback-form">
      <fieldset><legend>Hur känns appen hittills?</legend>
        <div className="app-rating">{['😕', '😐', '🙂', '😄', '🤩'].map((emoji, index) =>
          <button type="button" className={form.rating === index + 1 ? 'selected' : ''} key={emoji}
            aria-pressed={form.rating === index + 1} aria-label={`Betyg ${index + 1} av 5`} onClick={() => set('rating', index + 1)}>
            {emoji}<small>{index + 1}</small>
          </button>)}</div>
      </fieldset>
      <label>Vad gillar du mest?<select value={form.bestArea} onChange={(event) => set('bestArea', event.target.value)}><option value="">Välj ett alternativ…</option><option value="checkin">Check-in</option><option value="goals">Mina mål</option><option value="games">Simkoll Arkad</option><option value="planning">Träningsplanering</option><option value="messages">Pepp och meddelanden</option><option value="other">Annat</option></select></label>
      <label>Vad kan bli bättre?<select value={form.improveArea} onChange={(event) => set('improveArea', event.target.value)}><option value="">Välj ett alternativ…</option><option value="speed">Snabbhet och enkelhet</option><option value="design">Design och utseende</option><option value="content">Innehåll</option><option value="features">Funktioner</option><option value="other">Annat</option></select></label>
      <label>Vilken funktion vill du helst se?<select value={form.featureRequest} onChange={(event) => set('featureRequest', event.target.value)}><option value="">Välj ett alternativ…</option><option value="statistics">Mer statistik</option><option value="games">Fler spel</option><option value="messages">Chatt och pepp</option><option value="planning">Planering</option><option value="other">Annat</option></select></label>
      <textarea aria-label="Kommentar" maxLength={500} placeholder="Något du vill skriva? (frivilligt)" value={form.comment} onChange={event => set('comment', event.target.value)} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" disabled={!form.rating || saving} aria-busy={saving}>{saving ? 'Skickar…' : 'Skicka feedback →'}</button>
    </form>}
  </section>
}
