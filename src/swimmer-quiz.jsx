import { activityNames, isScored, isWritten, textLimit } from '../shared/quiz.js'
import { ActivityIcon } from './quiz-activities.jsx'
import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { startVisiblePolling } from './visible-refresh.js'
import { quizOptionLabel } from '../shared/quiz.js'
import { QuizImage } from './quiz-question-image.jsx'
import { LiveQuizPlayer } from './live-quiz.jsx'
import './quiz.css'

const quizApi = '/api/community'
const detailUrl = id => `${quizApi}?quiz=detail&id=${encodeURIComponent(id)}`

export function QuizHomeCard({ code, onOpen, request = apiRequest }) {
  const [quizzes, setQuizzes] = useState([])
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const stop = startVisiblePolling(async () => {
      try {
        const data = await request(`${quizApi}?quiz=list`, code, { signal: controller.signal, retry: false })
        if (!controller.signal.aborted) setQuizzes(data.quizzes)
      } catch (error) {
        if (!controller.signal.aborted && error.status === 403) setQuizzes([])
        throw error
      }
    }, 15000, { freshFor: 5000 })
    return () => { controller.abort(); stop() }
  }, [code, request])

  if (!quizzes.length) return null
  const ordered = [...quizzes].sort((a,b) => {
    const priority = q => q.status === 'closed' ? 3 : q.liveMode ? 0 : q.submittedAt ? 2 : 1
    return priority(a) - priority(b)
  })
  const pending = quizzes.filter(quiz => quiz.status === 'open' && !quiz.liveMode && !quiz.submittedAt).length
  const hasLive = quizzes.some(quiz => quiz.liveMode && quiz.status === 'open')
  return <section className="quiz-home" aria-label="Quiz från tränarna">
    <header className="quiz-home-heading">
      <span className="quiz-home-icon" aria-hidden="true">?</span>
      <h2>Quiz från tränarna</h2>
      {(hasLive || pending > 0) && <span className="quiz-pill" data-tone="open">{hasLive ? 'Livequiz' : `${pending} att svara på`}</span>}
    </header>
    <ul className="quiz-home-list">
      {(expanded ? ordered : ordered.slice(0, 3)).map(quiz => {
        const live = quiz.status === 'open' && quiz.liveMode
        const available = quiz.status === 'open' && (live || !quiz.submittedAt)
        const action = live ? 'Gå med live' : available ? (quiz.kind === 'poll' ? 'Rösta' : 'Svara') : quiz.status === 'closed' && isScored(quiz.kind) ? 'Se resultat' : 'Visa svar'
        return <li key={quiz.id}>
          <button type="button" className="quiz-home-item" onClick={() => onOpen(quiz.id, quiz.reminder?.id)} aria-label={`${action} · ${quiz.title}`}>
            <ActivityIcon kind={quiz.kind}/><span><strong>{quiz.title}</strong><small>{activityNames[quiz.kind || 'knowledge']} · {quiz.questionCount === 1 ? '1 fråga' : `${quiz.questionCount} frågor`}
              {live ? ' · Livequiz' : quiz.submittedAt && quiz.status === 'open' && ' · Inskickat'}
              {available && quiz.reminder && ' · Påminnelse'}</small></span>
            <span className={available ? 'quiz-home-action is-open' : 'quiz-home-action'}>{action} <span aria-hidden="true">→</span></span>
          </button>
        </li>
      })}
    </ul>
    {quizzes.length > 3 && <button type="button" className="text-button quiz-home-more" aria-expanded={expanded}
      onClick={() => setExpanded(current => !current)}>{expanded ? 'Visa färre' : `Visa alla ${quizzes.length} quiz`}</button>}
  </section>
}

function SwimmerQuizReceipt({ quiz, submission }) {
  const published = isScored(quiz.kind) && quiz.status === 'closed'
  return <div className="quiz-receipt">
    <section className="quiz-receipt-status" aria-live="polite">
      <span className="quiz-receipt-symbol" aria-hidden="true">✓</span>
      <div>
        <h2>{published ? `${submission.correctCount} av ${quiz.questionCount} rätt` : 'Dina svar är inskickade'}</h2>
        {submission.points != null && <p>{submission.points.toLocaleString('sv-SE')} poäng</p>}
        {!published && isScored(quiz.kind) && <p>Facit visas här när tränaren stänger quizet.</p>}
      </div>
    </section>
    <ol className="quiz-receipt-list">
      {quiz.questions.map((question, index) => {
        const chosen = submission.choices[index]
        const correct = chosen === question.correctIndex
        return <li key={index}>
          <div className="quiz-receipt-question"><h3>{question.prompt}</h3>
            {published && <span className="quiz-pill" data-tone={correct ? 'open' : 'draft'}>{correct ? 'Rätt' : 'Facit'}</span>}</div>
          <QuizImage image={question.image} />
          {chosen == null ? <p>Frågan hoppades över.</p> : <p>Ditt svar <strong>{isWritten(quiz.kind) ? chosen : question.options[chosen]}</strong></p>}
          {published && !correct && <p>Rätt svar <strong>{question.options[question.correctIndex]}</strong></p>}
          {published && question.explanation && <p>{question.explanation}</p>}
        </li>
      })}
    </ol>
  </div>
}

