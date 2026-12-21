import React from 'react'
import { answerBlocks, emphasizedParts } from './assistant-text.js'

function formatted(text) {
  return emphasizedParts(text).map((part, index) => index % 2 ? <strong key={index}>{part}</strong> : part)
}

export function AnswerText({ text }) {
  return answerBlocks(text).map(({ type, lines, start }, index) => {
    if (type === 'heading') return <h3 key={index}>{formatted(lines[0])}</h3>
    if (type === 'p') return <p key={index}>{formatted(lines.join('\n'))}</p>
    const List = type
    return <List key={index} start={start}>{lines.map((line, i) => <li key={i}>{formatted(line)}</li>)}</List>
  })
}

const dateFormat = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })
const sourceLabels = { tempus: 'Tempus', manual: 'Manuellt tillagda tider', unknown: 'Tider utan angiven källa' }

function RecordTable({ source, records }) {
  const pools = [25, 50].filter(pool => records.some(row => row.pool === pool))
  const events = [...new Set(records.map(row => row.event))]
  return <section className={'chat-records pools-' + pools.length} aria-label={sourceLabels[source]}>
    <div className="chat-record-head">
      <strong>{sourceLabels[source]}</strong>
      {pools.map(pool => <span key={pool}>{pool} m<span className="chat-sr"> bassäng</span></span>)}
    </div>
    {events.map(event => {
      const rows = records.filter(row => row.event === event)
      return <details key={event}>
        <summary>
          <span>{event}</span>
          {pools.map(pool => <b key={pool}><span className="chat-sr">{pool} m bassäng </span>{rows.find(row => row.pool === pool)?.time || '–'}</b>)}
          <svg width="14" height="14" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        </summary>
        {rows.map(row => <p key={row.pool}>
          <b>{row.pool} m</b> · {row.competition || 'Tävling saknas'} · {row.date ? dateFormat.format(new Date(row.date + 'T12:00:00')) : row.year || 'Datum saknas'}
        </p>)}
      </details>
    })}
  </section>
}

function CoachReport({ report, coach, ask, busy }) {
  const { title, counts, rows, note } = report
  return <section className="chat-report" aria-label="Gruppöversikt">
    {counts ? <div className="chat-counts">
      <div><strong>{counts.checked} <span>av {counts.total}</span></strong>Incheckade</div>
      <div><strong>{counts.done}</strong>Rapporterat träning</div>
    </div> : <h3>{title}</h3>}
    {rows.filter(row => coach.allowed(row.key)).map(row => <button key={row.key} type="button" disabled={busy}
      onClick={() => ask(row.label, row.key)}>
      {row.headline}
      <svg width="16" height="16" aria-hidden="true" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
    </button>)}
    {note && <small>{note}</small>}
  </section>
}

export default function AssistantReply({ message, coach, ask, busy }) {
  const { leader, stamp, text, pending, records } = message
  return <>
    {leader && <div className="assistant-leader">
      <small>{leader.title} · {leader.weekStart ? 'Vecka från ' + leader.weekStart : 'Genom tiderna'}</small>
      <strong>🏆 {leader.name} · {leader.leaderResult}</strong>
    </div>}
    {stamp && <small className="coach-brief-stamp">{stamp}</small>}
    {coach && message.private && message.report
      ? <CoachReport report={message.report} coach={coach} ask={ask} busy={busy} />
      : records?.length ? <>
      <h3>{text}</h3>
      <small>Tryck på en gren för att se tävling och datum.</small>
      {Object.keys(sourceLabels).map(source => {
        const rows = records.filter(row => row.source === source)
        return rows.length ? <RecordTable key={source} source={source} records={rows} /> : null
      })}
    </> : <AnswerText text={text} />}
    {pending && <small>Tar fram ett AI-förslag…</small>}
    {message.suggestion && <div className="chat-suggestion">
      <strong>AI-förslag</strong>
      <p>{message.suggestion.reflection}</p>
      <p>{message.suggestion.question}</p>
    </div>}
    {message.suggestion === null && <small>AI-förslag saknas just nu.</small>}
  </>
}
