import { usePendingAction } from './async-button.jsx'
import { useState, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import TrendLineChart from './trend-line-chart.jsx'
import { CHECKIN_FEELINGS as FEELINGS } from '../shared/checkin-scale-icons.js'
import { weekStart, dateKey } from './local-dates.js'
import { HELP_TEXT, HelpTip } from './app-help.jsx'

const ANALYSIS_PERIODS = [
  { key: 'yesterday', label: 'Föregående dag' }, { key: '7', label: '7 dagar' }, { key: 'previous_week', label: 'Förra veckan' },
  { key: 'this_month', label: 'Den här månaden' }, { key: 'previous_month', label: 'Föregående månad' }, { key: '30', label: '30 dagar' }, { key: '90', label: '3 månader' },
]

export function analysisRange(period) {
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === 'yesterday') {
    const start = new Date(today); start.setDate(start.getDate() - 1)
    const previousStart = new Date(start); previousStart.setDate(previousStart.getDate() - 1)
    return { start, end: today, previousStart }
  }
  if (period === 'previous_week') {
    const thisMonday = weekStart(today), end = new Date(thisMonday)
    const start = new Date(end); start.setDate(start.getDate() - 7)
    const previousStart = new Date(start); previousStart.setDate(previousStart.getDate() - 7)
    return { start, end, previousStart }
  }
  if (period === 'this_month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1), end = new Date(today); end.setDate(end.getDate() + 1)
    const previousStart = new Date(start.getFullYear(), start.getMonth() - 1, 1)
    const previousMonthDays = new Date(start.getFullYear(), start.getMonth(), 0).getDate()
    const previousEnd = new Date(previousStart.getFullYear(), previousStart.getMonth(), Math.min(today.getDate(), previousMonthDays))
    return { start, end, previousStart, previousEnd }
  }
  if (period === 'previous_month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1), end = new Date(today.getFullYear(), today.getMonth(), 1)
    const previousStart = new Date(today.getFullYear(), today.getMonth() - 2, 1)
    return { start, end, previousStart }
  }
  const days = Number(period)
  const end = new Date(today); end.setDate(end.getDate() + 1)
  const start = new Date(end); start.setDate(start.getDate() - days)
  const previousStart = new Date(start); previousStart.setDate(previousStart.getDate() - days)
  return { start, end, previousStart }
}

