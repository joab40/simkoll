import { CoachTitle } from './module-help.jsx'
import { UNASSIGNED } from '../shared/coach-group-filter.js'
import { PainHistory } from './pain-history.jsx'
import { painSummary } from '../shared/checkin-pain.js'
import React, { useState, useRef, useEffect, useMemo } from 'react'
import { FlightRecordCoachCard } from './flight-record-access.jsx'
import { apiRequest } from './api-request.js'
import { TrainingProfileSettings } from './training-profile-settings.jsx'
import { useCoachCardVisible, CoachCategorizedCard } from './coach-card-categories.jsx'
import { competitionIncludesSwimmer } from '../shared/competition-participation.js'
import { deferredPanel, lazyPanel } from './deferred-panel.jsx'
import { compareCheckinsNewest, latestCheckinForDay, checkinStatus, checkinDay } from './checkin-status.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { TRAFFIC_LABELS } from '../shared/swimmer-traffic.js'
import SwimmerSpeed from './swimmer-speed.jsx'
import SwimmerCardHeader from './swimmer-card-header.jsx'
import SwimmerCardPages, { SwimmerCardGroup } from './swimmer-card-pages.jsx'
import { trainingGoalValues, profileTrainingGoals, swimGoalEndDate, goalDateLabel, activeProfileGoals, swimmerProfileSetup } from '../shared/swimmer-profile-setup.js'
import SwimmerTrainingGoals from './swimmer-training-goals.jsx'
import SwimmerCardFocus, { SwimmerTodayComment } from './swimmer-card-focus.jsx'
import { latestSwimmerComment } from './swimmer-card-focus.js'
import { programKind } from '../shared/program-kind.js'
import { GOAL_STATUS } from './swimmer-goals.jsx'
import { DrylandHistory } from './dryland-program.jsx'
import SwimmerTrainingTimesCard from './swimmer-training-times-card.jsx'
import SwimmerAgreementCard from './swimmer-agreement-card.jsx'
import SwimmerCardSummary, { DirectionExplanation } from './swimmer-card-summary.jsx'
import { programActivityDirection } from '../shared/swimmer-card-direction.js'
import SleepHistory from './daily-sleep.jsx'
import IllnessHistory from './daily-illness.jsx'
import { CHECKIN_FEELINGS as FEELINGS } from '../shared/checkin-scale-icons.js'
import { GoalAnalysisImage } from './goal-creation-tools.jsx'
import { canUseSwimmerAssistant } from '../shared/swimmer-assistant.js'
import { weekStart, dateKey, todayKey, responseDate } from './local-dates.js'
import { confirmDestructive, average } from './coach-actions.js'
import { analysisRange, AnalysisDashboard } from './analysis-dashboard.jsx'
import { currentStarState } from './training-week.js'
import { DAY_TYPES, TEMPERATURE_LABELS, STROKE_OPTIONS } from './checkin-options.js'
import { EmptyPeriod } from './coach-stats.jsx'

const SwimmerPeriodization = deferredPanel(() => import('./swimmer-periodization.jsx'), 'Hämtar periodisering…')
const GameBetaSettings = deferredPanel(() => import('./game-beta-settings.jsx'), 'Hämtar spelinställningar…')

const SwimmerAssistant = deferredPanel(() => import('./swimmer-assistant.jsx'), 'Öppnar simmarassistenten…')
const QualificationSettings = lazyPanel(() => import('./qualification-cards.jsx').then(m=>({default:m.QualificationSettings})))
const SwimmerFollowup = deferredPanel(() => import('./coach-followup.jsx').then(m => ({ default:m.SwimmerFollowup })), 'Hämtar månadsöversikten…')
const ActivityCorrection = deferredPanel(() => import('./activity-correction.jsx'), 'Öppnar aktivitetsdagar…')
const SwimmerDataExport = deferredPanel(() => import('./swimmer-data-export.jsx'), 'Öppnar dataexport…')
const FormKollenCard = deferredPanel(() => import('./form-kollen.jsx'))
const SwimmerTrafficOverview = deferredPanel(() => import('./swimmer-traffic-overview.jsx'))
const TaperKollenCard = deferredPanel(() => import('./taper-kollen.jsx'))

const WEEK_SLOTS = [
  { key: 'morning_swim', short: 'Morgon', icon: '🌅' }, { key: 'strength', short: 'Styrka', icon: '🏋️' },
  { key: 'dryland', short: 'Land', icon: '🤸' }, { key: 'afternoon_swim', short: 'Eftermiddag', icon: '🌇' },
]

function SwimmerCompactWeek({ training, profileId }) {
  const start = weekStart()
  const end = new Date(start); end.setDate(end.getDate() + 6)
  const startKey = dateKey(start), endKey = dateKey(end), today = todayKey()
  const days = Array.from({ length: 7 }, (_, index) => {
    const value = new Date(start); value.setDate(value.getDate() + index)
    return { date: dateKey(value), label: value.toLocaleDateString('sv-SE', { weekday: 'short' }).replace('.', ''), number: value.getDate() }
  })
  const sessions = (training?.sessions || []).filter((item) => item.profileId === profileId && item.date >= startKey && item.date <= endKey)
  const plans = (training?.plannedSessions || []).filter((item) => item.profileId === profileId && item.date >= startKey && item.date <= endKey)
  const sessionSlot = (item) => item.slot || (item.type === 'swim' ? 'afternoon_swim' : item.type)
  const completedKeys = new Set(sessions.map((item) => `${item.date}|${sessionSlot(item)}`))
  const plannedKeys = new Set(plans.map((item) => `${item.date}|${item.slot}`))

  return <section className="swimmer-compact-week" aria-labelledby={`compact-week-${profileId}`}>
    <header><div><h3 id={`compact-week-${profileId}`}>Veckoschema</h3></div><small><b>{completedKeys.size}</b> genomförda · <b>{plannedKeys.size}</b> planerade</small></header>
    <div className="compact-week-grid" role="table" aria-label="Planerade och genomförda pass denna vecka">
      <span className="compact-week-corner" aria-hidden="true">Pass</span>
      {days.map((day) => <span role="columnheader" className={day.date === today ? 'today' : ''} key={day.date}><b>{day.label}</b><small>{day.number}</small></span>)}
      {WEEK_SLOTS.map((slot) => <React.Fragment key={slot.key}>
        <span role="rowheader" className="compact-week-slot" title={slot.short} aria-label={slot.short}><span aria-hidden="true">{slot.icon}</span><small>{slot.short}</small></span>
        {days.map((day) => {
          const key = `${day.date}|${slot.key}`
          const completed = completedKeys.has(key), planned = plannedKeys.has(key)
          const state = completed && planned ? 'planerat och genomfört' : completed ? 'genomfört' : planned ? 'planerat' : 'inget registrerat'
          return <span role="cell" className={`compact-week-cell${day.date === today ? ' today' : ''}${planned ? ' planned' : ''}${completed ? ' completed' : ''}`} title={`${slot.short} ${day.date}: ${state}`} aria-label={`${slot.short} ${day.date}: ${state}`} key={day.date}>
            <i aria-hidden="true">{planned ? '◆' : ''}</i><b aria-hidden="true">{completed ? '✓' : ''}</b>
          </span>
        })}
      </React.Fragment>)}
    </div>
    <details className="compact-week-help swimmer-disclosure"><summary>Så läses veckan</summary><p><span>◆ Planerat</span><span>✓ Genomfört</span><span>Den markerade kolumnen visar idag.</span><span>Översta och nedersta raden är simpass på morgonen respektive eftermiddagen.</span></p></details>
  </section>
}

