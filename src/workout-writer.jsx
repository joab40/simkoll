import React, { useId, useRef, useState } from 'react'
import {
  MAX_WORKOUT_TEXT, WORKOUT_F_ZONES, WORKOUT_REPEAT_PRESETS, WORKOUT_TEMPLATES, WORKOUT_ZONES, formatWorkoutClock,
  isWorkoutWarmup, moveWorkoutDraftBlock, readWorkoutRepeat, replaceWorkoutDraftBlock, workoutPaceSeconds, writeWorkoutRepeat,
} from '../shared/workout-writer.js'
import { WorkoutContent } from './workout-card.jsx'
import { saveWorkoutWarmup, WorkoutWarmupLibrary } from './workout-warmups.jsx'
import './workout-writer.css'

const preferencesKey = 'simkoll-workout-writer'
const number = value => value.toLocaleString('sv-SE')
const otherZones = Object.keys(WORKOUT_F_ZONES).filter(zone => zone !== 'f3')

function IntervalCalculator({ tempo, poolZonePaces, pool }) {
  const [zone, setZone] = useState('f3')
  const [distance, setDistance] = useState('100')
  const [rest, setRest] = useState('10')
  const seconds = workoutPaceSeconds(zone === 'f3' ? tempo : poolZonePaces[zone])
  const valid = Number(distance) > 0 && Number(distance) <= 5000 && Number(distance) % pool === 0 &&
    rest !== '' && Number.isInteger(Number(rest)) && Number(rest) >= 0 && Number(rest) <= 600
  const swim = seconds * Number(distance) / 100
  return <section className="writer-interval">
    <strong>Räkna ut startintervall</strong>
    <div>
      <label>Zon<select value={zone} onChange={event => setZone(event.target.value)}>
        {Object.keys(WORKOUT_F_ZONES).map(key => <option key={key} value={key}>{key.toUpperCase()}</option>)}
      </select></label>
      <label>Meter<input type="number" min={pool} step={pool} max="5000" value={distance} onChange={event => setDistance(event.target.value)} /></label>
      <label>Vila (s)<input type="number" min="0" max="600" value={rest} onChange={event => setRest(event.target.value)} /></label>
    </div>
    <output>{!seconds ? 'Fyll i tempo för ' + zone.toUpperCase() + ' i ' + pool + ' m bassäng.'
      : !valid ? 'Välj hela längder upp till 5 000 m och 0–600 sekunders vila.'
      : <><b>Start {formatWorkoutClock(swim + Number(rest))}</b> · {formatWorkoutClock(swim)} simning + {rest} s vila</>}</output>
    <small>Förslag per repetition. Passet ändras inte.</small>
  </section>
}

function TempoHelp() {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className="writer-tempo-help">
    <button type="button" aria-label="Så fungerar tempoberäkningen" aria-controls={id} aria-expanded={open}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(true) }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') setOpen(false) }}
      onClick={event => setOpen(event.detail && event.nativeEvent.pointerType === 'mouse' ? true : !open)}
      onBlur={() => setOpen(false)} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false) } }}>?</button>
    <small id={id} hidden={!open}>CSS är simmarens tröskeltempo per 100 m. Vid 1:30 tar 200 m cirka 3:00. Med 10 s vila blir nästa start efter 3:10. Skrivna startintervall gäller alltid. Varje bassänglängd har egna tempon.</small>
  </div>
}

function closeWriterMenu(control) {
  const menu = control.closest('.workout-writer-disclosure')
  if (!menu?.open) return
  menu.open = false
  menu.querySelector('summary')?.focus({ preventScroll: true })
}