function GroupTrendIndicator({ trend, personal = false }) {
  if (!trend) return null
  const heading = personal ? 'Simmarens riktning' : 'Gruppens riktning'
  const directionHelp = personal ? 'Jämför simmarens skattade känsla och kropp med föregående lika långa period. Minst tre dagar med giltiga värden krävs i båda perioderna. Varje dag väger lika. Gränsen för förändring är 0,2 på skalan 1–5.' : HELP_TEXT['Gruppens riktning']
  const states = {
    up: { arrow: '↗', title: 'Högre rapporterad kropp- och dagskänsla', label: 'Ökar' },
    down: { arrow: '↘', title: 'Lägre rapporterad kropp- och dagskänsla', label: 'Minskar' },
    steady: { arrow: '→', title: 'Liknande rapporterad kropp- och dagskänsla', label: 'Stabilt' },
    mixed: { arrow: '↕', title: 'Blandad utveckling', label: 'Blandat' },
    insufficient: { arrow: '—', title: 'För lite underlag', label: 'För lite underlag' },
  }
  const state = states[trend.state] || states.insufficient
  const continuity = trend.continuity
  const continuityState = states[continuity.state] || states.insufficient
  const volume = trend.volume
  const metersState = states[volume?.meters?.state] || states.insufficient
  const minutesState = states[volume?.minutes?.state] || states.insufficient
  const number = (value) => value == null ? '–' : value.toLocaleString('sv-SE', { maximumFractionDigits: 2 })
  const whole = (value) => value == null ? '–' : Math.round(value).toLocaleString('sv-SE')
  const percent = (value) => value == null ? 'nytt underlag' : `${value > 0 ? '+' : ''}${value} %`
  const delta = (value) => value == null ? 'För lite underlag' : `${value > 0 ? '+' : ''}${number(value)}`
  const date = (value) => new Date(`${value}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })
  const lastDay = (value) => { const day = new Date(`${value}T12:00:00`); day.setDate(day.getDate() - 1); return date(dateKey(day)) }
  return <section className={`group-trend-indicator trend-state-${trend.state}`} aria-label={`${heading} för vald period`}>
    <div className="group-trend-heading">
      <span className="group-trend-direction" tabIndex="0" title={directionHelp} aria-label={`${state.label}. ${directionHelp}`}>{state.arrow}</span>
      <div><p className="eyebrow">{heading} <HelpTip term={heading} /></p><h3>{state.title}</h3><p>{date(trend.periods.start)}–{lastDay(trend.periods.end)} jämfört med {date(trend.periods.previousStart)}–{lastDay(trend.periods.previousEnd)}</p></div>
    </div>
    <div className="group-trend-values">
      <div><span>Känsla <HelpTip term={personal ? 'Simmarens förändring i känsla' : 'Förändring i känsla'} /></span><strong title={HELP_TEXT[personal ? 'Simmarens förändring i känsla' : 'Förändring i känsla']}>{delta(trend.changes.feeling)}</strong><small>{number(trend.previous.metrics.feeling.value)} → {number(trend.current.metrics.feeling.value)} av 5</small></div>
      <div><span>Kroppen <HelpTip term={personal ? 'Simmarens förändring i kroppen' : 'Förändring i kroppen'} /></span><strong title={HELP_TEXT[personal ? 'Simmarens förändring i kroppen' : 'Förändring i kroppen']}>{delta(trend.changes.body)}</strong><small>{number(trend.previous.metrics.body.value)} → {number(trend.current.metrics.body.value)} av 5</small></div>
      <div className={`group-trend-continuity trend-state-${continuity.state}`}><span>Kontinuitet <HelpTip term={personal ? 'Simmarens kontinuitet' : 'Gruppens kontinuitet'} /></span><strong tabIndex="0" title={HELP_TEXT[personal ? 'Simmarens kontinuitet' : 'Gruppens kontinuitet']} aria-label={`${continuityState.label}. ${HELP_TEXT[personal ? 'Simmarens kontinuitet' : 'Gruppens kontinuitet']}`}><span aria-hidden="true">{continuityState.arrow} </span>{continuityState.label}</strong><small>{continuity.state === 'insufficient' ? 'Fler registrerade pass behövs' : `${number(continuity.previous)} → ${number(continuity.current)} pass / simmare / vecka`}</small></div>
    </div>
    {volume && <div className="group-trend-volume">
      <div className={`group-trend-volume-card trend-state-${volume.meters.state}`}><span>Planerade simmeter i gruppen <HelpTip term="Simmeter i Grupptrend" /></span><strong tabIndex="0" title={HELP_TEXT['Simmeter i Grupptrend']}><b aria-hidden="true">{metersState.arrow}</b> {whole(volume.current.metersPerWeek)} m</strong><small>{volume.meters.state === 'insufficient' ? 'Ingen planeringsdata för jämförelseperioderna' : `${whole(volume.previous.metersPerWeek)} → ${whole(volume.current.metersPerWeek)} m / vecka · ${percent(volume.meters.percent)}`}</small></div>
      <div className={`group-trend-volume-card trend-state-${volume.minutes.state}`}><span>Planerad träningstid i gruppen <HelpTip term="Total träningstid i Grupptrend" /></span><strong tabIndex="0" title={HELP_TEXT['Total träningstid i Grupptrend']}><b aria-hidden="true">{minutesState.arrow}</b> {whole(volume.current.minutesPerWeek)} min</strong><small>{volume.minutes.state === 'insufficient' ? 'Ingen planeringsdata för jämförelseperioderna' : `${whole(volume.previous.minutesPerWeek)} → ${whole(volume.current.minutesPerWeek)} min / vecka · ${percent(volume.minutes.percent)}`}</small></div>
      <details className="group-trend-volume-breakdown"><summary>Visa tidsfördelning <HelpTip term="Träningstidens uppdelning" /></summary><p>Vald period · gruppens planerade minuter per vecka</p><div><span>🏊 Simning <strong>{whole(volume.current.minutesByType.swim)} min</strong></span><span>🏋️ Gym <strong>{whole(volume.current.minutesByType.strength)} min</strong></span><span>🤸 Land <strong>{whole(volume.current.minutesByType.dryland)} min</strong></span></div><p>Föregående period · gruppens planerade minuter per vecka</p><div><span>🏊 Simning <strong>{whole(volume.previous.minutesByType.swim)} min</strong></span><span>🏋️ Gym <strong>{whole(volume.previous.minutesByType.strength)} min</strong></span><span>🤸 Land <strong>{whole(volume.previous.minutesByType.dryland)} min</strong></span></div><small>Summan hämtas direkt från planeringen och räknar varje aktivitet en gång. Träningsloggen visar individuell registrering separat.</small><small>Loggens genomsnitt för simmeter per simmare: {whole(volume.registered.current.metersPerSwimmerWeek)} m denna period, {whole(volume.registered.previous.metersPerSwimmerWeek)} m föregående period.</small></details>
    </div>}
    <details className="group-trend-explanation"><summary>Så läser du riktningen <span aria-hidden="true">⌄</span></summary>
      {personal ? <div><p>{directionHelp}</p><p>↗ förbättring, → stabilt, ↘ minskning och ↕ blandad utveckling. Om känsla och kropp går åt motsatta håll visas blandad utveckling.</p><p>Underlag: känsla {trend.current.metrics.feeling.days} / {trend.previous.metrics.feeling.days} dagar, kropp {trend.current.metrics.body.days} / {trend.previous.metrics.body.days} dagar (vald / föregående period).</p><p>Kontinuitet: {continuity.currentPasses} mot {continuity.previousPasses} registrerade simpass. Antalet räknas om till pass per vecka; mer träning är inte automatiskt bättre.</p>{trend.warnings.map((warning) => <p key={warning}>{warning}</p>)}</div> : <div><p>Varje dags genomsnitt väger lika. En förändring på minst 0,2 på skalan 1–5 ger en riktning. Om känsla och kropp förändras åt motsatta håll visas blandad utveckling.</p>
        <p>Varje skattning behöver minst sex giltiga svar i båda perioderna, normalt över minst två dagar. Underlaget ska omfatta minst tre profilkopplade simmare eller sex anonyma svar. En enskild dag kräver också minst sex svar.</p>
        <p>Vald period: {trend.current.responses} svar, varav {trend.current.anonymousResponses} anonyma och {trend.current.linkedSwimmers} profilkopplade simmare. Föregående period: {trend.previous.responses} svar, varav {trend.previous.anonymousResponses} anonyma och {trend.previous.linkedSwimmers} profilkopplade simmare.</p>
        <p>Kontinuitet: {continuity.currentPasses} mot {continuity.previousPasses} registrerade simpass för samma {continuity.swimmers} simmare. Antalet normaliseras per vecka. Skillnader under 0,15 pass per simmare och vecka visas som stabila. Mer träning behöver bedömas mot gruppens planering.</p>
        <p>Volympilarna jämför gruppens planerade simmeter och träningstid per vecka. Förändringar inom ±5 % visas som stabila. Ökad planerad mängd betyder inte automatiskt bättre utveckling; volymen påverkar inte huvudriktningen för känsla och kropp.</p>
        <p>Meter och minuter summeras direkt från planeringen, inklusive simning, styrketräning och landträning. Länkade aktiviteter räknas bara en gång. Värdena beskriver planerad mängd för gruppen, inte faktisk individuell träning. I tidsfördelningen visas även träningsloggens genomsnitt per simmare som ett separat mått.</p>
        {trend.warnings.map((warning) => <p className="group-trend-warning" key={warning}>{warning}</p>)}
      </div>}
    </details>
    {trend.warnings.length > 0 && <p className="group-trend-caveat">Det finns information om underlaget – öppna förklaringen för detaljer.</p>}
  </section>
}

export function AnalysisDashboard({ code, profile, pointInfo, onBack, selfView = false, aiEnabled = true, groupProfiles, includeAnonymous = true }) {
  const [period, setPeriod] = useState('7')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [aiInsight, setAiInsight] = useState(null)
  const [aiCreatedAt, setAiCreatedAt] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const [trainingContext] = useState({ phase: 'normal', minVolume: 30000, maxVolume: 40000 })
  const groupProfileIds = groupProfiles?.map((item) => item.id).sort().join(',')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setData(null); setError(''); setAiInsight(null); setAiCreatedAt(null)
    const range = analysisRange(period)
    if (!profile) {
      const days = Math.round((new Date(`${dateKey(range.end)}T12:00:00Z`) - new Date(`${dateKey(range.start)}T12:00:00Z`)) / 86400000)
      range.previousEnd = new Date(range.start)
      range.previousStart = new Date(range.start); range.previousStart.setDate(range.previousStart.getDate() - days)
    }
    const query = new URLSearchParams({ start: range.start.toISOString(), end: range.end.toISOString(), previousStart: range.previousStart.toISOString(), previousEnd: (range.previousEnd || range.start).toISOString() })
    query.set('period', period)
    if (profile) query.set('profileId', profile.id)
    else if (groupProfileIds !== undefined) { query.set('profileIds', groupProfileIds); query.set('includeAnonymous', String(includeAnonymous)) }
    apiRequest(`/api/analytics?${query}`, code, { signal, retry: Boolean(profile) }).then((nextData) => { if (signal.aborted) return; const safeData = { ...nextData, current: nextData.current || {}, previous: nextData.previous || {}, trend: Array.isArray(nextData.trend) ? nextData.trend : [], workoutAnalysis: nextData.workoutAnalysis || { focuses: [], workload: [] } }; setData(safeData); setAiInsight(safeData.savedInsight?.insight || null); setAiCreatedAt(safeData.savedInsight?.created_at || null) }).catch((nextError) => { if (!signal.aborted) setError(nextError.message) })
    return () => controller.abort()
  }, [code, profile?.id, period, groupProfileIds, includeAnonymous, attempt])
  useEffect(() => {
    if (!data) return undefined
    const card = document.querySelector('.trend-card'); if (!card || card.querySelector('.trend-controls')) return undefined
    const controls = document.createElement('div'); controls.className = 'trend-controls'; controls.innerHTML = '<span>Visa:</span>';
    [['feeling', 'Känsla'], ['body', 'Kropp'], ['rpe', 'RPE'], ['speed', 'Fartkänsla'], ['pass', 'Passet']].forEach(([key, label]) => { const item = document.createElement('label'); const input = document.createElement('input'); input.type = 'checkbox'; input.checked = true; input.addEventListener('change', () => card.classList.toggle(`hide-trend-${key}`, !input.checked)); item.append(input, ` ${label}`); controls.append(item) })
    card.insertBefore(controls, card.firstChild)
    return () => controls.remove()
  }, [data])
  const change = (key) => {
    if (!data?.current || !data?.previous || data.current[key] == null || data.previous[key] == null) return null
    return Number((data.current[key] - data.previous[key]).toFixed(1))
  }
  const createAiInsight = async ({ customInstructions = '', guardrailOverrides = '' } = {}) => {
    if (!data || aiLoading) return
    setAiLoading(true); setAiError('')
    try {
      const label = ANALYSIS_PERIODS.find((item) => item.key === period)?.label || 'vald period'
      const result = await apiRequest('/api/analytics', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ai-insights', periodLabel: label, period, profileId: profile?.id, profileIds: groupProfileIds, includeAnonymous, groupScopeKey: data.groupScopeKey, trainingContext: selfView ? null : trainingContext, customInstructions, guardrailOverrides, data }) })
      setAiInsight(result.insight); setAiCreatedAt(result.createdAt)
    } catch (nextError) { setAiError(nextError.message) } finally { setAiLoading(false) }
  }
  const Metric = ({ title, metric, suffix = '', note }) => { const delta = change(metric); const value = data.current[metric]; return <><article className="analysis-metric"><span>{title} <HelpTip term={title} /></span><strong>{value == null ? '–' : `${value}${suffix}`}</strong>{delta != null && delta !== 0 ? <small className={delta > 0 ? 'up' : 'down'}>{delta > 0 ? '↑' : '↓'} {Math.abs(delta)} mot förra perioden</small> : <small>{note || 'Oförändrat mot förra perioden'}</small>}</article>{metric === 'checkins' && <><WorkoutTrendAnalysis analysis={data.workoutAnalysis} />{!selfView && (!profile || profile.aiAnalysisStatus === 'approved') && <AiInsightCard title={profile ? `AI-analys: ${profile.displayName}` : 'Veckans tränarsammanfattning'} insight={aiInsight} createdAt={aiCreatedAt} loading={aiLoading} error={aiError} onGenerate={createAiInsight} profileSpecific={Boolean(profile && !selfView)} />}{!selfView && profile && profile.aiAnalysisStatus !== 'approved' && <section className="ai-insight-card swimmer-ai-locked"><p className="eyebrow">Personlig AI-analys</p><h2>{profile.aiAnalysisStatus === 'pending' ? 'Godkännande inväntas' : 'Inte aktiverad'}</h2><p>Registrera vårdnadshavarens godkännande under Profilinställningar → AI-stöd på simmarkortet innan du skapar en analys. Ingen personlig analys skapas eller visas för simmaren innan dess.</p></section>}{selfView && profile?.aiAnalysisStatus === 'approved' && <AiInsightCard title="Min personliga analys" insight={aiInsight} createdAt={aiCreatedAt} swimmerView />}{selfView && profile?.aiAnalysisStatus !== 'approved' && <section className="ai-insight-card swimmer-ai-locked"><p className="eyebrow">Personlig analys</p><h2>Inte aktiverad ännu</h2><p>Tränaren kan aktivera en personlig sammanfattning efter godkännande från vårdnadshavare.</p></section>}{profile && !selfView && <GoalCompliance data={data} code={code} profile={profile} />}</>}</> }
  const swimGoal = data?.goalProgress || data?.currentWeekGoal
  const strengthGoal = data?.crossProgress?.strength || data?.currentCrossGoals?.strength
  const drylandGoal = data?.crossProgress?.dryland || data?.currentCrossGoals?.dryland
  const goalNote = (goal) => goal ? `Mål ${goal.expected ?? goal.target} · ${goal.percentage}%` : 'Inget mål för perioden'
  return <section className="analysis-dashboard">{onBack && <button className="back-button inline" onClick={onBack}>← Alla simmare</button>}{profile && <div className="period-heading"><div><p className="eyebrow">Endast svar kopplade till profilen</p><h2>{profile.emoji} {profile.displayName}</h2></div>{pointInfo && <PointProgress info={pointInfo} compact />}</div>}<nav className="analysis-periods">{ANALYSIS_PERIODS.map((item) => <button className={period === item.key ? 'active' : ''} key={item.key} onClick={() => setPeriod(item.key)}>{item.label}</button>)}</nav>{error ? <div role="alert"><p className="form-error">{error}</p><button type="button" className="secondary-button" onClick={() => setAttempt(value => value + 1)}>Försök igen</button></div> : !data ? <section className="empty-period"><span>≈</span><h2>Hämtar statistik…</h2></section> : <>{!selfView && <GroupTrendIndicator trend={profile ? data.swimmerTrend : data.groupTrend} personal={Boolean(profile)} />}<div className="analysis-metrics"><Metric title="Incheckningar" metric="checkins" /><Metric title="Aktiva dagar" metric="activeDays" /><Metric title="Sjukdagar" metric="sickDays" /><Metric title="Vilodagar" metric="restDays" /><Metric title="Känsla" metric="feeling" suffix="/5" /><Metric title="Kroppen" metric="body" suffix="/5" /><Metric title="RPE" metric="rpe" suffix="/10" /><Metric title="Fartkänsla" metric="speedFeeling" suffix="/5" /><Metric title="Passet" metric="passRating" suffix="/5" /> <Metric title="Personbästa" metric="personalBests" note="Nya Tempus-resultat" /></div>{data.privacyLimited && <p className="privacy-limit">🔒 Minst tre gruppsvar behövs för att visa genomsnitt.</p>}<div className="analysis-columns"><section className="coach-card trend-card"><p className="eyebrow">Över tid</p><h2>Träningsupplevelsen över tid</h2>{data.trend.length ? <div className="trend-bars">{data.trend.map((item) => <div key={item.date}><div><i className="feeling-bar" style={{ height: `${(item.feeling || 0) * 18}%` }} title={`Känsla ${item.feeling ?? 'dold'}`} /><i className="body-bar" style={{ height: `${(item.body || 0) * 18}%` }} title={`Kropp ${item.body ?? 'dold'}`} /><i className="rpe-bar" style={{ height: `${(item.rpe || 0) * 9}%` }} title={`RPE ${item.rpe ?? 'dold'}`} /><i className="speed-bar" style={{ height: `${(item.speedFeeling || 0) * 18}%` }} title={`Fartkänsla ${item.speedFeeling ?? 'dold'}`} /><i className="pass-bar" style={{ height: `${(item.passRating || 0) * 18}%` }} title={`Passet ${item.passRating ?? 'dold'}`} /></div><small>{new Date(`${item.date}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</small><b>{item.count}</b></div>)}</div> : <p className="empty">Ingen data under perioden.</p>}<div className="chart-legend"><span><i className="legend-feeling" /> Känsla</span><span><i className="legend-body" /> Kropp</span><span><i className="legend-rpe" /> RPE</span><span><i className="legend-speed" /> Fartkänsla</span><span><i className="legend-pass" /> Passet</span></div></section><section className="coach-card training-summary"><p className="eyebrow">Registrerad träning</p><h2>Genomförda pass</h2><div><p><span>🏊</span><strong>{data.current.swimSessions}</strong><small>Simpass</small><em>{goalNote(swimGoal)}</em></p><p><span>🏋️</span><strong>{data.current.strengthSessions}</strong><small>Styrkepass</small><em>{goalNote(strengthGoal)}</em></p><p><span>🤸</span><strong>{data.current.drylandSessions}</strong><small>Landpass</small><em>{goalNote(drylandGoal)}</em></p></div></section></div>{profile && <section className="coach-card analysis-comments"><p className="eyebrow">Profilsvar</p><h2>Kommentarer under perioden</h2>{data.recent.length ? data.recent.map((item) => <blockquote key={`${item.date}-${item.comment}`}>{FEELINGS[item.feeling - 1]?.emoji} “{item.comment}” <small>{new Date(item.date).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</small></blockquote>) : <p className="empty">Inga profilkopplade kommentarer under perioden.</p>}</section>}</>}</section>
}

