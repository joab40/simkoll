import React, { useId, useRef, useState } from 'react'
import {
  MAX_WORKOUT_TEXT, WORKOUT_TEMPLATES, WORKOUT_ZONES, formatWorkoutClock,
  moveWorkoutDraftBlock, replaceWorkoutDraftBlock, workoutPaceSeconds,
} from '../shared/workout-writer.js'
import { WorkoutContent } from './workout-card.jsx'
import './workout-writer.css'

const preferencesKey = 'simkoll-workout-writer'
const number = value => value.toLocaleString('sv-SE')

export function loadWorkoutWriterPreferences() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(preferencesKey) || '{}')
    return {
      pool: saved?.pool === 50 ? 50 : 25,
      paces: { 25: String(saved?.paces?.[25] || '').slice(0, 5), 50: String(saved?.paces?.[50] || '').slice(0, 5) },
    }
  } catch {
    return { pool: 25, paces: { 25: '', 50: '' } }
  }
}

export function saveWorkoutWriterPreferences(preferences) {
  try { window.localStorage.setItem(preferencesKey, JSON.stringify(preferences)) } catch { /* The editor works without storage. */ }
}

function measuredTime(report) {
  if (report.seconds > 0) return (report.estimated ? '≈ ' : '') + formatWorkoutClock(report.seconds)
  if (report.knownSeconds > 0) return (report.estimated ? '≈ ' : '') + formatWorkoutClock(report.knownSeconds) + '+'
  return '–'
}

function IntensityBar({ segments, meters }) {
  if (!segments.length) return null
  const amounts = new Map()
  for (const segment of segments) amounts.set(segment.zone, (amounts.get(segment.zone) || 0) + segment.meters)
  return <section className="workout-writer-intensity" aria-label="Intensitet i passets ordning, baserad på simmetrar">
    <h4>Intensitet <span>andel av meter</span></h4>
    <div className="workout-writer-bar" aria-hidden="true">
      {segments.map((segment, index) => <span key={index} data-zone={segment.zone}
        style={{ flexGrow: segment.meters / meters }} title={WORKOUT_ZONES[segment.zone] + ' · ' + number(segment.meters) + ' m'} />)}
    </div>
    <ul className="workout-writer-legend">
      {[...amounts].map(([zone, distance]) => <li key={zone}><i data-zone={zone} aria-hidden="true" />{WORKOUT_ZONES[zone]} <strong>{number(distance)} m</strong></li>)}
    </ul>
  </section>
}