function SwimmerNotes({ profile, code }) {
  const [notes, setNotes] = useState([])
  const [date, setDate] = useState(todayKey())
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [polishing, setPolishing] = useState(false)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const recorderRef = useRef(null)
  const [editing, setEditing] = useState(null)
  const [editDraft, setEditDraft] = useState({ date: '', content: '' })
  const [status, setStatus] = useState('')
  const load = () => apiRequest(`/api/profiles?notes=true&profileId=${profile.id}`, code).then((data) => setNotes(data.notes || [])).catch(() => setStatus('Kunde inte hämta observationer.'))
  useEffect(() => { load() }, [code, profile.id])
  const save = async (event) => {
    event.preventDefault(); if (!content.trim()) return
    setSaving(true); setStatus('')
    try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-swimmer-note', profileId: profile.id, noteDate: date, content }) }); setContent(''); setStatus('Sparad.'); await load() } catch (error) { setStatus(error.message) } finally { setSaving(false) }
  }
  const improve = async (text, noteDate, onResult) => {
    if (!text.trim()) return
    setPolishing(true); setStatus('Förbättrar text…')
    try { const result = await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'polish-swimmer-note', noteDate, content: text }) }); onResult(result.text || text); setStatus(result.usedAi ? 'Texten är förbättrad – kontrollera den före sparning.' : 'Texten kunde inte förbättras just nu.') } catch (error) { setStatus(error.message) } finally { setPolishing(false) }
  }
  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return setStatus('Den här webbläsaren stöder inte ljudinspelning.')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type)) || ''
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks = []
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        const reader = new FileReader()
        reader.onload = async () => {
          setTranscribing(true); setStatus('Transkriberar inspelningen…')
          try {
            const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'transcribe-audio', dataUrl: reader.result, mimeType: blob.type }) })
            if (data.error) throw new Error(data.error)
            setContent((current) => current.trim() ? `${current.trim()}\n\n${data.text || ''}`.trim() : (data.text || ''))
            setStatus(data.text ? 'Transkriberingen är klar – kontrollera texten före sparning.' : 'Inget tal kunde urskiljas.')
          } catch (error) { setStatus(error.message) } finally { setTranscribing(false) }
        }
        reader.readAsDataURL(blob)
      }
      recorderRef.current = recorder; recorder.start(); setRecording(true); setStatus('Spelar in… tryck på stoppa när du är klar.')
    } catch (error) { setStatus(error.name === 'NotAllowedError' ? 'Mikrofontillstånd nekades. Tillåt mikrofonen i webbläsaren.' : 'Kunde inte starta inspelningen.') }
  }
  const stopRecording = () => { recorderRef.current?.stop(); recorderRef.current = null; setRecording(false) }
  const startEdit = (note) => { setEditing(note.id); setEditDraft({ date: note.noteDate, content: note.content }); setStatus('') }
  const saveEdit = async () => {
    if (!editDraft.content.trim()) return
    setSaving(true); setStatus('')
    try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update-swimmer-note', noteId: editing, profileId: profile.id, noteDate: editDraft.date, content: editDraft.content }) }); setEditing(null); setStatus('Anteckningen är uppdaterad.'); await load() } catch (error) { setStatus(error.message) } finally { setSaving(false) }
  }
  const remove = async (note) => {
    if (!confirmDestructive('Anteckningen tas bort permanent.')) return
    setSaving(true); setStatus('')
    try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-swimmer-note', noteId: note.id, profileId: profile.id }) }); setStatus('Anteckningen är raderad.'); await load() } catch (error) { setStatus(error.message) } finally { setSaving(false) }
  }
  const latestNote = [...notes].sort((a, b) => String(b.noteDate || '').localeCompare(String(a.noteDate || '')))[0]
  return (
    <details className="swimmer-notes">
      <summary><span><strong>Tränarens observationer</strong><small>Sparas med datum och syns bara för tränare.</small></span><span className="swimmer-notes-summary-meta"><b>{notes.length} {notes.length === 1 ? 'anteckning' : 'anteckningar'}</b>{latestNote && <small>Senast {new Date(`${latestNote.noteDate}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</small>}</span></summary>
      <div className="swimmer-notes-body">
        <form onSubmit={save}><div><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /><textarea maxLength={3000} placeholder="Skriv en observation eller något att följa upp…" value={content} onChange={(event) => setContent(event.target.value)} /><div className="swimmer-note-tools">{recording ? <button type="button" className="recording-button" onClick={stopRecording} disabled={transcribing}>⏹ Stoppa inspelning</button> : <button aria-busy={transcribing} type="button" className={`text-button note-ai-button${transcribing ? ' ai-working' : ''}`} onClick={startRecording} disabled={polishing || transcribing}>🎙️ {transcribing ? 'Transkriberar…' : 'Läs in med röst'}</button>}<button aria-busy={polishing} type="button" className={`text-button note-ai-button${polishing ? ' ai-working' : ''}`} disabled={polishing || transcribing || !content.trim()} onClick={() => improve(content, date, setContent)}>{polishing ? 'Förbättrar texten…' : '✨ Förbättra text med AI'}</button></div></div><button aria-busy={saving} className="secondary-button" disabled={saving || polishing || recording || transcribing || !content.trim()}>{saving ? 'Sparar…' : transcribing ? 'Transkriberar…' : 'Spara anteckning'}</button></form>
        {status && <small className="coach-note-status">{status}</small>}
        {notes.length > 0 ? <div className="swimmer-notes-list">{notes.map((note) => <article key={note.id}><details><summary><time dateTime={note.noteDate}>{new Date(`${note.noteDate}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })}</time><span>{note.content.slice(0, 90)}{note.content.length > 90 ? '…' : ''}</span></summary>
          {editing === note.id ? <div className="swimmer-note-edit"><input type="date" value={editDraft.date} onChange={(event) => setEditDraft({ ...editDraft, date: event.target.value })} /><textarea maxLength={3000} value={editDraft.content} onChange={(event) => setEditDraft({ ...editDraft, content: event.target.value })} /><div><button aria-busy={polishing} type="button" className={`text-button${polishing ? ' ai-working' : ''}`} disabled={polishing || !editDraft.content.trim()} onClick={() => improve(editDraft.content, editDraft.date, (text) => setEditDraft((current) => ({ ...current, content: text })))}>{polishing ? 'Förbättrar texten…' : '✨ Förbättra text med AI'}</button><button type="button" className="secondary-button" disabled={saving} aria-busy={saving} onClick={saveEdit}>{saving ? 'Sparar…' : 'Spara ändring'}</button><button type="button" className="text-button" onClick={() => setEditing(null)}>Avbryt</button></div></div> : <><p>{note.content}</p><div className="swimmer-note-actions"><button type="button" className="text-button" onClick={() => startEdit(note)}>Redigera</button><button type="button" className="text-button danger-text" disabled={saving} onClick={() => remove(note)}>Radera</button></div></>}
        </details></article>)}</div> : <p className="notes-empty">Inga sparade anteckningar ännu.</p>}
      </div>
    </details>
  )
}

