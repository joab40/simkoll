import { useEffect, useMemo, useState } from 'react'
import { CoachTitle } from './module-help.jsx'
import { apiRequest } from './api-request.js'
import { competitionCourses, recentCompetitionResults } from './competition-results.js'
import { formatTrainingTime as time, isTimeDate } from '../shared/swim-times.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { todayKey } from './local-dates.js'
import './tempus-results.css'

const date = day => new Date(day + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })
const seconds = value => (Math.abs(value) / 100).toFixed(2).replace('.', ',') + ' s'

function SyncInfo({ sync, busy, profiles }) {
  if (busy) return <p className="tr-sync is-loading" role="status">Hämtar tävlingshistorik från Tempus…</p>
  if (sync === undefined) return null
  if (!sync?.history) return <p className="tr-sync is-warning">Hämta alla lopp från Tempus för att få med tider efter tidigare PB i Kvalkollen.</p>
  const who = sync.profileId || sync.single ? profiles.find(p => p.id === sync.profileId)?.displayName || 'En simmare'
    : sync.profileCount + ' simmare'
  const stamp = new Date(sync.syncedAt).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' })
  return <p className={'tr-sync' + (sync.complete ? '' : ' is-warning')} role="status">
    {sync.complete ? 'Senaste hämtning' : 'Ofullständig hämtning'} · {who} · {sync.synced} lopp · {stamp}
  </p>
}

function Mark({ race, label }) {
  return <span className="tr-mark">
    <small className="tr-mobile">{label}</small>
    <b>{race ? time(race.time) : '–'}</b>
    <small>{race ? date(race.result_date) : 'Inget lopp'}</small>
  </span>
}

function Course({ course, meet, allTime }) {
  const { event, pool, pb, best, races, standard } = course
  const [expanded, setExpanded] = useState(false)
  const [all, setAll] = useState(false)
  const visible = expanded ? (all ? races : recentCompetitionResults(races)) : []
  const diff = standard?.diff
  const poolName = typeof pool === 'number' ? pool + ' m' : pool || 'Okänd bana'
  return <details className="tr-course" onToggle={e => setExpanded(e.currentTarget.open)}>
    <summary>
      <span className="tr-event"><b>{event}</b><span>{poolName}</span></span>
      <Mark race={pb} label="Personbästa" />
      {allTime ? <Mark race={races[0]} label="Senaste lopp"/> : <Mark race={best} label="Periodbästa"/>}
      {meet ? <span className="tr-limit" data-state={diff == null ? '' : diff <= 0 ? 'qualified' : 'short'}>
        <small className="tr-mobile">Kvaltid</small>
        {standard ? <><b>{time(standard.limit)}</b>
          {diff != null && <small>{diff < 0 ? <><span className="tr-clear">Klarad · </span>{seconds(diff)} till godo</> : diff === 0 ? 'Klarad' : seconds(diff) + ' kvar'}</small>}</>
          : <small>Ingen kvaltid</small>}
      </span> : <span className="tr-aqua"><small className="tr-mobile">AQUA</small>{(allTime ? pb : best)?.aqua_points ?? '–'}</span>}
      <span className="tr-count">{races.length}<span className="tr-mobile"> lopp</span></span>
      <i aria-hidden="true"/>
    </summary>
    {expanded && <div className="tr-history">
      {!races.length && <p>Inga sparade lopp under perioden. Välj hela historiken för att se äldre tider.</p>}
      {visible.map(race => <div key={race.id} className="tr-race">
        <time dateTime={race.result_date}>{date(race.result_date)}</time>
        <span>{race.competition_name || 'Tävling saknas'}
          {race.time === pb.time ? <em>PB</em> : !allTime && race.time === best.time && <em>Periodbästa</em>}
        </span>
        <b>{time(race.time)}</b>
        <small>{race.aqua_points != null ? race.aqua_points + ' AQUA' : '–'}</small>
      </div>)}
      {visible.length < races.length && <button className="text-button" type="button" onClick={() => setAll(true)}>Visa {races.length - visible.length} äldre lopp</button>}
    </div>}
  </details>
}

