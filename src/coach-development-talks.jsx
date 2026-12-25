import { CoachTitle } from './module-help.jsx'
import { usePendingAction } from './async-button.jsx'
import { useState, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import { deferredPanel } from './deferred-panel.jsx'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { todayKey } from './local-dates.js'
import { confirmDestructive } from './coach-actions.js'

const DevelopmentTalkRoster = deferredPanel(() => import('./development-talk-roster.jsx'))
const DevelopmentTalkEditor = deferredPanel(() => import('./development-talk-editor.jsx'))

export default function DevelopmentTalkCoach({ code, profiles, talkModule, initialTalkId = '', initialProfileId = '', onReturnToSwimmer, backLabel = '← Tillbaka till simmarkortet' }) {
  const submission = usePendingAction()
  const [talks, setTalks] = useState([])
  const [selected, setSelected] = useState(null)
  const [status, setStatus] = useState('')
  const [selectedProfileIds, setSelectedProfileIds] = useState([])
  const [meetingDate, setMeetingDate] = useState(todayKey())
  const [opening, setOpening] = useState(Boolean(initialTalkId))
  const historyUrl = '/api/goals?talks=true' + (initialProfileId ? '&profileId=' + encodeURIComponent(initialProfileId) : '')
  const load = () => apiRequest(historyUrl, code).then(data => setTalks(data.talks ?? []))
  useEffect(() => {
    let active = true
    if (!initialTalkId) { load().catch((error) => { if (active) setStatus(error.message) }); return () => { active = false } }
    setOpening(true); setStatus('')
    if (!profiles.some((profile) => profile.id === initialProfileId)) { setStatus('Simmaren finns inte i valda grupper.'); setOpening(false); return () => { active = false } }
    apiRequest(`/api/goals?talks=true&talkId=${encodeURIComponent(initialTalkId)}&profileId=${encodeURIComponent(initialProfileId)}`, code)
      .then((data) => { if (!active) return; const talk = (data.talks || []).find((item) => item.id === initialTalkId && item.swimmerId === initialProfileId); if (!talk) throw new Error('Samtalet finns inte längre. Återgå till simmarkortet och uppdatera.'); setTalks([talk]); setSelected(talk) })
      .catch((error) => { if (active) setStatus(error.message) })
      .finally(() => { if (active) setOpening(false) })
    return () => { active = false }
  }, [code, initialTalkId, initialProfileId, historyUrl])
  const open = (talk) => { setSelected(talk); setStatus('') }
  const visibleProfiles = initialProfileId ? profiles.filter(profile => profile.id === initialProfileId) : profiles
  const profilesById = new Map(visibleProfiles.map(profile => [profile.id, profile]))
  const visibleTalks = talks.filter(talk => profilesById.has(talk.swimmerId))
  const canEditTalk = talk => moduleAllowsGroup(talkModule, profilesById.get(talk.swimmerId)?.trainingGroup)
  const eligibleProfiles = visibleProfiles.filter(profile => moduleAllowsGroup(talkModule, profile.trainingGroup))
  const latestTalkBySwimmer = new Map()
  visibleTalks.forEach((talk) => { const previous = latestTalkBySwimmer.get(talk.swimmerId); if (!previous || ((!previous.enabled || previous.status === 'completed') && talk.enabled && talk.status !== 'completed')) latestTalkBySwimmer.set(talk.swimmerId, talk) })
  const statusFor = (talk) => {
    if (!talk) return { label: 'Inte bokat', tone: 'unbooked' }
    if (talk.status === 'completed') return { label: 'Genomfört · kan bokas igen', tone: 'done' }
    if (!talk.enabled) return { label: 'Avstängt · kan bokas igen', tone: 'off' }
    if (talk.status === 'prepared') return { label: 'Redo för samtal', tone: 'ready' }
    const hasAnswers = Object.entries(talk.swimmerAnswers || {}).some(([key, value]) => key !== '__step' && String(value || '').trim())
    if (hasAnswers) return { label: 'Påbörjat', tone: 'started' }
    if (talk.swimmerSeenAt) return { label: 'Öppnat · inte påbörjat', tone: 'seen' }
    return { label: 'Inte öppnat', tone: 'waiting' }
  }
  const canSchedule = (profile) => { const latest = latestTalkBySwimmer.get(profile.id); return !latest || !latest.enabled || latest.status === 'completed' }
  const scheduleableProfiles = eligibleProfiles.filter(canSchedule)
  const selectedIds = scheduleableProfiles.filter(profile => selectedProfileIds.includes(profile.id)).map(profile => profile.id)
  const toggle = async (talk) => { try { const data = await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'toggle-talk', id: talk.id, enabled: !talk.enabled }) }); setTalks((current) => current.map((item) => item.id === talk.id ? data.talk : item)); if (selected?.id === talk.id) setSelected(data.talk) } catch (error) { setStatus(error.message) } }
  const createMany = async (event) => {
    event.preventDefault()
    if (!selectedIds.length) return
    try {
      const data = await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create-talks', profileIds: selectedIds, meetingDate }) })
      await load()
      setSelectedProfileIds([])
      setStatus(data.talks?.length ? `${data.talks.length} samtal skapat${data.skipped ? ` · ${data.skipped} redan aktiva hoppades över` : ''}. Pushnotis skickas där det är aktiverat.` : (data.message || 'Inga nya samtal skapades.'))
    } catch (error) { setStatus(error.message) }
  }
  const remove = async (talk) => {
    if (!canEditTalk(talk)) return
    const swimmer = profiles.find((item) => item.id === talk.swimmerId)
    if (!confirmDestructive(`Radera utvecklingssamtalet för ${swimmer?.displayName || 'simmaren'} den ${talk.meetingDate}? Svaren och anteckningarna tas bort permanent.`)) return
    try {
      await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-talk', id: talk.id }) })
      setTalks((current) => current.filter((item) => item.id !== talk.id))
      if (selected?.id === talk.id) setSelected(null)
      setStatus('Samtalet är raderat.')
    } catch (error) { setStatus(error.message) }
  }
  const saved = (talk) => { setSelected(talk); setTalks((current) => current.map((item) => item.id === talk.id ? talk : item)) }
  if (initialTalkId && !selected) return <section className="coach-card talk-coach"><button type="button" className="back-button" onClick={onReturnToSwimmer}>{backLabel}</button>{opening ? <p role="status">Öppnar utvecklingssamtalet…</p> : <p role="alert">{status || 'Samtalet kunde inte öppnas.'}</p>}</section>
  return <><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="talks" as="h2">{initialProfileId && !initialTalkId ? 'Samtalshistorik' : 'Utvecklingssamtal'}</CoachTitle></div></div>
  <section className="coach-card talk-coach">{!selected ? <>
    {onReturnToSwimmer && <button type="button" className="back-button" onClick={onReturnToSwimmer}>{backLabel}</button>}
    {eligibleProfiles.length > 0 ? <form className="talk-bulk-form" onSubmit={event => submission.run(createMany, event)}>
      <div className="talk-roster-heading"><div><h3>Gruppens förberedelser</h3><p>{scheduleableProfiles.length ? `${scheduleableProfiles.length} utan aktiv bokning · välj simmare för nytt samtal.` : 'Alla i gruppen har ett aktivt samtal. Öppna en rad för att se svaren.'}</p></div>{scheduleableProfiles.length > 0 && <button type="button" className="secondary-button" onClick={() => setSelectedProfileIds(selectedIds.length === scheduleableProfiles.length ? [] : scheduleableProfiles.map(profile => profile.id))}>{selectedIds.length === scheduleableProfiles.length ? 'Avmarkera alla' : `Markera alla utan bokning (${scheduleableProfiles.length})`}</button>}</div>
      <DevelopmentTalkRoster profiles={eligibleProfiles} latestTalkBySwimmer={latestTalkBySwimmer} statusFor={statusFor} canSchedule={canSchedule} selectedProfileIds={selectedIds} onToggleProfile={(id, checked) => setSelectedProfileIds(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id))} onOpen={open} />
      {selectedIds.length > 0 && <div className="talk-bulk-actions"><label>Datum för samtalet<input type="date" value={meetingDate} onChange={(event) => setMeetingDate(event.target.value)} required /></label><button className="primary-button" type="submit" disabled={submission.pending} aria-busy={submission.pending}>{submission.pending ? 'Skapar…' : <>Skapa samtal för {selectedIds.length} simmare +</>}</button></div>}
      <small className="talk-bulk-hint">Redo för samtal betyder att simmaren skickat sina förberedelser. Öppna samtalet, gå igenom svaren tillsammans och markera det som genomfört efter mötet.</small>
    </form> : <p>Samtalen för det här urvalet visas som skrivskyddad historik.</p>}
    <details className="talk-all-records" open={Boolean(initialProfileId) || undefined}>
      <summary>Samtal och svar ({visibleTalks.length})</summary>
      <div className="talk-coach-list">{visibleTalks.length ? visibleTalks.map(talk => {
        const swimmer = profilesById.get(talk.swimmerId)
        const editable = canEditTalk(talk)
        const state = editable ? statusFor(talk).label : 'Skrivskyddat'
        return <article key={talk.id} className="talk-coach-row">
          <button type="button" className="talk-row-open" onClick={() => open(talk)}><span>{swimmer?.emoji || '🏊'}</span><strong>{swimmer?.displayName || 'Simmare'}</strong><small>{talk.meetingDate} · {state}</small>→</button>
          {editable && <><button type="button" className={`talk-switch ${talk.enabled ? 'on' : ''}`} onClick={() => toggle(talk)} aria-label={`${talk.enabled ? 'Inaktivera' : 'Aktivera'} utvecklingssamtal`}>{talk.enabled ? 'På' : 'Av'}</button>
            <button type="button" className="talk-delete-button" onClick={() => remove(talk)} aria-label={`Radera samtal för ${swimmer?.displayName || 'simmare'}`}>Radera</button></>}
        </article>
      }) : <p className="empty">Inga samtal ännu.</p>}</div>
    </details>
    {status && <small className="coach-note-status" role="status">{status}</small>}
  </> : <><DevelopmentTalkEditor key={selected.id} talk={selected} swimmerName={profilesById.get(selected.swimmerId)?.displayName || 'Simmare'} code={code} request={apiRequest}
    readOnly={!canEditTalk(selected)} onBack={initialTalkId && onReturnToSwimmer ? onReturnToSwimmer : () => setSelected(null)}
    backLabel={initialTalkId && onReturnToSwimmer ? backLabel : undefined} onSaved={saved} onRemove={remove} />{status && <p role="status">{status}</p>}</>}</section></>
}
