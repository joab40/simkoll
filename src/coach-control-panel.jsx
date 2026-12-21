import { isoWeek } from '../shared/periodization.js'
import { CoachTitle } from './module-help.jsx'
import React, { useEffect, useMemo, useState } from 'react'
import { buildCoachMetricComparison } from '../shared/coach-metric-comparison.js'
import CoachMetricTrend from './coach-metric-trend.jsx'
import { buildCoachFeelingComparison } from './coach-feeling-comparison.js'
import { buildCoachCheckinComparison } from './coach-checkin-comparison.js'
import { checkinDay } from './checkin-status.js'
import './coach-control-panel.css'
import { cardVisible, CoachCategorizedCard, CoachCategoryToggle, useCoachCardCategories } from './coach-card-categories.jsx'
import CoachWeek from './coach-week.jsx'
import CoachFollowUpReason from './coach-followup-reason.jsx'
import { coachWeekAddDays, coachWeekMonday } from '../shared/coach-week.js'
import { sleepDuration } from './daily-sleep.jsx'
import { FOLLOWUP_RULES } from '../shared/followup-signals.js'
import CoachMildIllnessCard from './coach-mild-illness.jsx'

const fmt = (value) => value == null ? '–' : Number(value).toLocaleString('sv-SE')
const dayLabel = (value) => new Date(`${value}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' })

const dateSpan = (from, to) => from === to ? dayLabel(from) : `${dayLabel(from)}–${dayLabel(to)}`

function FollowupList({ items, report, onOpenSwimmer, onMessage }) {
  return <div className="coach-panel-followup-list">{items.map(item => <article key={item.profileId}><span className="coach-panel-avatar" aria-hidden="true">{item.emoji}</span><div><strong>{item.displayName}</strong><ul>{item.reasons.map(reason => <CoachFollowUpReason key={reason} reason={reason} warning={item.sleepWarning?.label === reason ? item.sleepWarning.level : undefined} periodLabel={`${dayLabel(reason.startsWith('Tung ') ? report.signalStart : report.symptomStart)}–${dayLabel(report.end)}`} />)}</ul><small>{item.completed} {item.completed === 1 ? 'rapporterat pass' : 'rapporterade pass'}{item.rpe != null && ` · RPE ${fmt(item.rpe)}/10`}</small></div><div className="coach-panel-actions">{onOpenSwimmer && <button type="button" className="secondary-button" onClick={() => onOpenSwimmer(item.profileId)}>Visa simmare</button>}{onMessage && <button type="button" className="text-button" onClick={() => onMessage(item.profileId)}>Skriv privat →</button>}</div></article>)}</div>
}

const followupIcons = {
  'follow-up-dialog': 'M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 4V6q0-2 2-2ZM8 9h8m-8 4h4',
  'follow-up-watch': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  'weekly-roster': 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20a7 5 0 0 1 14 0m0-16a4 4 0 0 1 0 8m2 3a6 5 0 0 1 4 5',
}

function WeekFollowups({ report, incomplete, onOpenSwimmer, onMessage }) {
  const [selected, setSelected] = useState('')
  const categories = useCoachCardCategories()
  const options = [
    { id: 'follow-up-dialog', title: 'Ta en dialog', items: report.followUps },
    { id: 'follow-up-watch', title: 'Bevaka utvecklingen', items: report.watchList },
    { id: 'weekly-roster', title: 'Hela gruppen', items: report.swimmers },
  ].filter(({ id }) => cardVisible(categories, id))
  if (!options.length) return null
  const opened = options.find(option => option.id === selected)
  return <section className="coach-panel-review" aria-label="Individuell uppföljning">
    <div className="coach-panel-options">
      {options.map(({ id, title, items }) => <CoachCategorizedCard key={id} id={id}>
        <button type="button" className={`coach-panel-option ${id}${items.length ? ' populated' : ''}`}
          aria-expanded={selected === id} aria-controls="week-followup-content"
          onClick={() => setSelected(selected === id ? '' : id)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={followupIcons[id]} /></svg>
          <span>{title}</span>
          <b>{incomplete && id !== 'weekly-roster' ? (items.length ? '≥' + items.length : '–') : items.length}<span className="sr-only"> simmare</span></b>
          <i className="coach-panel-chevron" aria-hidden="true" />
        </button>
      </CoachCategorizedCard>)}
    </div>
    <div id="week-followup-content" hidden={!opened}>
      {opened && (selected === 'weekly-roster' ? <div className="coach-panel-roster">
        <div className="coach-panel-table-wrap" tabIndex={0} role="region" aria-label="Hela gruppens översikt">
          <table>
            <thead><tr><th>Simmare</th><th>Pass</th><th>RPE</th><th>Återkoppling</th><th>Fartkänsla</th></tr></thead>
            <tbody>{report.swimmers.map(item => <tr key={item.profileId}>
              <th scope="row">{onOpenSwimmer
                ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(item.profileId)}>{item.emoji} {item.displayName} →</button>
                : item.displayName}</th>
              <td>{item.completed}</td><td>{fmt(item.rpe)}</td><td>{item.feedback}</td>
              <td>{item.speedCurrent != null && item.speedPrevious != null ? `${fmt(item.speedPrevious)} → ${fmt(item.speedCurrent)}` : 'För lite data'}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <small>Fartkänsla är simmarens egen skattning. Jämförelsen med föregående kalendervecka kräver minst två svar per vecka.</small>
      </div> : <div className="coach-panel-followups">
        <p className="coach-panel-intro">Träningskänsla {dayLabel(report.signalStart)}–{dayLabel(report.end)} · Sjukdom, sömn och RPE {dayLabel(report.symptomStart)}–{dayLabel(report.end)}</p>
        {selected === 'follow-up-watch' && <p className="coach-panel-intro">Här visas gula signaler, bland annat enstaka ettor. En tvåa (segt) är ingen varning i sig. Tung kropp och hög ansträngning behöver inte bero på sjukdom.</p>}
        {opened.items.length
          ? <FollowupList items={opened.items} report={report} onOpenSwimmer={onOpenSwimmer} onMessage={onMessage} />
          : <p className="coach-panel-intro">Inga {selected === 'follow-up-watch' ? 'gula' : 'röda'} signaler i tillgängliga svar. Det betyder inte att alla har svarat eller att ingen behöver stöd.</p>}
        <details className="coach-panel-method"><summary>Så sätts färgerna</summary>
          <p>{FOLLOWUP_RULES}</p>
          <p>Minst två dåliga nätter eller minst tre nätter med snitt under sju timmar ger rött. De senaste tre rapporterade nätterna med högst sju timmar ger gult och minst fem sådana nätter ger rött. Fråga simmaren innan du ändrar träningen.</p>
        </details>
      </div>)}
    </div>
  </section>
}

export default function CoachControlPanel({ profiles, asOf, code, request, onOpenSwimmer, onMessage, renderWeekOverview,
  includeAnonymous = false }) {
  const [weekStart, setWeekStart] = useState(() => coachWeekMonday(asOf)), [refresh, setRefresh] = useState(0)
  const weekEnd = coachWeekAddDays(weekStart, 6), future = weekStart > asOf
  const observedEnd = future ? weekEnd : [weekEnd, asOf].sort()[0]
  const loadKey = code + ':' + weekStart + ':' + observedEnd + ':' + refresh
  const [loaded, setLoaded] = useState(null)
  useEffect(() => {
    let active = true
    if (future) { setLoaded({ key: loadKey, responses: [], records: [], illness: [] }); return () => { active = false } }
    Promise.allSettled([
      request('/api/responses?coachWeek=' + weekStart, code),
      request('/api/responses?sleep=true&start=' + coachWeekAddDays(weekStart, -7) + '&end=' + observedEnd, code),
      request('/api/responses?illness=true&start=' + coachWeekAddDays(weekStart, -7) + '&end=' + observedEnd, code),
    ]).then(([answers, sleep, illness]) => {
      if (active) setLoaded({ key: loadKey,
        responses: answers.status === 'fulfilled' ? answers.value.responses || [] : [],
        error: answers.status === 'rejected' ? answers.reason.message : '',
        records: sleep.status === 'fulfilled' ? sleep.value.records || [] : [],
        sleepError: sleep.status === 'rejected' ? sleep.reason.message : '',
        illness: illness.status === 'fulfilled' ? illness.value.records || [] : [],
        illnessError: illness.status === 'rejected' ? illness.reason.message : illness.value.available === false ? illness.value.warning || 'Sjukdomskollen är inte tillgänglig.' : '',
      })
    })
    return () => { active = false }
  }, [code, weekStart, observedEnd, loadKey, future, request])
  const loading = loaded?.key !== loadKey, error = !loading && loaded.error
  const sleepRecords = loading ? [] : loaded.records, sleepError = !loading && loaded.sleepError
  const responses = loading ? [] : loaded.responses
  const illnessRecords = loading ? [] : loaded.illness, illnessError = !loading && loaded.illnessError
  const comparison = useMemo(() => buildCoachMetricComparison(profiles, responses, { start: weekStart, end: observedEnd, sleepRecords, illnessRecords, sleepError, illnessError, future }), [profiles, responses, observedEnd, sleepRecords, weekStart, illnessRecords, sleepError, illnessError, future])
  const report = comparison.current
  const trend = (metric, unit, samples) => <CoachMetricTrend comparison={comparison} metric={metric} unit={unit} samples={samples} />
  const ids = new Set(profiles.filter((profile) => !profile.isTestProfile).map((profile) => profile.id))
  const weekResponses = responses.filter((row) => {
    const date = checkinDay(row)
    return date >= weekStart && date <= observedEnd && (row.profileId ? ids.has(row.profileId) : includeAnonymous)
  })
  const feelingComparison = buildCoachFeelingComparison(responses.filter(row => row.profileId ? ids.has(row.profileId) : includeAnonymous), weekStart, observedEnd)
  const checkinComparison = buildCoachCheckinComparison(responses.filter(row => row.profileId ? ids.has(row.profileId) : includeAnonymous), weekStart, observedEnd)
  const periodLabel = dateSpan(weekStart, weekEnd)
  const [editing, setEditing] = useState(false)
  const week = isoWeek(weekStart)
  const currentWeek = coachWeekMonday(asOf)
  const lastWeek = coachWeekAddDays(currentWeek, -7)
  const retry = () => setRefresh(value => value + 1)
  const partial = Boolean(sleepError || illnessError)
  const ready = !future && !loading && !error
  return <section className="coach-control-panel" data-category-mode={editing ? 'edit' : 'overview'}>
    <header className="coach-module-heading">
      <div>
        <CoachTitle moduleKey="control-panel" />
        <nav className="coach-panel-week-navigation" aria-label="Välj vecka">
          <button type="button" className="secondary-button" aria-label="Föregående vecka" onClick={() => setWeekStart(coachWeekAddDays(weekStart, -7))}>←</button>
          <strong aria-live="polite">v. {week.week} · {periodLabel}{week.year !== isoWeek(asOf).year && ` ${week.year}`}</strong>
          <button type="button" className="secondary-button" aria-label="Nästa vecka" onClick={() => setWeekStart(coachWeekAddDays(weekStart, 7))}>→</button>
          <button type="button" className="secondary-button" aria-pressed={weekStart === currentWeek} onClick={() => setWeekStart(currentWeek)}>Denna vecka</button>
          <button type="button" className="secondary-button" aria-pressed={weekStart === lastWeek} onClick={() => setWeekStart(lastWeek)}>Förra veckan</button>
          <button type="button" className="text-button" disabled={loading} onClick={retry}>Uppdatera</button>
        </nav>
      </div>
      <div className="coach-day-stats"><div><strong>{report.profileCount}</strong>simmare i urvalet</div></div>
      <CoachCategoryToggle editing={editing} onChange={setEditing} />
    </header>
    {future ? <p className="coach-panel-intro" role="status">Kommande vecka. Uppföljning och rapporter visas när veckan börjar.</p>
      : loading ? <p className="coach-panel-intro" role="status">Hämtar veckans incheckningar och uppföljning…</p>
      : error ? <p className="form-error" role="alert">Veckounderlaget kunde inte hämtas. {error} <button type="button" className="text-button" onClick={retry}>Försök igen</button></p>
      : <>
        {partial && <p className="coach-panel-warning" role="status">Uppföljningen är ofullständig. {sleepError && 'Sömnsvar saknas. '}{illnessError && 'Sjukdomskollen saknas. '}Fler simmare kan behöva följas upp. <button type="button" className="text-button" onClick={retry}>Försök igen</button></p>}
        <WeekFollowups key={weekStart} report={report} incomplete={partial} onOpenSwimmer={onOpenSwimmer} onMessage={onMessage} />
      </>}
    <CoachCategorizedCard id="coach-week"><CoachWeek profiles={profiles} asOf={asOf} code={code} request={request} onOpenSwimmer={onOpenSwimmer} weekStart={weekStart} refreshKey={refresh} /></CoachCategorizedCard>
    {ready && <div key={weekStart} className="coach-panel-week-results">
      <div className="coach-panel-report-heading">
        <h2>Veckans rapporter</h2>
        <span>{dateSpan(weekStart, observedEnd)} jämfört med {dateSpan(comparison.previousStart, comparison.previousEnd)}</span>
        <details>
          <summary>Så räknar vi</summary>
          <p>Träningspassen bygger på simmarnas efterrapporter. Om tränaren bara markerat närvaro syns passet i tabellen ovan. RPE är simmarens upplevda ansträngning på en skala från 0 till 10.</p>
          <p>Veckans rapporter omfattar svar till och med idag för pågående vecka. Vid uppföljning ser vi 14 dagar bakåt för tung kropp och dagskänsla samt sju dagar för sjukdom, sömn och RPE.</p>
          <p>En sjukdag räknas en gång per simmare och dag, även om både en sjukincheckning och sjukdomskollen visar sjukdom. Uteblivet svar betyder inte att simmaren är frisk.</p>
        </details>
      </div>
    <div className="coach-panel-metrics">
      <CoachCategorizedCard id="reported-workouts"><article><small>Rapporterade träningspass</small><strong>{report.completedPasses}</strong>{trend('passes', 'pass', `${report.completedPasses} efterrapporter nu · ${comparison.previous.completedPasses} tidigare.`)}<span>{report.feedbackCount} med kommentar eller betyg</span></article></CoachCategorizedCard>
      <CoachCategorizedCard id="reported-rpe"><article><small>Upplevd ansträngning</small><strong>{report.averageRpe == null ? '–' : `${fmt(report.averageRpe)} / 10`}</strong>{trend('rpe', 'RPE', `${report.rpeAnswers} RPE-svar nu · ${comparison.previous.rpeAnswers} tidigare. Minst tre svar krävs i vardera perioden.`)}<span>{report.rpeAnswers} {report.rpeAnswers === 1 ? 'efterrapport' : 'efterrapporter'} med RPE</span></article></CoachCategorizedCard>
      <CoachCategorizedCard id="training-load"><article><small>Träningsbelastning</small><strong>{fmt(report.load)}</strong>{trend('load', 'belastningspoäng', `${report.loadAnswers}/${report.completedPasses} pass med RPE och tid nu (${Math.round(comparison.metrics.load.currentCoverage * 100)} %) · ${comparison.previous.loadAnswers}/${comparison.previous.completedPasses} tidigare (${Math.round(comparison.metrics.load.previousCoverage * 100)} %).`)}<span>{report.load == null ? 'Inga pass med både RPE och tid' : `${report.loadAnswers} av ${report.completedPasses} pass med RPE och tid`}</span><details><summary>Hur räknas det?</summary><p>För varje pass multipliceras upplevd ansträngning (RPE 0–10) med rapporterade minuter. Ett pass på 60 minuter med RPE 5 ger 300 belastningspoäng. Kortet visar summan för gruppen under perioden. Pass som saknar någon av uppgifterna ingår inte.</p></details></article></CoachCategorizedCard>
      <CoachCategorizedCard id="weekly-illness"><article><small>Rapporterad sjukdom</small><strong>{illnessError ? (report.sickSwimmers ? '≥' + report.sickSwimmers : '–') : report.sickSwimmers} <em>simmare</em></strong>{trend('illness', 'simmare', `${report.sickSwimmers} simmare och ${report.sickDays} rapporterade sjukdagar nu · ${comparison.previous.sickSwimmers} simmare och ${comparison.previous.sickDays} sjukdagar tidigare. Saknat svar betyder inte frisk.`)}<span>{illnessError ? 'Ofullständigt underlag' : report.sickDays === 1 ? '1 rapporterad sjukdag' : `${report.sickDays} rapporterade sjukdagar`}</span>{report.sickSwimmers > 0 && <details><summary>Visa vilka</summary><ul className="coach-panel-metric-list">{report.swimmers.filter((item) => item.sickDays > 0).map((item) => <li key={item.profileId}>{onOpenSwimmer ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(item.profileId)}>{item.emoji} {item.displayName}</button> : item.displayName}<span>{item.sickDays} {item.sickDays === 1 ? 'dag' : 'dagar'}</span></li>)}</ul></details>}</article></CoachCategorizedCard>
      <CoachMildIllnessCard summary={report.mild} trend={trend('mild', 'simmare', `${report.mild.count} simmare och ${report.mild.days} dagar med känningar nu · ${comparison.previous.mild.count} simmare och ${comparison.previous.mild.days} dagar tidigare. Saknat svar betyder inte frisk.`)} error={illnessError} onRetry={retry} onOpenSwimmer={onOpenSwimmer} categoryId="weekly-symptoms" />
      <CoachCategorizedCard id="weekly-sleep"><article><small>Sömnkoll</small><strong className="coach-panel-sleep-value">{sleepError || report.sleep.averageMinutes == null ? '–' : sleepDuration(report.sleep.averageMinutes)}</strong>{trend('sleep', 'minuter', `${report.sleep.nights} nätter från ${report.sleep.swimmers} simmare nu · ${comparison.previous.sleep.nights} nätter från ${comparison.previous.sleep.swimmers} simmare tidigare. Minst tre nätter krävs i vardera perioden.`)}{sleepError ? <p className="form-error" role="status">Sömnunderlaget kunde inte hämtas: {sleepError}</p> : <><span>{report.sleep.nights ? `${report.sleep.nights} ${report.sleep.nights === 1 ? 'natt' : 'nätter'} från ${report.sleep.swimmers} simmare` : 'Inga sömnsvar under perioden.'}</span>{report.sleep.nights > 0 && <><span>{report.sleep.poorNights} {report.sleep.poorNights === 1 ? 'natt' : 'nätter'} med dålig sömn</span><details><summary>Visa per simmare</summary><ul className="coach-panel-metric-list">{report.swimmers.filter((item) => item.sleep.nights > 0).map((item) => <li key={item.profileId}>{onOpenSwimmer ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(item.profileId)}>{item.emoji} {item.displayName}</button> : item.displayName}<span>{sleepDuration(item.sleep.averageMinutes)} i snitt · {item.sleep.nights} {item.sleep.nights === 1 ? 'natt' : 'nätter'} · {item.sleep.poorNights} med dålig sömn</span></li>)}</ul></details></>}</>}</article></CoachCategorizedCard>
    </div>
    {renderWeekOverview && <section className="coach-panel-week-overview">{renderWeekOverview({ responses: weekResponses, periodLabel, weekStart, feelingComparison, checkinComparison })}</section>}
    </div>}
  </section>
}
