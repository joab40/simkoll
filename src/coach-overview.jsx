import { CoachTitle } from './module-help.jsx'
import { useState, useRef, useEffect, useMemo } from 'react'
import { apiRequest } from './api-request.js'
import { CoachCategorizedCard } from './coach-card-categories.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import { compareCheckinsNewest } from './checkin-status.js'
import CoachCheckinTrend from './coach-checkin-trend.jsx'
import CoachFeelingTrend from './coach-feeling-trend.jsx'
import { CHECKIN_FEELINGS as FEELINGS } from '../shared/checkin-scale-icons.js'
import { coachMetricDetails } from './coach-metric-details.js'
import { todayKey, weekStart, dateKey, responseDate } from './local-dates.js'
import { EmptyPeriod, Stat } from './coach-stats.jsx'
import { average } from './coach-actions.js'
import { TEMPERATURE_LABELS } from './checkin-options.js'

const CoachMetricDetails = deferredPanel(() => import('./coach-metric-details.jsx'))

export function CoachActivitySummary({ filter, code, selectedDate, onDateChange, aiEnabled = true }) {
  const date = selectedDate
  const [notes, setNotes] = useState([])
  const [activities, setActivities] = useState([])
  const [scope, setScope] = useState('')
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [polishing, setPolishing] = useState(false)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const recorderRef = useRef(null)
  const [message, setMessage] = useState('')

  const load = async () => {
    try {
      const noteData = await apiRequest(`/api/workouts?notes=true&date=${date}`, code)
      const loadedNotes = noteData.notes || []
      setNotes(loadedNotes)
      const [planResult, calendarResult, workoutResult] = await Promise.allSettled([
        apiRequest('/api/workouts?planning=true', code),
        apiRequest('/api/workouts?calendar=true', code),
        apiRequest(`/api/workouts?date=${date}`, code),
      ])
      const planData = planResult.status === 'fulfilled' ? planResult.value : { plans: [] }
      const calendarData = calendarResult.status === 'fulfilled' ? calendarResult.value : { competitions: [] }
      const workoutData = workoutResult.status === 'fulfilled' ? workoutResult.value : {}
      const planActivities = (planData.plans || []).filter(filter.matchesActivity).filter((item) => item.date === date && !item.sourceWorkoutId).map((item) => ({ type: item.activityType === 'competition' ? 'competition' : 'workout', id: item.id, label: `${item.activityType === 'competition' ? 'Tävling' : 'Pass'} · ${item.title}` }))
      const competitionActivities = (calendarData.competitions || []).filter(filter.matchesActivity).filter((item) => item.startDate <= date && (item.endDate || item.startDate) >= date).map((item) => ({ type: 'competition', id: item.id, label: `Tävling · ${item.title}` }))
      const workoutActivity = (workoutData.workouts || (workoutData.workout ? [workoutData.workout] : [])).filter(filter.matchesActivity).map(item => ({ type: 'workout', id: item.id, label: `Pass · ${item.title}` }))
      const activityOptions = [...workoutActivity, ...planActivities, ...competitionActivities]
      if (filter.all) activityOptions.unshift({ type: 'day', id: date, label: 'Dagens sammanfattning' })
      const first = activityOptions[0]
      if (first) setScope(`${first.type}:${first.id}`)
      setActivities(activityOptions.filter((item, index, all) => all.findIndex(candidate => candidate.type === item.type && candidate.id === item.id) === index))
    } catch (error) {
      setMessage('Kunde inte hämta sammanfattningen.')
    }
  }

  useEffect(() => { load() }, [code, date])
  useEffect(() => {
    const note = notes.find((item) => item.scopeKey === scope)
    setContent(note?.content || '')
    setMessage('')
  }, [scope, notes])
  const selectedActivity = activities.find((item) => `${item.type}:${item.id}` === scope) || activities[0]
  const save = async () => {
    if (!content.trim()) return setMessage('Skriv något innan du sparar.')
    setSaving(true); setMessage('')
    try {
      const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-coach-note', noteDate: date, activityType: selectedActivity.type, activityId: selectedActivity.type === 'day' ? null : selectedActivity.id, content }) })
      setNotes((current) => [data.note, ...current.filter((item) => item.scopeKey !== data.note.scopeKey)])
      setScope(data.note.scopeKey); setMessage('Sammanfattningen är sparad.')
    } catch (error) { setMessage(error.message) } finally { setSaving(false) }
  }
  const polish = async () => {
    if (!aiEnabled) return setMessage('AI-stöd är avstängt i webapp-inställningarna.')
    if (!content.trim()) return setMessage('Skriv några stödord först.')
    setPolishing(true); setMessage('Förbättrar texten…')
    try {
      const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'polish-coach-note', noteDate: date, activityLabel: selectedActivity.label, content }) })
      setContent(data.text || content); setMessage(data.usedAi ? 'Texten är förbättrad – kontrollera den och spara.' : 'AI-stöd är inte tillgängligt just nu. Du kan redigera texten själv.')
    } catch (error) { setMessage(error.message) } finally { setPolishing(false) }
  }
  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return setMessage('Den här webbläsaren stöder inte ljudinspelning.')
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
          setTranscribing(true); setMessage('Transkriberar inspelningen…')
          try {
            const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'transcribe-audio', dataUrl: reader.result, mimeType: blob.type }) })
            if (data.error) throw new Error(data.error)
            setContent((current) => current.trim() ? `${current.trim()}\n\n${data.text || ''}`.trim() : (data.text || ''))
            setMessage(data.text ? 'Transkriberingen är klar – kontrollera texten före sparning.' : 'Inget tal kunde urskiljas.')
          } catch (error) { setMessage(error.message) } finally { setTranscribing(false) }
        }
        reader.readAsDataURL(blob)
      }
      recorderRef.current = recorder; recorder.start(); setRecording(true); setMessage('Spelar in… tryck på stoppa när du är klar.')
    } catch (error) { setMessage(error.name === 'NotAllowedError' ? 'Mikrofontillstånd nekades. Tillåt mikrofonen i webbläsaren.' : 'Kunde inte starta inspelningen.') }
  }
  const stopRecording = () => { recorderRef.current?.stop(); recorderRef.current = null; setRecording(false) }
  if (!selectedActivity) return message ? <p role="alert">{message}</p> : null
  return <section className="coach-card coach-activity-summary"><div className="coach-activity-summary-head"><div><p className="eyebrow">Gruppens dokumentation</p><h2>{date === todayKey() ? 'Sammanfatta idag' : 'Sammanfatta vald dag'}</h2><p className="muted">Koppla texten till {filter.all && 'dagen, '}ett pass eller en tävling. Tidigare sammanfattningar kan öppnas och ändras.</p></div><span className="coach-note-icon">📝</span></div><label>Vad gäller sammanfattningen?<select value={scope} onChange={(event) => setScope(event.target.value)}>{activities.map((item) => <option key={`${item.type}:${item.id}`} value={`${item.type}:${item.id}`}>{item.label}</option>)}</select></label><textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder="Skriv stödord eller en kort sammanfattning…" maxLength={5000} /><div className="coach-recording-actions"><button type="button" className={recording ? 'recording-button' : transcribing ? 'secondary-button competition-import-button is-importing' : 'secondary-button'} onClick={recording ? stopRecording : startRecording} disabled={transcribing || polishing || saving}>{recording ? '⏹ Stoppa inspelning' : transcribing ? <span className="competition-import-label"><span className="competition-import-icon" aria-hidden="true">🧠</span>Transkriberar…</span> : '🎙️ Spela in sammanfattning'}</button>{transcribing && <small>Bearbetar ljudet…</small>}</div><div className="coach-activity-summary-actions">{aiEnabled ? <button type="button" className={`secondary-button competition-import-button${polishing ? ' is-importing' : ''}`} onClick={polish} disabled={polishing || saving || recording || transcribing}>{polishing ? <span className="competition-import-label"><span className="competition-import-icon" aria-hidden="true">🧠</span>Förbättrar texten…</span> : '✨ Förbättra med språkmodell'}</button> : <small className="settings-note">AI-stöd är avstängt</small>}<button type="button" className="primary-button small" onClick={save} disabled={saving || polishing || recording || transcribing}>{saving ? 'Sparar…' : 'Spara sammanfattning'}</button></div>{message && <small className="coach-note-status">{message}</small>}{aiEnabled && <p className="coach-note-disclaimer">Ljudet används bara för transkribering och sparas inte i Simkoll. Kontrollera alltid texten före sparning.</p>}</section>
}