export default function SwimmerQuiz({ code, quizId, onBack, request = apiRequest }) {
  const [data, setData] = useState(null)
  const [step, setStep] = useState(0)
  const [choices, setChoices] = useState([])
  const [attempt, setAttempt] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [saving, setSaving] = useState(false)
  const locked = useRef(false)
  const heading = useRef(null)
  const awaitingResults = Boolean(data?.submission && data.quiz.status === 'open')

  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      try {
        const detail = await request(detailUrl(quizId), code, { signal: controller.signal, retry: false })
        if (controller.signal.aborted) return
        setData(detail)
        setLoadError('')
      } catch (error) {
        if (!controller.signal.aborted) {
          if (error.status === 403 || error.status === 404) setData(null)
          setLoadError(error.message)
        }
        throw error
      }
    }
    const stop = awaitingResults ? startVisiblePolling(load, 15000, { freshFor: 10000 }) : null
    if (!stop) void load().catch(() => {})
    return () => { controller.abort(); stop?.() }
  }, [code, quizId, request, awaitingResults, attempt])

  const kind = data?.quiz.kind
  const valid = value => isWritten(kind)
    ? !!value?.trim() && value.length <= textLimit(kind) && (kind !== 'cloud' || !/\s/.test(value.trim()))
    : Number.isInteger(value)
  const advance = async event => {
    event.preventDefault()
    if (locked.current || !valid(choices[step])) return
    if (step + 1 < data.quiz.questionCount) {
      setStep(current => current + 1)
      heading.current?.focus({ preventScroll: true })
      return
    }
    if (data.quiz.questions.some((_, index) => !valid(choices[index]))) return
    locked.current = true
    setSaving(true)
    setSubmitError('')
    try {
      const { submittedAt } = await request(quizApi, code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit-quiz', quizId, choices }),
      })
      setData(current => ({ ...current, submission: { submittedAt, choices } }))
      heading.current?.focus({ preventScroll: true })
    } catch (error) {
      setSubmitError(error.message)
      if ([403, 404, 409].includes(error.status)) setAttempt(current => current + 1)
    } finally {
      setSaving(false)
      locked.current = false
    }
  }

  if (!data) return <section className="quiz-session">
    <button type="button" className="back-button inline" onClick={onBack}>← Till startsidan</button>
    {loadError ? <p role="alert">{loadError} <button type="button" className="text-button" onClick={() => { setLoadError(''); setAttempt(current => current + 1) }}>Hämta igen</button></p>
      : <p className="empty" role="status">Öppnar quizet…</p>}
  </section>

  const { quiz, submission } = data
  if (quiz.liveMode && quiz.status === 'open') return <LiveQuizPlayer quiz={quiz} code={code} request={request}
    onBack={onBack} onResults={() => setAttempt(current => current + 1)} />
  const question = quiz.questions[step]
  return <section className="quiz-session" aria-labelledby="swimmer-quiz-title">
    <button type="button" className="back-button inline" disabled={saving} onClick={onBack}>← Till startsidan</button>
    <header className="quiz-session-heading"><h1 id="swimmer-quiz-title" ref={heading} tabIndex={-1}>{quiz.title}</h1></header>
    {quiz.kind === 'team' && <p className="quiz-team-badge">{quiz.teamName ? 'Ditt lag · ' + quiz.teamName : 'Du tävlar för din träningsgrupp'}</p>}
    {submission ? <SwimmerQuizReceipt quiz={quiz} submission={submission} />
      : quiz.status === 'closed' ? <p className="empty">Tränaren har stängt quizet.</p> : <form className="quiz-play" onSubmit={advance}>
        {!quiz.kind && <p className="quiz-visibility">{quiz.anonymousResults
          ? 'Anonyma resultat · Tränaren ser att du har svarat, men ditt resultat visas utan namn.'
          : 'Ditt namn och dina poäng kan visas på topplistan. Varje rätt svar ger 500 poäng.'}</p>}
        <div className="quiz-progress"><span>Fråga {step + 1} av {quiz.questionCount}</span>
          <progress aria-label="Fråga i quizet" value={step + 1} max={quiz.questionCount} /></div>
        <fieldset className="quiz-play-choices" disabled={saving}>
          <legend>{question.prompt}</legend>
          <QuizImage image={question.image} />
          {isWritten(kind) && <label className="qa-write">{kind === 'cloud' ? 'Skriv ett ord' : 'Skriv ditt svar'}
            <textarea key={step} rows={kind === 'cloud' ? 1 : 4} maxLength={textLimit(kind)} value={choices[step] || ''}
              onChange={event => { const next = [...choices]; next[step] = event.target.value; setChoices(next) }}/>
            <small>{kind === 'cloud' && /\s/.test(choices[step]?.trim()) ? 'Ange bara ett ord.' : 'Tränaren kan visa svaret utan ditt namn på storbild.'}</small>
          </label>}
          {kind === 'scale' && <p>1 = Väldigt lite · 5 = Väldigt mycket</p>}
          <div className={kind === 'scale' ? 'qa-scale' : 'qa-options'}>
          {question.options.map((option, index) => <label className="quiz-choice" data-choice={index} key={index}>
            <input type="radio" name="quiz-answer" checked={choices[step] === index}
              onChange={() => setChoices(current => Array.from({ length: Math.max(current.length, step + 1) },
                (_, position) => position === step ? index : current[position]))} />
            {kind !== 'scale' && <span className="quiz-option-letter" aria-hidden="true">{quizOptionLabel(index)}</span>}<strong>{option}</strong>
          </label>)}
          </div>
        </fieldset>
        <div className="quiz-play-actions">
          {step > 0 && <button type="button" className="secondary-button" disabled={saving}
            onClick={() => { setStep(current => current - 1); heading.current?.focus({ preventScroll: true }) }}>← Föregående</button>}
          <button className="primary-button" disabled={saving || !valid(choices[step])}>
            {saving ? 'Skickar…' : step + 1 === quiz.questionCount ? 'Skicka mina svar' : 'Nästa fråga →'}
          </button>
        </div>
        {submitError && <p className="quiz-error" role="alert">{submitError}</p>}
      </form>}
    {loadError && <p className="quiz-error" role="status">{loadError}</p>}
  </section>
}