function AiAnalysisPeriod({ insight }) {
  if (!insight?.periodLabel) return null
  const start = new Date(`${insight.period?.start}T12:00:00Z`), end = new Date(`${insight.period?.endExclusive}T12:00:00Z`)
  end.setUTCDate(end.getUTCDate() - 1)
  const format = (date) => date.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Stockholm' })
  return <small className="ai-analysis-period">{insight.periodLabel}{Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) ? ` · ${format(start)}–${format(end)}` : ''}</small>
}

function AiDeepFindings({ insight, swimmerView = false }) {
  if (!insight.findings?.length) return null
  const sourceLabels = { checkin: 'Check-in', workout: 'Passunderlag', coach_note: 'Tränarobservation', strength: 'Styrkelogg', competition: 'Tävlingsresultat' }
  const supportLabels = { limited: 'Begränsat underlag', moderate: 'Visst stöd', strong: 'Tydligt återkommande stöd' }
  return <details className="ai-deep-findings"><summary>Fördjupning · {insight.findings.length} fynd <span>Belägg och uppföljning</span></summary><div className="ai-finding-list">{insight.findings.map((finding, index) => <article key={`${index}-${finding.title}`}><div className="ai-finding-heading"><h3>{finding.title}</h3><span>{finding.kind === 'pattern' ? supportLabels[finding.confidence] || 'Begränsat underlag' : 'Enskild observation'}</span></div><p>{finding.observation}</p>{finding.hypothesis && <div><strong>Möjlig förklaring</strong><p>{finding.hypothesis}</p></div>}{finding.alternativeExplanation && <div><strong>Alternativ att överväga</strong><p>{finding.alternativeExplanation}</p></div>}<details className="ai-finding-evidence"><summary>Visa belägg · {finding.evidence?.length || 0} källor</summary><ul>{(finding.evidence || []).map((row) => <li key={row.id}><strong>{row.date} · {sourceLabels[row.source] || 'Underlag'}</strong><p>{swimmerView && row.source === 'coach_note' ? 'Tränarens dokumenterade observation.' : row.text}</p></li>)}</ul></details>{finding.followUp && <div className="ai-finding-followup"><strong>Följ upp</strong><p>{finding.followUp}</p></div>}</article>)}</div></details>
}