export function WeeklyMeeting({ code, profiles = [], groupLabel }) {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('this_week')
  const profileIds = profiles.map((profile) => profile.id).join(',')
  const range = useMemo(() => {
    const thisMonday = weekStart(new Date())
    const end = new Date(thisMonday)
    if (period === 'this_week') {
      end.setDate(end.getDate() + 7)
      return { start: thisMonday, end }
    }
    if (period === 'four_weeks') {
      const start = new Date(end); start.setDate(start.getDate() - 28)
      return { start, end }
    }
    if (period === 'term') {
      const now = new Date()
      const seasonStart = now.getMonth() >= 7 ? new Date(now.getFullYear(), 7, 1) : new Date(now.getFullYear(), 0, 1)
      return { start: weekStart(seasonStart), end }
    }
    const start = new Date(end); start.setDate(start.getDate() - 7)
    return { start, end }
  }, [period])
  useEffect(() => {
    setReport(null); setError('')
    const query = new URLSearchParams({ start: range.start.toISOString(), end: range.end.toISOString(), startDay: dateKey(range.start), endDay: dateKey(range.end), profileIds })
    const controller = new AbortController()
    apiRequest(`/api/weekly-report?${query}`, code, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setReport(data) })
      .catch(nextError => { if (!controller.signal.aborted) setError(nextError.message) })
    return () => controller.abort()
  }, [code, range, profileIds])
  const label = `${range.start.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}–${new Date(range.end.getTime() - 1).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}`
  if (error) return <EmptyPeriod title={error} periodLabel="Veckomöte" />
  if (!report) return <section className="empty-period"><span>≈</span><h2>Skapar veckobilden…</h2></section>
  const singleWeek = period === 'this_week' || period === 'previous_week'
  const rating = (value, max) => value == null ? '–' : `${value.toLocaleString('sv-SE')} / ${max}`
  const positives = [
    report.checkins > 0 && `Gruppen gjorde ${report.checkins} ${report.checkins === 1 ? 'incheckning' : 'incheckningar'}.`,
    report.activeProfiles > 0 && `${report.activeProfiles} ${report.activeProfiles === 1 ? 'profil var aktiv' : 'profiler var aktiva'} under ${report.activeDays} ${report.activeDays === 1 ? 'dag' : 'dagar'}.`,
    report.kudos > 0 && `Gruppen skickade ${report.kudos} ${report.kudos === 1 ? 'pepphälsning' : 'pepphälsningar'}.`,
    report.approvedGoals > 0 && `${report.approvedGoals} mål godkändes.`,
    report.passRating >= 4 && `Passen fick i snitt ${report.passRating.toLocaleString('sv-SE')} av 5 i betyg.`,
  ].filter(Boolean)
  const attention = [
    report.signals.lowBody > 0 && `${report.signals.lowBody} svar visade tung eller öm kropp.`,
    report.signals.highRpe > 0 && `${report.signals.highRpe} pass skattades som mycket ansträngande (RPE 9–10).`,
    report.signals.lowPass > 0 && `${report.signals.lowPass} svar gav passet lägsta betyg.`,
  ].filter(Boolean)
  const attendanceRows = [...(report.attendanceProfiles || [])].sort((a, b) => (b.percentage ?? -1) - (a.percentage ?? -1) || a.displayName.localeCompare(b.displayName, 'sv'))
  return <section className="weekly-meeting"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="meeting" as="h2">Veckobilden</CoachTitle><small>{groupLabel} · {attendanceRows.length} simmare</small></div><div className="big-count"><strong>{label}</strong><span>{period === 'this_week' ? 'den här veckan' : period === 'previous_week' ? 'förra veckan' : period === 'term' ? 'avslutade veckor i terminen' : period === 'four_weeks' ? 'senaste fyra avslutade veckorna' : 'senast avslutade vecka'}</span></div></div><div className="meeting-period-switcher" role="group" aria-label="Välj period"><button className={period === 'this_week' ? 'active' : ''} onClick={() => setPeriod('this_week')}>Den här veckan</button><button className={period === 'previous_week' ? 'active' : ''} onClick={() => setPeriod('previous_week')}>Förra veckan</button><button className={period === 'four_weeks' ? 'active' : ''} onClick={() => setPeriod('four_weeks')}>Senaste 4 veckorna</button><button className={period === 'term' ? 'active' : ''} onClick={() => setPeriod('term')}>Terminen</button></div><div className="meeting-stats"><Stat title="Aktiva profiler" value={report.activeProfiles} note={`${report.activeDays} ${report.activeDays === 1 ? 'aktiv dag' : 'aktiva dagar'}`} /><Stat title="Incheckningar" value={report.checkins} note={`${report.afterSessions} efter simpass`} /><Stat title="Registrerad träning" value={report.swims + report.strength + report.dryland} note={`${report.swims} sim · ${report.strength} styrka · ${report.dryland} land`} /><Stat title="Erbjudna simmeter" value={report.offeredMeters ? `${report.offeredMeters.toLocaleString('sv-SE')} m` : '–'} note="Planerade eller publicerade pass" /><Stat title="Uppskattat snitt" value={report.estimatedMeters == null ? '–' : `${report.estimatedMeters.toLocaleString('sv-SE')} m`} note={report.completedPassesPerSwimmer == null ? 'Registrerade pass per simmare' : `${report.completedPassesPerSwimmer.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} simpass per simmare i snitt`} /><Stat title="Närvaro mot mål" value={report.attendancePercentage == null ? '–' : `${report.attendancePercentage}%`} note={report.expectedSwimPasses ? `${report.completedSwimPasses} av ${report.expectedSwimPasses} överenskomna simpass` : 'Inga överenskomna simmål'} /><Stat title="Pepp i gruppen" value={report.kudos} note={`${report.approvedGoals} ${report.approvedGoals === 1 ? 'godkänt mål' : 'godkända mål'}`} /><Stat title="Personbästa" value={report.personalBests || 0} note="Nya Tempus-resultat" /></div><details className="coach-card meeting-attendance"><summary className="meeting-attendance-summary"><div><p className="eyebrow">Individuell uppföljning</p><h2>Närvaro mot eget mål</h2></div><small>{report.expectedSwimPasses ? `${report.completedSwimPasses} av ${report.expectedSwimPasses} överenskomna pass totalt` : 'Visa simmarlistan'}</small></summary><div className="meeting-attendance-body">{attendanceRows.length ? <div className="attendance-goal-list">{attendanceRows.map((item) => <article key={item.profileId}><span>{item.emoji}</span><div><strong>{item.displayName}</strong><small>{item.expected ? `${item.completed} av ${item.expected} pass` : 'Inget simmål registrerat'}</small></div><b className={item.percentage == null ? 'muted' : item.percentage >= 100 ? 'good' : item.percentage >= 75 ? 'ok' : 'low'}>{item.percentage == null ? '–' : `${item.percentage}%`}</b></article>)}</div> : <p className="empty">Inga simmarprofiler hittades i perioden.</p>}<small className="attendance-goal-note">Procenten visar genomförda simpass i förhållande till den överenskomna mängden. Extra pass syns som över 100 %, till exempel 5 av 4 pass = 125 %.</small></div></details>
    <div className="meeting-columns">
      <section className="coach-card meeting-highlights">
        <p className="eyebrow">Det här tar vi med oss</p>
        <h2>{singleWeek ? 'Veckans positiva' : 'Periodens positiva'}</h2>
        {positives.length ? <ul>
          {positives.map(item => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}
        </ul> : <p className="meeting-empty">Det finns ännu inget att sammanfatta.</p>}
      </section>
      <section className="coach-card meeting-attention">
        <p className="eyebrow">Följ upp tillsammans</p>
        <h2>Signaler att vara nyfiken på</h2>
        {attention.length ? <ul>
          {attention.map(item => <li key={item}><span aria-hidden="true">!</span>{item}</li>)}
        </ul> : report.checkins ? <ul>
          <li><span aria-hidden="true" className="meeting-ok">✓</span>Inga tydliga varningssignaler i svaren.</li>
        </ul> : <p className="meeting-empty">Inga incheckningar under perioden.</p>}
        {report.checkins > 0 && <small>Svaren gäller gruppen. Undvik att dra slutsatser om enskilda simmare utifrån en enda skattning.</small>}
      </section>
    </div>
    <section className="coach-card meeting-ratings">
      <h2>Träningsupplevelsen</h2>
      <div>
        <Stat title="Känsla" value={rating(report.feeling, 5)} note="Alla incheckningar" />
        <Stat title="Kroppen" value={rating(report.body, 5)} note="Självskattning" />
        <Stat title="Ansträngning" value={rating(report.rpe, 10)} note="Efter pass" />
        <Stat title="Passet" value={rating(report.passRating, 5)} note="Simmarnas betyg" />
      </div>
    </section>
  </section>
}

