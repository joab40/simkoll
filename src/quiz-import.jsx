import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { activityNames, QUIZ_LIMITS, quizOptionLabel } from '../shared/quiz.js'
import { importSizeLimit, parseQuizImport, quizExamples, quizInstruction, sizeError } from './quiz-import.js'
import './quiz-import.css'

const countLabel = n => n === 1 ? '1 fråga' : n + ' frågor'

function ImportIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
  </svg>
}

function PromptBuilder({ capacity }) {
  const [topic, setTopic] = useState('')
  const [count, setCount] = useState(Math.min(10, capacity))
  const [status, setStatus] = useState('')
  const prompt = quizInstruction(topic, count)
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setStatus('copied')
    } catch { setStatus('manual') }
  }
  return <section className="qi-prompt">
    <h3>Skapa frågor med ChatGPT</h3>
    <p>Kopiera instruktionen till ChatGPT. Klistra sedan in svaret nedan.</p>
    <div className="qi-builder">
      <label>Ämne<input value={topic} maxLength={150} placeholder="Simning" onChange={event => {
        setTopic(event.target.value); setStatus('')
      }} /></label>
      <label>Antal<select value={count} onChange={event => { setCount(Number(event.target.value)); setStatus('') }}>
        {Array.from({ length: capacity }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select></label>
      <button type="button" className="qi-copy" onClick={copy}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h1"/>
        </svg>
        <span aria-live="polite">{status === 'copied' ? 'Instruktion kopierad' : 'Kopiera instruktion'}</span>
      </button>
    </div>
    {status === 'manual' && <label role="status">Markera och kopiera instruktionen själv
      <textarea readOnly rows="4" value={prompt} onFocus={event => event.target.select()} /></label>}
  </section>
}

function ImportExamples() {
  const [format, setFormat] = useState('JSON')
  const example = quizExamples[format]
  const extension = format === 'Text' ? 'txt' : format.toLowerCase()
  return <details className="qi-examples">
    <summary>Visa exempel och ladda ner mallar</summary>
    <div className="qi-switch">
      {Object.keys(quizExamples).map(key => <button key={key} type="button" aria-pressed={key === format}
        onClick={() => setFormat(key)}>{key}</button>)}
    </div>
    <pre>{example}</pre>
    <a download={'simkoll-quiz.' + extension} href={'data:text/plain;charset=utf-8,' + encodeURIComponent(example)}>Ladda ner {format === 'Text' ? 'text' : format}-mall</a>
  </details>
}

function ImportDialog({ capacity, kind, title, onImport, close }) {
  const dialog = useRef(null)
  const file = useRef(null)
  const panel = useRef(null)
  const [text, setText] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [selected, setSelected] = useState([])
  const [activity, setActivity] = useState(kind || 'knowledge')
  const questions = preview?.questions.filter((_, i) => selected[i]) || []
  const overLimit = questions.length > capacity

  useEffect(() => {
    const node = dialog.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    node.showModal()
    return () => { node.close(); document.body.style.overflow = overflow }
  }, [])
  useEffect(() => {
    panel.current.scrollTop = 0
    panel.current.focus({ preventScroll: true })
  }, [preview])
  async function loadFile(event) {
    const choice = event.target.files[0]
    event.target.value = ''
    if (!choice) return
    if (choice.size > importSizeLimit) { setError(sizeError); return }
    setReading(true)
    try {
      const content = await choice.text()
      setText(content)
      setError(content.trim() ? '' : 'Filen är tom.')
    } catch { setError('Det gick inte att läsa filen. Prova att klistra in frågorna i stället.') }
    finally { setReading(false) }
  }
  function review() {
    try {
      const parsed = parseQuizImport(text)
      setSelected(parsed.questions.map(() => true))
      setPreview(parsed)
      setError('')
    } catch (reason) { setError(reason.message) }
  }

  return <dialog className="quiz-import" ref={dialog} aria-labelledby="qi-heading" onCancel={event => { event.preventDefault(); close() }}>
    <header>
      <div><small>QUIZ · STEG {preview ? 2 : 1} AV 2</small>
        <h2 id="qi-heading">{preview ? 'Granska frågorna' : 'Importera frågor'}</h2></div>
      <button type="button" aria-label="Stäng importen" onClick={close}>×</button>
    </header>
    <div className="qi-content" ref={panel} tabIndex={-1}>
      <div className="qi-input" hidden={Boolean(preview)}>
        <PromptBuilder capacity={capacity} />
        <section>
          <div className="qi-input-head">
            <label htmlFor="qi-source">Klistra in frågor</label>
            <input ref={file} type="file" accept=".json,.csv,.txt,.tsv,application/json,text/csv,text/plain" hidden onChange={loadFile}/>
            <button type="button" className="secondary-button" disabled={reading} onClick={() => file.current.click()}>
              <ImportIcon/>{reading ? 'Läser…' : 'Välj fil'}
            </button>
          </div>
          <textarea id="qi-source" value={text} spellCheck={false} rows={6} disabled={reading}
            placeholder="Klistra in svaret från ChatGPT eller rader från ett kalkylblad…"
            onChange={event => { setText(event.target.value); setError('') }} />
          <p>JSON, vanlig text eller CSV · Max 128 kB</p>
        </section>
        <ImportExamples />
      </div>
      {preview && <>
        <section>
          <div className="qi-review-head"><strong>{title?.trim() || preview.title || 'Quiz utan titel'}</strong>
            <small>{preview.format} · {countLabel(preview.questions.length)}</small></div>
          <p>Kontrollera facit och avmarkera frågor du vill hoppa över. Du kan redigera allt innan du publicerar.</p>
          {!kind && <div className="qi-switch" role="group" aria-label="Välj aktivitet">
            {['knowledge', 'team'].map(key => <button type="button" key={key} aria-pressed={activity === key}
              onClick={() => setActivity(key)}>{activityNames[key]}</button>)}
          </div>}
        </section>
        {preview.questions.map((q, i) => <label className="qi-question" key={i}>
          <input type="checkbox" checked={selected[i]} aria-label={'Ta med fråga ' + (i + 1)}
            onChange={() => setSelected(items => items.map((item, index) => index === i ? !item : item))} />
          <span>
            <strong>{i + 1}. {q.prompt}</strong>
            <span className="qi-options">{q.options.map((option, j) => <span key={j} data-correct={q.correctIndex === j}>
              {quizOptionLabel(j)}. {option}{q.correctIndex === j && <b aria-label="Rätt svar"> ✓</b>}
            </span>)}</span>
            {q.explanation && <span className="qi-why">{q.explanation}</span>}
          </span>
        </label>)}
      </>}
    </div>
    <footer>
      {error && <p role="alert" className="quiz-error">{error}</p>}
      {overLimit && <p role="alert" className="quiz-error">Det finns plats för {countLabel(capacity)}. Avmarkera {countLabel(questions.length - capacity)}.</p>}
      {preview && <p role="status">{capacity < QUIZ_LIMITS.questions ? 'Frågorna läggs till sist i utkastet.' : 'Du väljer mottagare i nästa steg.'}</p>}
      <div>
        <button type="button" className="secondary-button" onClick={() => preview ? setPreview(null) : close()}>{preview ? 'Tillbaka' : 'Avbryt'}</button>
        {preview ? <button type="button" className="primary-button" disabled={!questions.length || overLimit}
          onClick={() => onImport({ questions, title: preview.title, kind: activity })}>Lägg till {countLabel(questions.length)}</button>
          : <button type="button" className="primary-button" disabled={!text.trim() || reading} onClick={review}>Granska frågor →</button>}
      </div>
    </footer>
  </dialog>
}

export default function QuizImport({ capacity = QUIZ_LIMITS.questions, disabled, kind, title, onImport }) {
  const [open, setOpen] = useState(false)
  if (!capacity) return null
  return <>
    <button type="button" className="qi-launch" disabled={disabled} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <ImportIcon/>Importera frågor
    </button>
    {open && createPortal(<ImportDialog capacity={capacity} kind={kind} title={title} close={() => setOpen(false)}
      onImport={result => { setOpen(false); onImport(result) }} />, document.body)}
  </>
}
