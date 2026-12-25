import { useState, useRef, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import CompetitionEntryChoices from './competition-entry-choices.jsx'
import CompetitionPm from './competition-pm.jsx'
import { todayKey } from './local-dates.js'

export default function SwimmerCompetitionEntries({ code, onBack }) {
  const [competitions, setCompetitions] = useState([])
  const [selectedCompetition, setSelectedCompetition] = useState(null)
  const [events, setEvents] = useState([])
  const [selected, setSelected] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { apiRequest('/api/workouts?calendar=true', code).then((data) => { const current = (data.competitions || []).filter((item) => (item.endDate || item.startDate) >= todayKey()); setCompetitions(current); if (current[0]) setSelectedCompetition(current[0].id) }).catch((error) => setError(error.message)).finally(() => setLoading(false)) }, [code])
  useEffect(() => {
    if (!selectedCompetition) return
    let active = true
    setLoading(true); setEvents([]); setSelected([]); setStatus(''); setError('')
    apiRequest(`/api/workouts?program=true&id=${selectedCompetition}`, code)
      .then((data) => { if (active) { setEvents(data.events || []); setSelected((data.entries || []).map((entry) => entry.eventId || entry.event_id)) } })
      .catch((error) => { if (active) setError(error.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [code, selectedCompetition])
  const save = async (submit) => { if (savingRef.current || !selectedCompetition || loading || !competitions.find((item) => item.id === selectedCompetition)?.entriesOpen) return; savingRef.current = true; setSaving(true); setStatus(''); setError(''); try { await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: submit ? 'submit-competition-entries' : 'save-competition-entry', competitionId: selectedCompetition, eventIds: selected }) }); setStatus(submit ? '✓ Dina grenar är skickade till tränarna.' : '✓ Utkastet är sparat.') } catch (error) { setError(error.message) } finally { savingRef.current = false; setSaving(false) } }
  const competition = competitions.find((item) => item.id === selectedCompetition)
  return <section className="competition-entries">
    <button className="back-button inline" disabled={saving} onClick={onBack}>← Tillbaka</button>
    <div className="period-heading"><div><p className="eyebrow">Tävlingskalender</p><h1>Mina grenar</h1><small>Välj vilka grenar du vill simma. Tränarna ser när du skickar in.</small></div></div>
    {loading && <p className="empty">Hämtar tävlingsprogram…</p>}
    {!loading && !error && !competitions.length && <p className="empty">Ingen kommande tävling är publicerad ännu.</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    {status && <p role="status" className="competition-feedback">{status}</p>}
    {competition && <>
      <label className="settings-field"><strong>Tävling</strong><select disabled={saving} value={selectedCompetition} onChange={(event) => setSelectedCompetition(event.target.value)}>{competitions.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.startDate}</option>)}</select></label>
      <CompetitionPm key={competition.id} competition={competition} code={code} request={apiRequest} />
      {!competition.entriesOpen && <p className="competition-feedback">Grenanmälan är inte öppen. Du kan läsa tävlings-PM under tiden.</p>}
      <fieldset className="competition-entry-fields" disabled={loading || saving || !competition.entriesOpen}>
        {events.length ? <CompetitionEntryChoices key={competition.id} events={events} selected={selected} onChange={setSelected} /> : !loading && !error ? <p className="empty">Tränaren har inte läst in något grenprogram ännu.</p> : null}
        <div className="settings-actions"><button className="secondary-button" disabled={saving} onClick={() => save(false)}>{saving ? 'Sparar…' : 'Spara utkast'}</button><button className="primary-button" disabled={saving || !selected.length} onClick={() => save(true)}>{saving ? 'Sparar…' : 'Skicka till tränarna'}</button></div>
      </fieldset>
    </>}
  </section>
}