function SwimmerDevelopmentGoalsCard({ profile, code, goals = [], onOpenGoal, onCreateGoal }) {
  const sortedGoals = [...goals].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
  const activeGoals = sortedGoals.filter((goal) => goal.status !== 'complete')
  const previousGoals = sortedGoals.filter((goal) => goal.status === 'complete')
  const dateLabel = (value) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }) : ''
  const goalRow = (goal) => <details className="swimmer-development-goal swimmer-disclosure" key={goal.id}>
    <summary><span><strong>{goal.title}</strong><small><span className={`goal-status ${goal.status}`}>{GOAL_STATUS[goal.status] || goal.status}</span>{goal.targetDate ? ` · mål ${dateLabel(goal.targetDate)}` : ''}</small></span></summary>
    <div className="swimmer-development-goal-content"><p>{goal.description}</p>{goal.nextStep && <div className="next-step"><strong>Nästa steg</strong><span>{goal.nextStep}</span></div>}<div className="swimmer-development-goal-image"><GoalAnalysisImage goal={goal} code={code} /></div><button type="button" className="secondary-button" onClick={() => onOpenGoal?.(profile.id, goal.id)}>Öppna och redigera →</button></div>
  </details>
  return <section className="swimmer-development-goals-card">
    <header><div><p className="eyebrow">Tränare + {profile.displayName}</p><h3>Utvecklingsmål</h3><small>{activeGoals.length ? `${activeGoals.length} ${activeGoals.length === 1 ? 'aktivt mål' : 'aktiva mål'}` : 'Inget aktivt mål just nu'}</small></div><button type="button" className="text-button" onClick={() => onCreateGoal?.(profile.id)}>Nytt mål +</button></header>
    {activeGoals.length ? <div className="swimmer-development-goal-list">{activeGoals.map(goalRow)}</div> : <button type="button" className="swimmer-development-goals-empty" onClick={() => onCreateGoal?.(profile.id)}><span>🎯</span><span><strong>Skapa ett gemensamt mål</strong><small>Simmaren väljs automatiskt</small></span><b>→</b></button>}
    {previousGoals.length > 0 && <details className="swimmer-previous-goals"><summary>Tidigare mål ({previousGoals.length})</summary><div>{previousGoals.map((goal) => <button type="button" key={goal.id} onClick={() => onOpenGoal?.(profile.id, goal.id)}><span><strong>{goal.title}</strong><small>{dateLabel(goal.updatedAt || goal.targetDate || goal.createdAt)} · Avslutat</small></span><span>→</span></button>)}</div></details>}
  </section>
}

function SwimmerStrengthProgramCard({ profile, training, code, onChanged, programType = 'strength' }) {
  const kind = programKind(programType)
  const direction = programActivityDirection(training?.sessions, profile.id, programType, todayKey())
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const programs = (training?.programs || []).filter((program) => program.type === programType && program.active !== false)
  const assignment = (training?.assignments || []).find((item) => item.profileId === profile.id && item.program.type === programType)
  const changeProgram = async (programId) => {
    if (!programId && assignment && !window.confirm(`Ta bort “${assignment.program.title}” från ${profile.displayName}? Genomförda pass och resultat sparas.`)) return
    setSaving(true); setStatus('')
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(programId ? { action: 'assign', type: programType, programId, profileId: profile.id } : { action: 'remove-assignment', assignmentId: assignment.id }) })
      await onChanged?.()
      setStatus(programId ? `${kind.title}met är tilldelat ✓` : 'Tilldelningen är borttagen. Historiken är sparad.')
    } catch (error) { setStatus(error.message) } finally { setSaving(false) }
  }
  return <details className={`swimmer-strength-program-card swimmer-disclosure${assignment ? ' assigned' : ''}`}>
    <SwimmerCardSummary icon={kind.icon} eyebrow={kind.title} title={assignment?.program.title || 'Inget program tilldelat'} direction={direction} status={assignment ? 'Aktivt' : 'Tilldela'} />
    <div className="swimmer-strength-program-body">
      <DirectionExplanation direction={direction} />
      {assignment && <p>{assignment.program.description}</p>}
      <label><span>{assignment ? 'Byt eller ta bort program' : `Tilldela program till ${profile.displayName}`}</span><select value={assignment?.program.id || ''} disabled={saving || !programs.length} onChange={(event) => changeProgram(event.target.value)}><option value="">{assignment ? 'Inget program' : programs.length ? `Välj ${kind.name}…` : 'Inga aktiva program'}</option>{programs.map((program) => <option value={program.id} key={program.id}>{program.title}</option>)}</select></label>
      <small>Program skapas och redigeras på sidan {kind.title}.</small>
      {programType === 'dryland' && <DrylandHistory logs={training?.drylandLogs || []} sessions={training?.sessions || []} profileId={profile.id} />}
      {status && <small className="coach-note-status" role="status">{status}</small>}
    </div>
  </details>
}

