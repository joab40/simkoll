import React, { useEffect, useState } from 'react'
import { feedbackAreas, feedbackKinds, feedbackStatuses } from '../shared/legends-feedback.js'
import { sendLegends } from './swim-legends.jsx'
import './legends-feedback-desk.css'

const date = new Intl.DateTimeFormat('sv-SE', { dateStyle:'medium', timeStyle:'short', timeZone:'Europe/Stockholm' })

function Status({ value, onChange, disabled, label, all }) {
  return <select aria-label={label} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
    {all && <option value="">Alla statusar</option>}
    {Object.entries(feedbackStatuses).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>
}

export default function FeedbackDesk({ code }) {
  const [query, setQuery] = useState({ kind:'', status:'' })
  const [reports, setReports] = useState([])
  const [cursor, setCursor] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const { kind, status } = query

  function load(filter, before) {
    setError('')
    setNotice('')
    setBusy(true)
    if (!before) { setReports([]); setCursor(null) }
    setQuery({ kind, status, ...filter, before })
  }
  useEffect(() => {
    let active = true
    sendLegends(code, { action:'feedback-list', kind:kind || undefined, status:status || undefined, before:query.before })
      .then(({ reports:page, more }) => {
        if (!active) return
        setReports(rows => query.before ? [...rows, ...page] : page)
        setCursor(more ? page.at(-1).id : null)
      })
      .catch(e => { if (active) setError(e.status ? e.message : 'Kunde inte läsa betafeedback. Uppdatera listan.') })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [code, query])

  async function change(row, next) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const saved = await sendLegends(code, { action:'feedback-status', id:row.id, previous:row.status, status:next })
      setReports(rows => rows.map(item => item.id === saved.id ? { ...item, status:saved.status } : item)
        .filter(item => !status || item.status === status))
      setNotice(`Rapport #${row.id} har nu status ${feedbackStatuses[saved.status]}.`)
    } catch (e) {
      setError(e.status ? e.message : 'Kunde inte bekräfta ändringen. Uppdatera listan.')
    } finally { setBusy(false) }
  }

  return <section className="sl-feedback-desk" aria-label="Betafeedback">
    <header>
      <div><h2>Betafeedback</h2><p>Från spelarna i Swim Legends · Senaste först</p></div>
      <button type="button" disabled={busy} onClick={() => load()}>Uppdatera</button>
    </header>
    <div className="sl-feedback-filters">
      <div role="group" aria-label="Filtrera på typ">
        {Object.entries({ '':'Alla', bug:'Buggar', idea:'Idéer', feedback:'Feedback' }).map(([id, name]) =>
          <button type="button" key={id} aria-pressed={kind === id} disabled={busy} onClick={() => load({ kind:id })}>{name}</button>)}
      </div>
      <Status all label="Filtrera på status" disabled={busy} value={status} onChange={status => load({ status })}/>
    </div>
    {error && <p role="alert">{error}</p>}
    <p role="status">{busy ? 'Hämtar…' : notice}</p>
    {!busy && !error && !reports.length && !cursor && <p className="empty">
      {kind || status ? 'Inga rapporter matchar filtret.' : 'Här visas spelarnas feedback, idéer och buggar när de kommer in.'}
    </p>}
    {reports.map(row => <article key={row.id}>
      <div>
        <div className="sl-feedback-meta">
          <b data-kind={row.kind}>{feedbackKinds[row.kind]}</b>
          <strong>{feedbackAreas[row.area]}</strong>
          {row.blocking && <b data-kind="bug">Stoppar spelet</b>}
        </div>
        <p>{row.message}</p>
        <small>#{row.id} · <time dateTime={row.created_at}>{date.format(new Date(row.created_at))}</time></small>
      </div>
      <Status disabled={busy} value={row.status} label={`Status för rapport #${row.id}`} onChange={next => change(row, next)}/>
    </article>)}
    {cursor && <button type="button" disabled={busy} onClick={() => load({}, cursor)}>Visa äldre rapporter</button>}
  </section>
}
