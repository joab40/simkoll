import { CoachTitle } from './module-help.jsx'
import { AsyncButton } from './async-button.jsx'
import { useState, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import { deferredPanel } from './deferred-panel.jsx'
import { programKind } from '../shared/program-kind.js'
import { DrylandHistory } from './dryland-program.jsx'
import ProgramManagementCard from './program-management-card.jsx'
import { StrengthProgramImagesEditor } from './strength-exercise-images.jsx'
import { currentWeekSwims } from './training-week.js'
import { dateKey, weekStart, todayKey } from './local-dates.js'

const StrengthProgramImport = deferredPanel(() => import('./strength-program-import.jsx'))
const StrengthProgramBuilder = deferredPanel(() => import('./strength-program-builder.jsx'))
const ProgramBulkAssign = deferredPanel(() => import('./program-bulk-assign.jsx'))

function StrengthProgramLibrary({ code, onChanged, canManagePrograms, aiEnabled, programType = 'strength' }) {
  const [imageEditing, setImageEditing] = useState(null)
  const [programs, setPrograms] = useState([]); const [editing, setEditing] = useState(null); const [status, setStatus] = useState('')
  const load = () => apiRequest('/api/training', code).then((data) => setPrograms((data.programs || []).filter((item) => item.type === programType)))
  useEffect(() => { load().catch(() => {}) }, [code])
  const save = async () => { if (!editing) return; setStatus('Sparar…'); try { await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update-program', type: programType, programId: editing.id, title: editing.title, description: editing.description, content: editing.content }) }); setEditing(null); setStatus('Programmet är uppdaterat ✓'); await load(); onChanged?.() } catch (error) { setStatus(error.message) } }
  const archive = async (program) => { if (!window.confirm(`Arkivera “${program.title}”? Det döljer programmet från nya tilldelningar men sparar historiken.`)) return; try { await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'archive-program', type: programType, programId: program.id }) }); setStatus('Programmet är arkiverat ✓'); await load(); onChanged?.() } catch (error) { setStatus(error.message) } }
  const remove = async (program) => { if (program.assignedCount) return setStatus(`Programmet används av ${program.assignedCount} simmare. Ta bort tilldelningarna först.`); if (!window.confirm(`Radera “${program.title}” permanent?`)) return; try { await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-program', type: programType, programId: program.id }) }); setStatus('Programmet är raderat.'); await load(); onChanged?.() } catch (error) { setStatus(error.message) } }
  return <section className="coach-card strength-program-library"><div className="period-heading"><div><p className="eyebrow">Redigerbara mallar</p><h3>{programType === 'dryland' ? 'Bibliotek för landträning' : 'Styrkeprogrambibliotek'}</h3></div><small>{programs.filter((program) => program.active !== false).length} aktiva program</small></div>{imageEditing ? <StrengthProgramImagesEditor program={imageEditing} code={code} request={apiRequest} aiEnabled={aiEnabled} onClose={() => setImageEditing(null)} onSaved={async () => { setImageEditing(null); await load(); onChanged?.() }} /> : editing ? <div className="program-edit-form"><label>Namn<input value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} /></label><label>Beskrivning<textarea value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} /></label><label>Övningar, set och repetitioner<textarea className="program-content-input" value={editing.content} onChange={(event) => setEditing({ ...editing, content: event.target.value })} /></label><div><AsyncButton type="button" className="primary-button" onClick={save}>Spara ändring</AsyncButton><button type="button" className="secondary-button" onClick={() => setEditing(null)}>Avbryt</button></div></div> : <div className="strength-program-library-list">{programs.map((program) => <article key={program.id} className={program.active === false ? 'archived' : ''}><div><strong>{program.title}{program.active === false && <em> · Arkiverat</em>}</strong><small>{program.description}</small><small>{program.assignedCount ? `Används av ${program.assignedCount} simmare` : 'Inte tilldelat'}</small></div>{canManagePrograms && <div className="program-library-actions"><button type="button" className="secondary-button" onClick={() => setImageEditing(program)}>Övningsbilder</button><button type="button" className="secondary-button" onClick={() => setEditing({ ...program })}>Redigera</button>{program.active !== false && <button type="button" className="secondary-button" onClick={() => archive(program)}>Arkivera</button>}<button type="button" className="danger-button" onClick={() => remove(program)}>Radera</button></div>}</article>)}{!programs.length && <p className="empty">Inga programmallar ännu. Kör de senaste databasmigreringarna för att lägga in dem.</p>}</div>}{status && <small className="coach-note-status">{status}</small>}</section>
}

