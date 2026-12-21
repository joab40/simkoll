import React, { useState } from 'react'
import { AnswerText } from './assistant-reply.jsx'
import { AssistantDataSize, AssistantUsage } from './assistant-usage.jsx'
import { SWIMMER_ASSISTANT_CATEGORIES, swimmerAssistantRequestBytes } from '../shared/swimmer-assistant.js'

const labels = {
  speedFeeling: 'Fartkänsla', sRpeKnownPart: 'Känd belastning', loadReports: 'Belastningssvar',
  completeLoadReports: 'Fullständiga svar', estimatedTimeReports: 'Uppskattade tider', sourceIds: 'Källor',
  targetDate: 'Måldatum', priority: 'Prioritet', title: 'Namn', feeling: 'Dagskänsla', body: 'Kroppskänsla', energy: 'Energi', rpe: 'RPE', sRpe: 'sRPE, belastningspoäng', activity: 'Aktivitet', slot: 'Passval', submittedAt: 'Inskickat', status: 'Status', value: 'Värde', scale: 'Skala', text: 'Text', reportedMinutes: 'Rapporterade minuter', estimatedMinutes: 'Uppskattade minuter', reportedMeters: 'Rapporterade meter', estimatedMeters: 'Uppskattade meter', basis: 'Underlag och begränsning', timeSource: 'Tidskälla', event: 'Gren', pool: 'Bassäng', swim_time: 'Tid', date_precision: 'Datumnoggrannhet', result_year: 'Årtal', result_time: 'Tid i hundradelar', source: 'Källa', competition_name: 'Tävling', note: 'Anteckning', notes: 'Anteckningar' }

function fieldValue(value) {
  if (value == null) return 'Saknas'
  if (typeof value === 'boolean') return value ? 'Ja' : 'Nej'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}

function Evidence({ source, daily }) {
  const { date, ...metrics } = source
  return <article className="swimmer-ai-evidence">
    {!daily && <strong>{source.id} · {source.label}</strong>}
    <small>{date || 'Exakt datum saknas'}</small>
    <dl>{Object.entries(daily ? metrics : source.data).map(([key, value]) => <div key={key}>
      <dt>{labels[key] || key}</dt>
      <dd>{fieldValue(value)}</dd>
    </div>)}</dl>
  </article>
}

// A full season can contain thousands of source records. Only build the
// requested pages in the DOM, keeping the complete reviewed context intact.
function EvidenceList({ rows, daily = false }) {
  const [limit, setLimit] = useState(20)
  return <>
    {rows.slice(0, limit).map(row => <Evidence key={row.id || row.date} source={row} daily={daily} />)}
    {rows.length > limit && <button type="button" onClick={() => setLimit(limit + 20)}>
      Visa fler · {rows.length - limit} kvar
    </button>}
  </>
}

function Disclosure({ title, children, className = '' }) {
  const [open, setOpen] = useState(false)
  return <details className={className} onToggle={event => {
    if (event.target === event.currentTarget) setOpen(event.currentTarget.open)
  }}>
    <summary>{title}</summary>
    {open && children}
  </details>
}

function CategorySources({ category, sources }) {
  const sensitive = SWIMMER_ASSISTANT_CATEGORIES.find(item => item.key === category.key)?.sensitive
  const label = <>{category.label} · {category.records}{sensitive && <small>Granska extra noga</small>}</>
  if (!category.records) return <div className="swimmer-ai-empty">{label}</div>
  return <Disclosure title={label}>
    <EvidenceList rows={sources.filter(row => row.category === category.key)} />
  </Disclosure>
}

function ReviewSize({ preview, history, question }) {
  const bytes = swimmerAssistantRequestBytes(preview.wireContext, history, question, preview.requestEnvelopeBytes)
  return <AssistantDataSize sizes={preview.sizes} requestBytes={bytes} packing={preview.packing} budget={preview.budget} />
}

export function ReviewedSources({ preview, history, question }) {
  const { sources, selection, categories, warnings, daily, limitations } = preview.context
  return <>
    <div className="swimmer-ai-facts">
      <strong>{selection.period === 'all' ? 'All historik till ' + selection.end : selection.start + ' – ' + selection.end}</strong>
      <span>{preview.model}{preview.token && ' · Granskningen gäller i ' + preview.expiresInMinutes + ' min'}</span>
    </div>
    {warnings.map((warning, index) => <p key={index} className="swimmer-ai-warning">{warning}</p>)}
    <div className="swimmer-ai-sources">
      <Disclosure title={<>Källor per kategori · {sources.length} {sources.length === 1 ? 'post' : 'poster'}
        <span className="swimmer-ai-scope">{categories.map(item => item.label).join(' · ')}</span>
      </>}>
        {categories.map(category => <CategorySources key={category.key} category={category} sources={sources} />)}
      </Disclosure>
      <Disclosure title="Dagsvärden och begränsningar">
        <ul>{limitations.map((item, index) => <li key={index}>{item}</li>)}</ul>
        <EvidenceList rows={daily} daily />
      </Disclosure>
      {preview.sizes && <Disclosure title="Datamängd och modellgränser">
        <ReviewSize preview={preview} history={history} question={question} />
      </Disclosure>}
    </div>
  </>
}

function Finding({ finding, sources }) {
  const refs = finding.sourceIds.map(id => sources.get(id)).filter(Boolean)
  return <div className="swimmer-ai-finding">
    <AnswerText text={finding.text} />
    {!!refs.length && <Disclosure title={refs.length === 1 ? 'Visa källa · ' + refs[0].id : 'Visa källor (' + refs.length + ')'}>
      <EvidenceList rows={refs} />
    </Disclosure>}
  </div>
}

export function SwimmerAnswer({ message, sources }) {
  const { question, reply, telemetry, model } = message
  return <article className="swimmer-ai-turn">
    <p className="chat-sent">{question}</p>
    <div className="chat-reply">
      <Finding finding={reply.answer} sources={sources} />
      {!!reply.observations.length && <h3>Observationer</h3>}
      {reply.observations.map((item, index) => <Finding key={index} finding={item} sources={sources} />)}
      {!!reply.interpretations.length && <h3>Möjliga tolkningar</h3>}
      {reply.interpretations.map((item, index) => <Finding key={index} finding={item} sources={sources} />)}
      {!!reply.limitations.length && <>
        <h3>Att tänka på</h3>
        <ul>{reply.limitations.map((text, index) => <li key={index}>{text}</li>)}</ul>
      </>}
    </div>
    {telemetry && <Disclosure className="swimmer-ai-cost" title="Kostnad och användning">
      <AssistantUsage telemetry={telemetry} model={model} />
    </Disclosure>}
  </article>
}
