import React, { useEffect, useState } from 'react'
import { apiRequest } from './api-request.js'
import { WorkoutContent } from './workout-card.jsx'

const endpoint = '/api/workouts?warmupTemplates=true'

export function SaveWorkoutWarmup({ code, block, disabled, onSaved, onClose }) {
  const [name, setName] = useState(block.title.slice(0, 80))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (disabled || saving || !name.trim()) return
    setSaving(true)
    setError('')
    try {
      await apiRequest(endpoint, code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, content: block.text }),
      })
      onSaved()
    } catch (failure) { setError(failure.message) }
    finally { setSaving(false) }
  }

  return <fieldset className="workout-writer-repeat-fields" disabled={disabled || saving}>
    <legend>Spara insim som mall</legend>
    <label>Mallens namn<input type="text" maxLength={80} value={name} onChange={event => setName(event.target.value)} onKeyDown={event => {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); save() }
    }} /></label>
    {error && <p className="workout-writer-repeat-error" role="alert">{error}</p>}
    <div className="workout-writer-repeat-actions">
      <button type="button" className="secondary-button" onClick={onClose}>Avbryt</button>
      <button type="button" className="primary-button" onClick={save} disabled={!name.trim()}>{saving ? 'Sparar…' : 'Spara mall'}</button>
    </div>
  </fieldset>
}

export function WorkoutWarmupLibrary({ code, actionLabel, disabled, onUse }) {
  const [templates, setTemplates] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [removing, setRemoving] = useState(null)
  const [removeError, setRemoveError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(endpoint, code, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setTemplates(data.templates || [])
    }).catch(error => { if (!controller.signal.aborted) setLoadError(error.message) })
    return () => controller.abort()
  }, [code, retry])

  async function remove(template) {
    if (!window.confirm(`Vill du ta bort insimsmallen ”${template.name}”?`)) return
    setRemoving(template.id)
    setRemoveError('')
    try {
      await apiRequest(endpoint + '&id=' + encodeURIComponent(template.id), code, { method: 'DELETE' })
      setTemplates(current => current.filter(item => item.id !== template.id))
    } catch (error) { setRemoveError(error.message) }
    finally { setRemoving(null) }
  }

  return <section className="workout-writer-warmups" aria-label="Sparade insim">
    {loadError ? <div role="alert">{loadError} <button type="button" className="secondary-button" onClick={() => { setLoadError(''); setRetry(value => value + 1) }}>Försök igen</button></div>
      : !templates ? <p role="status">Hämtar sparade insim…</p>
      : !templates.length ? <p>Välj <b>Spara som mall</b> på ett insimsblock för att återanvända serien här.</p>
      : <ul>{templates.map(template => <li key={template.id}>
        <details>
          <summary>{template.name}{template.meters ? <small>{template.meters.toLocaleString('sv-SE')} m</small> : null}</summary>
          <WorkoutContent content={template.content.split('\n').slice(1).join('\n')} collapseNotes />
        </details>
        <div className="workout-writer-repeat-actions">
          <button type="button" className="secondary-button" disabled={disabled || Boolean(removing)} onClick={() => onUse(template)}>{actionLabel}</button>
          <button type="button" className="text-button workout-writer-delete" disabled={disabled || Boolean(removing)} onClick={() => remove(template)}>{removing === template.id ? 'Tar bort…' : 'Ta bort mall'}</button>
        </div>
      </li>)}</ul>}
    {removeError && <p className="workout-writer-repeat-error" role="alert">{removeError}</p>}
  </section>
}