function LegacyAiInsightCard({ title = 'Veckans tränarsammanfattning', insight, createdAt, loading, error, onGenerate, swimmerView = false, profileSpecific = false }) {
  if (title === 'Veckans tränarsammanfattning') title = 'Tränarsammanfattning för vald period'
  const [expanded, setExpanded] = useState(false)
  const [customPrompt, setCustomPrompt] = useState('')
  const [guardrailOverrides, setGuardrailOverrides] = useState('')
  return <section className={`ai-insight-card${expanded ? ' expanded' : ''}`}><div className="ai-insight-header"><div><p className="eyebrow">{swimmerView ? 'Din personliga analys' : 'AI-stöd för tränaren'}</p><h2>{title}</h2><AiAnalysisPeriod insight={insight} />{createdAt && <small>Senast skapad {new Date(createdAt).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' })}</small>}</div><div className="ai-insight-actions">{insight && <button type="button" className="ai-expand-button" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Minimera ↑' : 'Visa hela analysen ↓'}</button>}{onGenerate && <button aria-busy={loading} className={`secondary-button${loading ? ' ai-working' : ''}`} onClick={() => onGenerate({ customInstructions: customPrompt, guardrailOverrides })} disabled={loading}>{loading ? 'Analyserar…' : profileSpecific ? (insight ? 'Uppdatera analys för simmaren' : 'Skapa analys för simmaren') : insight ? 'Skapa ny analys' : 'Skapa analys'}</button>}</div></div>{profileSpecific && onGenerate && <p className="settings-help">Analysen tar med simmarens svar och kommentarer, tränings- och styrkeloggar, tävlingsresultat, mål och personliga tränaranteckningar för perioden. Äldre data sammanfattas. Privata meddelanden och andra simmares uppgifter ingår inte. Analysen skapas först när tränaren väljer knappen ovan; det kan använda AI-kvoten.</p>}{onGenerate && <><details className="ai-prompt-editor"><summary>🎛️ Anpassa analysens instruktion</summary><p>Beskriv vad tränaren vill att modellen fokuserar extra på.</p><textarea maxLength={2000} value={customPrompt} onChange={(event) => setCustomPrompt(event.target.value)} placeholder="Exempel: Fokusera extra på om lägre mängd verkar sammanfalla med bättre fartkänsla inför tävlingen." /></details><details className="ai-prompt-editor ai-guardrail-editor"><summary>⚙️ Redigera tillfälliga skyddsregler</summary><p>Dessa regler ersätter analysens mjuka standardinstruktioner för nästa körning och sparas inte. Tekniska minimikrav för säkerhet, dataskydd och giltig JSON ligger alltid kvar i backend.</p><textarea maxLength={2000} value={guardrailOverrides} onChange={(event) => setGuardrailOverrides(event.target.value)} placeholder="Exempel: Skriv ett längre resonemang, jämför senaste tre passen och prioritera fartkänsla." /></details></>}{error && <p className="form-error">{error}</p>}{insight ? <div className="ai-insight-body"><p>{insight.summary}</p>{insight.positives?.length > 0 && <div><strong>Det ser bra ut</strong>{insight.positives.map((item) => <span key={item}>✓ {item}</span>)}</div>}{insight.attention?.length > 0 && <div><strong>Följ upp</strong>{insight.attention.map((item) => <span key={item}>! {item}</span>)}</div>}{insight.limitations?.length > 0 && <small>Begränsningar: {insight.limitations.join(' · ')}</small>}</div> : <p className="ai-insight-empty">Ingen sparad analys för den valda perioden ännu.</p>}{insight && <AiDeepFindings insight={insight} swimmerView={swimmerView} />}</section>
}

