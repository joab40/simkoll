import { CoachTitle } from './module-help.jsx'
import React, { useEffect, useMemo, useState } from 'react'
import { buildCoachMetricComparison } from '../shared/coach-metric-comparison.js'
import CoachMetricTrend from './coach-metric-trend.jsx'
import { buildCoachFeelingComparison } from './coach-feeling-comparison.js'
import { buildCoachCheckinComparison } from './coach-checkin-comparison.js'
import { checkinDay } from './checkin-status.js'
import './coach-control-panel.css'
import { CoachCategorizedCard } from './coach-card-categories.jsx'
import CoachWeek from './coach-week.jsx'
import CoachFollowUpReason from './coach-followup-reason.jsx'
import { coachWeekAddDays, coachWeekMonday } from '../shared/coach-week.js'
import { sleepDuration } from './daily-sleep.jsx'
import { FOLLOWUP_RULES } from '../shared/followup-signals.js'
import CoachMildIllnessCard from './coach-mild-illness.jsx'

const fmt = (value) => value == null ? '–' : Number(value).toLocaleString('sv-SE')
const dayLabel = (value) => new Date(`${value}T12:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' })

function FollowupList({ items, report, onOpenSwimmer, onMessage }) {
  return <div className="coach-panel-followup-list">{items.map(item => <article key={item.profileId}><span className="coach-panel-avatar" aria-hidden="true">{item.emoji}</span><div><strong>{item.displayName}</strong><ul>{item.reasons.map(reason => <CoachFollowUpReason key={reason} reason={reason} warning={item.sleepWarning?.label === reason ? item.sleepWarning.level : undefined} periodLabel={`${dayLabel(reason.startsWith('Tung ') ? report.signalStart : report.symptomStart)}–${dayLabel(report.end)}`} />)}</ul><small>{item.completed} rapporterade pass · RPE {fmt(item.rpe)}/10</small></div><div className="coach-panel-actions">{onOpenSwimmer && <button type="button" className="secondary-button" onClick={() => onOpenSwimmer(item.profileId)}>Visa simmare</button>}{onMessage && <button type="button" className="text-button" onClick={() => onMessage(item.profileId)}>Skriv privat →</button>}</div></article>)}</div>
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
        illnessError: illness.status === 'rejected' ? illness.reason.message : illness.value.available === false ? illness.value.warning : '',
      })
    })
    return () => { active = false }
  }, [code, weekStart, observedEnd, loadKey, future, request])
  const loading = loaded?.key !== loadKey, error = !loading && loaded.error
  const sleepRecords = loading ? [] : loaded.records, sleepError = !loading && loaded.sleepError
  const sleepLoading = loading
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
  const periodLabel = dayLabel(weekStart) + '–' + dayLabel(weekEnd)
  return <section className="coach-control-panel">
    <header className="coach-module-heading">
      <div><CoachTitle moduleKey="control-panel" />
        <nav className="coach-panel-week-navigation" aria-label="Välj vecka">
          <button type="button" className="secondary-button" aria-label="Föregående vecka" onClick={() => setWeekStart(coachWeekAddDays(weekStart, -7))}>←</button>
          <strong aria-live="polite">{periodLabel}</strong>
          <button type="button" className="secondary-button" aria-label="Nästa vecka" onClick={() => setWeekStart(coachWeekAddDays(weekStart, 7))}>→</button>
          <button type="button" className="secondary-button" aria-pressed={weekStart === coachWeekMonday(asOf)} onClick={() => setWeekStart(coachWeekMonday(asOf))}>Denna vecka</button>
          <button type="button" className="secondary-button" aria-pressed={weekStart === coachWeekAddDays(coachWeekMonday(asOf), -7)} onClick={() => setWeekStart(coachWeekAddDays(coachWeekMonday(asOf), -7))}>Förra veckan</button>
          <button type="button" className="text-button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Uppdatera</button>
        </nav>
      </div>
      <div className="coach-day-stats"><div><strong>{report.profileCount}</strong>simmare i urvalet</div></div>
    </header>
    <CoachCategorizedCard id="coach-week"><CoachWeek profiles={profiles} asOf={asOf} code={code} request={request} onOpenSwimmer={onOpenSwimmer} weekStart={weekStart} refreshKey={refresh} /></CoachCategorizedCard>
    <p className="coach-panel-intro">Översikten följer den valda veckan; pågående vecka visar svar till och med idag. Träningspassen räknas från simmarnas efterrapporter; närvaro utan efterrapport syns i veckomatrisen men ingår inte i dessa rapportkort. Individuell uppföljning använder 14 dagar för ihållande tung kropp/dagskänsla och sju dagar för sjukdom, sömn och RPE. Signaler nollställs inte vid veckoskiftet.</p>
    {future && <p role="status">Kommande vecka: planeringen visas ovan. Det finns ännu inga genomförda pass att sammanställa.</p>}
    {loading ? <p role="status">Hämtar veckans incheckningar och uppföljning…</p> : error ? <p className="form-error" role="alert">Veckounderlaget kunde inte hämtas: {error}. Försök med Uppdatera.</p> : <div key={weekStart} className="coach-panel-week-results">
    <div className="coach-panel-metrics">
      <CoachCategorizedCard id="reported-workouts"><article><small>Rapporterade träningspass</small><strong>{report.completedPasses}</strong>{trend('passes', 'pass', `${report.completedPasses} efterrapporter nu · ${comparison.previous.completedPasses} tidigare.`)}<span>{report.feedbackCount} av passen har kommentar eller betyg på passet eller upplägget.</span></article></CoachCategorizedCard>
      <CoachCategorizedCard id="reported-rpe"><article><small>Upplevd ansträngning</small><strong>{report.averageRpe == null ? '–' : `${fmt(report.averageRpe)}/10`}</strong>{trend('rpe', 'RPE', `${report.rpeAnswers} RPE-svar nu · ${comparison.previous.rpeAnswers} tidigare. Minst tre svar krävs i vardera perioden.`)}<span>Genomsnitt från {report.rpeAnswers} efterrapporter. RPE är simmarens upplevda ansträngning på skalan 0–10.</span></article></CoachCategorizedCard>
      <CoachCategorizedCard id="training-load"><article><small>Beräknad träningsbelastning</small><strong>{fmt(report.load)}</strong>{trend('load', 'belastningspoäng', `${report.loadAnswers}/${report.completedPasses} pass med RPE och tid nu (${Math.round(comparison.metrics.load.currentCoverage * 100)} %) · ${comparison.previous.loadAnswers}/${comparison.previous.completedPasses} tidigare (${Math.round(comparison.metrics.load.previousCoverage * 100)} %).`)}<span>{report.load == null ? 'Inga pass med både ansträngning och träningstid.' : `Belastningspoäng från ${report.loadAnswers} av ${report.completedPasses} rapporterade pass.`}</span><details><summary>Hur räknas det?</summary><p>För varje pass multipliceras upplevd ansträngning (RPE 0–10) med rapporterade minuter. Ett pass på 60 minuter med RPE 5 ger 300 belastningspoäng. Kortet visar summan för gruppen under perioden. Pass som saknar någon av uppgifterna ingår inte.</p></details></article></CoachCategorizedCard>
    </div>
    <div className="coach-panel-metrics coach-panel-wellbeing">
      <CoachCategorizedCard id="weekly-illness"><article><small>Rapporterad sjukdom</small><strong>{illnessError ? 'Minst ' : ''}{report.sickSwimmers} <em>simmare</em></strong>{trend('illness', 'simmare', `${report.sickSwimmers} simmare och ${report.sickDays} rapporterade sjukdagar nu · ${comparison.previous.sickSwimmers} simmare och ${comparison.previous.sickDays} sjukdagar tidigare. Saknat svar betyder inte frisk.`)}<span>{report.sickDays} {report.sickDays === 1 ? 'dag' : 'dagar'} med Sjuk eller Jag känner mig sjuk under perioden. Varje simmare räknas en gång per dag, även om båda svaren finns.</span>{illnessError && <span>Sjukdomskollens underlag saknas; antalet är ofullständigt.</span>}{report.sickSwimmers > 0 && <details><summary>Visa vilka</summary><ul className="coach-panel-metric-list">{report.swimmers.filter((item) => item.sickDays > 0).map((item) => <li key={item.profileId}>{onOpenSwimmer ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(item.profileId)}>{item.emoji} {item.displayName}</button> : item.displayName}<span>{item.sickDays} {item.sickDays === 1 ? 'dag' : 'dagar'}</span></li>)}</ul></details>}</article></CoachCategorizedCard>
      <CoachMildIllnessCard summary={report.mild} trend={trend('mild', 'simmare', `${report.mild.count} simmare och ${report.mild.days} dagar med känningar nu · ${comparison.previous.mild.count} simmare och ${comparison.previous.mild.days} dagar tidigare. Saknat svar betyder inte frisk.`)} error={illnessError} onRetry={() => setRefresh(value => value + 1)} onOpenSwimmer={onOpenSwimmer} categoryId="weekly-symptoms" />
      <CoachCategorizedCard id="weekly-sleep"><article><small>Sömnkoll</small><strong className="coach-panel-sleep-value">{sleepLoading || sleepError || report.sleep.averageMinutes == null ? '–' : sleepDuration(report.sleep.averageMinutes)}</strong>{trend('sleep', 'minuter', `${report.sleep.nights} nätter från ${report.sleep.swimmers} simmare nu · ${comparison.previous.sleep.nights} nätter från ${comparison.previous.sleep.swimmers} simmare tidigare. Minst tre nätter krävs i vardera perioden.`)}{sleepLoading ? <span role="status">Hämtar sömnsvar…</span> : sleepError ? <p className="form-error" role="status">Sömnunderlaget kunde inte hämtas: {sleepError}</p> : <><span>{report.sleep.nights ? `Genomsnittlig sovtid · ${report.sleep.nights} nätter från ${report.sleep.swimmers} simmare.` : 'Inga sömnsvar under perioden.'}</span>{report.sleep.nights > 0 && <><span>{report.sleep.poorNights} nätter med rapporterad dålig sömn.</span><details><summary>Visa per simmare</summary><ul className="coach-panel-metric-list">{report.swimmers.filter((item) => item.sleep.nights > 0).map((item) => <li key={item.profileId}>{onOpenSwimmer ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(item.profileId)}>{item.emoji} {item.displayName}</button> : item.displayName}<span>{sleepDuration(item.sleep.averageMinutes)} i snitt · {item.sleep.nights} nätter · {item.sleep.poorNights} med dålig sömn</span></li>)}</ul></details></>}</>}</article></CoachCategorizedCard>
    </div>
    {(sleepError || illnessError) && <p className="form-error" role="status">Uppföljningen är ofullständig. {sleepError} {illnessError} Saknat underlag betyder inte att inga signaler finns.</p>}
    <CoachCategorizedCard id="follow-up-dialog"><details className="coach-panel-followups"><summary className="coach-panel-disclosure"><span><span className="eyebrow">Individuell uppföljning</span><span className="coach-panel-followup-title">Ta en dialog</span></span><span className="coach-panel-dialog-count"><strong>{sleepError || illnessError ? 'Minst ' : ''}{report.followUps.length}</strong><small>simmare</small></span><i className="coach-panel-chevron" aria-hidden="true" /></summary>
      <p className="coach-panel-intro">Träningskänsla: {dayLabel(report.signalStart)}–{dayLabel(report.end)}. Sjukdom/sömn/RPE: {dayLabel(report.symptomStart)}–{dayLabel(report.end)}. Öppna simmarkortet för underlaget.</p>
      {sleepError && <p className="form-error" role="status">Sömnunderlaget saknas. Antalet kan därför vara ofullständigt.</p>}
      {report.followUps.length ? <FollowupList items={report.followUps} report={report} onOpenSwimmer={onOpenSwimmer} onMessage={onMessage} /> : <p className="empty">Inga röda signaler i tillgängliga svar för perioden. Det betyder inte att alla har svarat eller att ingen behöver stöd.</p>}
      <details className="coach-panel-method"><summary>Så sätts färgerna</summary><p>{FOLLOWUP_RULES}</p><p>Sömnreglerna är oförändrade: minst två Dålig-svar eller minst tre nätter med snitt under sju timmar ger rött; senaste tre rapporterade nätterna högst sju timmar ger gult, minst fem sådana nätter ger rött. Fråga simmaren innan du ändrar träningen.</p></details>
    </details></CoachCategorizedCard>
    <CoachCategorizedCard id="follow-up-watch"><details className="coach-panel-followups"><summary className="coach-panel-disclosure"><span><span className="eyebrow">Individuell uppföljning</span><span className="coach-panel-followup-title">Bevaka utvecklingen</span></span><span className="coach-panel-dialog-count"><strong>{report.watchList.length}</strong><small>simmare</small></span><i className="coach-panel-chevron" aria-hidden="true" /></summary><p>2 = segt är ingen varning i sig. Här finns aktuella ettor innan ett ihållande mönster hunnit bildas, samt andra gula signaler. Tung kropp och hög ansträngning är inte i sig bevis på sjukdom.</p><FollowupList items={report.watchList} report={report} onOpenSwimmer={onOpenSwimmer} onMessage={onMessage} /></details></CoachCategorizedCard>
    <CoachCategorizedCard id="weekly-roster"><details className="coach-panel-roster"><summary className="coach-panel-disclosure"><span className="coach-panel-followup-title">Hela gruppens översikt</span><span className="coach-panel-dialog-count"><strong>{report.swimmers.length}</strong><small>simmare</small></span><i className="coach-panel-chevron" aria-hidden="true" /></summary><div className="coach-panel-table-wrap"><table><thead><tr><th>Simmare</th><th>Pass</th><th>RPE</th><th>Återkoppling</th><th>Fartkänsla</th><th></th></tr></thead><tbody>{report.swimmers.map((item) => <tr key={item.profileId}><th>{item.emoji} {item.displayName}</th><td>{item.completed}</td><td>{fmt(item.rpe)}</td><td>{item.feedback}</td><td>{item.speedCurrent != null && item.speedPrevious != null ? `${fmt(item.speedPrevious)} → ${fmt(item.speedCurrent)}` : 'För lite data'}</td><td>{onOpenSwimmer && <button type="button" className="text-button" onClick={() => onOpenSwimmer(item.profileId)}>Öppna</button>}</td></tr>)}</tbody></table></div><small>Fartkänsla jämför den valda veckan med föregående kalendervecka och kräver minst två svar i vardera veckan. Det är självskattning, inte ett tävlingsresultat.</small></details></CoachCategorizedCard>
    {renderWeekOverview && !future && <section className="coach-panel-week-overview">{renderWeekOverview({ responses: weekResponses, periodLabel, weekStart, feelingComparison, checkinComparison })}</section>}
    </div>}
  </section>
}
