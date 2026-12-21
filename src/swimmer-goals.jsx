import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { GoalAnalysisImage } from './goal-creation-tools.jsx'
import { DrylandProgramRunner } from './dryland-program.jsx'
import { developmentGoalLists, swimmerGoalWeek } from '../shared/swimmer-goals.js'
import { goalDateLabel } from '../shared/swimmer-profile-setup.js'
import './swimmer-goals.css'

export const GOAL_STATUS = { planned: 'Planerat', active: 'Pågår', paused: 'Pausat', complete: 'Klart' }
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' })
const weekFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' })
const post = (url, code, body) => apiRequest(url, code, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

function GoalWeek({ training, profileId, today }) {
  const { start, end, goals, swimGoal } = swimmerGoalWeek(training, profileId, today)
  const scheduled = goals.filter(goal => goal.startsOn)
  const current = goals.filter(goal => goal.target !== null)
  return <section className="goal-week">
    <header>
      <h2>Veckomål</h2>
      <span>{weekFormat.formatRange(new Date(start), new Date(end))}</span>
    </header>
    {current.map(goal => <div key={goal.key} className="goal-progress">
      <span>{goal.label}</span>
      <span className="goal-meter" aria-hidden="true" hidden={goal.target === 0}>
        {goal.target > 0 && <i style={{ width: Math.min(100, goal.count / goal.target * 100) + '%' }} />}
      </span>
      <strong>{goal.target > 0 && goal.count >= goal.target && '✓ '}
        {goal.count <= goal.target && goal.target > 0 ? goal.count + ' av ' + goal.target + ' pass' : goal.count + ' pass · mål ' + goal.target}
      </strong>
    </div>)}
    {!goals.length && <p>Du och din tränare bestämmer tillsammans hur många pass du siktar på varje vecka.</p>}
    {swimGoal && <details>
      <summary>Mitt terminsmål</summary>
      <strong>{swimGoal.title}</strong>
      <p>{swimGoal.target} simpass i veckan · {goalDateLabel(swimGoal.startDate)}{swimGoal.endDate && ' – ' + goalDateLabel(swimGoal.endDate)}</p>
    </details>}
    {scheduled.map(goal => <p key={goal.key}>{goal.label} · {goal.pendingTarget} pass i veckan från {goalDateLabel(goal.startsOn)}</p>)}
  </section>
}

function GoalMessages({ updates }) {
  if (!updates.length) return null
  const message = update => <div className="goal-message" key={update.id}>
    <div>
      <strong>{update.authorRole === 'coach' ? 'Tränarna' : 'Mitt svar'}</strong>
      {update.points > 0 && <b>+{update.points} poäng</b>}
      {update.createdAt && <time dateTime={update.createdAt}>{goalDateLabel(dayFormat.format(new Date(update.createdAt)))}</time>}
    </div>
    <p>{update.content}</p>
  </div>
  // Updates arrive newest first. Show the latest next to the reply field.
  return <section className="goal-messages" aria-label="Svar på målet">
    {updates.length > 1 && <details>
      <summary>Tidigare svar ({updates.length - 1})</summary>
      {updates.slice(1).reverse().map(message)}
    </details>}
    {message(updates[0])}
  </section>
}

function DevelopmentGoal({ code, goal, visible, reload, draft, setDraft }) {
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const complete = goal.status === 'complete'
  const updates = goal.updates || []
  const send = async event => {
    event.preventDefault()
    const content = draft.trim()
    if (sending || !content) return
    setSending(true)
    setError('')
    try {
      await post('/api/goals', code, { goalId: goal.id, content })
      setDraft('')
      setSent(true)
      await reload()
    } catch (reason) {
      setError(reason.message || 'Kunde inte skicka svaret. Försök igen.')
    } finally { setSending(false) }
  }
  return <details className="swimmer-goal-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      <span className="goal-meta">
        {!goal.swimmerSeenAt && !complete && <b>Nytt</b>}
        <span className={'goal-status ' + goal.status}>{GOAL_STATUS[goal.status]}</span>
        {goal.targetDate && <span>Måldatum {goalDateLabel(goal.targetDate)}</span>}
      </span>
      <strong className="goal-name">{goal.title}</strong>
      {!complete && goal.nextStep && <span className="goal-step">
        <b>Nästa steg</b><span>{goal.nextStep}</span>
      </span>}
      {!open && <span className="goal-card-action">
        {complete ? 'Visa mål' : 'Läs och svara'}
        {updates.length > 0 && <span> · {updates.length} svar</span>}
        {goal.hasVideo ? ' · Video' : goal.hasImage ? ' · Bild' : ''}
        {draft.trim() ? ' · Utkast' : ''}
      </span>}
    </summary>
    {open && <div className="swimmer-goal-body">
      {goal.description && <p>{goal.description}</p>}
      {complete && goal.nextStep && <p><strong>Nästa steg</strong> {goal.nextStep}</p>}
      {visible && <GoalAnalysisImage goal={goal} code={code} />}
      <GoalMessages updates={updates} />
      {!complete && <form onSubmit={send} className="goal-reply">
        <label>Mitt svar till tränarna
          <span>Bara du och tränarna ser ditt svar.</span>
          <textarea maxLength={1000} rows={3} value={draft} disabled={sending} placeholder="Hur går det? Vad vill du fråga om?"
            onChange={event => { setDraft(event.target.value); setError(''); setSent(false) }} />
        </label>
        <div>
          <small>{draft.length}/1000</small>
          <button type="submit" className="primary-button" disabled={sending || !draft.trim()}>
            {sending ? 'Skickar…' : 'Skicka till tränarna'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {sent && <p role="status">✓ Svaret är skickat till tränarna.</p>}
      </form>}
    </div>}
  </details>
}

function ProgramGoal({ goal, code, reload }) {
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  const submit = async () => {
    if (busy || submitted) return
    setBusy(true)
    setError('')
    try {
      await post('/api/training', code, { action: 'submit-program-goal', goalId: goal.id })
      setSubmitted(true)
      await reload()
    } catch (reason) { setError(reason.message) }
    finally { setBusy(false) }
  }
  const waiting = submitted || goal.status === 'submitted'
  return <div className="swimmer-program-goal">
    <strong>{goal.title} · {goal.rewardPoints} poäng</strong>
    <p>{goal.description}</p>
    {waiting ? <p role="status">Väntar på tränarens godkännande</p> : <>
      {goal.status === 'approved' && <p>✓ Godkänt! {goal.coachFeedback}</p>}
      {goal.status === 'continue' && <p>Fortsätt jobba · {goal.coachFeedback}</p>}
      {['active', 'continue'].includes(goal.status) && <button className="primary-button" type="button" disabled={busy} onClick={submit}>
        {busy ? 'Skickar…' : 'Redo för godkännande →'}
      </button>}
    </>}
    {error && <p role="alert">{error}</p>}
  </div>
}

function GoalProgram({ training, assignment, code, reload, StrengthRunner }) {
  const [visited, setVisited] = useState(false)
  const strength = assignment.program.type === 'strength'
  const goals = (training.programGoals || []).filter(goal => goal.assignmentId === assignment.id)
  return <details className="swimmer-goal-card" onToggle={event => { if (event.currentTarget.open) setVisited(true) }}>
    <summary>
      <span className="goal-meta">{strength ? 'Styrketräning' : 'Landträning'}{goals.length > 0 && ' · ' + goals.length + ' programmål'}</span>
      <strong className="goal-name">{assignment.program.title}</strong>
    </summary>
    {visited && <div className="swimmer-goal-body">
      {assignment.program.description && <p>{assignment.program.description}</p>}
      {goals.map(goal => <ProgramGoal key={goal.id} goal={goal} code={code} reload={reload} />)}
      {strength
        ? <StrengthRunner assignment={assignment} logs={training.strengthLogs || []} code={code} onSaved={reload} />
        : <DrylandProgramRunner assignment={assignment} logs={training.drylandLogs || []} sessions={training.sessions || []} code={code} onSaved={reload} />}
    </div>}
  </details>
}

// A failed refresh should leave existing forms and any unsent text in place.
function useSwimmerData(url, code, onLoaded) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const pending = useRef(null)
  const reload = async () => {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setFailed(false)
    try {
      const result = await apiRequest(url, code, { signal: controller.signal })
      if (controller.signal.aborted) return
      setData(result)
      onLoaded?.(result)
    } catch { if (!controller.signal.aborted) setFailed(true) }
  }
  useEffect(() => {
    reload()
    return () => pending.current?.abort()
  }, [code, url])
  return { data, failed, reload }
}

function LoadingState({ resource, label }) {
  if (resource.failed) return <div role="alert" className="goal-notice">
    Kunde inte hämta {label}. <button type="button" onClick={resource.reload}>Försök igen</button>
  </div>
  if (!resource.data) return <p className="goal-notice" role="status">Hämtar {label}…</p>
  return null
}

export default function MyGoals({ code, profileId, onTrainingChange, setNewGoals, onBack, theme, StrengthRunner }) {
  const [view, setView] = useState('current')
  const [help, setHelp] = useState(false)
  const [drafts, setDrafts] = useState({})
  const viewed = useRef(new Set())
  const training = useSwimmerData('/api/training', code, onTrainingChange)
  const development = useSwimmerData('/api/goals', code)
  const { current, completed } = developmentGoalLists(development.data?.goals || [])
  const assignments = training.data?.assignments || []
  const hasDraft = Object.values(drafts).some(text => text.trim())
  useEffect(() => {
    if (!hasDraft) return
    const warn = event => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasDraft])
  useEffect(() => {
    if (view !== 'current' || !development.data) return
    const ids = development.data.goals
      .filter(goal => !goal.swimmerSeenAt && !goal.archivedAt && goal.status !== 'complete' && !viewed.current.has(goal.id))
      .map(goal => goal.id)
    // The goals endpoint accepts at most 30 acknowledgements per request.
    for (let offset = 0; offset < ids.length; offset += 30) {
      const goalIds = ids.slice(offset, offset + 30)
      goalIds.forEach(id => viewed.current.add(id))
      post('/api/goals', code, { action: 'mark-viewed', goalIds })
        .then(() => setNewGoals?.(previous => previous.filter(goal => !goalIds.includes(goal.id))))
        .catch(() => goalIds.forEach(id => viewed.current.delete(id)))
    }
  }, [code, development.data, view, setNewGoals])

  const back = () => {
    if (!hasDraft || window.confirm('Du har ett oskickat svar. Vill du lämna sidan ändå?')) onBack()
  }
  const tabs = [
    ['current', 'Aktuella', current.length],
    ['completed', 'Klara', completed.length],
    ['programs', 'Program', assignments.length],
  ]
  const card = (goal, visible) => <DevelopmentGoal key={goal.id} goal={goal} code={code} visible={visible}
    reload={development.reload} draft={drafts[goal.id] || ''}
    setDraft={text => setDrafts(previous => ({ ...previous, [goal.id]: text }))} />

  return <div className={'swimmer-goals theme-' + theme}>
    <div className="schedule-links">
      <button type="button" onClick={back}>← Tillbaka</button>
      <button type="button" aria-expanded={help} onClick={() => setHelp(!help)}>{help ? 'Stäng hjälp' : 'Hjälp med målen'}</button>
    </div>
    {help && <section className="goal-help">
      <h2>Så följer du dina mål</h2>
      <p><strong>Aktuella</strong> visar vad du och tränaren har bestämt. Öppna ett mål för att se hela beskrivningen och svara. Bara du och dina tränare kan läsa svaren.</p>
      <p><strong>Klara</strong> samlar avslutade mål och tidigare svar.</p>
      <p><strong>Program</strong> visar dina styrke- och landpass. Här kan du spara resultat och skicka programmål till tränaren för godkännande.</p>
      <p>Tränaren sätter dina veckomål tillsammans med dig. Bara genomförda pass räknas.</p>
    </section>}
    <section className="schedule-overview">
      <div className="schedule-heading"><h1>Mina mål</h1></div>
      <LoadingState resource={training} label="veckomål och program" />
      {training.data && <GoalWeek training={training.data} profileId={profileId} today={dayFormat.format(new Date())} />}
    </section>
    <div className="swimmer-tabs" role="group" aria-label="Visa i Mina mål">
      {tabs.map(([key, label, count]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
        aria-label={(key === 'programs' ? label : label + ' utvecklingsmål') + (count ? ', ' + count : '')}>
        {label}{count > 0 && <span>{count}</span>}
      </button>)}
    </div>
    {view !== 'programs' && <LoadingState resource={development} label="utvecklingsmål" />}
    <section hidden={view !== 'current'} aria-label="Aktuella utvecklingsmål">
      {current.map(goal => card(goal, view === 'current'))}
      {development.data && !current.length && <div className="goal-empty">
        <h2>Inga aktuella utvecklingsmål</h2>
        <p>Här ser du nästa steg när din tränare lägger till ett mål för dig.</p>
      </div>}
    </section>
    <section hidden={view !== 'completed'} aria-label="Klara utvecklingsmål">
      {completed.map(goal => card(goal, view === 'completed'))}
      {development.data && !completed.length && <div className="goal-empty">
        <h2>Inga klara mål ännu</h2>
        <p>När tränaren markerar ett mål som klart hittar du det här tillsammans med era svar.</p>
      </div>}
    </section>
    <section hidden={view !== 'programs'} aria-label="Mina program">
      {assignments.map(assignment => <GoalProgram key={assignment.id} training={training.data}
        assignment={assignment} code={code} reload={training.reload} StrengthRunner={StrengthRunner} />)}
      {training.data && !assignments.length && <div className="goal-empty">
        <h2>Inga program ännu</h2>
        <p>Här hittar du styrke- och landträningsprogram som tränaren delar med dig.</p>
      </div>}
    </section>
  </div>
}
