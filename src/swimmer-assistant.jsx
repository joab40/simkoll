import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiRequest } from './api-request.js'
import {
  SWIMMER_ASSISTANT_CATEGORIES as CATEGORIES, SWIMMER_ASSISTANT_DEFAULTS,
  SWIMMER_ASSISTANT_PERIODS, SWIMMER_ASSISTANT_MODELS,
} from '../shared/swimmer-assistant.js'
import { Icon, useAssistantDialog } from './assistant-ui.jsx'
import { AssistantDataSize } from './assistant-usage.jsx'
import { ReviewedSources, SwimmerAnswer } from './swimmer-assistant-evidence.jsx'
import { unpackAssistantContext } from '../shared/assistant-context-packing.js'
import './swimmer-assistant.css'

const trainingQuestions = [
  ['Utveckling', 'Vad har förändrats under perioden?'],
  ['Belastning', 'Hur har träningsmängden och den upplevda ansträngningen förändrats?'],
  ['Inför tävling', 'Hur såg träningen ut före senaste tävlingen?'],
  ['Fart och resultat', 'Stämmer fartkänslan med resultaten?'],
]
const taperQuestions = [
  ['Måltävlingar', 'Hur balanserar vi måltävlingarna?'],
  ['Nästa vecka', 'Vilka alternativ finns för nästa veckas fokus?'],
  ['Uppföljning', 'Vad behöver vi följa upp innan vi ändrar planen?'],
]
const maxQuestions = 6

function Suggestions({ taperDialogue, initialQuestion, onChoose, busy, question }) {
  const options = taperDialogue
    ? [...taperQuestions, ...(initialQuestion ? [['Valt mål', initialQuestion]] : [])]
    : trainingQuestions
  return <div className="chat-options" role="group" aria-label="Snabbfrågor">
    {options.map(([label, text]) => <button key={label} type="button" disabled={busy}
      aria-pressed={text === question} title={text} onClick={() => onChoose(text)}>
      {label}<Icon name="arrowUpRight" />
    </button>)}
  </div>
}

