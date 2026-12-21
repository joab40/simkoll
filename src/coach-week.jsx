import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { buildCoachWeek, coachWeekAddDays, coachWeekMonday } from '../shared/coach-week.js'
import './coach-week.css'

const dateLabel = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' })
const weekday = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', weekday: 'short' }).replace('.', '')
const FILTERS = [{ key: 'all', label: 'Alla' }, { key: 'planned', label: 'Planerat' }, { key: 'unplanned', label: 'Ej planerat' }, { key: 'completed', label: 'Genomfört' }]

const shortSlot = { morning_swim: 'Morgon', afternoon_swim: 'Em', dryland: 'Land', strength: 'Styrka' }
const smallScreen = '(max-width: 760px)'
function watchScreen(onChange) {
  const media = window.matchMedia(smallScreen)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

// Keep native row and column headers when the days move to rows on small screens.
function WeekMatrix({ week, asOf, selectedKey, choose }) {
  const compact = useSyncExternalStore(watchScreen, () => window.matchMedia(smallScreen).matches, () => false)
  const dayHeading = date => <th scope={compact ? 'row' : 'col'} key={date} className={date === asOf ? 'is-today' : ''}>
    <span>{weekday(date)}</span> {Number(date.slice(-2))}
    {date === asOf && <span className="sr-only"> idag</span>}
  </th>
  const slotHeading = slot => <th key={slot.key} scope={compact ? 'col' : 'row'}
    aria-label={slot.type === 'swim' ? `${slot.label} · simning` : slot.label}>
    {compact ? shortSlot[slot.key] : slot.label}
  </th>
  const cellAt = (dayIndex, slotIndex) => {
    const slot = week.slots[slotIndex]
    const cell = week.cells.find(item => item.date === week.days[dayIndex] && item.slot === slot.key)
    const counts = `${cell.planned} planerat, ${cell.completed} genomfört, ${cell.unplanned} ej planerat`
    return <td key={cell.key}>
      <button type="button" className="coach-week-cell" title={counts} aria-pressed={selectedKey === cell.key}
        aria-label={`${weekday(cell.date)} ${dateLabel(cell.date)}, ${slot.label}: ${counts}. Visa namn.`}
        onClick={() => choose(cell)}>
        {cell.planned || cell.completed ? <>
          <span className={cell.planned ? 'planned' : ''}>{cell.planned}</span>
          <span className={cell.completed ? 'completed' : ''}>{cell.completed}</span>
        </> : '–'}
      </button>
    </td>
  }
  return <div className="coach-week-scroll">
    <table className={`coach-week-grid${compact ? ' compact' : ''}`} aria-label="Planerat och genomfört per dag och pass">
      <thead><tr>
        <th scope="col">{compact ? 'Dag' : 'Pass'}</th>
        {compact ? week.slots.map(slotHeading) : week.days.map(dayHeading)}
      </tr></thead>
      <tbody>{compact
        ? week.days.map((date, d) => <tr key={date}>{dayHeading(date)}{week.slots.map((slot, s) => cellAt(d, s))}</tr>)
        : week.slots.map((slot, s) => <tr key={slot.key}>{slotHeading(slot)}{week.days.map((date, d) => cellAt(d, s))}</tr>)}
      </tbody>
    </table>
  </div>
}

export default function CoachWeek({ profiles, asOf, code, request, onOpenSwimmer, weekStart, onWeekChange, refreshKey = 0 }) {
  const [localStart, setStart] = useState(() => coachWeekMonday(asOf)), [data, setData] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [refresh, setRefresh] = useState(0)
  const start = weekStart || localStart
  const [selectedKey, setSelectedKey] = useState(null), [filter, setFilter] = useState('all'), [search, setSearch] = useState('')
  const detailHeading = useRef(null)
  useEffect(() => {
    let active = true
    setLoading(true); setError(''); setData(null)
    request(`/api/training?coachWeek=${start}`, code).then((result) => { if (active) setData(result) }).catch((failure) => { if (active) setError(failure.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [code, start, refresh, refreshKey, request])
  const week = useMemo(() => buildCoachWeek(profiles, data || {}, start), [profiles, data, start])
  const selected = week.cells.find((cell) => cell.key === selectedKey)
  const selectedSlot = week.slots.find((slot) => slot.key === selected?.slot)
  const entries = (selected?.entries || []).filter((entry) => (filter === 'all' || (filter === 'unplanned' ? !entry.planned : entry[filter])) && entry.displayName.toLocaleLowerCase('sv-SE').includes(search.trim().toLocaleLowerCase('sv-SE')))
  const choose = (cell) => { setSelectedKey(selectedKey === cell.key ? null : cell.key); setFilter('all'); setSearch('') }
  useEffect(() => { if (selectedKey && !loading && !error) detailHeading.current?.focus({ preventScroll: false }) }, [selectedKey, loading, error])
  const changeWeek = (next) => { if (onWeekChange) onWeekChange(next); else setStart(next) }
  useEffect(() => { setSelectedKey(null); setSearch(''); setFilter('all') }, [start])

  return <section className="coach-week" aria-labelledby="coach-week-heading">
    <header className="coach-week-header">
      <h2 id="coach-week-heading">Planerat och genomfört</h2>
      <div className="coach-week-key">
        <span className="planned">Planerat</span>
        <span className="completed">Genomfört</span>
      </div>
      {!weekStart && <div className="coach-week-navigation"><button type="button" className="secondary-button" aria-label="Föregående vecka" onClick={() => changeWeek(coachWeekAddDays(start, -7))}>←</button><button type="button" className="secondary-button" onClick={() => changeWeek(coachWeekMonday(asOf))}>Denna vecka</button><button type="button" className="secondary-button" aria-label="Nästa vecka" onClick={() => changeWeek(coachWeekAddDays(start, 7))}>→</button><button type="button" className="text-button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Uppdatera</button></div>}
    </header>
    {loading ? <p role="status">Hämtar veckans planering och närvaro…</p>
      : error ? <p className="form-error" role="alert">Veckoplaneringen kunde inte hämtas. {error} <button type="button" className="text-button" onClick={() => setRefresh(n => n + 1)}>Försök igen</button></p>
      : !week.profileCount ? <p className="empty">Inga simmare i valda grupper.</p> : <>
      <WeekMatrix week={week} asOf={asOf} selectedKey={selectedKey} choose={choose} />
      <div className="coach-week-caption">
        <span>Välj en ruta för att se namn och status.</span>
        <details><summary>Så läser du tabellen</summary>
          <p>Första talet visar hur många som planerat passet. Det andra visar hur många som registrerat passet eller fått närvaro markerad. En simmare kan ingå i båda talen.</p>
          <p>Ett streck betyder att båda talen är noll. Välj rutan och sedan ”Ej planerat” för att se vilka som saknar en markering i veckoplanen.</p>
        </details>
      </div>
      {selected && <section className="coach-week-detail" aria-labelledby="coach-week-detail-heading"><header><div><p className="eyebrow">{weekday(selected.date)} {dateLabel(selected.date)}</p><h3 id="coach-week-detail-heading" ref={detailHeading} tabIndex={-1}>{selectedSlot.icon} {selectedSlot.label}{selectedSlot.type === 'swim' ? ' · simning' : ''}</h3></div><button type="button" className="text-button" onClick={() => { setSelectedKey(null); document.querySelector('.coach-week-cell[aria-pressed="true"]')?.focus() }}>Stäng ×</button></header>
        <div className="coach-week-filters" aria-label="Filtrera simmare">{FILTERS.map(({ key, label }) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <b>{key === 'all' ? selected.entries.length : selected[key]}</b></button>)}<label>Sök simmare<input type="search" value={search} placeholder="Namn…" onChange={(event) => setSearch(event.target.value)} /></label></div>
        <div className="coach-week-people"><div className="coach-week-list-heading" aria-hidden="true"><span>Simmare</span><span>Veckoplan</span><span>Status för passet</span></div>{entries.map((entry) => <article key={entry.profileId}><button type="button" className="coach-week-person" disabled={!onOpenSwimmer} onClick={() => onOpenSwimmer(entry.profileId)}><span aria-hidden="true">{entry.emoji}</span><strong>{entry.displayName}</strong>{onOpenSwimmer && <span aria-hidden="true">→</span>}</button><span className={`coach-week-plan-label${entry.planned ? ' planned' : ''}`}>{entry.planned ? 'Planerat' : 'Ej planerat'}</span><div className="coach-week-person-status"><strong className={entry.completed ? 'is-completed' : ''}>{entry.completed ? '✓ ' : ''}{entry.status}</strong>{entry.source && <small>{entry.source}</small>}</div></article>)}{!entries.length && <p className="empty">Inga simmare matchar filtret.</p>}</div>
      </section>}
    </>}
  </section>
}
