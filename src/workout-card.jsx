import React, { useState } from 'react'
import { WORKOUT_FOCUSES } from '../shared/workout-focuses.js'
import { parseWorkoutContent, WORKOUT_STROKE_ABBREVIATIONS } from '../shared/workout-content.js'
import { workoutStartLabel } from '../shared/workout-start.js'

export default function WorkoutCard({ workout, locked, followUpDate, onFollowUp, initiallyExpanded = false }) {
  const [expanded, setExpanded] = useState(initiallyExpanded)
  const workouts = (Array.isArray(workout) ? workout : workout ? [workout] : []).filter(Boolean)
  if (!workouts.length && !locked) return <section className="workout-card workout-empty">
    <h2><span aria-hidden="true">🏊</span>Dagens pass</h2>
    <p>Inget publicerat ännu</p>
  </section>
  return (
    <section className="workout-card">
      <div className="workout-label"><span>🏊</span><div><h2>Dagens pass</h2></div>{workouts.length > 0 && !locked && <button type="button" className="workout-expand-button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? 'Dölj ↑' : 'Visa pass ↓'}</button>}</div>
      {locked && followUpDate ? <div className="locked-workout workout-follow-up">
        <span aria-hidden="true">🔒</span><div>
          <strong>Du checkade in före träningen igår</strong>
          <small>Vi saknar svaret efteråt. Berätta om du tränade, vilade eller var sjuk.</small>
          <button type="button" className="secondary-button" onClick={() => onFollowUp(followUpDate)}>Följ upp gårdagens pass →</button>
          {workouts.map(item => <article className="workout-day-item" key={item.id}><h3>{item.title}</h3><WorkoutMeta workout={item} /></article>)}
        </div>
      </div> : locked ? <div className="locked-workout"><span>🔒</span><div><strong>Checka in för att se passet</strong><small>Du kan fortfarande välja att svara anonymt.</small></div></div> : <div className="workout-body">{workouts.map((item) => <article className="workout-day-item" key={item.id}><h3>{item.title}</h3><WorkoutMeta workout={item} />{expanded && <><WorkoutContent content={item.content} />{item.note && <aside><strong>Kommentar från tränaren</strong>{item.note}</aside>}</>}</article>)}</div>}
    </section>
  )
}

const swimStrokeIcons = [
  [/\b(?:ben|bensim|benspark|frisimben|ryggsimben|bröstsimben|fjärilsimben)\b/i, '🦵'],
  [/\b(?:medley|im)\b/i, '↻'], [/\b(?:ryggsim|rygg|bk)\b/i, '⇡'], [/\b(?:bröstsim|bröst|br)\b/i, '◇'],
  [/\b(?:fjärilsim|fjäril|fl)\b/i, '≈'], [/\b(?:frisim|fr)\b/i, '🏊'],
]
const strokeCodes = new RegExp('\\b(' + Object.keys(WORKOUT_STROKE_ABBREVIATIONS).join('|') + ')\\b', 'g')

export function WorkoutContent({ content, stepIcons = false, collapseNotes = false }) {
  const rows = parseWorkoutContent(content)
  if (!rows.length) return null
  const usedCodes = stepIcons ? [] : [...new Set(String(content).match(strokeCodes) || [])]
  return <div className="workout-content">
    <WorkoutRows rows={rows} stepIcons={stepIcons} collapseNotes={collapseNotes} />
    {usedCodes.length > 0 && <small className="workout-stroke-key">{usedCodes.map(code => code + ' ' + WORKOUT_STROKE_ABBREVIATIONS[code]).join(' · ')}</small>}
  </div>
}

function WorkoutRows({ rows, insideRepeat = false, stepIcons, collapseNotes }) {
  return rows.map((row, index) => {
    if (row.type === 'heading') return <h4 key={index}>{row.text}</h4>
    if (row.type === 'note') {
      if (!collapseNotes) return <p key={index} className="workout-note">{row.text}</p>
      if (rows[index - 1]?.type === 'note') return null
      let end = index + 1
      while (rows[end]?.type === 'note') end++
      return <details key={index} className="workout-notes">
        <summary>{end - index === 1 ? 'Visa kommentar' : `Visa kommentarer (${end - index})`}</summary>
        {rows.slice(index, end).map((note, noteIndex) => <p key={noteIndex} className="workout-note">{note.text}</p>)}
      </details>
    }
    if (row.type === 'repeat') {
      return <div key={index} className="workout-repeat" role="group" aria-label={`Upprepas ${row.count} gånger`}>
        <div className="workout-repeat-header">
          <strong aria-hidden="true">{row.count} ×</strong>
          {row.start && <span className="workout-set-time">{workoutStartLabel(row.start)}</span>}
        </div>
        <div className="workout-repeat-rows"><WorkoutRows rows={row.rows} insideRepeat stepIcons={stepIcons} collapseNotes={collapseNotes} /></div>
        {(row.closingText || row.closingStart) && <div className="workout-repeat-footer">
          <span className="workout-set-main">{row.closingText}</span>
          {row.closingStart && <span className="workout-set-time">{workoutStartLabel(row.closingStart)}</span>}
        </div>}
      </div>
    }
    return <div key={index} className={`workout-set${row.indented && !insideRepeat ? ' indented' : ''}`}>
      <span className="workout-set-main"><WorkoutStroke text={row.text} enabled={stepIcons} /><WorkoutSetText text={row.text} /></span>
      {(row.start || row.rest) && <span className="workout-set-time">{row.rest || workoutStartLabel(row.start)}</span>}
    </div>
  })
}

function WorkoutSetText({ text }) {
  const distance = text.match(/^(?:\d+\s*[x×]\s*\d+(?:\s*m\b)?|\d+\s*m\b)/i)?.[0] || ''
  return <>{distance && <strong className="workout-set-distance">{distance}</strong>}
    {text.slice(distance.length).split(strokeCodes).map((part, index) => Object.hasOwn(WORKOUT_STROKE_ABBREVIATIONS, part)
      ? <abbr key={index} title={WORKOUT_STROKE_ABBREVIATIONS[part]}>{part}</abbr> : part)}
  </>
}

function WorkoutStroke({ text, enabled }) {
  const icon = enabled && swimStrokeIcons.find(([pattern]) => pattern.test(text))?.[1]
  return icon ? <span className="workout-step-icon" aria-hidden="true">{icon}</span> : null
}

export function WorkoutMeta({ workout, groupNames }) {
  const focus = WORKOUT_FOCUSES.find(([value]) => value === workout.focus)?.[1]
  const groupLabels = { ungdom_orange: 'Orange', ungdom_svart: 'Svart', junior: 'Junior' }
  if (!focus && !workout.distanceMeters && !workout.durationMinutes && !workout.targetGroups?.length) return null
  return <div className="workout-meta"><span>{focus || 'Pass'}</span>{workout.distanceMeters && <span>{Number(workout.distanceMeters).toLocaleString('sv-SE')} m</span>}{workout.durationMinutes && <span>{workout.durationMinutes} min</span>}{workout.targetGroups?.length && <span>{workout.targetGroups.map((group) => groupNames?.get(group) || groupLabels[group] || group).join(' · ')}</span>}</div>
}