export function loadWorkoutWriterPreferences() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(preferencesKey) || '{}')
    return {
      pool: saved?.pool === 50 ? 50 : 25,
      paces: { 25: String(saved?.paces?.[25] || '').slice(0, 5), 50: String(saved?.paces?.[50] || '').slice(0, 5) },
      zonePaces: Object.fromEntries([25, 50].map(pool => [pool, Object.fromEntries(otherZones.map(zone => [
        zone, String(saved?.zonePaces?.[pool]?.[zone] || '').slice(0, 5),
      ]))])),
    }
  } catch {
    return { pool: 25, paces: { 25: '', 50: '' }, zonePaces: {} }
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

function IntensityBar({ segments, meters, menuName }) {
  const amounts = new Map()
  for (const segment of segments) amounts.set(segment.zone, (amounts.get(segment.zone) || 0) + segment.meters)
  return <section className="workout-writer-intensity" aria-label="Intensitet i passet">
    <header>
      <h4>Intensitet {meters > 0 && <span>andel av meter</span>}</h4>
      <details className="workout-writer-disclosure workout-writer-zones" name={menuName}>
        <summary aria-label="Visa intensitetsskalan F1 till F5">Zoner F1–F5</summary>
        <ul className="workout-writer-popover workout-writer-legend">
          {Object.entries(WORKOUT_F_ZONES).map(([zone, { colorName }]) => <li key={zone}>
            <i data-zone={zone} aria-hidden="true" />{WORKOUT_ZONES[zone]} <small>{colorName}</small>
          </li>)}
        </ul>
      </details>
    </header>
    {segments.length > 0 && <>
      <div className="workout-writer-bar" aria-hidden="true">
        {segments.map((segment, index) => <span key={index} data-zone={segment.zone}
          style={{ flexGrow: segment.meters / meters }} title={WORKOUT_ZONES[segment.zone] + ' · ' + number(segment.meters) + ' m'} />)}
      </div>
      <ul className="workout-writer-legend">
        {[...amounts].map(([zone, distance]) => <li key={zone}><i data-zone={zone} aria-hidden="true" />{WORKOUT_ZONES[zone]} <strong>{number(distance)} m</strong></li>)}
      </ul>
    </>}
  </section>
}

function WorkoutRepeatFields({ initial, existing, disabled, onApply, onClose }) {
  const [values, setValues] = useState(initial)
  const [error, setError] = useState('')

  function update(key, value) {
    setError('')
    setValues(current => ({ ...current, [key]: value }))
  }

  function apply() {
    try { onApply(writeWorkoutRepeat(values)) }
    catch (failure) { setError(failure.message) }
  }

  return <fieldset className="workout-writer-repeat-fields" disabled={disabled} onKeyDown={event => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) {
      event.preventDefault()
      apply()
    }
  }}>
    <legend>{existing ? 'Redigera upprepat block' : initial.label}</legend>
    <div className="workout-writer-repeat-settings">
      <label>Blockrubrik<input type="text" placeholder="Upprepat block" maxLength={80} value={values.title} onChange={event => update('title', event.target.value)} /></label>
      <label>Antal varv<input type="text" inputMode="numeric" maxLength={4} value={values.repetitions} onChange={event => update('repetitions', event.target.value)} /></label>
      <label>Startintervall per varv<input type="text" placeholder="Valfritt" maxLength={12} value={values.start} onChange={event => update('start', event.target.value)} /></label>
    </div>
    <label>Serier och vila <small>En rad per serie eller vila.</small>
      <textarea maxLength={MAX_WORKOUT_TEXT} value={values.steps} onChange={event => update('steps', event.target.value)} />
    </label>
    {error && <p className="workout-writer-repeat-error" role="alert">{error}</p>}
    <div className="workout-writer-repeat-actions">
      <button type="button" className="secondary-button" onClick={() => update('steps', [values.steps.trimEnd(), '10 sek vila'].filter(Boolean).join('\n'))}>+ 10 s vila</button>
      <button type="button" className="secondary-button" onClick={onClose}>Avbryt</button>
      <button type="button" className="primary-button" onClick={apply}>{existing ? 'Använd ändring' : 'Lägg till block'}</button>
    </div>
  </fieldset>
}

