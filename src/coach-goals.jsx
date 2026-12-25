import { CoachTitle } from './module-help.jsx'
import { AsyncButton } from './async-button.jsx'
import { useState, useEffect, useMemo, useRef } from 'react'
import { apiRequest } from './api-request.js'
import { goalCoverage } from './goal-coverage.js'
import { trainingGroupId } from '../shared/club-modules.js'
import { indexRowsBy } from '../shared/index-rows.js'
import { GOAL_STATUS } from './swimmer-goals.jsx'
import GoalCreationTools, { GoalAnalysisImage } from './goal-creation-tools.jsx'
import { GoalMediaEditor } from './goal-video.jsx'
import { uploadGoalVideo } from './goal-video-upload.js'
import { confirmDestructive } from './coach-actions.js'
import { EmptyPeriod } from './coach-stats.jsx'
import { todayKey } from './local-dates.js'

const FEEDBACK_OPTIONS = [
  ['progress', 'Bra framsteg · +5'], ['strong_week', 'Stark träningsvecka · +5'],
  ['milestone', 'Delmål klart · +10'], ['goal_complete', 'Utvecklingsmål klart · +20'],
]

function CoachGoalCard({ goal, code, owner, entry, setFeedback, updateGoal, updateStatus, sendFeedback, manageGoal, onRead, onMediaSaved, initialAttachment, reveal, externalBusy = false }) {
  const [expanded, setExpanded] = useState(Boolean(reveal))
  const [editing, setEditing] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [mediaBusy, setMediaBusy] = useState(false)
  const [editDraft, setEditDraft] = useState({ title: goal.title, description: goal.description, nextStep: goal.nextStep || '' })
  const panelId = `coach-goal-${goal.id}`
  useEffect(() => { if (reveal) setExpanded(true) }, [reveal])
  const beginEdit = () => { setEditDraft({ title: goal.title, description: goal.description, nextStep: goal.nextStep || '' }); setEditing(true) }
  const saveEdit = async (event) => {
    event.preventDefault()
    if (!editDraft.title.trim() || !editDraft.description.trim()) return
    setSavingEdit(true)
    try { await updateGoal(goal.id, editDraft); setEditing(false) } catch (error) { window.alert(error.message) } finally { setSavingEdit(false) }
  }
  const visiblyUpdated = goal.updatedAt && goal.createdAt && new Date(goal.updatedAt) - new Date(goal.createdAt) > 60000
  const archived = Boolean(goal.archivedAt)
  const unreadReplies = archived ? 0 : goal.updates.filter((update) => update.authorRole === 'swimmer' && !update.coachSeenAt).length
  const managementDisabled = editing || savingEdit || mediaBusy || externalBusy
  return <article id={`coach-goal-card-${goal.id}`} className={`coach-goal-card${expanded ? ' expanded' : ''}`}>
    <button type="button" className="coach-goal-toggle" disabled={mediaBusy || externalBusy} aria-expanded={expanded} aria-controls={panelId} onClick={() => { if (!expanded && unreadReplies) onRead(goal.id); setExpanded((current) => !current) }}>
      <strong className="coach-goal-heading">{goal.title}</strong>
      <span className="coach-goal-toggle-meta">
        {unreadReplies > 0 && <span className="goal-reply-badge">{unreadReplies} {unreadReplies === 1 ? 'nytt svar' : 'nya svar'}</span>}
        <span className={`goal-status ${archived ? 'archived' : goal.status}`}>{archived ? 'Arkiverat' : GOAL_STATUS[goal.status]}</span>
      </span>
      <span className="coach-goal-chevron" aria-hidden="true">⌄</span>
    </button>
    {expanded && <div className="coach-goal-content" id={panelId}>
      <div className="coach-goal-controls">
        {!archived && <label className="coach-goal-status-control">Status<select value={goal.status} disabled={savingEdit || mediaBusy || externalBusy} onChange={(event) => updateStatus(goal.id, event.target.value)}>{Object.entries(GOAL_STATUS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
        <div className="coach-goal-actions">
          {!archived && !editing && <button type="button" className="secondary-button" disabled={mediaBusy || externalBusy} onClick={beginEdit}>Redigera mål</button>}
          <button type="button" className="secondary-button" disabled={managementDisabled} onClick={() => manageGoal(goal, archived ? 'restore' : 'archive')}>{archived ? 'Återställ mål' : 'Arkivera mål'}</button>
          <button type="button" className="delete-goal" disabled={managementDisabled} onClick={() => manageGoal(goal, 'delete')}>Radera mål</button>
        </div>
      </div>
      {editing ? <form className="coach-goal-edit-form" onSubmit={saveEdit}><label>Rubrik<input required maxLength="100" value={editDraft.title} onChange={(event) => setEditDraft({ ...editDraft, title: event.target.value })} /></label><label>Beskrivning<textarea required maxLength="2000" value={editDraft.description} onChange={(event) => setEditDraft({ ...editDraft, description: event.target.value })} /></label><label>Nästa steg<input maxLength="500" value={editDraft.nextStep} onChange={(event) => setEditDraft({ ...editDraft, nextStep: event.target.value })} /></label><div><button type="button" className="text-button" disabled={savingEdit} onClick={() => setEditing(false)}>Avbryt</button><button aria-busy={savingEdit} className="primary-button" disabled={savingEdit || !editDraft.title.trim() || !editDraft.description.trim()}>{savingEdit ? 'Sparar…' : 'Spara ändringar'}</button></div></form> : <><p>{goal.description}</p>{goal.nextStep && <div className="next-step"><strong>Nästa steg</strong><span>{goal.nextStep}</span></div>}</>}
      <GoalAnalysisImage goal={goal} code={code} />
      {!archived && <GoalMediaEditor goal={goal} code={code} onSaved={onMediaSaved} initialAttachment={initialAttachment} disabled={savingEdit || editing || externalBusy} onBusyChange={setMediaBusy} />}
      {visiblyUpdated && <small className="coach-goal-updated">Senast uppdaterat {new Date(goal.updatedAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })}</small>}
      <details><summary>Historik och återkoppling ({goal.updates.length})</summary><div className="goal-timeline">{goal.updates.map((update) => <div key={update.id}><span>{update.authorRole === 'coach' ? '🎯' : '💭'}</span><p><strong>{update.authorRole === 'coach' ? 'Tränarna' : owner?.displayName} {update.points > 0 && <b>+{update.points} p</b>}</strong><small>{update.content}</small></p></div>)}</div></details>
      {!archived && <div className="feedback-form"><select value={entry.type} onChange={(event) => setFeedback((current) => ({ ...current, [goal.id]: { ...entry, type: event.target.value } }))}>{FEEDBACK_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><input maxLength="1000" placeholder="Skriv privat återkoppling…" value={entry.content} onChange={(event) => setFeedback((current) => ({ ...current, [goal.id]: { ...entry, content: event.target.value } }))} /><AsyncButton pendingLabel="Skickar…" type="button" disabled={mediaBusy || externalBusy} onClick={() => sendFeedback(goal.id)}>Skicka</AsyncButton></div>}
    </div>}
  </article>
}

export default function CoachGoals({ code, profiles, filterOwners = false, groups = [], aiEnabled = true, initialProfileId = '', initialGoalId = '', initialCreate = false, navigationKey = 0 }) {
  const [allGoals, setGoals] = useState([])
  const rosterIds = useMemo(() => new Set(profiles.map(profile => profile.id)), [profiles])
  const goals = useMemo(() => filterOwners ? allGoals.filter(goal => rosterIds.has(goal.profileId)) : allGoals, [allGoals, filterOwners, rosterIds])
  const [goalLoad, setGoalLoad] = useState('loading')
  const titleField = useRef(null)
  const groupNames = new Map(groups)
  const { missing, total } = useMemo(() => goalCoverage(profiles, goals), [profiles, goals])
  const [form, setForm] = useState({ profileId: initialProfileId, title: '', description: '', nextStep: '', startDate: todayKey(), targetDate: '' })
  const [feedback, setFeedback] = useState({})
  const [showCreate, setShowCreate] = useState(initialCreate)
  const [goalToolsBusy, setGoalToolsBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const [managing, setManaging] = useState(false)
  const [goalFocus, setGoalFocus] = useState(null)
  const [goalMessage, setGoalMessage] = useState('')
  const [retryVideos, setRetryVideos] = useState({})
  const creationController = useRef(null), active = useRef(true), creatingGuard = useRef(false)
  const managingGuard = useRef(false)
  const loadVersion = useRef(0)
  useEffect(() => { active.current = true; return () => { active.current = false; creationController.current?.abort() } }, [])
  const load = async () => {
    const version = ++loadVersion.current
    try {
      const data = await apiRequest('/api/goals?owners=true&includeArchived=true', code)
      if (active.current && version === loadVersion.current) {
        setGoals(data.goals)
        setGoalLoad('ready')
      }
    } catch (error) {
      if (active.current && version === loadVersion.current) setGoalLoad('error')
      throw error
    }
  }
  useEffect(() => { load().catch((error) => window.alert(error.message)) }, [])
  useEffect(() => {
    if (initialProfileId) setForm((current) => ({ ...current, profileId: initialProfileId }))
    if (initialCreate) setShowCreate(true)
    setGoalFocus(initialGoalId ? { id: initialGoalId } : null)
  }, [initialProfileId, initialGoalId, initialCreate, navigationKey])
  const focusedGoal = goals.find(goal => goal.id === goalFocus?.id)
  const goalToReveal = focusedGoal?.id
  const revealInArchive = Boolean(focusedGoal?.archivedAt)
  useEffect(() => {
    if (!goalToReveal) return undefined
    const timer = window.setTimeout(() => {
      const card = document.getElementById(`coach-goal-card-${goalToReveal}`)
      const archive = card?.closest('.coach-goal-archive')
      const group = card?.closest('.coach-goal-group')
      if (archive) archive.open = true
      if (group) group.open = true
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [goalToReveal, revealInArchive, goalFocus])
  const create = async (event) => {
    event.preventDefault()
    if (creatingGuard.current || managingGuard.current || goalToolsBusy) return
    creatingGuard.current = true; setCreating(true); setGoalMessage('Sparar utvecklingsmålet…')
    creationController.current = new AbortController()
    try {
      const { videoAttachment, ...values } = form
      const result = await apiRequest('/api/goals', code, { method: 'POST', signal: creationController.current.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create', ...values }) })
      if (!active.current) return
      loadVersion.current += 1
      if (goalLoad !== 'ready') void load().catch(() => {})
      setGoals((current) => [result.goal, ...current]); setGoalFocus({ id: result.goal.id })
      setForm({ profileId: '', title: '', description: '', nextStep: '', startDate: todayKey(), targetDate: '' }); setShowCreate(false)
      if (videoAttachment) {
        try {
          const uploaded = await uploadGoalVideo(apiRequest, code, result.goal.id, videoAttachment, { signal: creationController.current.signal, onProgress: (message) => { if (active.current) setGoalMessage(message) } })
          if (active.current) { setGoals((current) => current.map((goal) => goal.id === result.goal.id ? { ...goal, ...uploaded.goal } : goal)); setGoalMessage('✓ Målet och videon är sparade.') }
        } catch (error) { if (active.current) { setRetryVideos((current) => ({ ...current, [result.goal.id]: videoAttachment })); setGoalMessage(`Målet är sparat. Öppna bilagan för att försöka ladda upp videon igen. ${error.message}`) } }
      } else setGoalMessage('✓ Målet är sparat.')
    } catch (error) { if (active.current && error.name !== 'AbortError') setGoalMessage(error.message) }
    finally { creatingGuard.current = false; if (active.current) setCreating(false) }
  }
  const mediaSaved = (saved) => { setGoals((current) => current.map((goal) => goal.id === saved.id ? { ...goal, ...saved, updates: goal.updates } : goal)); setRetryVideos((current) => { const next = { ...current }; delete next[saved.id]; return next }) }
  const updateStatus = async (goalId, status) => {
    try { await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'status', goalId, status }) }); await load() } catch (error) { window.alert(error.message) }
  }
  const updateGoal = async (goalId, values) => {
    await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'edit', goalId, title: values.title, description: values.description, nextStep: values.nextStep }) })
    await load()
  }
  const sendFeedback = async (goalId) => {
    const entry = feedback[goalId] || { type: 'progress', content: '' }
    if (!entry.content?.trim()) return
    try {
      await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'feedback', goalId, feedbackType: entry.type || 'progress', content: entry.content }) })
      setFeedback({ ...feedback, [goalId]: { type: 'progress', content: '' } }); await load()
    } catch (error) { window.alert(error.message) }
  }
  const manageGoal = async (goal, action) => {
    if (managingGuard.current || creatingGuard.current) return
    const deleting = action === 'delete'
    if (deleting && !confirmDestructive(`Utvecklingsmålet “${goal.title}”, dess återkoppling och bilaga raderas permanent.`)) return
    managingGuard.current = true
    setManaging(true)
    setGoalMessage('')
    try {
      if (deleting) {
        await apiRequest(`/api/goals?id=${encodeURIComponent(goal.id)}`, code, { method: 'DELETE' })
        if (!active.current) return
        loadVersion.current += 1
        setGoals(current => current.filter(item => item.id !== goal.id))
        setGoalFocus(current => current?.id === goal.id ? null : current)
        setGoalMessage('Målet har raderats.')
      } else {
        const archived = action === 'archive'
        const result = await apiRequest('/api/goals', code, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'set-goal-archived', goalId: goal.id, archived }),
        })
        if (!active.current) return
        loadVersion.current += 1
        setGoals(current => current.map(item => item.id === goal.id ? { ...item, archivedAt: result.archivedAt } : item))
        setGoalFocus(current => archived ? (current?.id === goal.id ? null : current) : { id: goal.id })
        setGoalMessage(archived ? 'Målet ligger nu under Arkiverade mål.' : 'Målet har återställts.')
      }
      window.dispatchEvent(new Event('simkoll-goal-replies-read'))
    } catch (error) {
      if (active.current) setGoalMessage(error.message)
    } finally {
      managingGuard.current = false
      if (active.current) setManaging(false)
    }
  }
  const owners = new Map(profiles.map(profile => [profile.id, profile]))
  for (const goal of goals) if (goal.owner?.displayName) owners.set(goal.profileId, goal.owner)
  const currentGoals = goals.filter(goal => !goal.archivedAt)
  const archivedGoals = goals.filter(goal => goal.archivedAt)
  const unreadGoals = currentGoals.map((goal) => ({ goal, count: goal.updates.filter((update) => update.authorRole === 'swimmer' && !update.coachSeenAt).length })).filter((item) => item.count)
  const markRepliesRead = async (goalId) => {
    try { await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'mark-coach-seen', goalId }) }); await load(); window.dispatchEvent(new Event('simkoll-goal-replies-read')) } catch (error) { window.alert(error.message) }
  }
  useEffect(() => {
    if (initialGoalId && unreadGoals.some(({ goal }) => goal.id === initialGoalId)) markRepliesRead(initialGoalId)
  }, [initialGoalId, goals])
  const openReply = (goalId) => { setGoalFocus({ id: goalId }); markRepliesRead(goalId) }
  const renderGoalGroups = (source, inArchive = false) => {
    const groups = Array.from(indexRowsBy(source, goal => goal.profileId), ([profileId, goals]) => ({
      profileId, goals, owner: owners.get(profileId),
    })).sort((a, b) => {
      const first = a.owner?.displayName || '', second = b.owner?.displayName || ''
      return Number(!first) - Number(!second) || first.localeCompare(second, 'sv')
    })
    return <div className="coach-goal-groups">{groups.map(({ profileId, owner, goals }) => {
      const headingId = `coach-goal-owner-${inArchive ? 'archive-' : ''}${profileId}`
      return <details key={profileId} className="coach-goal-group" aria-labelledby={headingId}>
        <summary className="coach-goal-group-header">
          <span className="coach-goal-avatar" aria-hidden="true">{owner?.emoji || '🏊'}</span>
          <strong id={headingId}>{owner?.displayName || 'Okänd profil'}</strong>
          <small>{goals.length} mål</small>
          <span className="coach-goal-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div className="coach-goal-list">{goals.map((goal) => <CoachGoalCard code={code} onMediaSaved={mediaSaved}
          initialAttachment={retryVideos[goal.id]} externalBusy={creating || managing} key={goal.id} goal={goal} owner={owner}
          entry={feedback[goal.id] || { type: 'progress', content: '' }} setFeedback={setFeedback} updateGoal={updateGoal}
          updateStatus={updateStatus} sendFeedback={sendFeedback} manageGoal={manageGoal} onRead={markRepliesRead}
          reveal={goal.id === goalToReveal ? goalFocus : null} />)}</div>
      </details>
    })}</div>
  }
  return <section className="coach-goals"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="goals" as="h2" /></div><button type="button" className="primary-button" disabled={creating || goalToolsBusy} onClick={() => setShowCreate(!showCreate)}>{showCreate ? 'Stäng' : 'Nytt mål +'}</button></div>
    {goalMessage && <p className="goal-video-progress" role="status" aria-live="polite">{goalMessage}</p>}
    {unreadGoals.length > 0 && <section className="goal-replies-notice"><strong>💬 Nya svar från simmare</strong><p>Öppna ett mål för att läsa svaret och ge återkoppling.</p><div>{unreadGoals.map(({ goal, count }) => <button type="button" key={goal.id} onClick={() => openReply(goal.id)}>{owners.get(goal.profileId)?.displayName || 'Simmare'} · {goal.title} <b>{count} svar →</b></button>)}</div></section>}
    {goalLoad === 'loading' && <p role="status">Hämtar utvecklingsmål…</p>}
    {goalLoad === 'error' && <button type="button" className="secondary-button" onClick={() => { setGoalLoad('loading'); void load().catch(() => {}) }}>Hämta målen igen</button>}
    {goalLoad === 'ready' && total > 0 && (missing.length ? <details className="coach-goal-archive goal-coverage">
      <summary><strong>Saknar aktivt mål</strong><small>{missing.length} av {total} simmare</small><span className="coach-goal-chevron" aria-hidden="true">⌄</span></summary>
      <p>Visar simmare i valda grupper. Avklarade och arkiverade mål räknas inte.</p>
      <ul>{missing.map(profile => <li key={profile.id}>
        <span aria-hidden="true">{profile.emoji || '🏊'}</span>
        <div><strong>{profile.displayName}</strong><small>{groupNames.get(trainingGroupId(profile.trainingGroup)) || profile.trainingGroup}</small></div>
        {!showCreate && <button type="button" className="secondary-button" disabled={creating || managing || goalToolsBusy}
          aria-label={`Nytt mål för ${profile.displayName}`} onClick={() => {
            if (form.profileId !== profile.id && (form.title || form.description || form.nextStep || form.videoAttachment || form.imageData)
              && !window.confirm('Byt simmare och rensa det osparade utkastet?')) return
            setForm(current => current.profileId === profile.id ? current : { profileId: profile.id, title: '', description: '', nextStep: '', startDate: todayKey(), targetDate: '' })
            setShowCreate(true)
            requestAnimationFrame(() => titleField.current?.focus())
          }}>Nytt mål +</button>}
      </li>)}</ul>
    </details> : <p className="goal-coverage" role="status">Alla simmare i urvalet har ett aktivt mål ✓</p>)}
    {showCreate && <form className="goal-form" onSubmit={create}><fieldset className="goal-fields wide" disabled={creating || goalToolsBusy}><label>Simmare<select required value={form.profileId} onChange={(event) => setForm({ ...form, profileId: event.target.value })}><option value="">Välj profil…</option>{profiles.map((profile) => <option value={profile.id} key={profile.id}>{profile.emoji} {profile.displayName}</option>)}</select></label><label>Rubrik<input ref={titleField} required maxLength="100" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className="wide">Beskrivning<textarea required maxLength="2000" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Skriv stödord eller en påbörjad måltext…" /></label><label className="wide">Nästa steg<input maxLength="500" value={form.nextStep} onChange={(event) => setForm({ ...form, nextStep: event.target.value })} /></label><label>Startdatum<input type="date" required value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} /></label><label>Måldatum<input type="date" value={form.targetDate} onChange={(event) => setForm({ ...form, targetDate: event.target.value })} /></label></fieldset><GoalCreationTools code={code} request={apiRequest} form={form} onChange={setForm} aiEnabled={aiEnabled} swimmerName={owners.get(form.profileId)?.displayName || ''} disabled={creating} onBusyChange={setGoalToolsBusy} /><button aria-busy={creating} type="submit" className="primary-button" disabled={creating || goalToolsBusy}>{creating ? 'Sparar…' : 'Skapa mål →'}</button></form>}
    {currentGoals.length ? renderGoalGroups(currentGoals) : goalLoad === 'ready' && !showCreate && <EmptyPeriod title={archivedGoals.length ? 'Inga aktuella mål' : 'Inga mål ännu'} periodLabel="Utvecklingsmål" />}
    {archivedGoals.length > 0 && <details className="coach-goal-archive">
      <summary><strong>Arkiverade mål</strong><small>{archivedGoals.length} mål</small><span className="coach-goal-chevron" aria-hidden="true">⌄</span></summary>
      {renderGoalGroups(archivedGoals, true)}
    </details>}
  </section>
}