export function PeriodOverview({ dayView = false, responses, profiles, title, periodLabel, showDays, weekStart, feelingComparison, checkinComparison, hideComments = false }) {
  const [selectedFeeling, setSelectedFeeling] = useState(null)
  const [selectedMetric, setSelectedMetric] = useState(null)
  useEffect(() => { setSelectedMetric(null); setSelectedFeeling(null) }, [periodLabel])
  const metricSummaries = useMemo(() => Object.fromEntries(['feeling', 'rpe', 'pass', 'setup'].map((key) => [key, coachMetricDetails(key, responses, profiles)])), [responses, profiles])
  function metricCard(key, description, helpTerm) {
    const { metric, entries, average } = metricSummaries[key]
    const empty = !entries.length
    const score = average.replace('.', ',')
    return <Stat categoryId={`checkin-${key}`} title={metric.title} helpTerm={helpTerm}
      value={empty ? '–' : `${score} / ${metric.max}`}
      note={empty ? 'Inga svar ännu' : `${entries.length} svar${description}`}
      trend={<CoachCheckinTrend comparison={checkinComparison} metric={key} />}
      onOpen={empty ? undefined : () => setSelectedMetric(key)} />
  }
  const profileById = useMemo(() => new Map((profiles || []).map((profile) => [profile.id, profile])), [profiles])
  const distribution = useMemo(() => FEELINGS.map((feeling) => ({
    ...feeling,
    count: responses.filter((item) => item.feeling === feeling.value).length,
  })), [responses])
  const selectedItems = selectedFeeling ? responses.filter((item) => item.feeling === selectedFeeling) : []
  const identifiedItems = selectedItems.filter((item) => item.profileId && profileById.has(item.profileId))
  const anonymousCount = responses.filter((item) => !item.profileId || !profileById.has(item.profileId)).length
  const latestByProfile = [...identifiedItems].sort(compareCheckinsNewest).reduce((result, item) => {
    if (!result.some((entry) => entry.profileId === item.profileId)) result.push(item)
    return result
  }, [])
  const signalFor = (item) => item.raceConcern === 'sick_or_pain' ? '⚠️ Sjuk eller ont inför tävling' : item.type === 'sick' ? '🤒 Känner sig sjuk' : item.type === 'rest' ? '⏸️ Tränar inte idag' : item.body <= 2 ? `Kroppen ${item.body}/5` : item.feeling <= 2 ? `Känsla ${item.feeling}/5` : ''

  if (!responses.length && !feelingComparison) {
    return dayView ? <p className="day-no-answers">När simmarna har svarat visas gruppens snitt här.</p> : <EmptyPeriod title={title} periodLabel={periodLabel} />
  }

  return (
    <>
      <div className="day-results-heading">
        <h2>{dayView ? 'Gruppens snitt' : title}</h2>
        {anonymousCount > 0 && <span>{anonymousCount} {anonymousCount === 1 ? 'anonymt svar' : 'anonyma svar'}</span>}
      </div>
      <section className="stats-grid">
        {metricCard('feeling', ' · alla incheckningar', 'Känsla')}
        {metricCard('rpe', ' efter träning', 'RPE')}
        {metricCard('pass', ' · simmarnas betyg')}
        {metricCard('setup', ' · hur det fungerade')}
      </section>
      {selectedMetric && <CoachMetricDetails key={selectedMetric} metricKey={selectedMetric} responses={responses} profiles={profiles} periodLabel={periodLabel} onClose={() => setSelectedMetric(null)} />}

      {showDays && <CoachCategorizedCard id="week-days"><WeekDays responses={responses} weekStart={weekStart} feelingComparison={feelingComparison} /></CoachCategorizedCard>}

      <CoachCategorizedCard id="feeling-distribution"><section className="coach-card">
        <div className="section-heading"><div><p className="eyebrow">Överblick</p><h2>Så känns det i gruppen</h2></div></div>
        <CoachFeelingTrend comparison={feelingComparison} />
        <div className="distribution">
          {distribution.map((item) => (
            <button type="button" className={`distribution-item ${selectedFeeling === item.value ? 'selected' : ''}`} key={item.value} onClick={() => setSelectedFeeling(selectedFeeling === item.value ? null : item.value)}><span className="dist-emoji">{item.emoji}</span><span className="bar-track"><span style={{ height: `${Math.max(8, (item.count / Math.max(1, responses.length)) * 100)}%` }} /></span><strong>{item.count}</strong><small>{item.label}</small></button>
          ))}
        </div>
        {selectedFeeling && <section className="feeling-followup"><div><p className="eyebrow">Profilerade svar · {FEELINGS[selectedFeeling - 1].label}</p><h3>Vilka valde detta?</h3></div><button type="button" onClick={() => setSelectedFeeling(null)}>Stäng</button>{latestByProfile.length ? <div className="feeling-profile-list">{latestByProfile.map((item) => { const owner = profileById.get(item.profileId); return <article key={item.profileId}><span>{owner.emoji}</span><div><strong>{owner.displayName}</strong><small>{signalFor(item) || 'Svarade på känslan'} · {new Date(item.createdAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</small></div></article> })}</div> : <p className="empty">Inga profilerade svar på denna nivå.</p>}<small className="feeling-anonymous">{selectedItems.length - identifiedItems.length} anonyma svar visas inte individuellt.</small></section>}
      </section></CoachCategorizedCard>
      {!hideComments && <CoachCategorizedCard id="anonymous-comments"><section className="coach-card comments-card">
        <p className="eyebrow">Anonymt</p><h2>Kommentarer</h2>
        {(() => { const comments = [...new Map(responses.filter((item) => item.comment?.trim()).map((item) => [item.comment.trim().toLocaleLowerCase('sv-SE'), item.comment.trim()])).values()]; return comments.length ? comments.map((comment) => <blockquote key={comment}>“{comment}”</blockquote>) : <p className="empty">Inga kommentarer under perioden.</p> })()}
      </section></CoachCategorizedCard>}
    </>
  )
}

function WeekDays({ responses, weekStart, feelingComparison }) {
  const start = new Date(`${weekStart}T12:00:00`)
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    const items = responses.filter((response) => dateKey(responseDate(response)) === dateKey(date))
    return { date, items }
  })

  return (
    <section className="coach-card week-card">
      <p className="eyebrow">Dag för dag</p><h2>Veckans utveckling</h2>
      <CoachFeelingTrend comparison={feelingComparison} />
      <div className="week-days">
        {days.map(({ date, items }) => (
          <div key={dateKey(date)} className={items.length ? '' : 'no-data'}>
            <span>{date.toLocaleDateString('sv-SE', { weekday: 'short' }).replace('.', '')}</span>
            <strong>{items.length ? FEELINGS[Math.max(0, Math.round(Number(average('feeling', items))) - 1)]?.emoji : '–'}</strong>
            <small>{items.length} svar</small>
          </div>
        ))}
      </div>
    </section>
  )
}

