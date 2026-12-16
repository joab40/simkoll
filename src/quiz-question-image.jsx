import React, { useRef, useState } from 'react'
import { QUIZ_LIMITS } from '../shared/quiz.js'

const readImage = file => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('Bilden kunde inte läsas.'))
  reader.readAsDataURL(file)
})

export function QuizImage({ image }) {
  if (!image?.url) return null
  return <img className="quiz-question-image" src={image.url} alt={image.alt || ''} decoding="async" />
}

export default function QuizImageEditor({ image, aiEnabled, onChange, onBusy, requestImage }) {
  const [instructions, setInstructions] = useState('')
  const [generating, setGenerating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const fileInput = useRef(null)

  const attach = async (operation, buildRequest) => {
    if (pending.current) return
    pending.current = true
    setBusy(operation)
    setError('')
    onBusy(true)
    try {
      const { image: next } = await requestImage(await buildRequest())
      onChange({ ...next, alt: image?.alt || '' })
      setGenerating(false)
      setInstructions('')
    } catch (reason) { setError(reason.message) }
    finally { pending.current = false; setBusy(false); onBusy(false) }
  }

  const upload = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    void attach('upload', async () => {
      if (!/^image\/(?:jpeg|png|webp)$/.test(file.type)) throw new Error('Välj en JPG-, PNG- eller WebP-bild.')
      if (file.size > QUIZ_LIMITS.imageBytes) throw new Error('Bilden får vara högst 3 MB.')
      return { action: 'upload-quiz-image', dataUrl: await readImage(file) }
    })
  }

  return <div className="quiz-image-tools">
    {image && <div className="quiz-image-preview">
      {image.url ? <QuizImage image={image} /> : <p className="empty">Bilden är bifogad.</p>}
      <label>Bildbeskrivning <input value={image.alt} maxLength={QUIZ_LIMITS.imageAlt} placeholder="Beskriv vad som syns i bilden"
        disabled={busy} onChange={event => onChange({ ...image, alt: event.target.value })} /></label>
    </div>}
    <input type="file" accept="image/jpeg,image/png,image/webp" hidden ref={fileInput} onChange={upload} aria-label="Välj frågebild" />
    <div className="quiz-image-actions">
      <button type="button" className="secondary-button" disabled={busy} aria-busy={busy === 'upload'} onClick={() => fileInput.current?.click()}>{image ? 'Byt bild' : 'Lägg till bild'}</button>
      {aiEnabled && <button type="button" className="secondary-button" disabled={busy} aria-expanded={generating}
        onClick={() => setGenerating(current => !current)}>Skapa bild med AI</button>}
      {image && <button type="button" className="quiz-remove" disabled={busy} onClick={() => onChange(null)}>Ta bort bild</button>}
    </div>
    {generating && <div className="quiz-image-generator">
      <label>Vad ska bilden visa?
        <textarea value={instructions} maxLength={QUIZ_LIMITS.imageInstructions} rows={2} disabled={busy}
          placeholder="Till exempel en simmare i streamline under ytan, sedd från sidan"
          onChange={event => setInstructions(event.target.value)} /></label>
      <button type="button" className="primary-button" disabled={busy || !instructions.trim()}
        aria-busy={busy === 'generate'} onClick={() => attach('generate', () => ({ action: 'generate-quiz-image', instructions }))}>{busy === 'generate' ? 'Genererar…' : 'Generera bild'}</button>
    </div>}
    {busy && <p role="status" className="empty">{busy === 'generate' ? 'Skapar bilden…' : 'Laddar upp bilden…'}</p>}
    {error && <p role="alert" className="quiz-error">{error}</p>}
  </div>
}
