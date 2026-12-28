import { CoachTitle } from './module-help.jsx'
import { useState, useRef, useEffect } from 'react'
import TempusResults from './tempus-results.jsx'
import { apiRequest } from './api-request.js'
import { deferredPanel } from './deferred-panel.jsx'
import CompetitionEntryChoices from './competition-entry-choices.jsx'
import { PROGRAM_ROUNDS } from './competition-program.js'
import { isSubmittedCompetitionEntry } from '../shared/competition-entry-status.js'
import { todayKey } from './local-dates.js'

const CompetitionEntryProgress = deferredPanel(() => import('./competition-entry-progress.jsx'), 'Öppnar överblicken…')
const CompetitionProgramReview = deferredPanel(() => import('./competition-program-review.jsx'))
const CompetitionCalendarView = deferredPanel(() => import('./competition-calendar.jsx'))

export function CompetitionSubmissionManager({ code, initialCompetitionId = '' }) {
  const [competitions, setCompetitions] = useState([]), [selectedId, setSelectedId] = useState(initialCompetitionId), [data, setData] = useState({ events: [], entries: [] }), [selectedProfile, setSelectedProfile] = useState(''), [chosen, setChosen] = useState([]), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false)
  const [calendarLoading, setCalendarLoading] = useState(true), [error, setError] = useState(''), [calendarError, setCalendarError] = useState(''), [loadedId, setLoadedId] = useState(''), [refresh, setRefresh] = useState(0)
  const savingRef = useRef(false)
  useEffect(() => {
    let current = true
    setCalendarLoading(true); setCalendarError('')
    apiRequest('/api/workouts?calendar=true', code).then(result => { if (!current) return; const list = result.competitions || []; setCompetitions(list); setSelectedId(id => list.some(item => item.id === id) ? id : list[0]?.id || '') }).catch(error => { if (current) setCalendarError(error.message || 'Tävlingskalendern kunde inte hämtas.') }).finally(() => { if (current) setCalendarLoading(false) })
    return () => { current = false }
  }, [code, refresh])
  useEffect(() => {
    let current = true
    setSelectedProfile(''); setChosen([]); setError('')
    if (!selectedId) { setLoading(false); return }
    setLoading(true)
    apiRequest(`/api/workouts?program=true&submissionRoster=true&id=${selectedId}`, code).then(result => { if (current) { setData(result); setLoadedId(selectedId) } }).catch(error => { if (current) setError(error.message || 'Anmälningarna kunde inte hämtas. Försök igen.') }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [code, selectedId, refresh])
  const waiting = calendarLoading || loading || (selectedId && loadedId !== selectedId && !error)
  const competition = competitions.find(item => item.id === selectedId)
  const safeEvents = Array.isArray(data.events) ? data.events : []
  const safeEntries = Array.isArray(data.entries) ? data.entries : []
  const submitted = safeEntries.filter(isSubmittedCompetitionEntry)
  const exportableEntries = submitted.filter(entry => competition?.participantOverrides?.[entry.profile_id] !== false)
  const profiles = [...new Map(submitted.map((entry) => [entry.profile_id, entry])).values()]
  const selectProfile = (profileId) => { setSelectedProfile(profileId); setChosen(submitted.filter((entry) => entry.profile_id === profileId).map((entry) => entry.event_id)) }
  const save = async () => { if (savingRef.current || waiting || error || !selectedId || !selectedProfile) return; savingRef.current = true; setSaving(true); try { await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-update-competition-entry', competitionId: selectedId, profileId: selectedProfile, eventIds: chosen }) }); const result = await apiRequest(`/api/workouts?program=true&submissionRoster=true&id=${selectedId}`, code); setData(result); window.alert('Grenval sparat.') } catch (error) { window.alert(error.message); setRefresh(value => value + 1) } finally { savingRef.current = false; setSaving(false) } }
  const exportCsv = () => {
    const eventById = new Map(safeEvents.map((event, index) => [event.id, { ...event, order: Number.isFinite(Number(event.eventOrder)) ? Number(event.eventOrder) : index }]))
    const orderedEntries = [...exportableEntries].sort((a, b) => {
      const nameOrder = String(a.profileName || 'Simmare').localeCompare(String(b.profileName || 'Simmare'), 'sv', { sensitivity: 'base' })
      if (nameOrder) return nameOrder
      return (eventById.get(a.event_id)?.order ?? Number.MAX_SAFE_INTEGER) - (eventById.get(b.event_id)?.order ?? Number.MAX_SAFE_INTEGER)
    })
    const lines = [['Simmare', 'Grennummer', 'Gren', 'Kön', 'Klass'], ...orderedEntries.map((entry) => {
      const event = eventById.get(entry.event_id)
      return [entry.profileName || 'Simmare', event?.eventNumber || '', event?.label || '', event?.gender || '', event?.ageClass || '']
    })]
    const csv = lines.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(';')).join('\n')
    const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `simkoll-tavlingsanmalningar-${todayKey()}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }
  return <section className="competition-submissions">
    <div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="competition-entries" /></div><div className="settings-actions"><button type="button" className="secondary-button competition-refresh" onClick={() => setRefresh(value => value + 1)} disabled={waiting || saving}>Uppdatera</button><button className="secondary-button" onClick={exportCsv} disabled={waiting || !!error || !!calendarError || !exportableEntries.length}>Exportera CSV</button></div></div>
    {competitions.length > 0 && <label className="settings-field"><strong>Välj tävling</strong><select disabled={saving} value={selectedId} onChange={event => setSelectedId(event.target.value)}>{competitions.map(item => <option key={item.id} value={item.id}>{item.title} · {item.startDate}</option>)}</select></label>}
    {(error || calendarError) ? <p className="form-error" role="alert">{calendarError || error}</p> : waiting ? <p className="empty" role="status">Hämtar anmälningar…</p> : !competition ? <p className="empty">Inga tävlingar är skapade ännu.</p> : <>
      <CompetitionEntryProgress key={selectedId} roster={data.roster} entries={safeEntries} available={data.rosterAvailable} entriesOpen={competition.entriesOpen}
        onRemind={(profileId, requestId) => apiRequest('/api/workouts', code, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'competition-entry-reminder', competitionId: selectedId, profileId, requestId }),
        })} />
      <h2 className="competition-submitted-heading">Inskickade grenval</h2>
      {profiles.length ? <div className="competition-swimmer-picker">{profiles.map(profile => <button type="button" disabled={saving} className={selectedProfile === profile.profile_id ? 'active' : ''} key={profile.profile_id} onClick={() => selectProfile(profile.profile_id)}><span className="competition-picker-name">{profile.profileEmoji || '🏊'} {profile.profileName || 'Simmare'}</span><small>{submitted.filter(entry => entry.profile_id === profile.profile_id).length} grenar{competition.participantOverrides?.[profile.profile_id] === false ? ' · Avbockad' : ''}</small></button>)}</div> : <p className="empty">Ingen simmare har skickat in sitt grenval ännu.</p>}
      {selectedProfile && <section className="competition-edit-selection">
        <h2>Justera grenval</h2>
        <fieldset className="competition-entry-fields" disabled={saving}>
          <CompetitionEntryChoices events={safeEvents} selected={chosen} onChange={setChosen} showFilter={false} />
          <button aria-busy={saving} type="button" className="primary-button" onClick={save} disabled={saving}>{saving ? 'Sparar…' : 'Spara ändrat grenval'}</button>
        </fieldset>
      </section>}
    </>}
  </section>
}

function CompetitionProgramPanel({ code, competition, canManage = false }) {
  const [events, setEvents] = useState(null)
  const [entries, setEntries] = useState([])
  const [snapshot, setSnapshot] = useState(null)
  const [sessions, setSessions] = useState([])
  const [draft, setDraft] = useState(null)
  const [source, setSource] = useState(null)
  const [programSourcePage, setProgramSourcePage] = useState('')
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const publishBusy = useRef(false)
  const sourceRef = useRef(null)
  useEffect(() => () => { if (sourceRef.current) URL.revokeObjectURL(sourceRef.current) }, [])
  const load = async () => {
    setLoading(true); setError('')
    try {
      const data = await apiRequest(`/api/workouts?program=true&id=${competition.id}`, code)
      setEvents(data.events || []); setEntries(data.entries || []); setSnapshot(data.programSnapshot || []); setSessions(data.sessions || [])
      return true
    } catch (e) { setError(e.message); return false } finally { setLoading(false) }
  }
  const importFile = async (event) => {
    const file = event.target.files?.[0]; event.target.value = ''
    if (!file) return
    const type = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : /\.png$/i.test(file.name) ? 'image/png' : /\.webp$/i.test(file.name) ? 'image/webp' : /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : '')
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(type)) return setError('Välj en bild eller PDF. Exportera Word till PDF för att bevara tabellernas layout.')
    if (programSourcePage && (type !== 'application/pdf' || !Number.isInteger(Number(programSourcePage)) || Number(programSourcePage) < 1 || Number(programSourcePage) > 999)) return setError('Sidval gäller PDF: välj ett helt sidnummer 1–999, eller lämna fältet tomt för hela dokumentet.')
    if (file.size > 3 * 1024 * 1024) return setError('Välj en fil under 3 MB så att den ryms i uppladdningen. Exportera eller komprimera dokumentet och försök igen.')
    setImporting(true); setError(''); setSuccess('')
    if (!await load()) { setImporting(false); return }
    const reader = new FileReader()
    reader.onerror = () => { setError('Filen kunde inte läsas.'); setImporting(false) }
    reader.onload = async () => {
      try {
        const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'import-competition-program', competitionId: competition.id, fileData: reader.result, mimeType: type, fileName: file.name, sourcePage: programSourcePage ? Number(programSourcePage) : null }) })
        if (!data.draft) throw new Error('Inget granskningsutkast kom tillbaka.')
        if (sourceRef.current) URL.revokeObjectURL(sourceRef.current)
        sourceRef.current = URL.createObjectURL(file)
        setSource({ url: sourceRef.current, type }); setDraft(data.draft)
      } catch (e) { setError(e.message) } finally { setImporting(false) }
    }
    reader.readAsDataURL(file)
  }
  const publish = async (reviewedDraft) => {
    if (publishBusy.current) return
    publishBusy.current = true
    setSaving(true); setError(''); setSuccess('')
    try {
      const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'publish-competition-program', competitionId: competition.id, draft: reviewedDraft, programSnapshot: snapshot, reviewed: true }) })
      setEvents(data.events); setSnapshot(data.programSnapshot); setSessions(data.sessions || []); setDraft(null)
      setSuccess('✓ Grenprogrammet har sparats. Det sparade programmet är uppdaterat och befintliga anmälningar för oförändrade grenar är kvar.')
    } catch (e) { setError(e.message) } finally { publishBusy.current = false; setSaving(false) }
  }
  return <details className="competition-program" onToggle={(event) => event.target === event.currentTarget && event.currentTarget.open && events === null && !loading && load()}>
    <summary>{events?.length ? `Grenprogram · ${events.filter((e) => e.itemType === 'race').length} grenar` : 'Grenprogram · lägg till'}</summary>
    <div className="competition-program-actions">
      <button aria-busy={loading} type="button" className="secondary-button" onClick={() => { if (draft && !window.confirm('Lämna det osparade utkastet och visa det sparade grenprogrammet?')) return; setDraft(null); load() }} disabled={loading || importing || saving}>{loading ? 'Laddar…' : 'Visa sparat program'}</button>
      {canManage ? <><label className={`secondary-button competition-import-button${importing ? ' is-importing' : ''}`}><span className="competition-import-label"><span className="competition-import-icon" aria-hidden="true">{importing ? '🧠' : '📎'}</span>{importing ? 'Analyserar pass och grenar…' : 'Läs in bild / PDF'}</span><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={importFile} disabled={importing || saving || !!draft} /></label><small>AI läser pass och grenrader separat. Du granskar och godkänner innan något sparas. Word? Exportera först till PDF.</small></> : <small>Inläsning och AI-analys av tävlings-PM hanteras av huvudtränare eller superadmin.</small>}
    </div>
    {canManage && <label className="program-source-page">PDF-sida att läsa (valfritt)<input type="number" min="1" max="999" step="1" inputMode="numeric" placeholder="Alla sidor / automatiskt bilageval" value={programSourcePage} disabled={importing || saving || !!draft} onChange={event => setProgramSourcePage(event.target.value)} /><small>Flera bilagor i samma PDF? Ange sidan med rätt grenordning, till exempel 5. Tävlingens namn och datum används för att skilja programmen åt.</small></label>}
    {importing && <p role="status" className="program-analysis-status">Väljer rätt grenordning, läser varje dag/tid-kolumn och kontrollerar grenarnas passkoppling. Större dokument kan ta ett par minuter.</p>}
    {error && !draft && <p role="alert" className="program-warning">{error}</p>}
    {success && <p role="status" className="program-save-success">{success}</p>}
    {draft && <CompetitionProgramReview draft={draft} setDraft={setDraft} saving={saving} publishError={error} onPublish={publish} onCancel={() => { setDraft(null); setError('') }} sourceUrl={source.url} sourceType={source.type} />}
    {!draft && sessions.length > 0 && <div className="program-saved-sessions">{sessions.map((s) => <p key={s.label}><strong>{s.label}</strong> · {[s.date, s.warmup && `Insim ${s.warmup}`, s.start && `Start ${s.start}`, s.finalsOnly && 'Endast program'].filter(Boolean).join(' · ')}</p>)}</div>}
    {!draft && events?.length ? <div className="competition-event-list">{events.map((item) => {
      const names = entries.filter((entry) => (entry.event_id === item.id || entry.eventId === item.id) && entry.status === 'submitted')
      return <span key={item.id}>{[item.eventNumber, item.label, PROGRAM_ROUNDS[item.raceRound], item.gender, item.ageClass,
        item.itemType === 'race' && !item.selectable && 'Endast program',
        ...names.map(entry => `${entry.profileEmoji || '🏊'} ${entry.profileName || 'Simmare'}`)].filter(Boolean).join(' · ')}</span>
    })}</div> : !draft && events && !importing ? <p className="empty">Inga grenar sparade ännu.</p> : null}
  </details>
}

export function CompetitionCalendar({ filter, code, profiles, availableGroups, onOpenSubmissions, canManageCompetitionPrograms = false }) {
  return <CompetitionCalendarView filter={filter} code={code} profiles={profiles} availableGroups={availableGroups} request={apiRequest} today={todayKey()} onOpenSubmissions={onOpenSubmissions} renderProgram={(competition) => <CompetitionProgramPanel code={code} competition={competition} canManage={canManageCompetitionPrograms} />} />
}

export function CompetitionResults({ profiles, code, accountRole, restricted, qualificationModule }) {
  const [manualResults, setManualResults] = useState([])
  const [lastSync, setLastSync] = useState()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision(value => value + 1)
  useEffect(() => {
    const request = new AbortController()
    setError('')
    // Manual records also exist for swimmers without a Tempus ID.
    apiRequest('/api/profiles?tempusResults=true&manualOnly=true', code, { signal: request.signal }).then(data => {
      if (request.signal.aborted) return
      setManualResults(data.results || [])
      setLastSync(previous => previous?.syncedAt > data.tempusSync?.syncedAt ? previous : data.tempusSync || null)
    }).catch(cause => {
      if (!request.signal.aborted) setError(cause.message)
    })
    return () => request.abort()
  }, [code, revision])

  return <>
    <TempusResults profiles={profiles} code={code} restricted={restricted} qualificationModule={qualificationModule}
      lastSync={lastSync} onSynced={setLastSync} />
    {error && <p role="alert">{error} <button type="button" className="text-button" onClick={refresh}>Hämta igen</button></p>}
    <ManualHistoricalResults profiles={profiles} results={manualResults} code={code} accountRole={accountRole} onResultsChanged={refresh} />
  </>
}

function ManualHistoricalResults({ profiles = [], results = [], code, accountRole, onResultsChanged }) {
  const [profileId, setProfileId] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [datePrecision, setDatePrecision] = useState('unknown')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const profile = profiles.find((item) => item.id === profileId) || null
  const manualResults = results.filter((item) => item.profile_id === profileId && item.source === 'manual')
  const elevated = ['head_coach', 'superadmin'].includes(accountRole)
  const resultDateLabel = (item) => item.result_date ? new Date(`${item.result_date}T12:00:00`).toLocaleDateString('sv-SE') : item.result_year ? `Cirka ${item.result_year}` : 'Datum okänt'
  const startEdit = (item) => { setEditing(item); setDatePrecision(item.date_precision || (item.result_date ? 'exact' : item.result_year ? 'year' : 'unknown')); setOpen(true); setError('') }
  const save = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try {
      await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: editing ? 'update-manual-result' : 'add-manual-result', resultId: editing?.id, profileId, event: form.get('event'), pool: form.get('pool'), swimTime: form.get('swimTime'), competitionName: form.get('competitionName'), datePrecision, resultDate: form.get('resultDate'), resultYear: form.get('resultYear') }) })
      setOpen(false); setEditing(null); await onResultsChanged()
    } catch (cause) { setError(cause.message || 'Resultatet kunde inte sparas.') } finally { setBusy(false) }
  }
  const remove = async (item) => {
    if (!window.confirm(`Ta bort ${item.event} · ${item.swim_time} för ${profile?.displayName}?`)) return
    try {
      await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-manual-result', profileId, resultId: item.id }) })
      await onResultsChanged()
    } catch (cause) { window.alert(cause.message) }
  }
  return <section className="manual-historical-results"><div><p className="eyebrow">Äldre rekord</p><h2>Lägg till historiskt personbästa</h2><p className="settings-help">Registrera tider som inte längre finns i Tempus Open. De märks som manuella och påverkar inte Tempus-notiser eller poäng.</p></div><label>Simmare<select value={profileId} onChange={(event) => { setProfileId(event.target.value); setOpen(false); setEditing(null) }}><option value="">Välj simmare</option>{profiles.map((item) => <option key={item.id} value={item.id}>{item.emoji || '🏊'} {item.displayName}</option>)}</select></label>{profile && <><button type="button" className="secondary-button" onClick={() => { setEditing(null); setDatePrecision('unknown'); setOpen((value) => !value); setError('') }}>＋ Lägg till äldre personbästa för {profile.displayName}</button>{manualResults.length > 0 && <div className="manual-historical-list">{manualResults.map((item) => <article key={item.id}><div><strong>{item.event} · {item.swim_time}</strong><small>{item.pool || 'Bassäng okänd'} · {resultDateLabel(item)}{item.competition_name ? ` · ${item.competition_name}` : ''} · Manuellt tillagt</small></div>{elevated && <div><button type="button" className="text-button" onClick={() => startEdit(item)}>Rätta</button><button type="button" className="text-button danger-text" onClick={() => remove(item)}>Ta bort</button></div>}</article>)}</div>}{open && <form className="manual-result-editor" onSubmit={save}><div className="manual-result-editor-title"><strong>{editing ? 'Rätta manuellt resultat' : 'Nytt äldre resultat'}</strong><button type="button" className="text-button" onClick={() => { setOpen(false); setEditing(null) }}>Stäng</button></div><div className="manual-result-editor-grid"><label>Gren<input name="event" required maxLength="100" placeholder="100 m frisim" defaultValue={editing?.event || ''} /></label><label>Bassäng<select name="pool" defaultValue={editing?.pool || '25m'}><option value="25m">25 meter</option><option value="50m">50 meter</option></select></label><label>Tid<input name="swimTime" required inputMode="decimal" placeholder="1:08.42" defaultValue={editing?.swim_time || ''} /></label><label>Tävling (valfritt)<input name="competitionName" maxLength="120" defaultValue={editing?.competition_name || ''} /></label><label>Datum<select value={datePrecision} onChange={(event) => setDatePrecision(event.target.value)}><option value="exact">Exakt datum</option><option value="year">Ungefärligt år</option><option value="unknown">Okänt</option></select></label>{datePrecision === 'exact' && <label>Tävlingsdatum<input name="resultDate" type="date" required defaultValue={editing?.result_date || ''} /></label>}{datePrecision === 'year' && <label>År<input name="resultYear" type="number" min="1900" max={new Date().getFullYear()} required defaultValue={editing?.result_year || ''} placeholder="t.ex. 2018" /></label>}</div>{error && <p className="form-error" role="alert">{error}</p>}<div className="manual-result-editor-actions"><button aria-busy={busy} className="primary-button" disabled={busy}>{busy ? 'Sparar…' : editing ? 'Spara rättning' : 'Spara resultat'}</button><button type="button" className="secondary-button" onClick={() => { setOpen(false); setEditing(null) }}>Avbryt</button></div></form>}</>}</section>
}