export function History({ responses }) {
  const groups = useMemo(() => {
    const byDay = responses.reduce((result, response) => {
      const key = dateKey(responseDate(response))
      result[key] = [...(result[key] || []), response]
      return result
    }, {})
    return Object.entries(byDay).sort(([a], [b]) => b.localeCompare(a))
  }, [responses])

  return (
    <section className="history-section">
      <div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="history" as="h2" /></div><div className="big-count"><strong>{groups.length}</strong><span>dagar med svar</span></div></div>
      {!groups.length && <EmptyPeriod title="Ingen historik ännu" periodLabel="Tidigare svar" />}
      <div className="history-list">
        {groups.map(([key, items]) => {
          const after = items.filter((item) => item.type === 'after')
          const temperature = average('temperature', after)
          const temperatureLabel = temperature === '–' ? 'temperatur' : TEMPERATURE_LABELS[Math.max(0, Math.round(Number(temperature)) - 1)] || 'temperatur'
          return (
            <article key={key} className="history-row">
              <div className="history-date"><strong>{new Date(`${key}T12:00:00`).toLocaleDateString('sv-SE', { weekday: 'long' })}</strong><span>{new Date(`${key}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
              <div className="history-mood"><span>{FEELINGS[Math.max(0, Math.round(Number(average('feeling', items))) - 1)]?.emoji}</span><small>Känsla {average('feeling', items)}/5</small></div>
              <div><strong>{items.length}</strong><small>svar</small></div>
              <div><strong>{average('rpe', after)}</strong><small>RPE</small></div>
              <div><strong>{average('pass', after)}</strong><small>passet</small></div>
              <div><strong>{temperature === '–' ? '–' : `${temperature}/5`}</strong><small>🌡️ {temperatureLabel}</small></div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