function ResultsTable({ rows, meets, settings, setSettings }) {
  const { pool, start, end } = settings
  const update = changes => setSettings(previous => ({ ...previous, ...changes }))
  const year = todayKey().slice(0, 4)
  const years = [...new Set([year, settings.period, ...rows.map(row => row.result_date?.slice(0,4))]
    .filter(value => /^\d{4}$/.test(value)))].sort().reverse()
  const meet = meets.find(item => item.id === settings.period)
  const period = (meet || ['all', 'custom', ...years].includes(settings.period)) ? settings.period : year
  const allTime = period === 'all'
  const custom = period === 'custom'
  const range = meet || (allTime ? { starts: '2000-01-01', ends: '9999-12-31' }
    : custom ? { starts: start, ends: end } : { starts: period + '-01-01', ends: period + '-12-31' })
  const valid = isTimeDate(range.starts) && isTimeDate(range.ends) && range.starts <= range.ends
  const courses = useMemo(() => competitionCourses(rows, range), [rows, range.starts, range.ends, meet])
  const shown = courses.filter(c => !pool || c.pool === pool)
  const count = shown.reduce((n, c) => n + c.races.length, 0)
  return <>
    <div className="tr-controls">
      <div className="tr-tabs" role="group" aria-label="Bassänglängd">
        {[0, 25, 50].map(m => <button key={m} type="button" aria-pressed={pool === m} onClick={() => update({ pool: m })}>{m ? m + ' m' : 'Alla'}</button>)}
      </div>
      <label>Period<select value={period} onChange={e => update({ period: e.target.value })}>
        {meets.length > 0 && <optgroup label="Kvalkollen">
          {meets.map(m => <option value={m.id} key={m.id}>{m.title} · {m.season}</option>)}
        </optgroup>}
        <option value="all">Hela historiken</option>
        {years.map(y => <option value={y} key={y}>{y === year ? 'I år · ' + y : y}</option>)}
        <option value="custom">Egna datum</option>
      </select></label>
    </div>
    {custom && <div className="tr-dates">
      <label>Från<input type="date" value={start} onChange={e => update({ start: e.target.value })}/></label>
      <label>Till<input type="date" value={end} onChange={e => update({ end: e.target.value })}/></label>
    </div>}
    {!valid ? <p className="tr-message" role="alert">Välj ett startdatum och ett slutdatum i rätt ordning.</p> : <>
      <div className="tr-caption">
        <b>{count} lopp {allTime ? 'totalt' : 'i perioden'}</b>
        {meet ? <span>{meet.category || 'Välj klass i Kvalkollen'} · {date(meet.starts)} – {date(meet.ends)}</span>
          : <span>{allTime ? 'AQUA gäller personbästat.' : 'PB gäller alla år. AQUA gäller periodens bästa tid.'}</span>}
      </div>
      {!shown.length ? <p className="tr-message">Inga sparade tider för den här bassänglängden.</p> : <>
        <div className="tr-columns" aria-hidden="true">
          <span>Gren · bana</span><span>Personbästa</span><span>{allTime ? 'Senaste lopp' : 'Periodbästa'}</span>
          <span>{meet ? 'Kvaltid' : 'AQUA'}</span><span>Lopp</span>
        </div>
        {shown.map(course => <Course key={[course.key, period, range.starts, range.ends].join('/')} course={course} meet={meet} allTime={allTime}/>)}
      </>}
    </>}
  </>
}

