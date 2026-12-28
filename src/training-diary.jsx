import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { diaryAddDays, diaryMonday, summarizeDiaryConnections } from '../shared/training-diary.js'
import { hasTrendValue, smoothTrendPath, trendSegments, trendGapSegments } from './trend-curve.js'
import { diaryPlotMeters, SWIM_METER_COLOR } from './trend-swim-meters.js'
import './training-diary.css'
import SwimTimes from './swim-times.jsx'
import SwimmerDevelopment from './swimmer-development.jsx'
import SleepHistory from './daily-sleep.jsx'
import IllnessHistory from './daily-illness.jsx'
import FeatureFaq from './feature-faq.jsx'
import { diaryEntryLoad } from '../shared/training-load.js'
import { personalEmoji } from '../shared/personal-training.js'
import DiaryWorkoutChoice from './diary-workout-choice.jsx'
import { diaryMoveMonth, missingSwimDetails } from '../shared/diary-calendar.js'

const TYPES = { swim: ['🏊', 'Simning'], strength: ['🏋️', 'Styrka'], dryland: ['🤸', 'Landträning'], cycling: ['🚴', 'Cykling'], competition: ['🏁', 'Tävling'], other: ['👟', 'Annan träning'], unknown: ['👟', 'Träning · typ saknas'], reflection: ['📝', 'Sparad reflektion'], rest: ['🌿', 'Vila'], sick: ['🤒', 'Sjuk'] }
const FOCUS = { kondition_frisim: 'Kondition frisim', kondition_special: 'Kondition special', fart: 'Fart', sprint: 'Sprint', troskel: 'Tröskel', syra: 'Syra', f2_frisim: 'F2 Frisim', f2_spec: 'F2 Spec', distans: 'Distans', teknik: 'Teknik', aterhamtning: 'Återhämtning', tavlingsinsim: 'Tävlingsinsim', tavling: 'Tävling' }
const fmt = (value, unit = '') => value == null ? 'Uppgift saknas' : `${Number(value).toLocaleString('sv-SE')}${unit ? ` ${unit}` : ''}`
const dateLabel = (day, options = { day: 'numeric', month: 'short' }) => new Date(`${day}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', ...options })
const todayKey = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date())
const slotLabel = (slot) => ({ morning_swim: 'Morgon', afternoon_swim: 'Eftermiddag / kväll' })[slot] || ''
function presetRange(preset, today) {
  const start = preset === 'week' ? diaryMonday(today) : preset === 'term' ? `${today.slice(0, 4)}-${Number(today.slice(5, 7)) >= 8 ? '08' : '01'}-01` : `${today.slice(0, 7)}-01`
  return { start, end: today }
}

export function DiaryPeriod({ draft, onPreset, onDraft, onSubmit }) {
  return <section className="diary-period"><div className="diary-presets">{[['week', 'Vecka'], ['month', 'Månad'], ['term', 'Termin']].map(([value, label]) => <button type="button" key={value} onClick={() => onPreset(value)}>{label}</button>)}</div><form onSubmit={(event) => { event.preventDefault(); onSubmit() }}><label>Från<input type="date" required value={draft.start} max={draft.end} onChange={(event) => onDraft({ ...draft, start: event.target.value })} /></label><label>Till<input type="date" required value={draft.end} min={draft.start} max={todayKey()} onChange={(event) => onDraft({ ...draft, end: event.target.value })} /></label><button className="secondary-button">Visa period</button></form></section>
}

export function DiaryChart({ days, metric, onDay, scrollRef, onScroll }) {
  days = days.map(day => ({ ...day, meterPlot: diaryPlotMeters(day) }))
  const volume = metric === 'volume', key = volume ? 'meterPlot' : metric, color = volume ? SWIM_METER_COLOR : '#147b7b', maximum = volume ? Math.max(10000, ...days.map(day => day.meterPlot || 0)) : metric === 'rpe' ? 10 : 5
  const width = Math.max(700, days.length * 16), height = 188, left = 56, right = width - 20, bottom = 152, top = 16
  const x = (index) => left + (index + .5) / Math.max(1, days.length) * (right - left)
  const y = (value) => bottom - value / maximum * (bottom - top)
  const step = Math.max(1, Math.ceil(days.length / 7))
  return <div className="diary-chart-scroll" ref={scrollRef} onScroll={onScroll}><svg width={width} height={height} role="img" aria-label={volume ? 'Rapporterade och uppskattade simmeter per dag' : `${{ rpe: 'RPE 1–10', feeling: 'Känsla 1–5', body: 'Kroppskänsla 1–5', speedFeeling: 'Fartkänsla 1–5' }[metric]} per dag`}>
    {[0, 1, 2, 3, 4].map((index) => { const value = maximum * index / 4; return <g key={index}><line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#deebe7" /><text x={left - 7} y={y(value) + 4} textAnchor="end">{volume ? `${Math.round(value / 1000)}k m` : value.toLocaleString('sv-SE')}</text></g> })}
    {days.map((day, index) => <g key={day.date}>{day.competition && <rect x={left + index / days.length * (right - left)} y={top} width={(right - left) / days.length} height={bottom - top} fill="#f0c55c" opacity=".16" />}{index % step === 0 && <text x={x(index)} y={bottom + 22} textAnchor="middle">{dateLabel(day.date)}</text>}</g>)}
    {trendSegments(days, key).map((segment, index) => <path key={index} d={smoothTrendPath(segment.map((point) => ({ x: x(point.index), y: y(point.value) })))} fill="none" stroke={color} strokeWidth="3" />)}
    {!volume && trendGapSegments(days, key).map(([a,b], index) => <path key={`gap-${index}`} d={`M ${x(a.index)},${y(a.value)} L ${x(b.index)},${y(b.value)}`} fill="none" stroke={color} strokeDasharray="6 5" strokeWidth="2" opacity=".75"><title>Visuell förbindelse över saknade svar – inga registrerade mellanvärden</title></path>)}
    {days.map((day, index) => hasTrendValue(day[key]) && <circle key={day.date} cx={x(index)} cy={y(day[key])} r="4" fill={color}><title>{dateLabel(day.date)}: {volume ? `${fmt(day.meterPlot, 'm')} · ${day.swimMeterPlotSource || 'Rapporterad och uppskattad mängd'}` : day[key]}</title></circle>)}
    {days.map((day, index) => <rect key={`pick-${day.date}`} x={left + index / days.length * (right - left)} y={top} width={(right - left) / days.length} height={bottom - top} fill="transparent" onClick={() => onDay(day.date)}><title>{dateLabel(day.date)} · {volume ? `${fmt(day.meterPlot, 'm')} · ${day.swimMeterPlotSource || 'Mängdunderlag saknas'}; rapporterat ${fmt(day.swimMeters, 'm')}; uppskattat ${fmt(day.estimatedSwimMeters, 'm')}` : fmt(day[metric])} · {day.sessions} träningspass · klicka för dagens historik</title></rect>)}
  </svg></div>
}

function DiaryConnections({ days, byType, raceResults, goals, onDay }) {
  const weeks = useMemo(() => summarizeDiaryConnections(days, raceResults), [days, raceResults])
  const [selectedStart, setSelectedStart] = useState(null)
  const selectedIndex = Math.max(0, weeks.findIndex((week) => week.start === selectedStart))
  const selected = selectedStart && weeks[selectedIndex]?.start === selectedStart ? weeks[selectedIndex] : weeks.at(-1)
  const previous = weeks[weeks.indexOf(selected) - 1]
  const maxSessions = Math.max(1, ...weeks.map((week) => week.sessions))
  const activeGoals = (goals || []).filter((goal) => !['complete', 'completed'].includes(goal.status))
  const compared = previous && previous.calendarDays === 7 && selected?.calendarDays === 7
  const comparison = compared ? [
    `Pass ${previous.sessions} → ${selected.sessions} och aktiva dagar ${previous.activeDays} → ${selected.activeDays}`,
    previous.rpeDays >= 2 && selected.rpeDays >= 2 ? `RPE ${previous.rpe} → ${selected.rpe}` : null,
    previous.speedDays >= 2 && selected.speedDays >= 2 ? `fartkänsla ${previous.speedFeeling} → ${selected.speedFeeling}` : null,
  ].filter(Boolean).join(' · ') : null
  if (!selected) return null
  return <section className="diary-connections" aria-label="Träningens samband"><div className="diary-section-heading"><div><p className="eyebrow">Samma vecka · fyra perspektiv</p><h2>Så hänger min träning ihop</h2></div></div>
    <p className="diary-connections-intro">Välj en vecka för att se hur många pass du genomförde och hur de kändes.</p>
    <div className="diary-connection-key" aria-hidden="true"><span><i className="sessions" /> Pass</span><span><i className="effort" /> RPE</span><span><i className="continuity" /> Aktiva dagar</span><span><i className="development" /> Fartkänsla</span></div>
    <div className="diary-week-selector" role="group" aria-label="Välj träningsvecka">{weeks.slice().reverse().map((week) => <button type="button" key={week.start} aria-pressed={week === selected} onClick={() => setSelectedStart(week.start)}><strong>{dateLabel(week.days[0].date)}–{dateLabel(week.end)}</strong><span className="diary-connection-bars" aria-hidden="true"><i className="sessions" style={{ height: `${week.sessions / maxSessions * 100}%` }} /><i className="effort" style={{ height: week.rpe == null ? 0 : `${week.rpe * 10}%` }} /><i className="continuity" style={{ height: `${week.activeDays / week.calendarDays * 100}%` }} /><i className="development" style={{ height: week.speedFeeling == null ? 0 : `${week.speedFeeling * 20}%` }} /></span><small>{week.sessions} pass · {week.activeDays}/{week.calendarDays} dagar</small></button>)}</div>
    <h3 className="diary-connection-week-title">{dateLabel(selected.days[0].date)}–{dateLabel(selected.end)}</h3>
    <div className="diary-connection-metrics"><article><small>🏊 Träning</small><strong>{selected.sessions} pass</strong><span>Rapporterade simmeter: {fmt(selected.swimMeters, 'm')}</span>{selected.estimatedSwimMeters != null && <span>Uppskattat ≈ {fmt(selected.estimatedSwimMeters, 'm')} från kopplade pass</span>}</article><article><small>💗 Upplevd ansträngning</small><strong>{selected.rpe == null ? 'Uppgift saknas' : `${fmt(selected.rpe)}/10`}</strong><span>RPE från {selected.rpeDays} {selected.rpeDays === 1 ? 'dag' : 'dagar'} med svar</span></article><article><small>🔁 Träningskontinuitet</small><strong>{selected.activeDays} av {selected.calendarDays} dagar</strong><span>{selected.competitionDays ? `${selected.competitionDays} genomförda tävlingsdagar separat` : 'Inga registrerade tävlingsdagar'}{selected.plannedCompetitionDays ? ` · ${selected.plannedCompetitionDays} planerade` : ''}</span></article><article><small>✨ Personlig utveckling</small><strong>{selected.speedFeeling == null ? 'Uppgift saknas' : `Fartkänsla ${fmt(selected.speedFeeling)}/5`}</strong><span>{selected.speedDays} {selected.speedDays === 1 ? 'dag' : 'dagar'} med fartkänsla · {selected.results.length} tävlingsresultat</span></article></div>
    <p className="diary-connection-observation">{comparison ? `Jämfört med veckan före: ${comparison}.` : 'Veckojämförelse visas när två hela veckor finns i den valda perioden.'} Det är samtidiga observationer, inte bevis för att träningen orsakat en viss känsla eller prestation.</p>
    {selected.results.length > 0 && <details className="diary-connection-results"><summary>{selected.results.length} tävlingsresultat den här veckan</summary><ul>{selected.results.map((result, index) => <li key={`${result.date}-${result.event}-${index}`}><strong>{result.event}</strong> · {result.pool || 'bassäng saknas'} · {result.time}{result.fasterBy != null && <em> {Number(result.fasterBy / 100).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s snabbare än tidigare jämförbart resultat</em>}</li>)}</ul><small>Tider jämförs bara med tidigare datum i samma gren och bassäng under den hämtade perioden. En snabbare tid här är inte automatiskt ett personligt rekord.</small></details>}
    {activeGoals.length > 0 && <p className="diary-connection-goals"><strong>Mål att följa:</strong> {activeGoals.slice(0, 3).map((goal) => goal.title).join(' · ')}{activeGoals.length > 3 ? ` · +${activeGoals.length - 3} till` : ''}. Målstatusen är aktuell idag, inte ett historiskt veckovärde.</p>}
    <p className="diary-type-summary"><strong>Hela perioden:</strong> {Object.entries(byType).map(([type, count]) => <span key={type}>{TYPES[type]?.[0]} {count} {TYPES[type]?.[1] || type}</span>)}</p>
    <div className="diary-week-dots" aria-label="Visa en dag i historiken">{selected.days.map((item) => <button type="button" key={item.date} className={item.competition ? 'race' : item.sessions ? 'active' : ''} onClick={() => onDay(item.date)} title={`${dateLabel(item.date)}: ${item.sessions} pass${item.competition ? ', tävling' : ''}`} aria-label={`${dateLabel(item.date)}: ${item.sessions} pass`}>{dateLabel(item.date, { weekday: 'short' }).slice(0, 1)}</button>)}</div>
    <p className="diary-connection-method">En dag utan registrerat pass betyder inte säkert vila. Saknade RPE- och fartkänslesvar räknas inte som noll. Simmeter omfattar bara rapporterad simning; uppskattningar visas separat.</p>
  </section>
}

export function DiaryCalendar({ range, entries, selectedDay, onDay, onMonthChange, today = todayKey(), checkinHistory = false }) {
  const month = range.end.slice(0, 7)
  const hasMissing = entries.some(entry => entry.date.startsWith(month) && missingSwimDetails(entry).length)
  const first = `${month}-01`, offset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7
  const nextMonth = new Date(`${first}T12:00:00Z`); nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)
  const last = diaryAddDays(nextMonth.toISOString().slice(0, 10), -1)
  const cells = Math.ceil((Number(last.slice(-2)) + offset) / 7) * 7
  const previous = diaryMoveMonth(month, -1, today), next = diaryMoveMonth(month, 1, today)
  return <section className="diary-calendar"><div className="diary-section-heading"><h2>Min kalender</h2><div><button type="button" aria-label="Föregående månad" disabled={!previous} onClick={() => onMonthChange(previous)}>←</button><strong aria-live="polite">{dateLabel(first, { month: 'long', year: 'numeric' })}</strong><button type="button" aria-label="Nästa månad" title={next ? 'Visa nästa månad' : 'Du är i aktuell månad'} disabled={!next} onClick={() => onMonthChange(next)}>→</button></div></div><div className="diary-calendar-grid">{['Mån', 'Tis', 'Ons', 'Tors', 'Fre', 'Lör', 'Sön'].map((day) => <small key={day}>{day}</small>)}{Array.from({ length: cells }, (_, index) => {
    const date = diaryAddDays(first, index - offset), outside = date < range.start || date > range.end || date.slice(0, 7) !== month
    const dayEntries = entries.filter(entry => entry.date === date), types = [...new Set(dayEntries.map(entry => entry.type))]
    const incomplete = dayEntries.filter(entry => missingSwimDetails(entry).length), missing = [...new Set(incomplete.flatMap(missingSwimDetails))]
    const issue = incomplete.length ? `${incomplete.length} simpass saknar uppgifter: ${missing.join(', ')}` : ''
    return <button type="button" key={date} disabled={outside} className={`${dayEntries.length ? 'has-entries' : ''} ${incomplete.length ? 'missing-details' : ''} ${selectedDay === date ? 'selected' : ''}`} aria-pressed={selectedDay === date} title={issue || undefined} aria-label={`${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${dayEntries.length} registreringar${issue ? `. ${issue}` : ''}`} onClick={() => onDay(selectedDay === date ? null : date)}><strong>{Number(date.slice(-2))}</strong>{incomplete.length > 0 && <span className="diary-calendar-missing" aria-hidden="true">?</span>}<span>{types.slice(0, 3).map(type => <i key={type} title={TYPES[type]?.[1]}>{TYPES[type]?.[0] || '•'}</i>)}</span>{dayEntries.some(entry => entry.state === 'planned') && <small>Planerat</small>}</button>
  })}</div>{!checkinHistory && <><small>Välj en dag för att se passen. Pilarna byter månad.</small>{hasMissing && <p className="diary-calendar-key"><span aria-hidden="true">?</span> Meter, tid eller inriktning saknas för ett simpass.</p>}</>}</section>
}

function ReflectionEditor({ entry, code, request, available, onSaved, onDirty }) {
  const [worked, setWorked] = useState(entry.reflection?.whatWorked || ''), [next, setNext] = useState(entry.reflection?.nextTime || ''), [saving, setSaving] = useState(false), [status, setStatus] = useState('')
  const dirty = worked !== (entry.reflection?.whatWorked || '') || next !== (entry.reflection?.nextTime || '')
  useEffect(() => { onDirty(entry.key, dirty); return () => onDirty(entry.key, false) }, [entry.key, dirty])
  const save = async (event) => { event.preventDefault(); if (saving) return; setSaving(true); setStatus(''); try { const result = await request('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'diary-reflection', entryKey: entry.key, date: entry.date, whatWorked: worked, nextTime: next }) }); setWorked(result.reflection.whatWorked); setNext(result.reflection.nextTime); onSaved(entry.key, result.reflection); setStatus('Sparat ✓') } catch (error) { setStatus(error.message) } finally { setSaving(false) } }
  return <form className="diary-reflection" onSubmit={save}><h3>Mina reflektioner</h3><p>Anteckningar för din egen dagbok. Att spara dem ändrar inte passet eller träningsloggen.</p><label>Vad fungerade?<textarea value={worked} onChange={(event) => { setWorked(event.target.value); setStatus('') }} maxLength={2000} rows={3} disabled={!available} placeholder="Något jag vill ta med mig…" /></label><label>Vad vill jag ta med till nästa pass?<textarea value={next} onChange={(event) => { setNext(event.target.value); setStatus('') }} maxLength={2000} rows={3} disabled={!available} placeholder="Det här vill jag prova eller prata med tränaren om…" /></label><div><button className="primary-button" disabled={!available || saving || !dirty}>{saving ? 'Sparar…' : 'Spara reflektion'}</button>{dirty && <small>Osparad text</small>}{status && <span role="status">{status}</span>}</div>{!available && <p>Reflektioner kan sparas efter att administratören uppdaterat databasen.</p>}</form>
}

export function DiaryEntry({ entry, code, request, reflectionsAvailable, onSaved, onDirty, onChoiceSaved, loadDetails }) {
  const [opened, setOpened] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [detailAttempt, setDetailAttempt] = useState(0)
  const { key, date } = entry
  useEffect(() => {
    if (!opened || !loadDetails) return
    const controller = new AbortController()
    setDetailError('')
    loadDetails(date, key, controller.signal).then(result => {
      if (!controller.signal.aborted) setDetail(result)
    }).catch(error => {
      if (!controller.signal.aborted) setDetailError(error.message)
    })
    return () => controller.abort()
  }, [opened, loadDetails, date, key, detailAttempt])
  const refreshAfterChoice = async () => {
    await Promise.all([
      onChoiceSaved?.(),
      loadDetails ? loadDetails(date, key).then(setDetail) : null,
    ])
  }
  const type = entry.origin ? [personalEmoji({ activityType: entry.type, origin: entry.origin, sport: entry.sport }), entry.title] : TYPES[entry.type] || TYPES.unknown
  const state = { completed: 'Genomfört', planned: 'Planerat · ej bekräftat', status: 'Dagsstatus', feedback: 'Upplevelse · pass ej entydigt kopplat' }[entry.state]
  const missing = missingSwimDetails(entry)
  const reflection = (entry.reflection?.updatedAt || '') >= (detail?.entry.reflection?.updatedAt || '') ? entry.reflection : detail.entry.reflection
  const amount = entry.reportedMeters != null ? fmt(entry.reportedMeters, 'm')
    : entry.estimatedMeters != null ? `≈ ${fmt(entry.estimatedMeters, 'm')}`
    : entry.reportedMinutes != null ? fmt(entry.reportedMinutes, 'min')
    : entry.estimatedMinutes != null ? `≈ ${fmt(entry.estimatedMinutes, 'min')}`
    : entry.rpe != null ? `RPE ${entry.rpe}/10` : ''
  return <details className={`diary-entry ${entry.type}${missing.length ? ' diary-entry-missing' : ''}`}
    onToggle={event => { if (event.currentTarget.open) setOpened(true) }}>
    <summary>
      <span className="diary-entry-emoji" aria-hidden="true">{type[0]}</span>
      <span>
        <strong>{entry.title || type[1]}</strong>
        <small>{[dateLabel(entry.date, { weekday: 'short', day: 'numeric', month: 'short' }), entry.time || slotLabel(entry.slot)].filter(Boolean).join(' · ')}
          {state && <span className={entry.state === 'completed' ? 'sr-only' : undefined}> · {state}</span>}
        </small>
        {missing.length > 0 && <small className="diary-missing-label">Saknas · {missing.join(', ')}</small>}
      </span>
      <span className="diary-entry-value">{amount}
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m4 7 5 5 5-5"/></svg>
      </span>
    </summary>
    {opened && (detail || !loadDetails
      ? <DiaryEntryBody entry={detail ? { ...detail.entry, reflection } : entry}
          code={code} request={request} reflectionsAvailable={detail?.reflectionsAvailable ?? reflectionsAvailable}
          onSaved={onSaved} onDirty={onDirty} onChoiceSaved={refreshAfterChoice} warnings={detail?.warnings} />
      : <div className="diary-entry-content">{detailError
        ? <div role="alert"><p className="form-error">{detailError}</p><button type="button" className="secondary-button" onClick={() => setDetailAttempt(value => value + 1)}>Försök igen</button></div>
        : <p role="status">Hämtar passdetaljer…</p>}</div>)}
  </details>
}

function DiaryEntryBody({ entry, code, request, reflectionsAvailable, onSaved, onDirty, onChoiceSaved, warnings }) {
  const strokes = [...new Set((entry.content || '').match(/frisim|ryggsim|bröstsim|fjäril(?:sim)?|medley/gi) || [])]
  const load = diaryEntryLoad(entry)
  const missing = missingSwimDetails(entry)
  return <div className="diary-entry-content">
    {warnings?.length > 0 && <p className="diary-source-note" role="status">Vissa uppgifter kunde inte hämtas. {warnings.join(' · ')}</p>}
    {missing.length > 0 && <p className="diary-missing-note">Uppgifter saknas: <strong>{missing.join(', ')}</strong>. Saknad uppgift betyder inte noll eller att träningen inte genomfördes.</p>}
    <div className="diary-entry-metrics"><p><strong>Distans</strong>{entry.reportedMeters != null ? fmt(entry.reportedMeters, 'm') : entry.estimatedMeters != null ? `≈ ${fmt(entry.estimatedMeters, 'm')}` : 'Uppgift saknas'}<small>{entry.reportedMeters != null ? 'Rapporterad distans' : entry.estimatedMeters != null ? 'Uppskattad från kopplat pass' : 'Ingen rapporterad eller säkert kopplad mängd'}</small></p><p><strong>Träningstid</strong>{entry.reportedMinutes != null ? fmt(entry.reportedMinutes, 'min') : entry.estimatedMinutes != null ? `≈ ${fmt(entry.estimatedMinutes, 'min')}` : 'Uppgift saknas'}<small>{entry.reportedMinutes != null ? 'Rapporterad tid' : entry.estimatedMinutes != null ? entry.timeLinked ? 'Gemensam planerad passtid' : 'Uppskattad från kopplat pass' : 'Ingen rapporterad eller säkert kopplad tid'}</small></p><p><strong>RPE</strong>{fmt(entry.rpe, '/ 10')}</p><p><strong>Känsla</strong>{fmt(entry.feeling, '/ 5')}</p></div>
    {load.value != null && <p className="diary-entry-load"><strong>{load.source === 'estimated' ? 'Uppskattad belastning' : 'Belastning från rapporterad tid'}: {load.source === 'estimated' ? '≈ ' : ''}{fmt(load.value)}</strong><span>RPE {fmt(entry.rpe)} × {fmt(load.minutes, 'min')}{load.source === 'estimated' ? ' från tränarens planerade passtid. Du behöver inte bekräfta tiden separat.' : ' rapporterad träningstid.'}</span></p>}
    {entry.workoutChoiceMissing && <p className="diary-source-note">Närvarande · passalternativ saknas. {entry.estimatedMinutes != null && entry.timeLinked ? `Alla möjliga upplägg för passvalet har samma planerade tid: ${fmt(entry.estimatedMinutes, 'min')}. Tiden räknas automatiskt en gång, men meter kräver ett valt upplägg.` : 'Planerade meter och minuter räknas först när ett upplägg eller en gemensam planerad tid kan kopplas till träningen.'}</p>}
    {entry.canChooseWorkout && <DiaryWorkoutChoice entry={entry} code={code} request={request} onSaved={onChoiceSaved} onDirty={onDirty}/>}
    {entry.workoutChoiceSource === 'diary' && entry.linked && <p className="diary-source-note">✓ Pass valt i efterhand. Ursprungliga incheckningssvar är oförändrade.</p>}
    {entry.linked && <p className="diary-source-note">Kopplat pass: {fmt(entry.plannedMeters, 'm')} · {fmt(entry.plannedMinutes, 'min')} i planeringen. {entry.partial ? 'Delvis genomfört: planerad tid används om egen tid saknas, men inte hela planerade distansen. Ange egna minuter om du tränade kortare eller längre.' : 'Planerad mängd är en uppskattning, inte uppmätt simmad mängd.'}</p>}
    {entry.focus && <p><strong>Fokus:</strong> {FOCUS[entry.focus] || entry.focus}</p>}{strokes.length > 0 && <p><strong>Simsätt nämnda i passet:</strong> {strokes.join(', ')}</p>}
    {entry.contentLocked && <p>Checka in idag för att se dagens upplägg.</p>}{entry.content && <details className="diary-pass-content"><summary>Passets upplägg och instruktioner</summary><p>{entry.content}</p></details>}{entry.note && <p className="diary-pass-content">{entry.note}</p>}
    {entry.strengthLogs.map((log, index) => <section className="diary-strength-log" key={index}><h3>{log.title} · pass {log.pass}</h3>{Object.entries(log.weights).map(([exercise, weight]) => <p key={exercise}><strong>{exercise}</strong> {weight}</p>)}{log.notes && <p>{log.notes}</p>}{log.content && <details><summary>Visa programmets instruktioner</summary><p className="diary-pass-content">{log.content}</p></details>}</section>)}
    {(entry.drylandLogs || []).map((log, index) => <section className="diary-strength-log" key={`land-${index}`}><h3>{log.title} · {log.passTitle}</h3>{entry.state !== 'completed' && <p>Resultat sparat, men dagen är inte markerad som genomförd.</p>}{Object.entries(log.results).map(([exercise, value]) => <p key={exercise}><strong>{value.completed ? '✓' : '–'} {exercise}</strong> {value.result}</p>)}{log.notes && <p>{log.notes}</p>}{log.content && <details><summary>Visa instruktionerna vid registreringen</summary><p className="diary-pass-content">{log.content}</p></details>}</section>)}
    {entry.results.length > 0 && <section><h3>Tävlingsresultat</h3>{entry.results.map((result, index) => <p key={index}>{result.event} · {result.pool || 'Bassäng saknas'} · <strong>{result.time}</strong>{result.source === 'manual' ? ' · Manuellt registrerat' : ''}</p>)}</section>}
    {entry.comments.length > 0 && <section><h3>Från min incheckning</h3>{entry.comments.map((comment, index) => <blockquote key={index}>{comment.text}<small>{comment.phase === 'before' ? 'Före' : 'Efter'} aktivitet{comment.late ? ' · Efterregistrerat' : ''}</small></blockquote>)}</section>}
    <ReflectionEditor entry={entry} code={code} request={request} available={reflectionsAvailable} onSaved={onSaved} onDirty={onDirty} />
  </div>
}

function DiaryTotals({ current }) {
  const amount = (reported, estimated) => {
    if (estimated != null) return `≈ ${fmt((reported ?? 0) + estimated)}`
    return reported == null ? '–' : fmt(reported)
  }
  return <div className="diary-totals" role="group" aria-label="Genomförd träning i perioden">
    <div><strong>{current.sessions}</strong><span>Pass</span></div>
    <div><strong>{amount(current.swimMeters, current.estimatedSwimMeters)}</strong><span>Simmeter</span></div>
    <div><strong>{amount(current.minutes, current.estimatedMinutes)}</strong><span>Minuter</span></div>
    {(current.estimatedSwimMeters != null || current.estimatedMinutes != null) &&
      <small>≈ Inkluderar uppskattningar från kopplade pass.</small>}
  </div>
}

export default function TrainingDiary({ code, request, onBack, onGoals, initialShortcut, meetHistory, theme = 'none' }) {
  const today = todayKey()
  const [range, setRange] = useState(() => presetRange('month', today)), [draft, setDraft] = useState(() => presetRange('month', today)), [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [retry, setRetry] = useState(0)
  const activeRange = useRef(''), mounted = useRef(true)
  activeRange.current = `${range.start}:${range.end}`
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const [day, setDay] = useState(null), [type, setType] = useState('all'), [search, setSearch] = useState(''), [limit, setLimit] = useState(20), [metric, setMetric] = useState('rpe'), [dirtyKeys, setDirtyKeys] = useState(new Set())
  const volumeScroll = useRef(null), metricScroll = useRef(null)
  const [view, setView] = useState(initialShortcut === 'training' || initialShortcut === 'test' ? 'times' : 'history')
  const [timesVisited, setTimesVisited] = useState(view === 'times')
  const [tools, setTools] = useState(initialShortcut === 'calendar' ? 'calendar' : null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [periodOpen, setPeriodOpen] = useState(false)
  const navigation = useRef(null)
  const calendarSection = useRef(null), calendarNavigation = useRef(null)
  const openCalendar = useRef(initialShortcut === 'calendar')
  const [timeState, setTimeState] = useState({ rows: [], loading: true })
  const [createTime, setCreateTime] = useState(() => initialShortcut === 'training' || initialShortcut === 'test' ? { kind: initialShortcut } : null)
  useLayoutEffect(() => {
    if (data && openCalendar.current && calendarSection.current) {
      openCalendar.current = false
      calendarSection.current.scrollIntoView({ block: 'start' })
    }
  }, [data])
  const switchView = next => {
    setView(next)
    if (next !== 'history') setTimesVisited(true)
    setPeriodOpen(false)
    setHelpOpen(false)
    if (navigation.current?.getBoundingClientRect().top < 0) navigation.current.scrollIntoView({ block: 'start' })
  }
  const showHistory = (activity, date = null) => {
    if (!allowHistoryChange()) return
    setType(activity)
    setDay(date)
    setSearch('')
    setLimit(20)
    setTools(null)
    switchView('history')
  }
  const syncCharts = (event) => { const other = event.currentTarget === volumeScroll.current ? metricScroll.current : volumeScroll.current; if (other && other.scrollLeft !== event.currentTarget.scrollLeft) other.scrollLeft = event.currentTarget.scrollLeft }
  const onDirty = (key, dirty) => setDirtyKeys((current) => { if (current.has(key) === dirty) return current; const next = new Set(current); if (dirty) next.add(key); else next.delete(key); return next })
  const allowLeave = () => !dirtyKeys.size || window.confirm('Du har osparade ändringar i dagboken. Vill du fortsätta utan att spara?')
  const allowHistoryChange = () => !Array.from(dirtyKeys).some(key => key !== 'swim-time-form') || window.confirm('Du har en osparad reflektion eller ett osparat passval. Ändra urvalet ändå?')
  useEffect(() => { if (!dirtyKeys.size) return; const warn = (event) => { event.preventDefault(); event.returnValue = '' }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn) }, [dirtyKeys.size])
  const overviewUrl = `/api/training?diary=true&start=${range.start}&end=${range.end}&view=overview`
  const loadDetails = useCallback(async (date, key, signal) => {
    const result = await request(`/api/training?diary=true&start=${date}&end=${date}&view=day`, code, { signal, retry: false })
    const entry = result.entries.find(item => item.key === key)
    if (!entry) throw new Error('Registreringen har ändrats. Öppna träningsdagboken igen.')
    return { entry, reflectionsAvailable: result.reflectionsAvailable, warnings: result.warnings }
  }, [code, request])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setLoading(true); setError(''); setData(null)
    request(overviewUrl, code, { signal }).then(result => { if (!signal.aborted) setData(result) })
      .catch(reason => { if (!signal.aborted) setError(reason.message) })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [code, overviewUrl, request, retry])
  const changeRange = (next) => {
    if (!allowLeave()) return false
    calendarNavigation.current = null
    setPeriodOpen(false)
    setRange(next); setDraft(next); setDay(null); setLimit(20)
    if (view === 'history' && (next.start !== range.start || next.end !== range.end)) setTimesVisited(false)
    return true
  }
  const changeCalendarMonth = (next) => {
    const top = calendarSection.current?.getBoundingClientRect().top || 0
    if (changeRange(next)) calendarNavigation.current = { ...next, top }
  }
  useLayoutEffect(() => {
    const pending = calendarNavigation.current
    if (!pending || !data || data.range.start !== pending.start || data.range.end !== pending.end || !calendarSection.current) return
    // The new month is fetched through the normal owned diary endpoint. Keep
    // the calendar in view after the loading state replaces the old content.
    window.scrollBy({ top: calendarSection.current.getBoundingClientRect().top - pending.top, behavior: 'auto' })
    calendarNavigation.current = null
  }, [data])
  const onDay = next => showHistory('all', next)
  const onSaved = (key, reflection) => setData((current) => ({ ...current, entries: current.entries.map((entry) => entry.key === key ? { ...entry, reflection } : entry) }))
  const onChoiceSaved = async () => {
    const requestedRange = `${range.start}:${range.end}`
    const result = await request(overviewUrl, code, { retry: false })
    // Keep mounted entries and their unsaved reflection text while updating
    // amounts, charts and summaries together.
    if (mounted.current && activeRange.current === requestedRange) setData(result)
  }
  const filtered = (data?.entries || []).filter((entry) => (!day || entry.date === day) && (type === 'all' || entry.type === type || (type === 'other' && ['unknown', 'cycling'].includes(entry.type))) && `${entry.title} ${entry.focus} ${entry.comments.map((comment) => comment.text).join(' ')} ${entry.reflection?.whatWorked || ''} ${entry.reflection?.nextTime || ''}`.toLocaleLowerCase('sv-SE').includes(search.toLocaleLowerCase('sv-SE')))
  const current = data?.current, previous = data?.previous
  const compare = (key, unit = '') => previous?.[key] == null ? 'Tidigare period: uppgift saknas' : `Tidigare: ${fmt(previous[key], unit)}`
  const period = new Intl.DateTimeFormat('sv-SE', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Stockholm',
  }).formatRange(new Date(range.start), new Date(range.end))
  const hasFilters = day || type !== 'all' || search
  const toggleTool = tool => setTools(current => current === tool ? null : tool)

  return <div className={`training-diary-page diary-book theme-${theme}`}>
    <div className="schedule-links">
      <button type="button" onClick={() => { if (allowLeave()) onBack() }}>← Tillbaka</button>
      <button type="button" aria-expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)}>
        {helpOpen ? 'Stäng hjälp' : 'Hjälp med dagboken'}
      </button>
    </div>
    {helpOpen && <section className="diary-faq">
      <h2>Frågor om träningsdagboken</h2>
      <FeatureFaq role="swimmer" section="diary" />
      <p className="diary-footnote">Dagboken använder din profilkopplade historik. Anonyma svar kopplas inte tillbaka till dig. Ingen AI-analys körs när du öppnar dagboken eller sparar en reflektion.</p>
    </section>}
    <header className="diary-cover">
      <div className="diary-heading">
        <h1>Min träningsdagbok</h1>
        <button type="button" aria-expanded={periodOpen} onClick={() => { setDraft(range); setPeriodOpen(!periodOpen) }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18" />
          </svg>
          <span>{period}</span>
          <span className="sr-only">Byt period</span>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
        </button>
      </div>
      {periodOpen && <DiaryPeriod draft={draft} onPreset={(value) => changeRange(presetRange(value, today))} onDraft={setDraft} onSubmit={() => changeRange(draft)} />}
      {current && data.entries.length > 0 && <DiaryTotals current={current} />}
    </header>
    <div className="swimmer-tabs" ref={navigation} role="group" aria-label="Visa i dagboken">
      {[['history', 'Mina pass'], ['times', 'Mina tider'], ['development', 'Utveckling']].map(([key, label]) =>
        <button type="button" key={key} aria-pressed={view === key} onClick={() => switchView(key)}>{label}</button>)}
    </div>
    {loading && <p className="diary-loading" role="status">Hämtar din träningsdagbok…</p>}{error && <div className="diary-error" role="alert"><p>{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)}>Försök igen</button></div>}
    {data && <>
      {data.warnings.length > 0 && <p className="diary-source-note" role="status">Vissa uppgifter kunde inte hämtas ({data.warnings.join(', ')}). Sammanfattningen kan vara ofullständig.</p>}
      <div hidden={view !== 'history'}>
        <div className="diary-tools">
          <button type="button" aria-expanded={tools === 'calendar'} onClick={() => toggleTool('calendar')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2m3 0h2"/></svg>
            Kalender
          </button>
          <button type="button" aria-expanded={tools === 'filters'} onClick={() => toggleTool('filters')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
            Sök och filtrera
          </button>
        </div>
        {tools === 'calendar' && <div ref={calendarSection}><DiaryCalendar range={range} entries={data.entries} selectedDay={day} onDay={onDay} onMonthChange={changeCalendarMonth} /></div>}
        <section className="diary-history" aria-label="Pass och reflektioner">
          {tools === 'filters' && <div className="diary-filters"><label>Aktivitet<select value={type} onChange={(event) => { if (allowHistoryChange()) { setType(event.target.value); setLimit(20) } }}><option value="all">Alla aktiviteter</option>{Object.entries(TYPES).filter(([key]) => !['unknown', 'cycling'].includes(key)).map(([key, [, label]]) => <option value={key} key={key}>{label}</option>)}</select></label><label>Sök<input type="search" value={search} onChange={(event) => { if (allowHistoryChange()) { setSearch(event.target.value); setLimit(20) } }} placeholder="Pass, fokus eller reflektion…" /></label></div>}
          {hasFilters && <div className="diary-selection">
            <strong>{[day && dateLabel(day, { weekday: 'long', day: 'numeric', month: 'long' }), type !== 'all' && TYPES[type]?.[1], search && `”${search}”`].filter(Boolean).join(' · ')}</strong>
            <button type="button" onClick={() => showHistory('all')}>{day && type === 'all' && !search ? 'Visa hela perioden' : 'Rensa filter'}</button>
          </div>}
          {filtered.slice(0, limit).map((entry) => <DiaryEntry key={entry.key} entry={entry} code={code} request={request} reflectionsAvailable={data.reflectionsAvailable} onSaved={onSaved} onDirty={onDirty} onChoiceSaved={onChoiceSaved} loadDetails={loadDetails} />)}
          {!filtered.length && <div className="diary-blank" role="status">
            <strong>{hasFilters ? 'Inga träffar' : 'Inga pass registrerade under perioden'}</strong>
            <p>{hasFilters ? 'Prova ett annat datum eller rensa filtret.' : 'Här visas dina pass och incheckningar. Välj ett annat datum ovan för att se äldre pass.'}</p>
          </div>}
          {filtered.length > limit && <button className="secondary-button" onClick={() => setLimit((value) => value + 20)}>Visa fler ({filtered.length - limit} kvar)</button>}
        </section>
      </div>
      {/* Keep active forms mounted when switching views so drafts survive. */}
      {timesVisited && <div hidden={view !== 'times'}>
        <SwimTimes code={code} request={request} range={range} entries={data.entries} onDirty={onDirty} onData={setTimeState} createRequest={createTime} onCreateHandled={setCreateTime} />
        {view === 'times' && meetHistory}
      </div>}
      {view === 'development' && <div className="diary-insights">
        <details className="diary-fold"><summary>Min utveckling i korthet</summary>
          <SwimmerDevelopment data={data} range={range} timeState={timeState} onTest={() => { switchView('times'); setCreateTime({ kind: 'test' }) }} onTimes={() => switchView('times')} onHistory={showHistory} onGoals={() => { if (allowLeave()) onGoals() }} />
        </details>
        <details className="diary-fold"><summary>Periodens siffror och jämförelse</summary>
          <p className="diary-period-caption">Jämför med {dateLabel(data.range.previousStart)}–{dateLabel(data.range.previousEnd)}</p>
          <section className="diary-stats" aria-label="Min period i siffror"><article><small>Genomförd träning</small><strong>{current.sessions} <em>pass</em></strong><span>{compare('sessions', 'pass')}</span><small>{current.competitionDays} tävlingsdagar redovisade separat{current.plannedCompetitionDays ? ` · ${current.plannedCompetitionDays} planerade` : ''}</small></article><article><small>Rapporterade simmeter</small><strong>{fmt(current.swimMeters, 'm')}</strong><span>{compare('swimMeters', 'm')}</span><small>{current.estimatedSwimMeters != null ? `Dessutom ≈ ${fmt(current.estimatedSwimMeters, 'm')} från kopplade pass` : 'Planerad mängd visas separat vid passet'}</small></article><article><small>Rapporterad träningstid</small><strong>{fmt(current.minutes, 'min')}</strong><span>{compare('minutes', 'min')}</span><small>{current.estimatedMinutes != null ? `Dessutom ≈ ${fmt(current.estimatedMinutes, 'min')} från kopplade pass` : 'Omfattar aktiviteter med angiven tid'}</small></article><article><small>Träningskontinuitet</small><strong>{current.activeDays} <em>aktiva dagar</em></strong><span>{compare('activeDays', 'dagar')}</span><small>Vilodagar och saknade uppgifter bedöms inte som sämre prestation.</small></article></section></details>
        <details className="diary-fold"><summary>Mängd och känsla över tid</summary>
          <section className="diary-development">
        <div className="diary-section-heading"><div><p className="eyebrow">Min utveckling</p><h2>Mängd och upplevelse över tid</h2></div></div>
        <div className="diary-legend"><span><i style={{ background: SWIM_METER_COLOR }} /> Simmeter · rapporterat + uppskattat från kopplade pass</span><span><i className="race" /> Tävlingsdag / planerad tävling</span></div>
        <DiaryChart days={current.days} metric="volume" onDay={onDay} scrollRef={volumeScroll} onScroll={syncCharts} />
        <div className="diary-metric-tabs" role="group" aria-label="Visa upplevelse">{[['rpe', 'RPE · 1–10'], ['feeling', 'Känsla · 1–5'], ['body', 'Kropp · 1–5'], ['speedFeeling', 'Fartkänsla · 1–5']].map(([key, label]) => <button type="button" aria-pressed={metric === key} key={key} onClick={() => setMetric(key)}>{label}</button>)}</div>
        <DiaryChart days={current.days} metric={metric} onDay={onDay} scrollRef={metricScroll} onScroll={syncCharts} />
        <details className="diary-chart-note"><summary>Så läser du graferna</summary><p>Svep för att följa samma dag i båda graferna. Den svarta linjen visar simmeter. En dag utan registrerad simning visas som 0 m. Om distansen saknas för ett simpass lämnas en lucka. Streckade linjer binder ihop svar över dagar utan uppgifter. Graferna visar hur värdena varierar tillsammans, men kan inte förklara varför.</p></details>
        <details><summary>Visa grafens värden som tabell</summary><div className="diary-table-scroll"><table><thead><tr><th>Datum</th><th>Träningspass</th><th>Rapporterade m</th><th>Uppskattade m</th><th>Minuter</th><th>RPE /10</th><th>Känsla /5</th></tr></thead><tbody>{current.days.map((item) => <tr key={item.date}><td>{dateLabel(item.date)}{item.competition ? ' 🏁' : ''}</td><td>{item.sessions}</td><td>{fmt(item.swimMeters)}</td><td>{fmt(item.estimatedSwimMeters)}</td><td>{fmt(item.minutes)}</td><td>{fmt(item.rpe)}</td><td>{fmt(item.feeling)}</td></tr>)}</tbody></table></div></details>
        <div className="diary-comparison"><span>RPE: {fmt(current.rpe, '/10')} · tidigare {fmt(previous.rpe, '/10')}</span><span>Känsla: {fmt(current.feeling, '/5')} · tidigare {fmt(previous.feeling, '/5')}</span><span>Fartkänsla: {fmt(current.speedFeeling, '/5')} · tidigare {fmt(previous.speedFeeling, '/5')}</span></div>
      </section>
        </details>
        <details className="diary-fold"><summary>Jämför veckor</summary>
          <DiaryConnections key={`${range.start}:${range.end}`} days={current.days} byType={current.byType} raceResults={data.raceResults || []} goals={data.goals} onDay={onDay} />
        </details>
        <SleepHistory code={code} request={request} start={range.start} end={range.end} days={current.days} />
        <IllnessHistory code={code} request={request} start={range.start} end={range.end} />
        <section className="diary-goals">
          <div className="diary-section-heading">
            <h2>Mina utvecklingsmål</h2>
            <button type="button" onClick={() => { if (allowLeave()) onGoals() }}>Öppna Mina mål →</button>
          </div>
          {data.goals.length ? data.goals.map(goal => <details key={goal.id}>
            <summary>{goal.title} <small>{goal.status === 'complete' ? 'Avslutat' : 'Utvecklingsmål'}</small></summary>
            <p>{goal.description}</p>
            {goal.next_step && <p><strong>Nästa steg</strong> {goal.next_step}</p>}
          </details>) : <p>Här visas mål som du sätter med din tränare.</p>}
        </section>
      </div>}
    </>}
  </div>
}