function Selection({ categories, period, model, change, busy, initialCategories, taperDialogue }) {
  const toggle = key => change(categories.includes(key)
    ? categories.filter(id => id !== key) : [...categories, key])
  const modelName = SWIMMER_ASSISTANT_MODELS.find(([id]) => id === model)?.[1] || 'Standardmodell'
  return <>
    <h3>Period</h3>
    <div className="chat-topics" role="group" aria-label="Historikperiod">
      {SWIMMER_ASSISTANT_PERIODS.map(([id, label]) => <button key={id} type="button" disabled={busy}
        title={label} aria-pressed={period === id} onClick={() => change(categories, id)}>
        {id === 'all' ? 'Allt' : label}
      </button>)}
    </div>
    <details className="swimmer-ai-settings">
      <summary>
        <span><strong>Underlag och modell</strong>
          <small>{categories.length} {categories.length === 1 ? 'kategori' : 'kategorier'} · {modelName}</small>
        </span>
        <Icon name="chevron" />
      </summary>
      <fieldset disabled={busy}>
        <label>Språkmodell
          <select value={model} onChange={event => change(categories, period, event.target.value)}>
            <option value="default">Serverns standard</option>
            {SWIMMER_ASSISTANT_MODELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <div className="swimmer-ai-presets">
          <button type="button" onClick={() => change([...SWIMMER_ASSISTANT_DEFAULTS])}>Grundurval</button>
          {taperDialogue && <button type="button" onClick={() => change([...initialCategories])}>Toppning</button>}
          <button type="button" onClick={() => change(CATEGORIES.map(item => item.key))}>Välj allt relevant</button>
        </div>
        <p>Välj allt relevant tar även med känsliga uppgifter. Kontrollera alltid fritext.</p>
        {CATEGORIES.map(item => <label key={item.key} className="swimmer-ai-check">
          <input type="checkbox" checked={categories.includes(item.key)} onChange={() => toggle(item.key)} />
          <span><strong>{item.label}</strong>{item.sensitive && <em>Granska extra noga</em>}
            <small>{item.description}</small>
          </span>
        </label>)}
        <p>Anonyma svar, privata meddelanden, bilagor, spelhistorik samt kontakt- och inloggningsuppgifter ingår aldrig.</p>
      </fieldset>
    </details>
    {!categories.length && <p className="swimmer-ai-warning" role="status">Välj minst en kategori under Underlag och modell.</p>}
  </>
}

function Draft({ question, setQuestion, busy, label, compact = false }) {
  const input = useRef(null)
  // Measure after the parent has opened the dialog, including prefilled questions.
  useEffect(() => {
    const node = input.current
    const resize = () => {
      node.style.height = 'auto'
      node.style.height = node.scrollHeight + 'px'
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [question])
  return <textarea className="swimmer-ai-draft" ref={input} rows={compact ? 1 : 2}
    aria-label={label} maxLength={2000} value={question} disabled={busy}
    onChange={event => setQuestion(event.target.value)} placeholder={compact ? 'Skriv en fråga…' : 'Välj en fråga eller skriv en egen…'} />
}

export default function SwimmerAssistant({ profile, code, onClose, request = apiRequest,
  initialCategories = SWIMMER_ASSISTANT_DEFAULTS, initialQuestion = '', taperDialogue = false }) {
  const [categories, setCategories] = useState([...initialCategories])
  const [period, setPeriod] = useState('90')
  const [model, setModel] = useState('default')
  const [preview, setPreview] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [question, setQuestion] = useState(initialQuestion)
  const [diagnostics, setDiagnostics] = useState(null)
  const [messages, setMessages] = useState([])
  const [history, setHistory] = useState([])
  const [historySignature, setHistorySignature] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [page, setPage] = useState('setup')
  const dialog = useRef(null)
  const abort = useRef(null)
  const body = useRef(null)
  const approved = profile.aiAnalysisStatus === 'approved'
  const full = messages.length >= maxQuestions
  const canSend = approved && !!preview?.token && !preview.blocked && preview.context.sources.length > 0 && !full
  const sensitive = CATEGORIES.filter(item => item.sensitive && categories.includes(item.key))
  const sources = useMemo(() => new Map(preview?.context.sources.map(source => [source.id, source])), [preview])
  useAssistantDialog(dialog)
  useEffect(() => () => abort.current?.abort(), [])
  useLayoutEffect(() => {
    const node = body.current
    if (!node) return
    const latest = node.querySelector('.swimmer-ai-turn:last-of-type')
    node.scrollTop = latest ? latest.offsetTop - 14 : 0
    node.focus({ preventScroll: true })
  }, [page, messages.length])

  const reset = () => {
    setPreview(null)
    setDiagnostics(null)
    setConfirmed(false)
    setMessages([])
    setHistory([])
    setHistorySignature('')
    setError('')
    setPage('setup')
  }
  useEffect(() => {
    if (!approved) {
      abort.current?.abort()
      setBusy('')
      reset()
      setQuestion('')
    }
  }, [approved])

  const change = (next, nextPeriod = period, nextModel = model) => {
    if (abort.current) return
    setDiagnostics(null)
    setError('')
    setCategories(next)
    setPeriod(nextPeriod)
    setModel(nextModel)
  }
  const restart = () => {
    if (busy || (messages.length && !window.confirm('Starta om med nytt underlag? Dialogen och svaren rensas.'))) return
    reset()
  }
  const execute = async (action, more, onResult) => {
    if (!approved || abort.current) return
    const controller = new AbortController()
    abort.current = controller
    setBusy(action)
    setError('')
    try {
      const result = await request('/api/workouts', code, {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, profileId: profile.id, categories, period, model, ...more }),
      })
      if (!controller.signal.aborted) onResult(result)
    } catch (failure) {
      if (controller.signal.aborted) return
      if (failure.status === 409 || /på nytt|hör inte|starta en ny/i.test(failure.message)) reset()
      else if (preview) { setConfirmed(false); setPage('review') }
      setError(failure.message || 'Kunde inte hämta svar. Försök igen.')
    } finally {
      abort.current = null
      if (!controller.signal.aborted) setBusy('')
    }
  }
  const prepare = () => {
    if (!categories.length || page !== 'setup' || abort.current) return
    setDiagnostics(null)
    execute('swimmer-assistant-preview', {}, result => {
      if (!result.context) {
        setDiagnostics(result)
        setError(result.budgetMessage || 'Underlaget kunde inte visas. Ändra urvalet och granska igen.')
        return
      }
      setPreview({ ...result, wireContext: result.context, context: unpackAssistantContext(result.context) })
      setConfirmed(false)
      setPage('review')
    })
  }
  const ask = event => {
    event.preventDefault()
    const text = question.trim()
    if (!canSend || !confirmed || !text || text.length > 2000) return
    execute('swimmer-assistant-chat', {
      question: text, confirmed: true, token: preview.token, history, historySignature,
    }, result => {
      const { reply, telemetry, model } = result
      setMessages(current => [...current, { question: text, reply, telemetry, model }])
      setHistory(result.history)
      setHistorySignature(result.historySignature)
      setQuestion('')
      setPage('chat')
      if (result.logWarning) setError(result.logWarning)
    })
  }

  const suggestions = <Suggestions question={question} busy={!!busy} taperDialogue={taperDialogue} initialQuestion={initialQuestion}
    onChoose={text => { setQuestion(text); if (page === 'questions') setPage('chat') }} />
  const draft = <Draft label={'Fråga om ' + profile.displayName} question={question}
    setQuestion={setQuestion} busy={!!busy} compact={page !== 'setup'} />
  const thinking = busy === 'swimmer-assistant-chat'
  const hasChat = messages.length > 0
  const sensitiveNote = !!sensitive.length && <p className="swimmer-ai-warning">
    <strong>Granska extra noga</strong> {sensitive.map(item => item.label).join(', ')}.
  </p>
  return createPortal(<dialog ref={dialog} className="assistant-panel swimmer-assistant-dialog"
    aria-labelledby="swimmer-assistant-title" onCancel={event => { event.preventDefault(); onClose() }}>
    <header className="chat-header">
      <span className="chat-avatar" aria-hidden="true">{profile.emoji || '🏊'}</span>
      <div id="swimmer-assistant-title">
        <strong>{profile.displayName}</strong>
        <small>{taperDialogue ? 'Toppningsdialog' : 'Simkoll-assistenten'} · Tränarvyn</small>
      </div>
      <button type="button" onClick={onClose} aria-label="Stäng simmarassistenten"><Icon name="close" /></button>
    </header>

    {!approved ? <div className="chat-questions">
      <h2>Godkännande saknas</h2>
      <p>Personlig AI-analys kräver ett registrerat godkännande för {profile.displayName}. Följ klubbens rutin innan du använder assistenten.</p>
    </div> : <>
      <div ref={body} className={'swimmer-ai-body ' + (page === 'chat' ? 'chat-log' : 'chat-questions')}
        tabIndex={-1} aria-label={page === 'chat' ? 'Dialog om simmaren' : 'Fråga och underlag'}>
        {page === 'setup' && <>
          <h2>{taperDialogue ? 'Planera toppningen' : 'Vad vill du veta?'}</h2>
          {suggestions}
          {draft}
          <Selection {...{ categories, period, model, change, initialCategories, taperDialogue }} busy={!!busy} />
          {sensitiveNote}
          {diagnostics && <AssistantDataSize sizes={diagnostics.sizes} packing={diagnostics.packing} budget={diagnostics.budget} />}
        </>}

        {page === 'review' && <>
          <div className="swimmer-ai-review-head">
            <h2>Granska underlaget</h2>
            <button type="button" disabled={!!busy} onClick={restart}>{hasChat ? 'Ny dialog' : 'Ändra val'}</button>
          </div>
          <ReviewedSources {...{ preview, history, question }} />
          {sensitiveNote}
          {!canSend && !full && <p className="swimmer-ai-warning" role="alert">
            {preview.budgetMessage || 'Det saknas användbart underlag. Välj andra kategorier eller en annan period.'}
          </p>}
          {canSend && <label className="swimmer-ai-check swimmer-ai-consent">
            <input type="checkbox" checked={confirmed} disabled={!!busy} onChange={event => setConfirmed(event.target.checked)} />
            <span>Jag har granskat underlaget och bekräftar att det, frågan och dialogen får skickas till <strong>OpenAI:s API</strong> enligt klubbens godkännanden och rutiner.
              {!!sensitive.length && ' Det gäller även vald känslig fritext och hälsodata.'}
            </span>
          </label>}
          <p className="swimmer-ai-info">Dialogen är skrivskyddad och försvinner när du stänger fönstret. Simkoll sparar inte dialogen. OpenAI:s lagringsvillkor gäller även när lagring av modellsvar är avstängd.</p>
        </>}

        {page === 'questions' && <>
          <button type="button" className="chat-back" onClick={() => setPage('chat')}><Icon name="back" />Tillbaka till chatten</button>
          {suggestions}
        </>}
        {page === 'chat' && messages.map((message, index) =>
          <SwimmerAnswer key={index} message={message} sources={sources} />)}
      </div>

      <footer className="chat-footer">
        {error && <p role="alert">{error}</p>}
        {page === 'setup' ? <>
          <button type="button" className="swimmer-ai-primary" disabled={!!busy || !categories.length} onClick={prepare}>
            {busy ? 'Hämtar underlag…' : 'Granska underlag'}<Icon name="arrow" />
          </button>
          <small>Inget skickas till OpenAI i det här steget.</small>
        </> : <>
          {page === 'chat' && <div className="chat-links">
            {!full && confirmed && <button type="button" disabled={!!busy} onClick={() => setPage('questions')}>
              <Icon name="grid" />Snabbfrågor
            </button>}
            <button type="button" disabled={!!busy} onClick={() => setPage('review')}>
              {full || confirmed ? 'Visa underlag' : 'Granska och bekräfta underlag'}
            </button>
          </div>}
          {page === 'review' && hasChat && <button type="button" disabled={!!busy}
            onClick={() => setPage('chat')} className="swimmer-ai-primary"><Icon name="back" />Tillbaka till chatten</button>}
          {full && page === 'chat' && <>
            <button type="button" className="swimmer-ai-primary" onClick={restart}>Starta ny dialog</button>
            <small>Alla sex frågor är använda. Granska nytt underlag för att fortsätta.</small>
          </>}
          {!canSend && !full && <button type="button" className="swimmer-ai-primary" onClick={restart}>Ändra urval</button>}
          {canSend && (!hasChat || (confirmed && page !== 'review')) && <form onSubmit={ask}>
            {hasChat ? <div className="chat-input">
              {draft}
              <button type="submit" className="chat-send" aria-label="Skicka fråga till OpenAI"
                disabled={!!busy || !confirmed || !question.trim()}><Icon name="send" /></button>
            </div> : <>
              {draft}
              <button type="submit" className="swimmer-ai-primary" disabled={!!busy || !confirmed || !question.trim()}>
                {thinking ? 'Analyserar underlaget…' : 'Skicka fråga till OpenAI'}<Icon name="send" />
              </button>
            </>}
            {thinking && <p role="status">Assistenten arbetar med det granskade underlaget…</p>}
          </form>}
          {hasChat && !full && <small>OpenAI · {messages.length} av {maxQuestions} frågor · Svaren är rådgivande.</small>}
        </>}
      </footer>
    </>}
  </dialog>, document.body)
}
