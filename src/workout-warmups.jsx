import React, { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { analyzeWorkoutDraft, DEFAULT_WORKOUT_WARMUP } from '../shared/workout-writer.js'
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

function WarmupEditor({ code, template, disabled, onSave, onCancel, onRemove }) {
  const [name, setName] = useState(template.name)
  const [heading, ...lines] = template.content.split('\n')
  const [text, setText] = useState(lines.join('\n'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const url = template.id ? endpoint + '&id=' + encodeURIComponent(template.id) : endpoint
  const content = heading + '\n' + text.trim()
  const report = analyzeWorkoutDraft(content)

  async function submit(remove) {
    if (remove && !window.confirm('Ta bort mallen ”' + template.name + '”? Befintliga pass påverkas inte.')) return
    setBusy(remove ? 'delete' : 'save')
    setError('')
    try {
      if (remove) {
        await apiRequest(url, code, { method: 'DELETE' })
        onRemove(template.id)
      } else {
        const result = await apiRequest(url, code, {
          method: template.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, content }),
        })
        onSave(result.template)
      }
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  return <section className="workout-warmup-manage">
    <h3>{template.id ? 'Redigera insim' : 'Ny insimsmall'}</h3>
    <label>Namn<input autoFocus value={name} onChange={event => setName(event.target.value)} maxLength={80} disabled={disabled || busy} placeholder="T.ex. Inför sprint" /></label>
    <label>Serier · en per rad<textarea rows={7} value={text} disabled={disabled || busy}
      placeholder="4 × 100 m lugnt frisim" onChange={event => setText(event.target.value)} /></label>
    <small>{report.meters} m{report.unparsed ? ' · Kontrollera serierna, allt kunde inte räknas.' : ''}</small>
    <div>
      <button type="button" className="primary-button" disabled={disabled || busy || !name.trim() || !text.trim()} aria-busy={busy === 'save'} onClick={() => submit(false)}>{busy === 'save' ? 'Sparar…' : 'Spara mall'}</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>Avbryt</button>
      {template.id && <button type="button" className="text-button workout-warmup-remove" disabled={disabled || busy} aria-busy={busy === 'delete'} onClick={() => submit(true)}>{busy === 'delete' ? 'Tar bort…' : 'Ta bort mall'}</button>}
    </div>
    {error && <p role="alert">{error}</p>}
  </section>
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
  const [editing, setEditing] = useState(null)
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
          {editing ? <WarmupEditor code={code} template={editing} disabled={disabled} onCancel={() => setEditing(null)}
            onSave={item => {
              setTemplates(current => [item, ...current.filter(row => row.id !== item.id)])
              setSelectedId(item.id)
              setEditing(null)
            }}
            onRemove={id => {
              setTemplates(current => current.filter(item => item.id !== id))
              setEditing(null)
            }} /> : <>
          {templates && <button type="button" className="secondary-button" disabled={disabled}
            onClick={() => setEditing({ name: '', content: '## Insim:' })}>+ Ny insimsmall</button>}
          <div className="workout-warmup-grid">
            <ul className="workout-warmup-list" aria-label="Välj insimsmall">{choices.map(template => <li key={template.id}>
              <button type="button" aria-pressed={selection.id === template.id} onClick={() => { setSelectedId(template.id); setApplyError('') }}>
                <strong>{template.name}</strong>{template.meters ? <small>{template.meters.toLocaleString('sv-SE')} m</small> : null}
              </button>
            </li>)}</ul>
            <section className="workout-warmup-preview" aria-label="Förhandsvisning av insimmet">
              <h3>{selection.name}</h3>
              <WorkoutContent content={selection.content.split('\n').slice(1).join('\n')} collapseNotes />
              {templates && <div className="workout-warmup-manage"><div>
                {selection.id !== standard.id && <button type="button" className="secondary-button" disabled={disabled}
                  onClick={() => setEditing(selection)}>Redigera eller ta bort</button>}
                <button type="button" className="secondary-button" disabled={disabled}
                  onClick={() => setEditing({ name: '', content: selection.content })}>Skapa kopia</button>
              </div></div>}
            </section>
          </div>
          </>}
        </>}
      </div>
      {!editing && <footer>
        {applyError && <p role="alert" className="workout-warmup-error">{applyError}</p>}
        {blocks.length > 0 && <label>Placering<select disabled={disabled} value={placement ?? 'choose'} onChange={event => { setTarget(event.target.value); setApplyError('') }}>
          <option value="choose" disabled>Välj placering</option>
          {blocks.map((block, index) => <option key={block.firstLine} value={String(block.firstLine)}>
            {`Ersätt ${blocks.length > 1 ? `${index + 1}. ` : ''}${block.title.toLocaleLowerCase('sv-SE')}${metersLabel(block.meters)}`}
          </option>)}
          <option value="">Lägg till ett nytt insim först</option>
        </select></label>}
        <button type="button" className="primary-button" disabled={disabled || loading || placement === null} onClick={applyTemplate}>{placement === '' ? 'Lägg till insim' : 'Byt insim'}</button>
      </footer>}
    </div>
  </dialog>, document.body)
}
