import React, { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DEFAULT_WORKOUT_WARMUP } from '../shared/workout-writer.js'
import { apiRequest } from './api-request.js'
import { WorkoutContent } from './workout-card.jsx'
import './workout-warmups.css'

const endpoint = '/api/workouts?warmupTemplates=true'
const standard = { id: 'standard', name: 'Standardinsim', meters: DEFAULT_WORKOUT_WARMUP.meters, content: DEFAULT_WORKOUT_WARMUP.text }
const metersLabel = meters => meters ? ` · ${meters.toLocaleString('sv-SE')} m` : ''

export async function saveWorkoutWarmup(code, content) {
  const { template } = await apiRequest(endpoint, code, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }),
  })
  if (!template?.id) throw new Error('Insimmet kunde inte sparas. Försök igen.')
  return template
}

function ManageWarmup({ code, template, disabled, onRename, onRemove }) {
  const [name, setName] = useState(template.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const url = endpoint + '&id=' + encodeURIComponent(template.id)
  const renameDisabled = disabled || busy || !name.trim() || name.trim() === template.name

  async function rename() {
    if (renameDisabled) return
    setBusy(true)
    setError('')
    try {
      const { template: renamed } = await apiRequest(url, code, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      })
      onRename(renamed)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!window.confirm(`Vill du ta bort mallen ”${template.name}”?`)) return
    setBusy(true)
    setError('')
    try { await apiRequest(url, code, { method: 'DELETE' }); onRemove(template.id) }
    catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  return <details className="workout-warmup-manage">
    <summary>Hantera mall</summary>
    <label>Namn<input value={name} onChange={event => setName(event.target.value)} maxLength={80} disabled={disabled || busy} onKeyDown={event => {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); rename() }
    }} /></label>
    <div><button type="button" className="secondary-button" disabled={renameDisabled} onClick={rename}>Spara namn</button>
      <button type="button" className="text-button workout-warmup-remove" disabled={disabled || busy} onClick={remove}>Ta bort mall</button></div>
    {error && <p role="alert">{error}</p>}
  </details>
}

export function WorkoutWarmupLibrary({ code, blocks, initialTemplateId, initialTargetLine, addFirst, disabled, onUse, onClose }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [templates, setTemplates] = useState(null)
  const [selectedId, setSelectedId] = useState(initialTemplateId)
  const [target, setTarget] = useState(() => {
    if (addFirst || !blocks.length) return ''
    if (blocks.some(block => block.firstLine === initialTargetLine)) return String(initialTargetLine)
    return blocks.length === 1 ? String(blocks[0].firstLine) : null
  })
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [applyError, setApplyError] = useState('')
  const saved = templates || []
  const choices = saved.some(template => template.content === standard.content) ? saved : [...saved, standard]
  const selection = choices.find(template => template.id === selectedId) || choices[0]
  const loading = templates === null && !error
  const placement = target === '' || blocks.some(block => String(block.firstLine) === target) ? target : null

  useEffect(() => {
    const element = dialog.current
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(endpoint, code, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setTemplates(data.templates || [])
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [code, retry])

  function applyTemplate() {
    const failure = onUse(selection, placement === '' ? null : Number(placement))
    if (failure) setApplyError(failure)
  }

  return createPortal(<dialog className="workout-warmup-dialog" ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose() }} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="workout-warmup-layout">
      <header><h2 id={titleId}>Insimsmallar</h2><button type="button" className="secondary-button" onClick={onClose}>Stäng</button></header>
      <div className="workout-warmup-body">
        {loading ? <p role="status">Hämtar insimsmallar…</p> : <>
          {error && <div role="alert" className="workout-warmup-error">{error} <button type="button" className="text-button" onClick={() => { setError(''); setRetry(value => value + 1) }}>Försök igen</button></div>}
          {templates?.length === 0 && <p>Använd standardinsimmet eller välj <b>Spara mall</b> under ett insimsblock.</p>}
          <div className="workout-warmup-grid">
            <ul className="workout-warmup-list" aria-label="Välj insimsmall">{choices.map(template => <li key={template.id}>
              <button type="button" aria-pressed={selection.id === template.id} onClick={() => { setSelectedId(template.id); setApplyError('') }}>
                <strong>{template.name}</strong>{template.meters ? <small>{template.meters.toLocaleString('sv-SE')} m</small> : null}
              </button>
            </li>)}</ul>
            <section className="workout-warmup-preview" aria-label="Förhandsvisning av insimmet">
              <h3>{selection.name}</h3>
              <WorkoutContent content={selection.content.split('\n').slice(1).join('\n')} collapseNotes />
              {selection.id !== standard.id && <ManageWarmup key={selection.id} code={code} template={selection} disabled={disabled}
                onRename={renamed => setTemplates(current => current.map(item => item.id === renamed.id ? renamed : item))}
                onRemove={id => setTemplates(current => current.filter(item => item.id !== id))} />}
            </section>
          </div>
        </>}
      </div>
      <footer>
        {applyError && <p role="alert" className="workout-warmup-error">{applyError}</p>}
        {blocks.length > 0 && <label>Placering<select disabled={disabled} value={placement ?? 'choose'} onChange={event => { setTarget(event.target.value); setApplyError('') }}>
          <option value="choose" disabled>Välj placering</option>
          {blocks.map((block, index) => <option key={block.firstLine} value={String(block.firstLine)}>
            {`Ersätt ${blocks.length > 1 ? `${index + 1}. ` : ''}${block.title.toLocaleLowerCase('sv-SE')}${metersLabel(block.meters)}`}
          </option>)}
          <option value="">Lägg till ett nytt insim först</option>
        </select></label>}
        <button type="button" className="primary-button" disabled={disabled || loading || placement === null} onClick={applyTemplate}>{placement === '' ? 'Lägg till insim' : 'Byt insim'}</button>
      </footer>
    </div>
  </dialog>, document.body)
}
