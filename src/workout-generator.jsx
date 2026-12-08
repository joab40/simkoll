import React from 'react'
import WorkoutInnovationSlider from './workout-innovation-slider.jsx'
import './workout-generation-progress.css'

const feedbackNumber = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const feedbackMetrics = [['pass', 'Passbetyg', 5], ['setup', 'Upplägg', 5], ['rpe', 'RPE', 10]]

export function workoutFeedbackLabel(feedback, dayFeedback) {
  const hasMetrics = summary => feedbackMetrics.some(([key]) => Number.isFinite(summary?.[key]))
  const forDay = !hasMetrics(feedback) && hasMetrics(dayFeedback)
  const summary = forDay ? dayFeedback : feedback
  const metrics = feedbackMetrics
    .filter(([key]) => Number.isFinite(summary?.[key]))
    .map(([key, label, max]) => {
      const count = summary[`${key}Responses`]
      const sample = Number.isInteger(count) && count < summary.responses ? ` (${count} svar)` : ''
      return `${label} ${feedbackNumber.format(summary[key])}/${max}${sample}`
    })
  if (!metrics.length) return 'Inga betyg eller RPE'
  return [
    forDay ? 'Omdömen för dagen' : '',
    ...metrics,
    summary.responses ? `${summary.responses} svar` : '',
  ].filter(Boolean).join(' · ')
}

export function WorkoutGenerationButtonContent({ generating, idleLabel = 'Skapa passförslag →' }) {
  return <span className="workout-generation-button-content">{generating && <span className="workout-generation-spinner" aria-hidden="true" />}<span>{generating ? 'Skapar passförslag…' : idleLabel}</span></span>
}

export default function WorkoutGenerator({ generator, setGenerator, generating, focuses, onSubmit, onClose }) {
  const update = (key, value) => setGenerator((current) => ({ ...current, [key]: value }))
  return <form className="workout-generator coach-card" onSubmit={onSubmit}>
    <div className="workout-picker-head">
      <div><p className="eyebrow">Bygg från passbiblioteket</p><h3>Skapa ett redigerbart passförslag</h3></div>
      <button type="button" className="text-button" disabled={generating} onClick={onClose}>Stäng</button>
    </div>
    <p className="settings-help">Välj hur nära biblioteket förslaget ska ligga. Relevanta pass med höga betyg prioriteras; RPE hjälper till att matcha belastningen.</p>
    <WorkoutInnovationSlider value={generator.innovationLevel} disabled={generating} onChange={(value) => update('innovationLevel', value)} />
    <div className="workout-generator-grid">
      <label>Huvudinriktning<select disabled={generating} value={generator.focus} onChange={(event) => update('focus', event.target.value)}>{focuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label>Distans<select disabled={generating} value={generator.distanceMeters} onChange={(event) => update('distanceMeters', Number(event.target.value))}>{[2000, 2500, 3000, 3500, 4000, 4500, 5000, 6000, 7000].map((value) => <option value={value} key={value}>{value.toLocaleString('sv-SE')} m</option>)}</select></label>
      <label>Tidsåtgång<select disabled={generating} value={generator.durationMinutes} onChange={(event) => update('durationMinutes', Number(event.target.value))}><option value="60">1 timme</option><option value="75">1 timme 15 min</option><option value="90">1,5 timmar</option><option value="120">2 timmar</option></select></label>
      <label>Mål-RPE<select disabled={generating} value={generator.rpe} onChange={(event) => update('rpe', event.target.value)}><option value="4–5">4–5 · lugnt</option><option value="5–6">5–6 · medel</option><option value="6–7">6–7 · standard</option><option value="7–8">7–8 · hårt</option></select></label>
    </div>
    <label className="workout-generator-request">Frivilligt önskemål<textarea disabled={generating} maxLength={300} rows={2} placeholder="Till exempel: lägg gärna in en huvudserie med 3 × 500 m" value={generator.request} onChange={(event) => update('request', event.target.value)} /><small>Önskemålet vägs in som en preferens. Passbetyg, RPE, distans och tidsåtgång styr fortfarande helheten.</small></label>
    <fieldset disabled={generating} className="workout-groups"><legend>Passet gäller för</legend><div>{[['ungdom_orange', 'Ungdom Orange'], ['ungdom_svart', 'Ungdom Svart'], ['junior', 'Junior']].map(([value, label]) => <label key={value}><input type="checkbox" checked={generator.groups.includes(value)} onChange={(event) => update('groups', event.target.checked ? [...generator.groups, value] : generator.groups.filter((item) => item !== value))} />{label}</label>)}</div></fieldset>
    <button className={`primary-button workout-generation-button${generating ? ' is-generating' : ''}`} type="submit" aria-busy={generating} disabled={generating || !generator.groups.length}><WorkoutGenerationButtonContent generating={generating} /></button>
    <p className="workout-generation-status" role="status" aria-live="polite">{generating ? 'AI arbetar med ditt utkast. Det kan ta en stund – inget publiceras automatiskt.' : ''}</p>
  </form>
}

export function WorkoutGenerationResult({ result }) {
  return <section className="workout-generator-result" aria-label="Underlag för passförslaget">
    <strong role="status">✓ Utkast klart · {result.mode}</strong>
    {result.sources?.length ? <div>
      <strong>Pass som användes</strong>
      <ul className="workout-generation-sources">{result.sources.map(source => <li key={source.number}>
        <strong>{source.title}</strong>
        <small>{[source.date, workoutFeedbackLabel(source.feedback)].filter(Boolean).join(' · ')}</small>
      </li>)}</ul>
    </div> : <p>Inga bibliotekspass användes.</p>}
    <p><b>Nytt/anpassat:</b> {result.changes}</p>
    <small>{result.model} · Inte publicerat. Granska serier, totalsumma och intervall innan du sparar.</small>
  </section>
}
