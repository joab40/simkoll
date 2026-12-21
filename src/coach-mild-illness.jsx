import React, { useEffect, useMemo, useState } from 'react'
import { buildDayIllnessSummary } from '../shared/mild-illness-summary.js'
import { illnessLabel } from '../shared/illness.js'
import { startVisiblePolling } from './visible-refresh.js'
import { apiRequest } from './api-request.js'
import { CoachCategorizedCard } from './coach-card-categories.jsx'
import './coach-mild-illness.css'
import { DayRow } from './coach-day.jsx'

const dayLabel = date => new Date(`${date}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' })

export default function CoachMildIllnessCard({ summary, loading = false, error = '', onRetry, onOpenSwimmer, trend, categoryId }) {
  const content = <div className="coach-mild-content">
      {loading ? <p role="status">Hämtar sjukdomskoll…</p> : error ? <p className="form-error" role="alert">Underlaget kunde inte hämtas. {error}</p> : <>
        {summary.count ? <ul>{summary.swimmers.map(swimmer => <li key={swimmer.profileId}><div>{onOpenSwimmer ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(swimmer.profileId)}>{swimmer.emoji} {swimmer.displayName} <span aria-hidden="true">→</span></button> : swimmer.displayName}<small>{`${swimmer.days} ${swimmer.days === 1 ? 'dag' : 'dagar'}: ${swimmer.dates.map(dayLabel).join(', ')}`}</small>{swimmer.latestDate > swimmer.lastDate && <small>Senaste dagsvar: {swimmer.latestStatus ? illnessLabel(swimmer.latestStatus) : 'Överhoppat'} · {dayLabel(swimmer.latestDate)}</small>}</div></li>)}</ul> : <p>Inga ”Lite känningar”-svar registrerade under perioden.</p>}
        <p className="coach-mild-note">Självrapporterade känningar, även om simmaren har tränat. Inte samma sak som ”Jag känner mig sjuk”. Saknade eller överhoppade svar betyder inte frisk.</p>
      </>}
      {onRetry && <button type="button" className="text-button" onClick={onRetry} disabled={loading}>{error ? 'Försök igen' : 'Uppdatera'}</button>}
    </div>
  const card = <article>
    <small>Lite känningar</small>
    <strong>{loading || error ? '–' : summary.count} <em>simmare</em></strong>
    {trend}
    <span>{error ? 'Ofullständigt underlag' : summary.days === 1 ? '1 dag med känningar' : `${summary.days} dagar med känningar`}</span>
    {(summary.count > 0 || error) && <details><summary>{error ? 'Visa fel' : 'Visa vilka'}</summary>{content}</details>}
  </article>
  return categoryId ? <CoachCategorizedCard id={categoryId}>{card}</CoachCategorizedCard> : card
}

function DayIllnessCard({ title, tone, profiles, loading, error, onRetry, onOpenSwimmer }) {
  return <DayRow title={title} tone={tone} count={profiles.length} loading={loading} error={error}>
    {profiles.map(profile => <article key={profile.id}>
      <span aria-hidden="true">{profile.emoji || '🏊'}</span>
      {onOpenSwimmer ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(profile.id)}>{profile.displayName || profile.username || 'Simmare'} →</button> : profile.displayName}
    </article>)}
    {error && <small role="alert">{error}</small>}
    {error && <button type="button" className="text-button" onClick={onRetry}>Försök igen</button>}
  </DayRow>
}

export function TodayIllnessCards({ code, profiles, dayResponses, date, asOf, onOpenSwimmer, request = apiRequest }) {
  const [loaded, setLoaded] = useState(null), [revision, setRevision] = useState(0)
  const key = `${code}|${date}|${revision}`
  const future = date > asOf
  useEffect(() => {
    let active = true
    if (future) return () => { active = false }
    const stop = startVisiblePolling(async () => {
      try {
        const result = await request(`/api/responses?illness=true&start=${date}&end=${date}`, code)
        if (active) setLoaded({ key, records: result.records || [], error: result.available === false ? result.warning || 'Sjukdomskollen är inte tillgänglig.' : '' })
      } catch (error) { if (active) setLoaded({ key, records: [], error: error.message || 'Försök igen.' }) }
    }, 30000)
    return () => { active = false; stop() }
  }, [code, date, key, future, request])
  const loading = !future && loaded?.key !== key
  const error = !future && !loading ? loaded.error : ''
  const records = !loading && !future && !error ? loaded.records : []
  const summary = useMemo(() => buildDayIllnessSummary(profiles, dayResponses, records, date), [profiles, dayResponses, records, date])
  const onRetry = () => setRevision(value => value + 1)
  const state = { loading, error, onRetry, onOpenSwimmer }
  return <React.Fragment key={date}>
    <CoachCategorizedCard id="today-illness"><DayIllnessCard title="Rapporterad sjukdom" tone="reported-sick" profiles={summary.sick} {...state} /></CoachCategorizedCard>
    <CoachCategorizedCard id="today-symptoms"><DayIllnessCard title="Lite känningar" tone="reported-mild" profiles={summary.mild} {...state} /></CoachCategorizedCard>
  </React.Fragment>
}