const DEFAULT_AI_PROMPT_DISPLAY = `Du är ett försiktigt och noggrant analysstöd för simtränare. Analysera endast den data som skickas med och skriv på svenska.

• Beskriv datagrundens storlek, periodens volym och antal pass.
• Leta efter riktning över tid och jämför tidigare och senaste del av perioden.
• Jämför passinriktning med upplevd känsla, kropp, RPE, fartkänsla, temperatur och passbetyg.
• Beskriv möjliga samband som hypoteser – skriv ”samvarierar med” eller ”kan vara värt att undersöka”, aldrig ”beror på” utan tydligt stöd.
• Sjukdagar och vilodagar ska beskrivas neutralt. Dra aldrig medicinska slutsatser.
• Om underlaget är litet eller saknar svar ska det anges tydligt.
• Hitta inte på orsaker, värden, träningspass eller rekommendationer som inte stöds av underlaget.
• Tränarens dokumentation får användas som kontext, men observationer och tolkningar ska hållas isär.
• I personlig analys: leta efter positiva motexempel och skillnader mellan likvärdiga pass. Skilj en stark enskild prestation från återkommande mönster.
• Redovisa belägg med datum, möjliga och alternativa förklaringar samt konkret uppföljning i en fördjupning.
• Koppla inte samma dagsvar till både morgon- och eftermiddagspass. Oklara passkopplingar ska redovisas.
• Returnera en kort, konkret och evidensnära sammanfattning på svenska.`