function SwimmerHistory({ profile, code, qualificationModule, settings, setSettings }) {
  const [rows, setRows] = useState(null)
  const [meets, setMeets] = useState([])
  const [error, setError] = useState('')
  const [periodError, setPeriodError] = useState(false)
  const [retry, setRetry] = useState(0)
  const withPeriods = !profile.isTestProfile && moduleAllowsGroup(qualificationModule, profile.trainingGroup)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setError('')
    setPeriodError(false)
    const id = encodeURIComponent(profile.id)
    const periods = withPeriods ? apiRequest('/api/profiles?qualifications=true&periods=true&profileId=' + id, code, { signal })
      .catch(() => { if (!signal.aborted) setPeriodError(true) }) : null
    Promise.all([apiRequest('/api/profiles?tempusResults=true&profileId=' + id, code, { signal }), periods])
      .then(([data, options]) => {
        if (signal.aborted) return
        setRows((data.results || []).filter(r => r.profile_id === profile.id && r.source === 'tempus'))
        setMeets(options?.meets || [])
      }).catch(e => { if (!signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [code, profile.id, withPeriods, retry])
  if (error) return <p className="tr-message" role="alert">{error} <button type="button" className="text-button" onClick={() => setRetry(n => n + 1)}>Försök igen</button></p>
  if (!rows) return <p className="tr-sync is-loading" role="status">Läser sparade lopp…</p>
  if (!rows.length) return <p className="tr-message">Inga sparade Tempus-lopp för {profile.displayName}. Välj Hämta för att läsa in tiderna.</p>
  return <>
    {periodError && <p className="tr-message" role="status">Kvalperioderna kunde inte hämtas. Du kan fortfarande välja år eller egna datum.</p>}
    <ResultsTable rows={rows} meets={meets} settings={settings} setSettings={setSettings}/>
  </>
}

export default function TempusResults({ code, profiles, restricted, qualificationModule, lastSync, onSynced }) {
  const linked = profiles.filter(p => p.tempusId)
  const [selection, select] = useState('')
  const profile = selection === 'all' ? null : linked.find(p => p.id === selection) || linked[0]
  const [target, setTarget] = useState(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [settings, setSettings] = useState(() => {
    const today = todayKey()
    return { pool: 0, period: today.slice(0, 4), start: today.slice(0, 4) + '-01-01', end: today }
  })
  async function sync(id) {
    if (target) return
    if (!id && !window.confirm('Hämta alla lopp från Tempus för ' + (restricted ? 'modulens träningsgrupper' : 'alla simmare') + '? Det kan ta några minuter.')) return
    setTarget(id || 'all')
    setError('')
    try {
      const result = await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync-tempus-results', profileId: id }) })
      onSynced(result)
      if (result.failures?.length) {
        setError(result.failures.map(text => {
          const swimmer = linked.find(p => text.startsWith(p.id + ': '))
          return swimmer ? swimmer.displayName + ' · ' + text.slice(swimmer.id.length + 2) : text.replace(/^[\da-f-]{36}: /i, '')
        }).join(' '))
      }
      setRevision(n => n + 1)
    } catch (e) { setError(e.message) }
    finally { setTarget(null) }
  }
  return <section className="tr-results">
    <div className="coach-module-heading period-heading">
      <div><CoachTitle moduleKey="competition"/></div>
      <button className="primary-button" type="button" disabled={!!target} aria-busy={target === 'all'} onClick={() => sync()}>
        {target === 'all' ? 'Hämtar alla lopp…' : restricted ? 'Hämta för modulens grupper' : 'Hämta från Tempus för alla'}
      </button>
    </div>
    <SyncInfo sync={lastSync} busy={target} profiles={linked}/>
    {error && <p className="tr-message" role="alert">{error}</p>}
    {!linked.length ? <p className="tr-message">Ingen simmare i urvalet har Tempus-ID. Lägg till ID på simmarkortet.</p> :
      <div className="tr-panel">
        <div className="tr-person">
          <label><span>Simmare</span>
            <select value={profile?.id || 'all'} onChange={e => select(e.target.value)}>
              <option value="all">Alla simmare ({linked.length})</option>
              {linked.map(p => <option key={p.id} value={p.id}>{p.emoji || '🏊'} {p.displayName}</option>)}
            </select>
          </label>
          {profile && <>
            <span className="tr-id">Tempus-ID <b>{profile.tempusId}</b></span>
            <button type="button" className="secondary-button" disabled={!!target} aria-busy={target === profile.id} onClick={() => sync(profile.id)}>
              {target === profile.id ? 'Hämtar…' : 'Hämta för ' + profile.displayName}
            </button>
          </>}
        </div>
        {profile ? <SwimmerHistory key={profile.id + '-' + revision} profile={profile} code={code}
          qualificationModule={qualificationModule} settings={settings} setSettings={setSettings}/> :
          <div className="tr-roster">{linked.map(p => <button type="button" key={p.id} onClick={() => select(p.id)}>
            <b>{p.emoji || '🏊'} {p.displayName}</b><small>Tempus-ID {p.tempusId}</small><span aria-hidden="true">→</span>
          </button>)}</div>}
      </div>}
  </section>
}
