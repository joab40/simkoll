import React, { useMemo, useState, useSyncExternalStore } from 'react'
import { planningDates } from '../shared/weekly-planning.js'
import { personalTrainingWeekSlots } from '../shared/personal-training.js'
import './swimmer-week-planner.css'

const slots = [
  { key: 'morning_swim', short: 'Simning fm', compact: 'Sim fm' },
  { key: 'strength', short: 'Styrka', compact: 'Styrka' },
  { key: 'dryland', short: 'Landträning', compact: 'Land' },
  { key: 'afternoon_swim', short: 'Simning em', compact: 'Sim em' },
]
const dayLabel = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', weekday: 'short' }).replace('.', '')

function PersonalWeekMarker({ entries, date }) {
  if (!entries?.length) return null
  const description = entries.map(item => `${item.title} · ${item.done ? 'genomfört' : 'planerat'}`).join(', ')
  const icons = [...new Set(entries.map(item => item.icon))]
  const done = entries.every(item => item.done)
  const label = entries.every(item => item.origin === 'niu') ? 'NIU'
    : entries.some(item => item.origin === 'niu') ? 'NIU + eget' : 'Eget'
  return <span className={`week-personal-marker${done ? ' done' : ''}`} role="img" aria-label={`${date}: ${description}`} title={`${date}: ${description}`}>
    <span aria-hidden="true">{icons.slice(0, 2).join('')}</span>
    <span className="week-personal-label" aria-hidden="true">{label}</span>
    {entries.length > 1 ? <b aria-hidden="true">{entries.length}</b> : done ? <b aria-hidden="true">✓</b> : null}
  </span>
}

const dateRange = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' })
const smallScreen = '(max-width: 760px)'
function watchScreen(onChange) {
  const media = window.matchMedia(smallScreen)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function WeekCell({ slot, date, today, marked, planned, saving, entries, onPlan, onToggle, energyNotice }) {
  const key = `${date}-${slot.key}`
  const savingPlan = saving.has(`plan-${key}`), savingSession = saving.has(key)
  const planLabel = `${savingPlan ? 'Sparar planering för' : planned ? 'Ta bort planering för' : 'Planera'} ${slot.short} ${date}`
  const doneLabel = `Genomfört ${slot.short} ${date}`
  return <td>
    <div className={`week-cell${date === today ? ' is-today' : ''}`}>
      {date >= today ? <button type="button" className="plan-toggle" onClick={() => onPlan(date, slot.key)}
        aria-pressed={planned} aria-busy={savingPlan} aria-label={planLabel} title={planLabel}>
        {savingPlan ? '…' : planned ? '◆' : '◇'}
      </button> : planned && <span className="week-was-planned" role="img" aria-label="Planerat" title="Planerat">◆</span>}
      {date <= today && <label className={marked ? 'marked' : ''} title={doneLabel}>
        <input type="checkbox" disabled={savingSession} checked={marked} aria-label={doneLabel} aria-busy={savingSession}
          onChange={event => onToggle(date, slot.key, event.target.checked)} />
        <i aria-hidden="true">{savingSession ? '…' : marked ? '✓' : ''}</i>
        {marked && energyNotice?.key === key && energyNotice.receipt?.energy > 0 &&
          <span className="week-energy-pop" aria-hidden="true">⚡ +{energyNotice.receipt.energy}</span>}
      </label>}
    </div>
    <PersonalWeekMarker entries={entries} date={date} />
  </td>
}

export default function SwimmerWeekPlanner({ today, sessions, plans, saving, onToggle, onPlan, onWeekChange, onPlanning, energyNotice }) {
  const [offset, setOffset] = useState(0)
  const compact = useSyncExternalStore(watchScreen, () => window.matchMedia(smallScreen).matches, () => false)
  const days = planningDates(today, offset)
  const start = days[0], end = days[6]
  const range = dateRange.formatRange(new Date(start), new Date(end))
  const personal = useMemo(() => personalTrainingWeekSlots(plans, sessions, start, end), [plans, sessions, start, end])
  const personalRow = days.some(date => personal.has(`${date}|personal`))
  const visibleSlots = personalRow ? [...slots, { key: 'personal', short: 'Egna pass', compact: 'Egna' }] : slots
  const shownPlans = plans.filter(item => item.date >= start && item.date <= end)
  const plannedDays = new Set(shownPlans.map(item => item.date)).size
  const select = next => { setOffset(next); onWeekChange?.(next) }
  const dayHeading = date => <th scope={compact ? 'row' : 'col'} key={date} className={date === today ? 'is-today' : ''}>
    <span>{date === today ? 'Idag' : dayLabel(date)}</span> {Number(date.slice(-2))}
  </th>
  const slotHeading = slot => <th scope={compact ? 'col' : 'row'} key={slot.key} title={slot.short}>
    {compact ? slot.compact : slot.short}
  </th>
  const cell = (date, slot) => {
    const entries = personal.get(`${date}|${slot.key}`)
    if (slot.key === 'personal') return <td key={date}><PersonalWeekMarker entries={entries} date={date} /></td>
    const matches = item => item.date === date && item.slot === slot.key
    return <WeekCell key={`${date}-${slot.key}`} date={date} slot={slot} today={today} entries={entries}
      planned={shownPlans.some(matches)} marked={sessions.some(matches)} saving={saving} onPlan={onPlan} onToggle={onToggle} energyNotice={energyNotice} />
  }
  return <div className="swimmer-week-planner">
    <div className="swimmer-week-picker">
      <div className="swimmer-week-options" role="group" aria-label="Välj vecka att planera">
        {['Denna vecka', 'Nästa vecka'].map((name, index) => <button key={name} type="button" aria-pressed={offset === index}
          disabled={saving.size > 0} onClick={() => select(index)}>{name}</button>)}
      </div>
      <p aria-live="polite">
        <strong>{range}</strong>
        <span className={plannedDays >= 3 ? 'planned-goal-met' : ''}>
          {plannedDays >= 3 && '✓ '}{plannedDays} {plannedDays === 1 ? 'planerad dag' : 'planerade dagar'}
        </span>
      </p>
      {onPlanning && <button className="training-link" type="button" onClick={onPlanning}>Veckoplanering →</button>}
    </div>
    <div className="plan-hint">
      <span><b aria-hidden="true">◆</b> Planerat</span>
      {!offset && <span><b aria-hidden="true">✓</b> Genomfört</span>}
      {personal.size > 0 && <span>💧 Eget simpass · 🎓 NIU</span>}
      <small>+2 poäng för minst 3 planerade dagar</small>
    </div>
    <table className={`week-log${compact ? ' compact' : ''}`} aria-label={`Träningsplanering ${range}`}>
      <thead><tr><th scope="col">{compact ? 'Dag' : 'Pass'}</th>
        {compact ? visibleSlots.map(slotHeading) : days.map(dayHeading)}
      </tr></thead>
      <tbody>{compact ? days.map(date => <tr key={date}>{dayHeading(date)}{visibleSlots.map(slot => cell(date, slot))}</tr>)
        : visibleSlots.map(slot => <tr key={slot.key}>{slotHeading(slot)}{days.map(date => cell(date, slot))}</tr>)}</tbody>
    </table>
    <p className="week-guidance">Tryck på ◇ för att planera.{offset === 0 && ' Kryssa i rutan när du är klar.'}</p>
  </div>
}