function AiInsightCard(props) {
  return <div className="ai-insight-with-prompt"><LegacyAiInsightCard {...props} />{props.onGenerate && <details className="ai-prompt-editor ai-default-prompt"><summary>👁 Visa standardprompt</summary><p>Detta är grundinstruktionerna. Periodens statistik, träningspass, dokumentation och eventuella extra instruktioner läggs till separat när analysen skapas.</p><pre>{DEFAULT_AI_PROMPT_DISPLAY}</pre></details>}</div>
}

function WorkoutTrendAnalysis({ analysis }) {
  if (!analysis?.focuses?.length && !analysis?.workload?.length && !analysis?.trend?.length && !analysis?.meterDays?.length) return null
  return <section className="workout-trend-analysis"><div className="workout-trend-heading"><div><p className="eyebrow">Passens innehåll och upplevelse</p><h2>Hur passen upplevs</h2></div><small>{analysis.personal ? 'Dagsfeedback används bara vid entydig passkoppling' : 'Inriktning jämförs med simmarnas svar'}</small></div>{analysis.basis && <p className="settings-help">{analysis.basis}</p>}{(analysis.trend?.length > 0 || analysis.meterDays?.length > 0) && <TrendLineChart items={analysis.trend || []} range={analysis.range} meterDays={analysis.meterDays} />}{analysis.focuses?.length > 0 && <div className="workout-focus-list">{analysis.focuses.map((item) => <article key={item.focus}><div><strong>{item.label}</strong><small>{item.workouts} {analysis.personal ? 'registrerade simpass' : 'planerade pass'}{item.sessions > item.workouts ? ` · ${item.sessions} registrerade pass` : ''}{item.distance ? ` · ${item.distance.toLocaleString('sv-SE')} m` : ''}{item.duration ? ` · ${item.duration} min` : ''}</small></div><div className="workout-focus-metrics"><span>{item.rpe == null ? '–' : `RPE ${item.rpe}${item.rpeSpread != null ? ` ±${item.rpeSpread}` : ''}`}</span><span>{item.feeling == null ? '–' : `Känsla ${item.feeling}/5`}</span><span>{item.speedFeeling == null ? '–' : `Fart ${item.speedFeeling}/5`}</span><span>{item.temperature == null ? '–' : `Temp ${item.temperature}/5`}</span><span>{item.passRating == null ? '–' : `Pass ${item.passRating}/5`}</span></div></article>)}</div>}{analysis.workload?.length > 0 && <div className="workload-trend"><p className="eyebrow">Mängd över tid</p>{analysis.workload.map((item) => <div key={item.weekStart}><span>{new Date(`${item.weekStart}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</span><b>{item.distance ? `${item.distance.toLocaleString('sv-SE')} m` : '–'}</b><small>{item.duration ? `${item.duration} min` : 'Ingen tidsdata'} · {item.workouts} pass</small></div>)}</div>}</section>
}

function GoalCompliance({ data, code, profile }) {
  const submission = usePendingAction()
  const [targets, setTargets] = useState({ strengthTarget: 3, drylandTarget: 3 })
  const [scheduled, setScheduled] = useState(null)
  useEffect(() => { apiRequest('/api/training', code).then((training) => { const latest = training.crossGoals?.filter((goal) => goal.profileId === profile.id).sort((a, b) => b.startDate.localeCompare(a.startDate))[0]; if (latest) { setTargets({ strengthTarget: latest.strengthTarget, drylandTarget: latest.drylandTarget }); setScheduled(latest) } }).catch(() => {}) }, [code, profile.id])
  const save = async (event) => { event.preventDefault(); try { const result = await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'cross-goals', profileId: profile.id, ...targets, strengthTarget: Number(targets.strengthTarget), drylandTarget: Number(targets.drylandTarget) }) }); setScheduled({ ...targets, startDate: result.startDate }); window.alert(`Målen börjar gälla ${result.startDate}.`) } catch (error) { window.alert(error.message) } }
  return <section className="goal-compliance"><div className="goal-compliance-title"><p className="eyebrow">Överenskomna träningspass</p><strong>Uppföljning för vald period</strong><small>Genomförda pass jämförs med veckomålet.</small></div>
    {data.currentWeekGoal && <GoalProgressBlock title="Pågående vecka · simning" completed={data.currentWeekGoal.completed} target={data.currentWeekGoal.target} percentage={data.currentWeekGoal.percentage} detail={data.currentWeekGoal.remaining ? `${data.currentWeekGoal.remaining} pass kvar enligt överenskommelsen` : 'Veckomålet är uppnått'} />}
    {data.goalProgress && <GoalProgressBlock title="Avslutade veckor · simning" completed={data.goalProgress.completed} target={data.goalProgress.expected} percentage={data.goalProgress.percentage} detail={`Målet nåddes ${data.goalProgress.weeksReached} av ${data.goalProgress.weeksCount} veckor · ${Math.max(0, data.goalProgress.expected - data.goalProgress.completed)} pass under mål`} />}
    {data.currentCrossGoals?.strength?.target > 0 && <GoalProgressBlock title="Pågående vecka · styrka" completed={data.currentCrossGoals.strength.completed} target={data.currentCrossGoals.strength.target} percentage={data.currentCrossGoals.strength.percentage} detail={`${data.currentCrossGoals.strength.remaining} pass kvar`} />}
    {data.currentCrossGoals?.dryland?.target > 0 && <GoalProgressBlock title="Pågående vecka · landträning" completed={data.currentCrossGoals.dryland.completed} target={data.currentCrossGoals.dryland.target} percentage={data.currentCrossGoals.dryland.percentage} detail={`${data.currentCrossGoals.dryland.remaining} pass kvar`} />}
    {data.crossProgress?.strength && <GoalProgressBlock title="Vald period · styrka" completed={data.crossProgress.strength.completed} target={data.crossProgress.strength.expected} percentage={data.crossProgress.strength.percentage} detail={`Målet nåddes ${data.crossProgress.strength.weeksReached} av ${data.crossProgress.strength.weeksCount} veckor · ${Math.max(0, data.crossProgress.strength.expected - data.crossProgress.strength.completed)} pass under mål`} />}
    {data.crossProgress?.dryland && <GoalProgressBlock title="Vald period · landträning" completed={data.crossProgress.dryland.completed} target={data.crossProgress.dryland.expected} percentage={data.crossProgress.dryland.percentage} detail={`Målet nåddes ${data.crossProgress.dryland.weeksReached} av ${data.crossProgress.dryland.weeksCount} veckor · ${Math.max(0, data.crossProgress.dryland.expected - data.crossProgress.dryland.completed)} pass under mål`} />}
    <form onSubmit={event => submission.run(save, event)}><p className="eyebrow">Simning, landträning och styrka</p><label>Styrkepass / vecka<input type="number" min="0" max="7" value={targets.strengthTarget} onChange={(event) => setTargets({ ...targets, strengthTarget: event.target.value })} /></label><label>Landträningar / vecka<input type="number" min="0" max="7" value={targets.drylandTarget} onChange={(event) => setTargets({ ...targets, drylandTarget: event.target.value })} /></label><button disabled={submission.pending} aria-busy={submission.pending}>{submission.pending ? 'Sparar…' : <>Spara från nästa måndag</>}</button><small>Simmaren anger sitt eget simmål under Mina mål. Förslag: landträning mån/ons/fre · styrka tis/tor/sön.</small>{scheduled && <small>Senast planerat: {scheduled.strengthTarget} styrka + {scheduled.drylandTarget} land från {scheduled.startDate}</small>}</form>
  </section>
}

function GoalProgressBlock({ title, completed, target, percentage, detail }) {
  return <div><p className="eyebrow">{title}</p><strong>{completed} av {target} pass · {percentage}%</strong><span><i style={{ width: `${Math.min(100, percentage)}%` }} /></span><small>{detail}</small></div>
}

function PointProgress({ info, compact = false }) {
  if (!info?.level) return null
  const range = info.next ? info.next.minPoints - info.level.minPoints : 1
  const progress = info.next ? ((info.total - info.level.minPoints) / range) * 100 : 100
  return <div className={`point-progress ${compact ? 'compact' : ''}`}><div><strong>{info.level.emoji} {info.level.name}</strong><b>{info.total} poäng</b></div><span><i style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} /></span><small>{info.next ? `${info.next.remaining} poäng kvar till ${info.next.name}` : 'Högsta nivån är nådd'}</small></div>
}