export default function WorkoutWriter({
  content, onChange, preferences, onPreferences, report, disabled, onPoolView, children,
}) {
  const editorId = useId()
  const paceId = useId()
  const dragIndex = useRef(null)
  const [dragOver, setDragOver] = useState(null)
  const [edit, setEdit] = useState(null)
  const [message, setMessage] = useState('')
  const { pool, paces } = preferences
  const tempo = paces[pool]
  const validTempo = workoutPaceSeconds(tempo) !== null
  const activeEdit = edit?.source === content ? edit : null
  const formatMeters = report.meters ? number(report.meters) + (report.unparsed ? '+ m' : ' m') : '–'

  function changeContent(next, notice = '') {
    if (disabled) return false
    if (next.length > MAX_WORKOUT_TEXT) { setMessage('Passet får vara högst 5 000 tecken.'); return false }
    onChange(next)
    setMessage(notice)
    return true
  }

  function addTemplate(key) {
    const template = WORKOUT_TEMPLATES.find(item => item.key === key)
    if (!template) return
    const existing = content.trimEnd()
    const afterInsim = existing && !report.blocks[0]?.heading ? 'Serie:\n' + existing.trimStart() : existing.trimStart()
    const result = template.key === 'warmup'
      ? [template.text, afterInsim].filter(Boolean).join('\n\n')
      : [existing, template.text].filter(Boolean).join('\n\n')
    if (changeContent(result, 'Tillagt · ' + template.label)) setEdit(null)
  }

  function moveBlock(from, to) {
    const next = moveWorkoutDraftBlock(content, report.blocks, from, to)
    if (next !== content && changeContent(next, 'Blocket flyttades.')) setEdit(null)
  }

  function finishEditing() {
    if (!activeEdit) return
    const block = report.blocks[activeEdit.index]
    if (changeContent(replaceWorkoutDraftBlock(content, block, activeEdit.text), 'Blocket uppdaterades.')) setEdit(null)
  }

  const hasWarnings = report.unparsed || report.badDistances.length || report.shortStarts.length || report.missingWarmup || report.missingCooldown || report.sprintMeters >= 1000
  return <section className="workout-writer" aria-label="Passbyggare">
    <section className="workout-writer-overview" aria-label="Passöversikt">
      <div className="workout-writer-summary">
        <div>
          <span>Simmetrar</span>
          <strong>{formatMeters}</strong>
          {report.unparsed > 0 && <small>Summering av tolkade serier</small>}
        </div>
        <div>
          <span>Beräknad tid</span>
          <strong>{measuredTime(report)}</strong>
          {report.seconds === null && <small>{validTempo ? 'Kontrollera start- och vilotider' : 'Ange tempo för serier utan starttid'}</small>}
        </div>
        <div>
          <span>Bassäng</span>
          <div className="workout-writer-pool" role="group" aria-label="Bassänglängd">
            {[25, 50].map(length => <button key={length} type="button" aria-pressed={pool === length} disabled={disabled}
              onClick={() => onPreferences({ ...preferences, pool: length })}>{length} m</button>)}
          </div>
        </div>
        <div>
          <label htmlFor={paceId}>Tröskeltempo / 100 m</label>
          <input id={paceId} type="text" autoComplete="off" maxLength={5} placeholder="1:30" value={tempo}
            aria-invalid={Boolean(tempo && !validTempo)} aria-describedby={paceId + '-hint'} disabled={disabled}
            onChange={event => onPreferences({ ...preferences, paces: { ...paces, [pool]: event.target.value } })} />
          <small id={paceId + '-hint'}>{tempo && !validTempo ? 'Ange tempo i min:sek' : 'Används som referens för ' + pool + ' m'}</small>
        </div>
        <button type="button" className="secondary-button workout-writer-pool-view" disabled={disabled || !content.trim()} onClick={onPoolView}>Bassängvy</button>
      </div>
      <IntensityBar segments={report.segments} meters={report.meters} />
    </section>

    <div className="workout-writer-grid">
      <div className="workout-writer-text">
        <label htmlFor={editorId}>Skriv passet</label>
        <div className="workout-writer-templates" role="group" aria-label="Lägg till block">
          {WORKOUT_TEMPLATES.map(template => <button type="button" key={template.key} disabled={disabled}
            onClick={() => addTemplate(template.key)}>+ {template.label}</button>)}
        </div>
        <textarea id={editorId} required maxLength={MAX_WORKOUT_TEXT} disabled={disabled} spellCheck={false}
          aria-describedby={editorId + '-hint'} placeholder={'Insim\n400 m lugnt\n\nHuvudserie\n8x50 frisim @ 1:10\n4x100 medley @ 15s vila'}
          value={content} onChange={event => { setMessage(''); onChange(event.target.value) }} />
        <small id={editorId + '-hint'} className="workout-writer-hint"><code>@ 1:10</code> ger start var 70:e sekund. <code>@ 15 s vila</code> ger vila mellan repetitionerna.</small>
        {children}
      </div>
      <section className="workout-writer-blocks" aria-label="Passets block">
        <div className="workout-writer-block-heading">
          <h3>Passets block</h3>
          {report.blocks.length > 1 && <small>Dra eller använd pilarna för att flytta.</small>}
        </div>
        {!report.blocks.length && <p className="workout-writer-empty">Skriv en serie eller lägg till ett färdigt block.</p>}
        <ol className="workout-writer-block-list">
          {report.blocks.map((block, index) => {
            const editing = activeEdit?.index === index
            const name = block.heading ? block.title : block.meters ? number(block.meters) + ' m' : 'Passrad'
            const details = block.heading ? block.text.split('\n').slice(1).join('\n') : block.text
            return <li key={block.firstLine} className={dragOver === index ? 'workout-writer-drop' : ''} data-zone={block.zone}
              onDragOver={event => { if (!disabled && dragIndex.current !== null) { event.preventDefault(); setDragOver(index) } }}
              onDrop={event => {
                if (dragIndex.current === null) return
                event.preventDefault()
                moveBlock(dragIndex.current, index)
                dragIndex.current = null
                setDragOver(null)
              }}>
              <header>
                <div>
                  <strong>{name}</strong>
                  <span>{[block.heading && block.meters ? number(block.meters) + ' m' : '', block.knownSeconds > 0 ? measuredTime(block) : ''].filter(Boolean).join(' · ')}</span>
                </div>
                <div className="workout-writer-block-actions">
                  {report.blocks.length > 1 && <>
                    <span className="workout-writer-grip" title="Dra blocket" aria-hidden="true" draggable={!disabled}
                      onDragStart={event => {
                        dragIndex.current = index
                        event.dataTransfer.effectAllowed = 'move'
                        event.dataTransfer.setData('text/plain', name)
                      }}
                      onDragEnd={() => { dragIndex.current = null; setDragOver(null) }}>⠿</span>
                    <button type="button" disabled={disabled || index === 0} title="Flytta upp" aria-label={'Flytta upp ' + name} onClick={() => moveBlock(index, index - 1)}>↑</button>
                    <button type="button" disabled={disabled || index === report.blocks.length - 1} title="Flytta ned" aria-label={'Flytta ned ' + name} onClick={() => moveBlock(index, index + 1)}>↓</button>
                  </>}
                  <button type="button" disabled={disabled} aria-expanded={editing}
                    onClick={() => { setMessage(''); setEdit(editing ? null : { index, text: block.text, source: content }) }}>Redigera</button>
                </div>
              </header>
              {editing ? <div className="workout-writer-edit">
                <textarea autoFocus aria-label={'Redigera ' + name} maxLength={MAX_WORKOUT_TEXT} value={activeEdit.text} disabled={disabled}
                  onChange={event => setEdit({ ...activeEdit, text: event.target.value })} />
                <div><button type="button" className="secondary-button" onClick={() => setEdit(null)}>Avbryt</button>
                  <button type="button" className="primary-button" disabled={disabled} onClick={finishEditing}>Använd ändring</button></div>
              </div> : details ? <WorkoutContent content={details} stepIcons /> : <small>Skriv seriens innehåll.</small>}
            </li>
          })}
        </ol>
      </section>
    </div>
    {hasWarnings ? <section className="workout-writer-checks" aria-label="Kontroll av passet">
      <h3>Kontrollera passet</h3>
      <ul>
        {report.badDistances.length > 0 && <li>{report.badDistances.map(distance => number(distance) + ' m').join(', ')} slutar mellan väggarna i en {pool}-metersbassäng.</li>}
        {report.shortStarts.map(item => <li key={item.line}>Rad {item.line} · Start {formatWorkoutClock(item.interval)} är kortare än referenstiden {formatWorkoutClock(item.estimate)}.</li>)}
        {report.unparsed > 0 && <li>{report.unparsed} {report.unparsed === 1 ? 'rad behöver' : 'rader behöver'} tolkas manuellt. Kontrollera metrar och tid före publicering.</li>}
        {report.sprintMeters >= 1000 && <li>{number(report.sprintMeters)} m är markerade som sprint. Se över vilan i de serierna.</li>}
        {report.missingWarmup && <li>Lägg ett insim före huvudserien. <button type="button" disabled={disabled} onClick={() => addTemplate('warmup')}>Lägg till 400 m insim</button></li>}
        {report.missingCooldown && <li>Överväg ett lugnt avslut. <button type="button" disabled={disabled} onClick={() => addTemplate('cooldown')}>Lägg till 200 m avsim</button></li>}
      </ul>
    </section> : null}
    <p className="workout-writer-message" role="status">{message}</p>
  </section>
}