export function CoachStrengthPrograms({ code, profiles, accountRole, aiEnabled, programType = 'strength' }) {
  const kind = programKind(programType)
  const [training, setTraining] = useState(null)
  const [libraryRevision, setLibraryRevision] = useState(0)
  const [savingProfile, setSavingProfile] = useState('')
  const [status, setStatus] = useState('')
  const [goalForm, setGoalForm] = useState({})
  const [reviews, setReviews] = useState({})
  const elevated = ['head_coach', 'superadmin'].includes(accountRole)
  const load = () => apiRequest('/api/training', code).then(setTraining)
  useEffect(() => { load().catch((error) => setStatus(error.message)) }, [code])
  const programs = (training?.programs || []).filter((program) => program.type === programType && program.active !== false)
  const visibleProfileIds = new Set(profiles.map((profile) => profile.id))
  const assignments = (training?.assignments || []).filter((assignment) => assignment.program.type === programType && visibleProfileIds.has(assignment.profileId))
  const assignmentFor = (profileId) => assignments.find((assignment) => assignment.profileId === profileId)
  const profileFor = (profileId) => profiles.find((profile) => profile.id === profileId)
  const assign = async (profileId, programId) => {
    if (!programId) return
    setSavingProfile(profileId); setStatus('')
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'assign', type: programType, programId, profileId }) })
      await load(); setStatus(`${kind.title}met är tilldelat ✓`)
    } catch (error) { setStatus(error.message) } finally { setSavingProfile('') }
  }
  const remove = async (profile, assignment) => {
    if (!window.confirm(`Ta bort “${assignment.program.title}” från ${profile.displayName}? Genomförda pass och resultat sparas.`)) return
    setSavingProfile(profile.id); setStatus('')
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove-assignment', assignmentId: assignment.id }) })
      await load(); setStatus('Tilldelningen är borttagen. Historiken är sparad.')
    } catch (error) { setStatus(error.message) } finally { setSavingProfile('') }
  }
  const addGoal = async (assignmentId) => {
    const form = goalForm[assignmentId] || { rewardPoints: 5 }
    if (!form.title?.trim() || !form.description?.trim()) return
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'program-goal', assignmentId, ...form, rewardPoints: Number(form.rewardPoints || 5) }) })
      setGoalForm((current) => ({ ...current, [assignmentId]: { rewardPoints: 5, title: '', description: '' } })); await load()
    } catch (error) { window.alert(error.message) }
  }
  const review = async (goalId, approved) => {
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review-program-goal', goalId, approved, feedback: reviews[goalId] || '' }) })
      setReviews((current) => ({ ...current, [goalId]: '' })); await load()
    } catch (error) { window.alert(error.message) }
  }
  const activeProfiles = profiles
  return <section className="coach-programs coach-strength-programs">
    <div className="coach-module-heading period-heading strength-page-heading"><div><CoachTitle moduleKey={programType === 'dryland' ? 'dryland-programs' : 'strength-programs'} as="h2">{kind.title}</CoachTitle></div><span aria-hidden="true">{kind.icon}</span></div>
    <section className="strength-page-summary" aria-label={`Översikt ${kind.name}`}><article><span>📚</span><strong>{programs.length}</strong><small>aktiva program</small></article><article><span>🏊</span><strong>{new Set(assignments.map((item) => item.profileId)).size}</strong><small>simmare med program</small></article><article><span>＋</span><strong>{Math.max(0, activeProfiles.length - new Set(assignments.map((item) => item.profileId)).size)}</strong><small>utan program</small></article></section>
    {elevated ? <StrengthProgramImport programType={programType} code={code} request={apiRequest} aiEnabled={aiEnabled} onSaved={() => { setLibraryRevision((value) => value + 1); load().catch((error) => setStatus(error.message)) }} /> : <section className="coach-card strength-role-note"><span>🔒</span><div><strong>Import och redigering hanteras av huvudtränare</strong><small>Du kan använda klubbens färdiga program och tilldela dem till simmare nedan.</small></div></section>}
    {elevated && <StrengthProgramBuilder programType={programType} programs={programs} profiles={profiles} code={code} request={apiRequest} aiEnabled={aiEnabled} onSaved={() => { setLibraryRevision((value) => value + 1); return load().catch((error) => setStatus(error.message)) }} />}
    <ProgramManagementCard icon="📚" eyebrow="Redigerbara mallar" title={programType === 'dryland' ? 'Bibliotek för landträning' : 'Styrkeprogrambibliotek'} status={training ? `${programs.length} aktiva program` : status ? 'Underlag saknas' : 'Hämtar…'}>
      <StrengthProgramLibrary programType={programType} key={libraryRevision} code={code} onChanged={load} canManagePrograms={elevated} aiEnabled={aiEnabled} />
    </ProgramManagementCard>
    <ProgramBulkAssign programs={programs} profiles={profiles} programType={programType} code={code} onChanged={load} />
    <ProgramManagementCard icon="🏊" eyebrow="Per simmare" title={`Tilldela ${kind.name}`} status={savingProfile ? 'Sparar…' : training ? `${assignments.length} aktiva tilldelningar` : status ? 'Underlag saknas' : 'Hämtar…'}>
    <section className="coach-card strength-assignment-manager"><div className="period-heading"><div><p className="eyebrow">Per simmare</p><h3>Tilldela {kind.name}</h3></div><small>{assignments.length} aktiva tilldelningar</small></div><div className="strength-assignment-list">{profiles.map((profile) => { const assignment = assignmentFor(profile.id); const busy = savingProfile === profile.id; return <article key={profile.id} className={assignment ? 'assigned' : ''}><span className="strength-assignment-avatar">{profile.emoji || '🏊'}</span><div><strong>{profile.displayName}</strong><small>{assignment ? assignment.program.title : `Inget ${kind.name}`}</small></div><label><span className="sr-only">Välj program för {profile.displayName}</span><select value={assignment?.program.id || ''} disabled={busy || !programs.length} onChange={(event) => assign(profile.id, event.target.value)}><option value="">{programs.length ? 'Välj program…' : 'Inga aktiva program'}</option>{programs.map((program) => <option value={program.id} key={program.id}>{program.title}</option>)}</select></label>{assignment && <button type="button" className="strength-assignment-remove" disabled={busy} onClick={() => remove(profile, assignment)} aria-label={`Ta bort ${assignment.program.title} från ${profile.displayName}`} title="Ta bort tilldelningen">{busy ? '…' : '×'}</button>}</article> })}</div>{!profiles.length && <p className="empty">Inga simmare finns i valda grupper.</p>}{status && <small className="coach-note-status" role="status">{status}</small>}</section>
    </ProgramManagementCard>
    <ProgramManagementCard icon={kind.icon} eyebrow="Aktiva program" title="Innehåll och programmål" status={training ? `${assignments.length} tilldelningar` : status ? 'Underlag saknas' : 'Hämtar…'}>
    {assignments.length > 0 && <section className="strength-program-followup"><div className="period-heading"><div><p className="eyebrow">Aktiva program</p><h3>Innehåll och programmål</h3></div></div><div className="coach-program-list">{assignments.map((assignment) => { const profile = profileFor(assignment.profileId); const goals = (training?.programGoals || []).filter((goal) => goal.assignmentId === assignment.id); const form = goalForm[assignment.id] || { rewardPoints: 5 }; return <article key={assignment.id}><header><span>{kind.icon}</span><div><strong>{assignment.program.title}</strong><small>{profile ? `${profile.emoji} ${profile.displayName}` : 'Okänd profil'}</small></div></header><p>{assignment.program.description}</p>{programType === 'dryland' && <DrylandHistory logs={training?.drylandLogs || []} sessions={training?.sessions || []} profileId={assignment.profileId} />}<details><summary>Visa programmet</summary><pre>{assignment.program.content}</pre></details><div className="coach-program-goals">{goals.map((goal) => <div key={goal.id}><strong>🎯 {goal.title} · {goal.rewardPoints} p</strong><p>{goal.description}</p><small>{goal.status === 'submitted' ? 'Väntar på godkännande' : goal.status === 'approved' ? 'Godkänt' : goal.status === 'continue' ? 'Simmaren fortsätter jobba' : 'Pågår'}</small>{goal.status === 'submitted' && <div className="review-goal"><input maxLength="500" placeholder="Återkoppling till simmaren…" value={reviews[goal.id] || ''} onChange={(event) => setReviews((current) => ({ ...current, [goal.id]: event.target.value }))} /><button onClick={() => review(goal.id, false)}>Fortsätt jobba</button><button className="approve" onClick={() => review(goal.id, true)}>Godkänn +{goal.rewardPoints} p</button></div>}</div>)}</div><div className="new-program-goal"><input placeholder="Nytt mål" value={form.title || ''} onChange={(event) => setGoalForm((current) => ({ ...current, [assignment.id]: { ...form, title: event.target.value } }))} /><input placeholder="Vad ska simmaren klara?" value={form.description || ''} onChange={(event) => setGoalForm((current) => ({ ...current, [assignment.id]: { ...form, description: event.target.value } }))} /><select value={form.rewardPoints || 5} onChange={(event) => setGoalForm((current) => ({ ...current, [assignment.id]: { ...form, rewardPoints: Number(event.target.value) } }))}><option value="5">5 poäng</option><option value="10">10 poäng</option><option value="20">20 poäng</option></select><button onClick={() => addGoal(assignment.id)}>Lägg till mål</button></div></article> })}</div></section>}
    {!assignments.length && <p className="empty">{training ? 'Inga aktiva tilldelningar i valda grupper ännu. Tilldela ett program under Per simmare eller Gruppvis.' : status ? 'Programmen kunde inte hämtas. Öppna sidan igen för att försöka på nytt.' : 'Hämtar program…'}</p>}
    </ProgramManagementCard>
    {status && !training && <p className="form-error" role="alert">{status}</p>}
  </section>
}