export default function WorkoutWriter({
  code, content, onChange, preferences, onPreferences, report, disabled, onPoolView, generation, children,
}) {
  const editorId = useId()
  const paceId = useId()
  const blockMenuName = useId()
  const toolsMenuName = useId()
  const dragIndex = useRef(null)
  const undoButton = useRef(null)
  const [dragOver, setDragOver] = useState(null)
  const [edit, setEdit] = useState(null)
  const [removed, setRemoved] = useState(null)
  const [message, setMessage] = useState('')
  const [textChoice, setTextChoice] = useState(null)
  const [warmupLibrary, setWarmupLibrary] = useState(null)
  const [warmupSave, setWarmupSave] = useState(null)
  const { pool, paces, zonePaces } = preferences
  const poolZonePaces = zonePaces?.[pool] || {}
  const tempo = paces[pool]
  const validTempo = workoutPaceSeconds(tempo) !== null
  const activeEdit = edit?.source === content ? edit : null
  const canUndo = removed?.after === content
  const showText = !content.trim() || (textChoice && textChoice.generation === generation ? textChoice.show : !generation)
  const warmupBlocks = report.blocks.filter(block => block.heading && isWorkoutWarmup(block.title))
  const formatMeters = report.meters ? number(report.meters) + (report.unparsed ? '+ m' : ' m') : content.trim() ? '–' : '0 m'

  function changeContent(next, notice = '') {
    if (disabled) return false
    if (next.length > MAX_WORKOUT_TEXT) { setMessage('Passet får vara högst 5 000 tecken.'); return false }
    setRemoved(null)
    onChange(next)
    setMessage(notice)
    return true
  }

  function withWarmup(text) {
    const existing = content.trim()
    const otherBlocks = existing && !report.blocks[0]?.heading ? 'Serie:\n' + existing : existing
    return [text, otherBlocks].filter(Boolean).join('\n\n')
  }

  function useWarmup(template, targetLine) {
    const existing = warmupBlocks.find(block => block.firstLine === targetLine)
    if (targetLine !== null && !existing) return 'Insimsblocket har ändrats. Välj placering igen.'
    const next = existing ? replaceWorkoutDraftBlock(content, existing, template.content) : withWarmup(template.content)
    if (next.length > MAX_WORKOUT_TEXT) return 'Passet får vara högst 5 000 tecken.'
    if (next !== content && changeContent(next, existing ? 'Insimmet byttes ut.' : 'Insimmet lades till.')) {
      setRemoved({ before: content, after: next, action: existing ? 'byte' : 'tillägg' })
      setEdit(null)
    }
    closeWarmupLibrary()
    return ''
  }

  function closeWarmupLibrary() {
    setWarmupLibrary(null)
    setWarmupSave(null)
  }

  async function saveWarmup(block) {
    if (disabled || warmupSave?.pending) return
    const source = { text: block.text, firstLine: block.firstLine }
    setWarmupSave({ ...source, pending: true })
    try { setWarmupSave({ ...source, template: await saveWorkoutWarmup(code, block.text) }) }
    catch (error) { setWarmupSave({ ...source, error: error.message }) }
  }

  function addTemplate(key) {
    const template = WORKOUT_TEMPLATES.find(item => item.key === key)
    if (!template) return
    const existing = content.trimEnd()
    const result = template.key === 'warmup'
      ? withWarmup(template.text)
      : [existing, template.text].filter(Boolean).join('\n\n')
    if (changeContent(result, 'Tillagt · ' + template.label)) setEdit(null)
  }

  function moveBlock(from, to) {
    const next = moveWorkoutDraftBlock(content, report.blocks, from, to)
    if (next !== content && changeContent(next, 'Blocket flyttades.')) setEdit(null)
  }

  function editBlock(block, index) {
    setMessage('')
    setEdit(activeEdit?.index === index ? null : {
      index, text: block.text, source: content, repeat: readWorkoutRepeat(block.text),
    })
  }

  function removeBlock(block) {
    const next = replaceWorkoutDraftBlock(content, block, '')
    if (changeContent(next, 'Blocket togs bort.')) {
      setRemoved({ before: content, after: next, action: 'borttagning' })
      setEdit(null)
      requestAnimationFrame(() => undoButton.current?.focus({ preventScroll: true }))
    }
  }

  function finishEditing(replacement = activeEdit?.text) {
    if (!activeEdit) return
    if (activeEdit.index === null) {
      const next = [content.trimEnd(), replacement].filter(Boolean).join('\n\n')
      if (changeContent(next, 'Blocket lades till.')) setEdit(null)
      return
    }
    const block = report.blocks[activeEdit.index]
    if (changeContent(replaceWorkoutDraftBlock(content, block, replacement), 'Blocket uppdaterades.')) setEdit(null)
  }

  const hasWarnings = report.unparsed || report.badDistances.length || report.shortStarts.length || report.missingWarmup || report.missingCooldown || report.sprintMeters >= 1000
  return <section className="workout-writer" aria-label="Passbyggare" onKeyDown={event => {
    if (event.key === 'Escape' && event.target.closest('.workout-writer-disclosure[open]')) closeWriterMenu(event.target)
  }}>
    <section className="workout-writer-overview" aria-label="Passöversikt">
      <div className="workout-writer-overview-head">
        <dl className="workout-writer-summary">
          <div><dt>Simmetrar</dt><dd>{formatMeters}</dd>
            {report.unparsed > 0 && <dd className="workout-writer-metric-hint">Tolkade simmetrar</dd>}</div>
          <div><dt>Beräknad tid</dt><dd>{measuredTime(report)}</dd>
            {report.seconds === null && <dd className="workout-writer-metric-hint">Ofullständigt tidsunderlag</dd>}</div>
          <div><dt>Block</dt><dd>{report.blocks.length}</dd></div>
        </dl>
        <div className="workout-writer-overview-actions">
          <details className="workout-writer-disclosure workout-writer-calculation" name={toolsMenuName}>
            <summary>{pool} m bassäng <small>Tempo och start</small></summary>
            <div className="workout-writer-popover">
              <div className="writer-tempo-title"><strong>Bassänglängd</strong><TempoHelp /></div>
              <div className="workout-writer-pool" role="group" aria-label="Bassänglängd">
                {[25, 50].map(length => <button key={length} type="button" aria-pressed={pool === length} disabled={disabled}
                  onClick={() => onPreferences({ ...preferences, pool: length })}>{length} m</button>)}
              </div>
              <label htmlFor={paceId}>F3 · Tröskeltempo per 100 m (CSS)</label>
              <input id={paceId} type="text" autoComplete="off" maxLength={5} placeholder="1:30" value={tempo}
                aria-invalid={Boolean(tempo && !validTempo)} aria-describedby={paceId + '-hint'} disabled={disabled}
                onChange={event => onPreferences({ ...preferences, paces: { ...paces, [pool]: event.target.value } })} />
              <small id={paceId + '-hint'}>{tempo && !validTempo ? 'Ange tempo i min:sek.' : 'Ange min:sek för att uppskatta simtid i F3 och på rader utan zon.'}</small>
              <IntervalCalculator tempo={tempo} poolZonePaces={poolZonePaces} pool={pool} />
              <details className="workout-writer-zone-paces">
                <summary>Tempon för övriga zoner</summary>
                <small>Valfria referenstempon per 100 m i {pool} m bassäng.</small>
                <div>
                  {otherZones.map(zone => {
                    const value = poolZonePaces[zone] || ''
                    return <label key={zone}><span>{WORKOUT_ZONES[zone]}</span>
                      <input type="text" autoComplete="off" maxLength={5} placeholder="min:sek" value={value}
                        aria-invalid={Boolean(value && workoutPaceSeconds(value) === null)} disabled={disabled}
                        onChange={event => onPreferences({
                          ...preferences, zonePaces: { ...zonePaces, [pool]: { ...poolZonePaces, [zone]: event.target.value } },
                        })} />
                    </label>
                  })}
                </div>
              </details>
            </div>
          </details>
          <button type="button" className="secondary-button workout-writer-pool-view" disabled={disabled || !content.trim()} onClick={onPoolView}>Bassängvy</button>
        </div>
      </div>
      <IntensityBar segments={report.segments} meters={report.meters} menuName={toolsMenuName} />
    </section>

    <div className="workout-writer-workspace-head">
      <h3>Serier</h3>
      <div className="workout-writer-tools" role="group" aria-label="Verktyg för passets serier">
        {code && <button type="button" className="workout-writer-warmup-trigger" aria-haspopup="dialog" disabled={disabled || warmupSave?.pending}
          onClick={() => setWarmupLibrary({})}>Insimsmallar</button>}
        <details className="workout-writer-disclosure workout-writer-add" name={toolsMenuName}>
          <summary>Lägg till block</summary>
          <div className="workout-writer-popover workout-writer-templates" role="group" aria-label="Färdiga block">
            {WORKOUT_TEMPLATES.filter(template => !code || template.key !== 'warmup').map(template => <button type="button" key={template.key} disabled={disabled}
              onClick={event => { closeWriterMenu(event.currentTarget); addTemplate(template.key) }}>{template.label}</button>)}
            {WORKOUT_REPEAT_PRESETS.map(preset => <button type="button" key={'repeat-' + preset.key} disabled={disabled}
              onClick={event => {
                closeWriterMenu(event.currentTarget)
                setMessage('')
                setEdit({ index: null, source: content, preset: preset.key, repeat: preset })
              }}>{preset.label}</button>)}
          </div>
        </details>
        {children && <details className="workout-writer-disclosure workout-writer-more-tools" name={toolsMenuName}>
          <summary>Fler verktyg</summary><div className="workout-writer-popover workout-ai-actions">{children}</div>
        </details>}
        {content.trim() && <button type="button" className="workout-writer-text-toggle" aria-controls={editorId} aria-expanded={showText}
          onClick={() => setTextChoice({ generation, show: !showText })}>{showText ? 'Dölj passtext' : 'Visa passtext'}</button>}
      </div>
    </div>
    {activeEdit?.index === null && <WorkoutRepeatFields key={activeEdit.preset} initial={activeEdit.repeat}
      disabled={disabled} onApply={finishEditing} onClose={() => setEdit(null)} />}

    <div className="workout-writer-grid" data-text-hidden={!showText}>
      <div className="workout-writer-text" hidden={!showText}>
        <label htmlFor={editorId}>Passtext</label>
        <textarea id={editorId} required maxLength={MAX_WORKOUT_TEXT} disabled={disabled} spellCheck={false}
          aria-describedby={showText ? editorId + '-hint' : undefined} placeholder={'Insim\n400 m frisim F1\n\nHuvudserie\n8x50 frisim F2 @ 1:10\n4x100 frisim F3 @ 15s vila'}
          value={content} onChange={event => { setMessage(''); setRemoved(null); onChange(event.target.value) }} />
        <small id={editorId + '-hint'} className="workout-writer-hint"><code>F1–F5</code> för intensitet. <code>@ 1:10</code> för startintervall. <code>@ 15 s vila</code> för vila.</small>
      </div>
      <section className="workout-writer-blocks" aria-label="Passets block">
        <div className="workout-writer-block-heading">
          <h3>Passets block</h3>
          {canUndo && <button type="button" className="workout-writer-undo" ref={undoButton} disabled={disabled}
            onClick={() => { if (changeContent(removed.before, 'Passet återställdes.')) setEdit(null) }}>Ångra {removed.action}</button>}
        </div>
        {!report.blocks.length && <p className="workout-writer-empty">Här visas serierna i ordning med meter, startintervall och vila.</p>}
        <ol className="workout-writer-block-list">
          {report.blocks.map((block, index) => {
            const editing = activeEdit?.index === index
            const name = block.heading ? block.title : block.meters ? number(block.meters) + ' m' : 'Passrad'
            const details = block.heading ? block.text.split('\n').slice(1).join('\n') : block.text
            const saveState = warmupSave?.firstLine === block.firstLine && warmupSave.text === block.text ? warmupSave : null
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
                  </>}
                  <button type="button" disabled={disabled} aria-expanded={editing}
                    onClick={() => editBlock(block, index)}>Redigera</button>
                  <details className="workout-writer-disclosure workout-writer-block-menu" name={blockMenuName}>
                    <summary aria-label={'Fler val för ' + name} title="Fler val"><span aria-hidden="true">⋯</span></summary>
                    <div className="workout-writer-popover" onClick={event => { if (event.target.closest('button')) closeWriterMenu(event.currentTarget) }}>
                      {report.blocks.length > 1 && <>
                        <button type="button" disabled={disabled || index === 0} onClick={() => moveBlock(index, index - 1)}>Flytta upp</button>
                        <button type="button" disabled={disabled || index === report.blocks.length - 1} onClick={() => moveBlock(index, index + 1)}>Flytta ned</button>
                      </>}
                      <button type="button" className="workout-writer-delete" disabled={disabled} aria-label={'Ta bort ' + name} onClick={() => removeBlock(block)}>Ta bort block</button>
                    </div>
                  </details>
                </div>
              </header>
              {editing && activeEdit.repeat ? <WorkoutRepeatFields existing initial={activeEdit.repeat} disabled={disabled}
                onApply={finishEditing} onClose={() => setEdit(null)} /> : editing ? <div className="workout-writer-edit">
                <textarea autoFocus aria-label={'Redigera ' + name} maxLength={MAX_WORKOUT_TEXT} value={activeEdit.text} disabled={disabled}
                  onChange={event => setEdit({ ...activeEdit, text: event.target.value })} />
                <div><button type="button" className="secondary-button" onClick={() => setEdit(null)}>Avbryt</button>
                  <button type="button" className="primary-button" disabled={disabled} onClick={() => finishEditing()}>Använd ändring</button></div>
              </div> : details ? <WorkoutContent content={details} stepIcons collapseNotes /> : <small>Skriv seriens innehåll.</small>}
              {code && !editing && block.heading && isWorkoutWarmup(block.title) && details && <footer className="workout-writer-warmup-footer">
                <button type="button" className="text-button" disabled={disabled || warmupSave?.pending}
                  aria-haspopup={saveState?.template ? 'dialog' : undefined}
                  onClick={() => saveState?.template ? setWarmupLibrary({ initialTemplateId: saveState.template.id, initialTargetLine: block.firstLine }) : saveWarmup(block)}>
                  {saveState?.pending ? 'Sparar…' : saveState?.template ? 'Visa mall' : 'Spara mall'}
                </button>
                {saveState?.template && <span role="status">✓ Sparad som {saveState.template.name}</span>}
                {saveState?.error && <span role="alert">{saveState.error}</span>}
              </footer>}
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
        {report.missingWarmup && <li>Lägg ett insim före huvudserien. <button type="button" disabled={disabled || warmupSave?.pending}
          onClick={() => code ? setWarmupLibrary({ addFirst: true }) : addTemplate('warmup')}>{code ? 'Välj insim' : 'Lägg till 400 m insim'}</button></li>}
        {report.missingCooldown && <li>Överväg ett lugnt avslut. <button type="button" disabled={disabled} onClick={() => addTemplate('cooldown')}>Lägg till 200 m avsim</button></li>}
      </ul>
    </section> : null}
    <p className="workout-writer-message" role="status">{message}</p>
    {warmupLibrary && <WorkoutWarmupLibrary key={code} code={code} blocks={warmupBlocks} {...warmupLibrary}
      disabled={disabled} onUse={useWarmup} onClose={closeWarmupLibrary} />}
  </section>
}