export default function Swimmers({ availableGroups, profiles, pendingProfiles, onProfilesChange, responses, code, competitions, aiEnabled = true, accountRole = 'coach', goalsEnabled = true, flightModule, talkModule, gameModule, qualificationModule, followupModule, initialProfileId = '', onOpenGoal, onCreateGoal, onOpenTalk }) {
  const [assistantProfile, setAssistantProfile] = useState(null)
  const [reset, setReset] = useState(null)
  const [search, setSearch] = useState('')
  const [selectedTrafficFilter, setTrafficFilter] = useState('all')
  const trafficFilter = useCoachCardVisible('swimmer-traffic') ? selectedTrafficFilter : 'all'
  const showComment = useCoachCardVisible('swimmer-comment')
  const [expandedProfile, setExpandedProfile] = useState(null)
  const [setupHelpProfile, setSetupHelpProfile] = useState(null)
  const [selectedProfile, setSelectedProfile] = useState(null)
  const [swimmerTrendSummaries, setSwimmerTrendSummaries] = useState({})
  const [profilePoints, setProfilePoints] = useState({})
  const [artifactCatalog, setArtifactCatalog] = useState([])
  const [artifactAssignments, setArtifactAssignments] = useState([])
  const [artifactStatus, setArtifactStatus] = useState({})
  const [artifactError, setArtifactError] = useState('')
  const [training, setTraining] = useState(null)
  const [trainingLoadStatus, setTrainingLoadStatus] = useState('loading')
  const [trafficData, setTrafficData] = useState(null), [trafficRefresh, setTrafficRefresh] = useState(0)
  const trafficDate = todayKey(), trafficKey = `${code}:${trafficDate}:${trafficRefresh}`
  const [trainingGoalDrafts, setTrainingGoalDrafts] = useState({})
  const [goalRevision, setGoalRevision] = useState(0)
  const [trainingGoalStatus, setTrainingGoalStatus] = useState({})
  const [developmentGoals, setDevelopmentGoals] = useState([])
  useEffect(() => { if (!initialProfileId) return; const profile = profiles.find((item) => item.id === initialProfileId); if (profile) { setSearch(profile.displayName); setTrafficFilter('all'); setExpandedProfile(profile.id) } }, [initialProfileId])
  useEffect(() => { apiRequest('/api/points?artifacts=true', code).then((data) => { setArtifactCatalog(data.catalog || []); setArtifactAssignments(data.assignments || []); setArtifactError('') }).catch((error) => setArtifactError(error.message || 'Kunde inte hämta artefakterna.')) }, [code])
  useEffect(() => { apiRequest('/api/points', code).then((data) => setProfilePoints(Object.fromEntries((data.profiles || []).map((item) => [item.profileId, item])))).catch(() => {}) }, [code])
  const loadTraining = () => {
    setTrainingLoadStatus('loading')
    return apiRequest('/api/training', code).then(data => {
      if (!Array.isArray(data.seasonGoals) || !Array.isArray(data.crossGoals)) throw new Error('Träningsmålen kunde inte hämtas fullständigt.')
      setTraining(data); setTrainingLoadStatus('ready')
    }).catch(error => { setTrainingLoadStatus('error'); throw error })
  }
  useEffect(() => { loadTraining().catch(() => {}) }, [code])
  useEffect(() => {
    let active = true
    setTrafficData(null)
    apiRequest('/api/training?traffic=true', code).then(data => {
      if (!data || data.asOf !== trafficDate || data.range?.end !== trafficDate || !data.range?.start || !data.range?.previousStart || !data.range?.previousEnd || !Array.isArray(data.profiles) || data.profiles.some(row => !row.profileId || !TRAFFIC_LABELS[row.current?.color] || !TRAFFIC_LABELS[row.previous?.color] || !Array.isArray(row.current.reasons))) throw new Error('Trafikljusunderlaget är ofullständigt. Försök igen.')
      if (active) setTrafficData({ key: trafficKey, report: data })
    }).catch(error => { if (active) setTrafficData({ key: trafficKey, error: error.message || 'Trafikljusen kunde inte hämtas.' }) })
    return () => { active = false }
  }, [code, trafficDate, trafficKey])
  useEffect(() => {
    if (!goalsEnabled) { setDevelopmentGoals([]); return }
    apiRequest('/api/goals', code).then((data) => setDevelopmentGoals(data.goals || [])).catch(() => setDevelopmentGoals([]))
  }, [code, goalsEnabled])
  useEffect(() => {
    if (!expandedProfile) return undefined
    let active = true
    const range = analysisRange('7')
    const query = new URLSearchParams({ start: range.start.toISOString(), end: range.end.toISOString(), previousStart: range.previousStart.toISOString(), previousEnd: (range.previousEnd || range.start).toISOString(), period: '7', profileId: expandedProfile })
    setSwimmerTrendSummaries((current) => ({ ...current, [expandedProfile]: { loading: true, trend: current[expandedProfile]?.trend || null } }))
    apiRequest(`/api/analytics?${query}`, code)
      .then((data) => { if (active) setSwimmerTrendSummaries((current) => ({ ...current, [expandedProfile]: { loading: false, trend: data.swimmerTrend || null } })) })
      .catch(() => { if (active) setSwimmerTrendSummaries((current) => ({ ...current, [expandedProfile]: { loading: false, trend: null, error: true } })) })
    return () => { active = false }
  }, [expandedProfile, code])
  const reviewProfile = async (profile, approved) => {
    if (!approved && !confirmDestructive(`Profilförfrågan från “${profile.displayName}” tas bort. Användarnamnet blir ledigt igen.`)) return
    try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: approved ? 'approve-profile' : 'reject-profile', profileId: profile.id }) }); await onProfilesChange() } catch (error) { window.alert(error.message) }
  }
  const createReset = async (profile) => {
    try {
      const data = await apiRequest('/api/profiles', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create-reset', profileId: profile.id }),
      })
      setReset({ profile, code: data.resetCode })
    } catch (error) { window.alert(error.message) }
  }
  const toggleTestProfile = async (profile) => {
    try {
      await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-test-profile', profileId: profile.id, isTestProfile: !profile.isTestProfile }) })
      await onProfilesChange()
    } catch (error) { window.alert(error.message) }
  }
  const toggleProfileAccess = async (profile) => {
    const approved = profile.approvalStatus === 'approved'
    if (approved && !window.confirm(`Stäng av åtkomsten för ${profile.displayName}? Simmaren kan då inte logga in förrän åtkomsten aktiveras igen.`)) return
    try {
      await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-profile-access', profileId: profile.id, approved: !approved }) })
      await onProfilesChange()
    } catch (error) { window.alert(error.message) }
  }
  const removeProfile = async (profile) => {
    if (!confirmDestructive(`Profilen “${profile.displayName}” tas bort eller arkiveras om historik hindrar radering. Licensnumret tas bort i båda fallen. Åtgärden går inte att ångra.`, 'RADERA PROFIL')) return
    try {
      const result = await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-profile', profileId: profile.id }) })
      if (result.archived) window.alert('Profilen arkiverades. Historik finns kvar och behöver hanteras separat vid begäran om radering.')
      await onProfilesChange()
    } catch (error) { window.alert(error.message) }
  }
  const trafficLoading = trafficData?.key !== trafficKey, trafficError = !trafficLoading && trafficData.error
  const trafficReport = !trafficLoading && !trafficError ? trafficData.report : null
  const trafficById = useMemo(() => new Map((trafficReport?.profiles || []).map(row => [row.profileId, row.current])), [trafficReport])
  const trafficFor = profile => trafficById.get(profile.id) || { ...TRAFFIC_LABELS.unknown, label: trafficLoading ? 'Hämtar…' : trafficError ? 'Underlag saknas' : TRAFFIC_LABELS.unknown.label, reasons: [] }
  const searchedProfiles = profiles.filter(profile => `${profile.displayName} ${profile.username}`.toLowerCase().includes(search.trim().toLowerCase()))
  const visibleProfiles = searchedProfiles
    .filter(profile => trafficFilter === 'all' || (!profile.isTestProfile && profile.active !== false && (!profile.approvalStatus || profile.approvalStatus === 'approved') && trafficFor(profile).color === trafficFilter))
    .sort((a, b) => {
      const latestToday = (profile) => responses
        .filter((item) => item.profileId === profile.id && dateKey(responseDate(item)) === todayKey())
        .sort(compareCheckinsNewest)[0]
      const activityRank = (item) => item?.type === 'after' ? 3 : item?.type === 'before' && item.competition === true ? 2 : item ? 1 : 0
      return activityRank(latestToday(b)) - activityRank(latestToday(a)) || a.displayName.localeCompare(b.displayName, 'sv')
    })
  const grantArtifact = async (profile, artifact) => {
    setArtifactStatus((current) => ({ ...current, [`${profile.id}-${artifact.artifact_key}`]: 'Sparar…' }))
    try {
      const result = await apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'grant-artifact', profileId: profile.id, artifactKey: artifact.artifact_key }) })
      if (!result.alreadyAssigned) setArtifactAssignments((current) => [...current, { profile_id: profile.id, artifact_id: artifact.id }])
      setArtifactStatus((current) => ({ ...current, [`${profile.id}-${artifact.artifact_key}`]: result.alreadyAssigned ? 'Redan tilldelad' : 'Tilldelad ✓' }))
    } catch (error) { setArtifactStatus((current) => ({ ...current, [`${profile.id}-${artifact.artifact_key}`]: error.message })) }
  }
  const revokeArtifact = async (profile, artifact) => {
    const key = `${profile.id}-${artifact.artifact_key}`
    if (!window.confirm(`Återkalla ${artifact.name} från ${profile.displayName}? Artefakten tas bort, men intjänade poäng påverkas inte.`)) return
    setArtifactStatus((current) => ({ ...current, [key]: 'Återkallar…' }))
    try {
      await apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'revoke-artifact', profileId: profile.id, artifactKey: artifact.artifact_key }) })
      setArtifactAssignments((current) => current.filter((item) => !(item.profile_id === profile.id && item.artifact_id === artifact.id)))
      setArtifactStatus((current) => ({ ...current, [key]: 'Återkallad' }))
    } catch (error) { setArtifactStatus((current) => ({ ...current, [key]: error.message })) }
  }
  const saveTrainingGoals = async (profile, swimGoal) => {
    const values = trainingGoalValues(profileTrainingGoals(training, profile.id, todayKey(), trainingLoadStatus), trainingGoalDrafts[profile.id])
    if (trainingLoadStatus !== 'ready' || Object.values(values).some(value => value === '' || value === null)) { setTrainingGoalStatus(current => ({ ...current, [profile.id]: 'Ange ett mål för simning, land och styrka. 0 är giltigt för land och styrka.' })); return }
    const swimTarget = Number(values.swim), strengthTarget = Number(values.strength), drylandTarget = Number(values.dryland)
    if (!Number.isInteger(swimTarget) || swimTarget < 1 || swimTarget > 14 || !Number.isInteger(strengthTarget) || strengthTarget < 0 || strengthTarget > 7 || !Number.isInteger(drylandTarget) || drylandTarget < 0 || drylandTarget > 7) { setTrainingGoalStatus((current) => ({ ...current, [profile.id]: 'Kontrollera målen: simning 1–14, land/styrka 0–7.' })); return }
    setTrainingGoalStatus((current) => ({ ...current, [profile.id]: 'Sparar…' }))
    try {
      const startDate = stockholmActivityDay()
      const endDate = swimGoalEndDate(startDate)
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-season-goal', profileId: profile.id, target: swimTarget, title: swimGoal?.title || 'Mitt simmål', startDate, endDate, reflection: swimGoal?.reflection || '' }) })
      setGoalRevision(value => value + 1)
      const savedCross = await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'cross-goals', profileId: profile.id, strengthTarget, drylandTarget }) })
      await loadTraining()
      setTrainingGoalDrafts(current => { const next = { ...current }; delete next[profile.id]; return next })
      setTrainingGoalStatus((current) => ({ ...current, [profile.id]: `Sparat ✓ Simmålet gäller från idag till ${goalDateLabel(endDate)}. Land och styrka gäller från ${goalDateLabel(savedCross.startDate)}.` }))
    } catch (error) { setTrainingGoalStatus((current) => ({ ...current, [profile.id]: error.message })) }
  }

  if (selectedProfile) return <AnalysisDashboard code={code} profile={selectedProfile} pointInfo={profilePoints[selectedProfile.id]} onBack={() => setSelectedProfile(null)} />
  return (
    <section className="swimmers-section">
      {assistantProfile && aiEnabled && canUseSwimmerAssistant(accountRole) && <SwimmerAssistant key={`${code}:${assistantProfile.id}`} profile={profiles.find(profile => profile.id === assistantProfile.id) || assistantProfile} code={code} onClose={() => setAssistantProfile(null)} />}
      <div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="swimmers" as="h2" /></div><div className="big-count"><strong>{profiles.length}</strong><span>profiler</span></div></div>
      <label className="swimmer-search"><span>🔎</span><input type="search" placeholder="Sök namn eller användarnamn…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <CoachCategorizedCard id="swimmer-traffic"><SwimmerTrafficOverview profiles={searchedProfiles} report={trafficReport} loading={trafficLoading} error={trafficError} filter={trafficFilter} onFilter={setTrafficFilter} onRefresh={() => setTrafficRefresh(value => value + 1)} /></CoachCategorizedCard>
      {artifactError && <p className="form-error">Artefakter kunde inte laddas. Kontrollera att migration 013 är körd i Supabase.</p>}
      {pendingProfiles.length > 0 && <section className="pending-profiles"><div><p className="eyebrow">Behöver granskas</p><h3>Nya profilförfrågningar</h3><small>Kontrollera medgivanden enligt klubbens rutin. Godkänn öppnar bara kontot.</small></div>{pendingProfiles.map((profile) => <article key={profile.id}><span>{profile.emoji}</span><div><strong>{profile.displayName}</strong><small>@{profile.username} · skapad {new Date(profile.createdAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</small></div><button className="approve-profile" onClick={() => reviewProfile(profile, true)}>Godkänn</button><button onClick={() => reviewProfile(profile, false)}>Avvisa</button></article>)}</section>}
      {reset && <div className="reset-banner"><span>{reset.profile.emoji}</span><div><small>Engångskod för {reset.profile.displayName} · giltig 30 minuter</small><strong>{reset.code}</strong></div><button onClick={() => setReset(null)}>×</button></div>}
      {visibleProfiles.length ? <div className="swimmer-grid">{visibleProfiles.map((profile) => {
        const items = responses.filter((item) => item.profileId === profile.id)
        const todayItem = latestCheckinForDay(items, todayKey())
        const todayComment = showComment ? latestSwimmerComment(items, trafficDate) : null
        const after = items.filter((item) => item.type === 'after')
        const profileStars = currentStarState(training, profile.id)
        const starCount = [profileStars.weeklyPlan, profileStars.crossGoals, profileStars.swimGoal, profileStars.monthlySwim].filter(Boolean).length
        const earnedArtifacts = artifactAssignments.filter((item) => item.profile_id === profile.id).map((item) => artifactCatalog.find((artifact) => artifact.id === item.artifact_id)).filter(Boolean)
        const weekStartDate = dateKey(weekStart(new Date()))
        const profileSessions = training?.sessions?.filter((item) => item.profileId === profile.id && item.date >= weekStartDate && item.date <= todayKey()) || []
        const hasSwimToday = profileSessions.some((item) => item.type === 'swim' && item.date === todayKey())
        const raceBefore = todayItem?.type === 'before' && todayItem.competition === true
        const raceAfter = todayItem?.type === 'after' && todayItem.competition === true
        const status = hasSwimToday && !todayItem ? ['after', '✓ Har tränat idag'] : todayItem && ({ sick: ['sick', '🤒 Sjuk idag'], rest: ['rest', '⏸️ Tränar inte idag'], before: [raceBefore ? 'race' : 'before', raceBefore ? '🏁 Ska tävla idag' : '→ Ska träna idag'], after: [raceAfter ? 'race' : 'after', raceAfter ? '🏅 Har tävlat idag' : `✓ ${checkinStatus(todayItem)} idag`] }[todayItem.type])
        const lowBody = todayItem?.body != null && todayItem.body <= 2
        const lowFeeling = todayItem?.feeling != null && todayItem.feeling <= 2
        const attention = lowBody ? `Kroppen ${todayItem.body}/5` : lowFeeling ? `Känsla ${todayItem.feeling}/5` : ''
        const { swimGoal } = activeProfileGoals(training, profile.id, todayKey())
        const trendSummary = swimmerTrendSummaries[profile.id]?.trend
        const trendStates = { up: { arrow: '↗', title: 'Högre rapporterad kropp- och dagskänsla', tone: 'up' }, down: { arrow: '↘', title: 'Lägre rapporterad kropp- och dagskänsla', tone: 'down' }, steady: { arrow: '→', title: 'Liknande rapporterad kropp- och dagskänsla', tone: 'neutral' }, mixed: { arrow: '↕', title: 'Blandad utveckling', tone: 'mixed' }, insufficient: { arrow: '—', title: 'För lite underlag', tone: 'neutral' } }
        const trendState = trendStates[trendSummary?.state] || trendStates.insufficient
        const trendLoading = !swimmerTrendSummaries[profile.id] || swimmerTrendSummaries[profile.id].loading
        const trendError = swimmerTrendSummaries[profile.id]?.error
        const trendDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })
        const trendLastDay = (value) => { const day = new Date(`${value}T12:00:00`); day.setDate(day.getDate() - 1); return trendDate(dateKey(day)) }
        const traffic = trafficFor(profile), signalReasons = traffic.reasons
        const currentIllness = todayItem?.type === 'sick' ? { status: 'sick', activity_date: trafficDate } : traffic.illness?.current
        const trainingGoals = profileTrainingGoals(training, profile.id, todayKey(), trainingLoadStatus)
        const setup = swimmerProfileSetup(profile, training, todayKey(), trainingLoadStatus)
        const isExpanded = expandedProfile === profile.id
        return <article key={profile.id} className={`swimmer-card ${isExpanded ? 'expanded' : 'compact'}`}>
          <SwimmerCardHeader profile={profile} groupName={availableGroups.find(([id]) => id === profile.trainingGroup)?.[1]}
            expanded={isExpanded} onToggle={() => setExpandedProfile(isExpanded ? null : profile.id)}
            onOpenAssistant={aiEnabled && canUseSwimmerAssistant(accountRole) ? () => setAssistantProfile(profile) : undefined}
            setup={setup} setupOpen={setupHelpProfile === profile.id} onSetupToggle={() => setSetupHelpProfile(setupHelpProfile === profile.id ? null : profile.id)} setupControls={`profile-setup-${profile.id}`}
            focus={<SwimmerCardFocus illness={currentIllness} comment={todayComment} expanded={isExpanded} />}
            speed={<SwimmerSpeed signal={trafficReport?.profiles.find(row => row.profileId === profile.id)?.speed} />}>
            <span className="swimmer-stars" title={`${starCount} av 4 träningsstjärnor`}>★ {starCount}/4</span>
            <span className="swimmer-card-health"><span className={`swimmer-traffic ${traffic.color}`} title={signalReasons.length ? signalReasons.join(' · ') : traffic.label}><i className="swimmer-traffic-dot" aria-hidden="true" /><small>{traffic.label}</small></span><span className="swimmer-mood" title={todayItem?.feeling ? 'Simmarens känsla idag' : undefined}>{todayItem?.feeling ? FEELINGS[Number(todayItem.feeling) - 1]?.emoji : ''}</span></span>
            <span className="swimmer-attention">
              {status ? <span className={`swimmer-status ${status[0]}`}>{status[1]}</span> : todayItem ? 'Aktiv idag' : 'Ingen aktivitet idag'}
              {attention && <strong>{attention}</strong>}
            </span>
            <span className="swimmer-card-actions">{!isExpanded && aiEnabled && profile.assistantEnabled !== false && <span className="swimmer-feature-icon" title="Simkoll-assistenten är aktiverad" aria-label="Simkoll-assistenten är aktiverad">🦉</span>}{!isExpanded && aiEnabled && profile.aiAnalysisStatus === 'approved' && <span className="swimmer-feature-icon" title="Personlig AI-analys är aktiverad" aria-label="Personlig AI-analys är aktiverad">🔍</span>}<span className="swimmer-expand-hint">{isExpanded ? 'Dölj' : 'Visa mer'}<i aria-hidden="true" /></span></span>
          </SwimmerCardHeader>
          {!isExpanded && setup.show && setupHelpProfile === profile.id && <div id={`profile-setup-${profile.id}`} className={`swimmer-setup-help ${setup.color}`} role="status"><div><strong>{setup.heading}</strong><button type="button" onClick={() => setSetupHelpProfile(null)} aria-label="Stäng informationen">×</button></div>{setup.informational && <p>Ingen komplettering behövs.</p>}{setup.missing.length > 0 && <p>Saknas: {setup.missing.join(', ')}.</p>}{setup.scheduled.length > 0 && <div>{setup.scheduled.map(note => <p key={note}>Planerat: {note}.</p>)}</div>}{setup.unknown && <p>{setup.title}</p>}{trainingLoadStatus === 'error' && <button type="button" onClick={() => loadTraining().catch(() => {})}>Försök hämta målen igen</button>}</div>}
          {isExpanded && <div className="swimmer-card-details">
            {profile.isTestProfile && <div className="test-profile-badge">🧪 Testprofil · räknas inte i gruppstatistik</div>}
            {signalReasons.length > 0 && <div className={`swimmer-traffic-reasons ${traffic.color}`}><strong>{traffic.icon} {traffic.color === 'red' ? 'Ta en dialog' : 'Bevaka utvecklingen'}</strong><span>{signalReasons.join(' · ')}</span></div>}
            <CoachCategorizedCard id="swimmer-comment"><SwimmerTodayComment comment={todayComment} /></CoachCategorizedCard>
            {traffic.planningNotes?.length > 0 && <p className="swimmer-planning-note"><span><strong>Planering: </strong>{traffic.planningNotes.join(' · ')}.</span><small>Påverkar inte hälsotrafikljuset.</small></p>}
            <SwimmerCardPages name={profile.displayName}>
              <SwimmerCardGroup page="overview" title="Veckans träning">
                <CoachCategorizedCard id="swimmer-training-goals"><SwimmerTrainingGoals goals={trainingGoals} sessions={profileSessions} draft={trainingGoalDrafts[profile.id]} status={trainingGoalStatus[profile.id]} onChange={(key, value) => setTrainingGoalDrafts(current => ({ ...current, [profile.id]: { ...(current[profile.id] || {}), [key]: value } }))} onSave={() => saveTrainingGoals(profile, swimGoal)} /></CoachCategorizedCard>
                <CoachCategorizedCard id="swimmer-week">
                  {trainingLoadStatus === 'ready' ? <SwimmerCompactWeek training={training} profileId={profile.id} />
                    : trainingLoadStatus === 'error' ? <div className="swimmer-week-error" role="alert">Veckans pass kunde inte hämtas. <button className="text-button" type="button" onClick={() => loadTraining().catch(() => {})}>Försök igen</button></div>
                    : <p role="status">Hämtar veckans pass…</p>}
                </CoachCategorizedCard>
                {moduleAllowsGroup(followupModule, profile.trainingGroup) && !profile.isTestProfile && profile.active !== false
                  && (!profile.approvalStatus || profile.approvalStatus === 'approved') && <CoachCategorizedCard id="swimmer-followup">
                    <SwimmerFollowup profileId={profile.id} group={trainingGroupId(profile.trainingGroup) || UNASSIGNED}
                      code={code} revision={goalRevision} />
                  </CoachCategorizedCard>}
              </SwimmerCardGroup>
              <SwimmerCardGroup page="overview" title="Mående och dialog">
                <CoachCategorizedCard id="swimmer-trend"><button type="button" className="swimmer-trend-card" onClick={() => setSelectedProfile(profile)} aria-label={`Öppna statistik för ${profile.displayName}`}>
                  <span className={`swimmer-trend-arrow ${trendState.tone}`} aria-hidden="true">{trendLoading && !trendSummary ? '…' : trendState.arrow}</span>
                  <span className="swimmer-trend-copy"><small>Simmarens riktning</small><strong>{trendLoading && !trendSummary ? 'Hämtar riktning…' : trendError ? 'Riktningen kunde inte hämtas' : trendState.title}</strong><span>{trendSummary?.periods ? `${trendDate(trendSummary.periods.start)}–${trendLastDay(trendSummary.periods.end)} jämfört med ${trendDate(trendSummary.periods.previousStart)}–${trendLastDay(trendSummary.periods.previousEnd)}` : 'Senaste 7 dagarna jämfört med föregående 7 dagar'}</span></span>
                  <b className="swimmer-trend-open">Öppna statistik →</b>
                </button></CoachCategorizedCard>
                <CoachCategorizedCard id="swimmer-notes"><SwimmerNotes profile={profile} code={code} /></CoachCategorizedCard>
                {!profile.isTestProfile && <CoachCategorizedCard id="swimmer-pain"><PainHistory profileId={profile.id} code={code} /></CoachCategorizedCard>}
                <CoachCategorizedCard id="swimmer-sleep"><SleepHistory profileId={profile.id} code={code} request={apiRequest} responses={responses.filter((item) => item.profileId === profile.id)} /></CoachCategorizedCard>
                <CoachCategorizedCard id="swimmer-illness"><IllnessHistory key={`illness-${profile.id}`} profileId={profile.id} code={code} request={apiRequest} /></CoachCategorizedCard>
              </SwimmerCardGroup>
              <SwimmerCardGroup page="analysis" title="Form och belastning">
                <CoachCategorizedCard id="swimmer-form"><FormKollenCard profile={profile} code={code} asOf={trafficDate} excluded={profile.isTestProfile || profile.active === false || Boolean(profile.approvalStatus && profile.approvalStatus !== 'approved')} /></CoachCategorizedCard>
                <CoachCategorizedCard id="swimmer-taper"><TaperKollenCard key={`taper-${code}:${profile.id}:${trafficDate}`} profile={profile} code={code} accountRole={accountRole} aiEnabled={aiEnabled} excluded={profile.isTestProfile || profile.active === false || Boolean(profile.approvalStatus && profile.approvalStatus !== 'approved')} /></CoachCategorizedCard>
                <CoachCategorizedCard id="swimmer-periodization"><SwimmerPeriodization key={`periodization-${profile.id}`} profile={profile} code={code} request={apiRequest} /></CoachCategorizedCard>
              </SwimmerCardGroup>
              <SwimmerCardGroup page="analysis" title="Tider och statistik">
                {code?.startsWith('coach.') && moduleAllowsGroup(flightModule, profile.trainingGroup) && <CoachCategorizedCard id="swimmer-flight"><FlightRecordCoachCard key={`flight-record-${profile.id}`} profileId={profile.id} swimmerName={profile.displayName} code={code} request={apiRequest} competitions={competitions.filter(item => competitionIncludesSwimmer(item, profile))} /></CoachCategorizedCard>}
                <CoachCategorizedCard id="swimmer-times"><SwimmerTrainingTimesCard profile={profile} code={code} request={apiRequest} /></CoachCategorizedCard>
                <CoachCategorizedCard id="swimmer-stats" footerOutside><div className="swimmer-stats"><div><strong>{items.length}</strong><small>svar</small></div><div><strong>{average('feeling', items)}</strong><small>känsla i snitt</small></div><div><strong>{average('rpe', after)}</strong><small>RPE i snitt</small></div></div></CoachCategorizedCard>
                {items.length > 0 && <CoachCategorizedCard id="swimmer-recent"><details className="swimmer-details"><summary>Senaste svar</summary>{items.slice().sort(compareCheckinsNewest).slice(0, 5).map((item) => <div key={item.id}><span>{FEELINGS[item.feeling - 1]?.emoji}</span><p><strong>{new Date(checkinDay(item) + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</strong><small>{item.rpe ? `RPE ${item.rpe}` : DAY_TYPES.find((type) => type.value === item.type)?.title}{item.temperature ? ` · 🌡️ ${TEMPERATURE_LABELS[Number(item.temperature) - 1] || `${item.temperature}/5`}` : ''}{item.comment ? ` · “${item.comment}”` : ''}</small>{item.pain && <small>{item.type === 'before' ? 'Före' : 'Efter'} · {painSummary(item.pain)}</small>}</p></div>)}</details></CoachCategorizedCard>}
              </SwimmerCardGroup>
              <SwimmerCardGroup page="goals" title="Mål och samtal">
                {goalsEnabled && <CoachCategorizedCard id="swimmer-development-goals"><SwimmerDevelopmentGoalsCard code={code} profile={profile} goals={developmentGoals.filter((goal) => goal.profileId === profile.id)} onOpenGoal={onOpenGoal} onCreateGoal={onCreateGoal} /></CoachCategorizedCard>}
                {talkModule && (moduleAllowsGroup(talkModule, profile.trainingGroup) || onOpenTalk) && <CoachCategorizedCard id="swimmer-agreement">{moduleAllowsGroup(talkModule, profile.trainingGroup)
                  ? <SwimmerAgreementCard profile={profile} code={code} request={apiRequest} onOpenTalk={onOpenTalk ? (talkId) => onOpenTalk(profile.id, talkId) : undefined} />
                  : onOpenTalk ? <button type="button" className="secondary-button" onClick={() => onOpenTalk(profile.id)}>Samtalshistorik →</button> : null}
                </CoachCategorizedCard>}
              </SwimmerCardGroup>
              <SwimmerCardGroup page="goals" title="Träningsprogram">
                <CoachCategorizedCard id="swimmer-strength"><SwimmerStrengthProgramCard profile={profile} training={training} code={code} onChanged={loadTraining} /></CoachCategorizedCard>
                <CoachCategorizedCard id="swimmer-dryland"><SwimmerStrengthProgramCard programType="dryland" profile={profile} training={training} code={code} onChanged={loadTraining} /></CoachCategorizedCard>
              </SwimmerCardGroup>
              <SwimmerCardGroup page="profile" title="Profilinställningar">
                <div className="profile-tools profile-settings"><div>
                  <small className="profile-settings-section-title">Träningsprofil</small>
                  <TrainingProfileSettings key={`license-${profile.id}`} profile={profile} code={code} availableGroups={availableGroups}
                    strokes={STROKE_OPTIONS} accountRole={accountRole} onSaved={onProfilesChange}>
                    {!profile.isTestProfile && moduleAllowsGroup(qualificationModule,profile.trainingGroup) &&
                      <React.Suspense fallback={null}><QualificationSettings profile={profile} code={code}/></React.Suspense>}
                  </TrainingProfileSettings>
                </div></div>
              </SwimmerCardGroup>
              <SwimmerCardGroup page="profile" title="Konto och tillval">
                <details className="profile-tools profile-settings">
                  <summary>Konto och åtkomst</summary>
                  <div>
                    {accountRole === 'superadmin' && <ActivityCorrection profile={profile} code={code} />}
                    <small className="profile-created-date">Profil skapad <strong>{profile.createdAt ? new Date(profile.createdAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' }) : 'datum saknas'}</strong></small><button onClick={() => toggleProfileAccess(profile)}>{profile.approvalStatus === 'approved' ? 'Stäng av simmaråtkomst' : 'Aktivera simmaråtkomst'}</button><small className="profile-access-status">{profile.approvalStatus === 'approved' ? 'Åtkomst aktiv · medgivande registrerat' : 'Åtkomst avstängd · inväntar medgivande'}</small><button onClick={() => createReset(profile)}>Återställ PIN</button><button className="test-profile-toggle" onClick={() => toggleTestProfile(profile)}>{profile.isTestProfile ? 'Ta med i statistik igen' : 'Markera som testprofil'}</button><button className="delete-profile-button" onClick={() => removeProfile(profile)}>Radera profil</button>
                  </div>
                </details>
                <details className="profile-tools profile-settings">
                  <summary>AI-stöd</summary>
                  <div className="ai-profile-setting"><section><strong>Simkoll-assistenten</strong><small>{aiEnabled ? (profile.assistantEnabled === false ? 'Avstängd för simmaren.' : 'Påslagen för simmaren.') : 'AI-stöd är avstängt globalt i inställningarna.'}</small><button type="button" disabled={!aiEnabled} onClick={async () => { try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-assistant-status', profileId: profile.id, enabled: profile.assistantEnabled === false }) }); await onProfilesChange() } catch (error) { window.alert(error.message) } }}>{profile.assistantEnabled === false ? 'Aktivera assistenten' : 'Stäng av assistenten'}</button></section><section><strong>Personlig AI-analys</strong><small>{profile.aiAnalysisStatus === 'approved' ? 'På för simmaren. Tränaren skapar eller uppdaterar analysen via Översikt → Öppna statistik. Simmaren kan läsa den sparade analysen.' : profile.aiAnalysisStatus === 'pending' ? 'Godkännande inväntas. Ingen analys skapas eller visas för simmaren ännu.' : profile.aiAnalysisStatus === 'revoked' ? 'Avstängd. Simmaren kan inte se sin personliga analys.' : 'Avstängd. Inhämta först vårdnadshavarens godkännande enligt klubbens rutin.'}</small>{profile.aiAnalysisStatus === 'approved' ? <button type="button" onClick={async () => { try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-ai-analysis-status', profileId: profile.id, status: 'revoked' }) }); await onProfilesChange() } catch (error) { window.alert(error.message) } }}>Stäng av analysen för simmaren</button> : <button type="button" onClick={async () => { if (!window.confirm('Har vårdnadshavarens godkännande hämtats in enligt klubbens rutin? När du aktiverar detta kan simmaren läsa en analys som tränaren skapar. Aktiveringen i sig kör ingen AI-analys och kostar inget.')) return; try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-ai-analysis-status', profileId: profile.id, status: 'approved' }) }); await onProfilesChange() } catch (error) { window.alert(error.message) } }}>Aktivera analys för simmaren</button>}{profile.aiAnalysisStatus !== 'approved' && <small>Ingen förfrågan skickas automatiskt. Aktivera först när godkännandet är inhämtat.</small>}</section></div>
                </details>
                {accountRole === 'superadmin' && <details className="profile-tools profile-settings">
                  <summary>Exportera simmardata</summary>
                  <SwimmerDataExport key={`data-export-${profile.id}`} profile={profile} code={code} />
                </details>}
                {artifactCatalog.length > 0 && <CoachCategorizedCard id="swimmer-artifacts"><details className="artifact-picker"><summary>⭐ Artefakter för {profile.displayName}</summary><div>{artifactCatalog.filter(artifact => artifact.artifact_key !== 'norrland_ragnarok').map((artifact) => { const key = `${profile.id}-${artifact.artifact_key}`; const assigned = earnedArtifacts.some((item) => item.id === artifact.id); const busy = artifactStatus[key] === 'Sparar…' || artifactStatus[key] === 'Återkallar…'; return <button type="button" key={artifact.id} disabled={busy} className={assigned ? 'assigned' : ''} onClick={() => assigned ? revokeArtifact(profile, artifact) : grantArtifact(profile, artifact)} title={artifact.description}>{artifact.emoji} <span>{assigned ? 'Återkalla' : `Ge ${artifact.name}`}</span>{artifactStatus[key] && <small>{artifactStatus[key]}</small>}</button> })}</div></details></CoachCategorizedCard>}
                {moduleAllowsGroup(gameModule, profile.trainingGroup) && <CoachCategorizedCard id="swimmer-game-beta"><GameBetaSettings key={`game-beta-${profile.id}`} profile={profile} code={code} /></CoachCategorizedCard>}
              </SwimmerCardGroup>
            </SwimmerCardPages>
          </div>}
        </article>
      })}</div> : (trafficLoading || trafficError) && trafficFilter !== 'all' ? null : <EmptyPeriod title={profiles.length ? 'Ingen simmare matchar urvalet' : 'Inga profiler ännu'} periodLabel="Simmare" />}
    </section>
  )
}