export function CoachPrograms({ code, profiles, onOpenDryland }) {
  const [training, setTraining] = useState(null)
  const [goalForm, setGoalForm] = useState({})
  const [reviews, setReviews] = useState({})
  const [status, setStatus] = useState('')
  const load = () => apiRequest('/api/training', code).then(setTraining)
  useEffect(() => { load().catch((error) => setStatus(error.message)) }, [])
  const addGoal = async (assignmentId) => {
    const form = goalForm[assignmentId] || { rewardPoints: 5 }
    if (!form.title?.trim() || !form.description?.trim()) return
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'program-goal', assignmentId, ...form, rewardPoints: Number(form.rewardPoints || 5) }) })
      setGoalForm({ ...goalForm, [assignmentId]: { rewardPoints: 5, title: '', description: '' } }); await load()
    } catch (error) { window.alert(error.message) }
  }
  const review = async (goalId, approved) => {
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review-program-goal', goalId, approved, feedback: reviews[goalId] || '' }) })
      setReviews({ ...reviews, [goalId]: '' }); await load()
    } catch (error) { window.alert(error.message) }
  }
  const profileFor = (id) => profiles.find((profile) => profile.id === id)
  const weekSessions = (profileId) => currentWeekSwims({ sessions: training?.sessions?.filter((item) => item.profileId === profileId) || [] })
  const weekCount = (profileId, type) => (training?.sessions || []).filter((item) => item.profileId === profileId && item.type === type && item.date >= dateKey(weekStart(new Date())) && item.date <= todayKey()).length
  const activeGoalFor = (profileId) => (training?.seasonGoals || []).find((goal) => goal.profileId === profileId && goal.active && todayKey() >= goal.startDate && todayKey() <= goal.endDate)
  const activeCrossGoalFor = (profileId) => (training?.crossGoals || []).find((goal) => goal.profileId === profileId && goal.startDate <= todayKey() && (!goal.endDate || goal.endDate >= todayKey()))
  return <section className="coach-programs">
    <div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="programs" as="h2" /></div></div>
    <section className="coach-card season-overview"><h3>Veckans träningsmål</h3><div>{profiles.map((profile) => { const goal = activeGoalFor(profile.id), cross = activeCrossGoalFor(profile.id); const count = weekSessions(profile.id), strength = weekCount(profile.id, 'strength'), dryland = weekCount(profile.id, 'dryland'); const goals = [{ label: 'Simning', icon: '🏊', count, target: goal?.target }, { label: 'Styrka', icon: '🏋️', count: strength, target: cross?.strengthTarget }, { label: 'Land', icon: '🤸', count: dryland, target: cross?.drylandTarget }]; return <article key={profile.id}><span>{profile.emoji}</span><div><strong>{profile.displayName}</strong><small>{goals.map((item) => `${item.icon} ${item.target != null ? `${item.count}/${item.target}` : `${item.label}: inget mål`}`).join('  ')}</small></div><b>{goals.some((item) => item.target != null && item.count < item.target) ? 'Pågår' : goals.some((item) => item.target != null) ? '✓' : 'Saknar mål'}</b></article> })}</div></section>
    <section className="coach-card missing-weekly-goals"><h3>Profiler utan komplett veckomål</h3><div>{profiles.filter((profile) => !activeGoalFor(profile.id) || !activeCrossGoalFor(profile.id)).map((profile) => { const missing = []; if (!activeGoalFor(profile.id)) missing.push('simning'); if (!activeCrossGoalFor(profile.id)) missing.push('styrka/land'); return <span key={profile.id}>{profile.emoji} {profile.displayName} <small>saknar {missing.join(' och ')}</small></span> })}</div>{!profiles.some((profile) => !activeGoalFor(profile.id) || !activeCrossGoalFor(profile.id)) && <p className="empty">Alla aktiva profiler har kompletta veckomål.</p>}</section>
    {onOpenDryland && <section className="coach-card"><h3>Landträningsprogram</h3><p>Skapa, importera och tilldela program via det egna menyvalet. Befintliga program finns kvar där.</p><button type="button" className="primary-button" onClick={onOpenDryland}>Öppna landträningsprogram →</button></section>}
    <div className="coach-program-list">{training?.assignments?.filter((assignment) => assignment.program.type !== 'strength').map((assignment) => { const profile = profileFor(assignment.profileId); const goals = training.programGoals.filter((goal) => goal.assignmentId === assignment.id); const form = goalForm[assignment.id] || { rewardPoints: 5 }; return <article key={assignment.id}><header><span>🤸</span><div><strong>{assignment.program.title}</strong><small>{profile ? `${profile.emoji} ${profile.displayName}` : 'Okänd profil'}</small></div></header><p>{assignment.program.description}</p><details><summary>Visa programmet</summary><pre>{assignment.program.content}</pre></details><div className="coach-program-goals">{goals.map((goal) => <div key={goal.id}><strong>🎯 {goal.title} · {goal.rewardPoints} p</strong><p>{goal.description}</p><small>{goal.status === 'submitted' ? 'Väntar på godkännande' : goal.status === 'approved' ? 'Godkänt' : goal.status === 'continue' ? 'Simmaren fortsätter jobba' : 'Pågår'}</small>{goal.status === 'submitted' && <div className="review-goal"><input maxLength="500" placeholder="Återkoppling till simmaren…" value={reviews[goal.id] || ''} onChange={(event) => setReviews({ ...reviews, [goal.id]: event.target.value })} /><button onClick={() => review(goal.id, false)}>Fortsätt jobba</button><button className="approve" onClick={() => review(goal.id, true)}>Godkänn +{goal.rewardPoints} p</button></div>}</div>)}</div><div className="new-program-goal"><input placeholder="Nytt mål" value={form.title || ''} onChange={(event) => setGoalForm({ ...goalForm, [assignment.id]: { ...form, title: event.target.value } })} /><input placeholder="Vad ska simmaren klara?" value={form.description || ''} onChange={(event) => setGoalForm({ ...goalForm, [assignment.id]: { ...form, description: event.target.value } })} /><select value={form.rewardPoints || 5} onChange={(event) => setGoalForm({ ...goalForm, [assignment.id]: { ...form, rewardPoints: Number(event.target.value) } })}><option value="5">5 poäng</option><option value="10">10 poäng</option><option value="20">20 poäng</option></select><button onClick={() => addGoal(assignment.id)}>Lägg till mål</button></div></article> })}</div>
  </section>
}
