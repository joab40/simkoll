import React, { useEffect, useRef, useState } from 'react'
import { startVisiblePolling } from './visible-refresh.js'

const byName = new Intl.Collator('sv-SE', { numeric: true, sensitivity: 'base' }).compare
const dateLabel = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short',
  hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' })

function PeopleList({ title, people, groupNames, empty, toggle, busy }) {
  return <section className="quiz-roster-column">
    <h3>{title} <span className="quiz-pill">{people.length}</span></h3>
    {people.length ? <ul>
      {people.map(person => <li key={person.id}>
        <span className="quiz-roster-avatar" aria-hidden="true">{person.emoji || '🏊'}</span>
        <div><strong>{person.name}</strong><small>{groupNames.get(person.group) || ''}</small></div>
        {toggle && <button type="button" className="text-button quiz-card-toggle" disabled={busy}
          aria-label={`${person.cardHidden ? 'Visa kortet igen för' : 'Dölj kortet för'} ${person.name}`} onClick={() => toggle(person)}>
          {person.cardHidden ? 'Dolt · Visa igen' : 'Dölj kortet'}
        </button>}
        {person.remindedAt && <small className="quiz-reminded-at">Påmind <time dateTime={person.remindedAt}>{dateLabel.format(new Date(person.remindedAt))}</time></small>}
      </li>)}
    </ul> : <p className="empty">{empty}</p>}
  </section>
}

export default function QuizParticipation({ quiz, groups, code, request, requestChange }) {
  const [expanded, setExpanded] = useState(false)
  const [people, setPeople] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [sendError, setSendError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const requestId = useRef(null)
  const sendingRef = useRef(false)
  const open = quiz.status === 'open'
  const groupNames = new Map(groups)

  useEffect(() => {
    if (!expanded) return
    const controller = new AbortController()
    const load = async () => {
      try {
        const data = await request(`/api/community?quiz=roster&id=${quiz.id}`, code, { signal: controller.signal, retry: false })
        if (!controller.signal.aborted) { setPeople(data.people); setLoadError('') }
      } catch (error) {
        if (!controller.signal.aborted) { setPeople(null); setLoadError(error.message) }
        throw error
      }
    }
    const stop = open ? startVisiblePolling(load, 15000, { freshFor: 10000, events: ['focus'] }) : null
    if (!stop) void load().catch(() => {})
    return () => { controller.abort(); stop?.() }
  }, [attempt, code, expanded, open, quiz.id, request])

  const remind = async () => {
    if (sendingRef.current) return
    sendingRef.current = true
    requestId.current ??= crypto.randomUUID()
    setSending(true)
    setSendError('')
    setNotice('')
    try {
      const { count } = await requestChange(request, code, { action: 'remind-quiz', quizId: quiz.id, requestId: requestId.current })
      requestId.current = null
      setNotice(count === 0 ? 'Inga simmare har quizet kvar.' : `Påminnelse skickad till ${count} simmare.`)
      setAttempt(current => current + 1)
    } catch (error) {
      // Reuse the identifier when the request's outcome is uncertain.
      if (error.status && error.status < 500) requestId.current = null
      setSendError(error.message)
    } finally { sendingRef.current = false; setSending(false) }
  }

  const ordered = people?.slice().sort((a, b) => byName(a.name, b.name))
  const toggle = async person => {
    if (sendingRef.current) return
    sendingRef.current = true
    setSending(true)
    setSendError('')
    setNotice('')
    try {
      const { hidden } = await requestChange(request, code, {
        action: 'quiz-card-visibility', quizId: quiz.id, revision: quiz.revision, profileId: person.id, hidden: !person.cardHidden,
      })
      setPeople(current => current?.map(p => p.id === person.id ? { ...p, cardHidden: hidden } : p))
      setNotice(hidden ? `Kortet är dolt för ${person.name}. Svaret finns kvar.` : `Kortet kan visas för ${person.name} inom 30 dagar efter avslut.`)
    } catch (reason) { setSendError(reason.message) }
    finally { sendingRef.current = false; setSending(false) }
  }
  const answered = ordered?.filter(person => person.submittedAt) || []
  const pending = ordered?.filter(person => !person.submittedAt) || []
  return <details className="quiz-roster" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary><strong>Svarstatus</strong>{people && <span>{answered.length} svarat{open ? ` · ${pending.length} kvar` : ''}</span>}</summary>
    <div className="quiz-roster-body">
      {loadError && <p role="alert" className="quiz-error">{loadError}{' '}
        <button type="button" className="text-button" onClick={() => { setLoadError(''); setAttempt(current => current + 1) }}>Hämta igen</button></p>}
      {!people && !loadError && <p className="empty" role="status">Hämtar svarstatus…</p>}
      {people && <>
        <div className="quiz-roster-columns" data-open={open}>
          <PeopleList title="Har svarat" people={answered} groupNames={groupNames} empty="Inga svar ännu."
            busy={sending} toggle={!open && quiz.canDelete && !quiz.cardsHidden && toggle} />
          {open && <PeopleList title="Har kvar" people={pending} groupNames={groupNames} empty="Ingen väntar på att svara." />}
        </div>
        {open && pending.length > 0 && <div className="quiz-roster-actions">
          <button aria-busy={sending} type="button" className="secondary-button" disabled={sending} onClick={remind}>
            {sending ? 'Skickar…' : `Påminn ${pending.length} simmare`}
          </button>
        </div>}
      </>}
      {notice && <p className="quiz-success" role="status">{notice}</p>}
      {sendError && <p className="quiz-error" role="alert">{sendError}</p>}
    </div>
  </details>
}
