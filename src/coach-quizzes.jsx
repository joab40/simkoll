import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { startVisiblePolling } from './visible-refresh.js'
import { normalizeQuizDraft, quizOptionLabel, QUIZ_LIMITS } from '../shared/quiz.js'
import QuizPresentation, { QuizDistribution } from './quiz-presentation.jsx'
import './quiz.css'

const quizApi = '/api/community'
const labels = { draft: 'Utkast', open: 'Öppet', closed: 'Avslutat' }
const dateLabel = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'Europe/Stockholm' })
const emptyQuestion = () => ({ prompt: '', options: ['', ''], correctIndex: null, explanation: '' })
const requestChange = (request, code, body) => request(quizApi, code, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

function audienceLabel(ids, groups, clubAvailable) {
  const names = new Map(groups)
  if (clubAvailable) return ids.length ? ids.map(id => names.get(id) || id).join(', ') : 'Hela klubben'
  return groups.filter(([id]) => !ids.length || ids.includes(id)).map(([, name]) => name).join(', ') || 'Valda grupper'
}

function QuizDraftEditor({ initial, groups, clubAvailable, code, request, onBack, onSave }) {
  const [draft, setDraft] = useState(initial)
  const [createId] = useState(() => initial.id ? undefined : crypto.randomUUID())
  const [club, setClub] = useState(clubAvailable && initial.targetGroups.length === 0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const saving = useRef(false)
  const titleRef = useRef(null)
  const audience = club ? [] : draft.targetGroups
  const changed = JSON.stringify({ ...draft, targetGroups: audience }) !== JSON.stringify(initial)

  useEffect(() => { titleRef.current?.focus({ preventScroll: true }) }, [])

  const changeQuestion = (index, update) => setDraft(current => ({ ...current,
    questions: current.questions.map((question, position) => position === index ? update(question) : question),
  }))
  const changeTarget = id => setDraft(current => ({ ...current, targetGroups: current.targetGroups.includes(id)
    ? current.targetGroups.filter(group => group !== id) : [...current.targetGroups, id],
  }))

  const save = async publish => {
    if (saving.current) return
    setError('')
    let data
    try {
      if (!club && !audience.length) throw new Error('Välj minst en träningsgrupp.')
      data = normalizeQuizDraft({ ...draft, targetGroups: audience }, { publish })
    } catch (reason) { setError(reason.message); return }
    saving.current = true
    setBusy(publish ? 'publish' : 'draft')
    try {
      const { quiz } = await requestChange(request, code, {
        action: 'save-quiz', quizId: initial.id, createId, revision: initial.revision, draft: data, publish,
      })
      onSave(quiz, publish ? 'Quizet är publicerat.' : 'Utkastet är sparat.')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
      saving.current = false
    }
  }

  return <section className="quiz-coach quiz-editor">
    <button type="button" className="back-button inline" disabled={Boolean(busy)} onClick={() => {
      if (!changed || window.confirm('Gå tillbaka och lämna de osparade ändringarna?')) onBack()
    }}>← Alla quiz</button>
    <header className="quiz-coach-heading">
      <h1>{initial.id ? 'Redigera quiz' : 'Nytt quiz'}</h1>
      {initial.id && <span className="quiz-pill" data-tone="draft">Utkast</span>}
    </header>
    <form className="quiz-editor-form" onSubmit={event => event.preventDefault()}>
      <fieldset className="quiz-settings-panel" disabled={Boolean(busy)}>
        <label>Titel<input ref={titleRef} value={draft.title} maxLength={QUIZ_LIMITS.title} placeholder="Till exempel Tävlingsrutiner"
          onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} /></label>
        <fieldset className="quiz-audience">
          <legend>Vem ska få quizet?</legend>
          {clubAvailable && <div className="quiz-group-pills">
            <label><input type="radio" name="quiz-audience" checked={club} onChange={() => setClub(true)} /> Hela klubben</label>
            <label><input type="radio" name="quiz-audience" checked={!club} onChange={() => setClub(false)} /> Valda grupper</label>
          </div>}
          {!club && <div className="quiz-group-pills quiz-target-groups">
            {groups.map(([id, name]) => <label key={id}><input type="checkbox" checked={draft.targetGroups.includes(id)}
              onChange={() => changeTarget(id)} /> {name}</label>)}
            {groups.length === 0 && <p className="empty">Det finns inga aktiva grupper att välja.</p>}
          </div>}
        </fieldset>
      </fieldset>
      <div className="quiz-editor-questions">
        {draft.questions.map((question, index) => <fieldset className="quiz-editor-question" disabled={Boolean(busy)} key={index}>
          <legend>Fråga {index + 1}</legend>
          <div className="quiz-question-top">
            <label>Fråga<input value={question.prompt} maxLength={QUIZ_LIMITS.prompt} placeholder="Skriv frågan"
              onChange={event => changeQuestion(index, current => ({ ...current, prompt: event.target.value }))} /></label>
            {draft.questions.length > 1 && <button type="button" className="quiz-remove"
              aria-label={`Ta bort fråga ${index + 1}`}
              onClick={() => setDraft(current => ({ ...current, questions: current.questions.filter((_, position) => position !== index) }))}>Ta bort</button>}
          </div>
          <div className="quiz-option-head"><span>Svarsalternativ</span><span>Rätt svar</span></div>
          <ol className="quiz-editor-options">
            {question.options.map((option, choice) => <li data-choice={choice} key={choice}>
              <span className="quiz-option-letter" aria-hidden="true">{quizOptionLabel(choice)}</span>
              <input aria-label={`Alternativ ${quizOptionLabel(choice)} för fråga ${index + 1}`} value={option} maxLength={QUIZ_LIMITS.option}
                onChange={event => changeQuestion(index, current => ({ ...current, options: current.options.map((item, position) =>
                  position === choice ? event.target.value : item) }))} />
              <label className="quiz-correct-select" title="Markera som rätt svar">
                <input type="radio" name={`quiz-correct-${index}`} aria-label={`Alternativ ${quizOptionLabel(choice)} är rätt`}
                  checked={question.correctIndex === choice}
                  onChange={() => changeQuestion(index, current => ({ ...current, correctIndex: choice }))} />
              </label>
              {question.options.length > 2 && <button type="button" className="quiz-option-remove" aria-label={`Ta bort svarsalternativ ${quizOptionLabel(choice)}`}
                onClick={() => changeQuestion(index, current => {
                  const correct = current.correctIndex
                  return { ...current, options: current.options.filter((_, position) => position !== choice),
                    correctIndex: correct === null || correct === choice ? null : correct > choice ? correct - 1 : correct }
                })}>×</button>}
            </li>)}
          </ol>
          {question.options.length < QUIZ_LIMITS.options && <button type="button" className="text-button quiz-add-option"
            onClick={() => changeQuestion(index, current => ({ ...current, options: [...current.options, ''] }))}>+ Svarsalternativ</button>}
          <details className="quiz-explanation" open={question.explanation ? true : undefined}>
            <summary>Förklaring i facit</summary>
            <textarea aria-label={`Förklaring till fråga ${index + 1}`} maxLength={QUIZ_LIMITS.explanation} rows={2}
              value={question.explanation} onChange={event => changeQuestion(index, current => ({ ...current, explanation: event.target.value }))}
              placeholder="Valfritt" />
          </details>
        </fieldset>)}
      </div>
      {draft.questions.length < QUIZ_LIMITS.questions && <button type="button" className="quiz-add-question" disabled={Boolean(busy)}
        onClick={() => setDraft(current => ({ ...current, questions: [...current.questions, emptyQuestion()] }))}>+ Lägg till fråga</button>}
      <footer className="quiz-editor-footer">
        {error && <p role="alert" className="quiz-error">{error}</p>}
        <div className="quiz-editor-actions">
          <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => save(false)}>
            {busy === 'draft' ? 'Sparar…' : 'Spara utkast'}
          </button>
          <button type="button" className="primary-button" disabled={Boolean(busy)} onClick={() => save(true)}>
            {busy === 'publish' ? 'Publicerar…' : 'Publicera till simmarna'}
          </button>
        </div>
      </footer>
    </form>
  </section>
}

function QuizResultView({ quiz, results, groups, clubAvailable, code, request, onBack, onSave, loadError }) {
  const [presenting, setPresenting] = useState(false)
  const [closing, setClosing] = useState(false)
  const [error, setError] = useState('')
  const open = quiz.status === 'open'
  const average = results.respondents ? Math.round(results.correctTotal / (results.respondents * quiz.questionCount) * 100) : null
  const close = async () => {
    if (closing || !window.confirm('Stäng quizet och visa facit för simmarna som har svarat?')) return
    setClosing(true)
    setError('')
    try {
      const { quiz: updated } = await requestChange(request, code, { action: 'close-quiz', quizId: quiz.id })
      onSave(updated, 'Quizet är avslutat och facit visas för deltagarna.')
    } catch (reason) { setError(reason.message) }
    finally { setClosing(false) }
  }
  return <section className="quiz-coach quiz-results">
    <button type="button" className="back-button inline" onClick={onBack} disabled={closing}>← Alla quiz</button>
    <header className="quiz-coach-heading">
      <div><span className="quiz-pill" data-tone={quiz.status}>{labels[quiz.status]}</span><h1>{quiz.title}</h1>
        <p>{audienceLabel(quiz.targetGroups, groups, clubAvailable)}</p></div>
      <div className="quiz-result-actions">
        {open && <button type="button" className="secondary-button" onClick={close} disabled={closing}>{closing ? 'Stänger…' : 'Stäng quiz'}</button>}
        <button type="button" className="primary-button" disabled={closing} onClick={() => setPresenting(true)}>⛶ Presentera</button>
      </div>
    </header>
    {(error || loadError) && <p className="quiz-error" role="status">{error || loadError}</p>}
    <div className="quiz-result-stats">
      <article><span>Inskickade svar</span><strong aria-live="polite">{results.respondents}</strong></article>
      <article><span>Rätt i snitt</span><strong>{average == null ? '—' : `${average} %`}</strong></article>
      <article><span>Frågor</span><strong>{quiz.questionCount}</strong></article>
    </div>
    <div className="quiz-result-questions">
      {quiz.questions.map((question, index) => <details className="quiz-result-question" key={index} open={index === 0 ? true : undefined}>
        <summary><span className="quiz-result-index">{index + 1}</span><strong>{question.prompt}</strong></summary>
        <QuizDistribution question={question} counts={results.counts[index]} total={results.respondents} showCorrect />
        {question.explanation && <p>{question.explanation}</p>}
      </details>)}
    </div>
    {presenting && <QuizPresentation quiz={quiz} results={results} onClose={() => setPresenting(false)} />}
  </section>
}

function CoachQuizDetail({ id, code, request, onBack, onSave, groups, clubAvailable }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const live = data?.quiz.status === 'open'
  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      try {
        const detail = await request(`${quizApi}?quiz=detail&id=${encodeURIComponent(id)}`, code, {
          signal: controller.signal, retry: false,
        })
        if (!controller.signal.aborted) { setData(detail); setError('') }
      } catch (reason) {
        if (!controller.signal.aborted) {
          if (reason.status === 403 || reason.status === 404) setData(null)
          setError(reason.message)
        }
        throw reason
      }
    }
    const stop = live ? startVisiblePolling(load, 8000, { events: ['focus'], freshFor: 6500 }) : null
    if (!stop) void load().catch(() => {})
    return () => { controller.abort(); stop?.() }
  }, [code, id, request, live, attempt])
  if (!data) return <section className="quiz-coach">
    <button type="button" className="back-button inline" onClick={onBack}>← Alla quiz</button>
    {error ? <p className="quiz-error" role="alert">{error} <button type="button" className="text-button" onClick={() => { setError(''); setAttempt(current => current + 1) }}>Hämta igen</button></p>
      : <p className="empty" role="status">Hämtar quizet…</p>}
  </section>
  if (data.quiz.status === 'draft') return <QuizDraftEditor initial={data.quiz} groups={groups}
    clubAvailable={clubAvailable} code={code} request={request} onBack={onBack} onSave={onSave} />
  return <QuizResultView {...data} groups={groups} clubAvailable={clubAvailable} code={code} request={request}
    onBack={onBack} onSave={onSave} loadError={error} />
}

export default function CoachQuizzes({ code, groups, clubAvailable, request = apiRequest }) {
  const [quizzes, setQuizzes] = useState(null)
  const [selection, setSelection] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (selection) return
    const controller = new AbortController()
    request(`${quizApi}?quiz=list`, code, { signal: controller.signal, retry: false }).then(data => {
      if (!controller.signal.aborted) { setQuizzes(data.quizzes); setError('') }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason.message)
    })
    return () => controller.abort()
  }, [code, request, selection, attempt])

  const open = id => { setNotice(''); setSelection({ id, version: 0 }) }
  const onBack = () => { setSelection(null); setNotice('') }
  const onSave = (quiz, message) => {
    setSelection(current => ({ id: quiz.id, version: current.version + 1 }))
    setNotice(message)
  }
  if (selection) return <>
    {notice && <p className="quiz-coach quiz-success" role="status">{notice}</p>}
    {selection.id === 'new'
      ? <QuizDraftEditor initial={{ title: '', targetGroups: clubAvailable ? [] : groups.map(([id]) => id), questions: [emptyQuestion()] }}
        groups={groups} clubAvailable={clubAvailable} code={code} request={request} onBack={onBack} onSave={onSave} />
      : <CoachQuizDetail key={`${selection.id}:${selection.version}`} id={selection.id} code={code} request={request}
        groups={groups} clubAvailable={clubAvailable} onBack={onBack} onSave={onSave} />}
  </>

  return <section className="quiz-coach quiz-library">
    <header className="quiz-coach-heading"><h1>Quiz</h1>
      <button type="button" className="primary-button" onClick={() => open('new')}>Nytt quiz +</button></header>
    {error && <p className="quiz-error" role="alert">{error} <button type="button" className="text-button"
      onClick={() => { setError(''); setAttempt(current => current + 1) }}>Hämta igen</button></p>}
    {!quizzes && !error && <p className="empty" role="status">Hämtar klubbens quiz…</p>}
    {quizzes?.length === 0 && <div className="quiz-library-empty">
      <strong>Inga quiz ännu</strong><p>Skapa frågor om till exempel tävlingsrutiner, regler eller teknik.</p>
    </div>}
    {quizzes?.length > 0 && <ul className="quiz-library-list">{quizzes.map(quiz => <li key={quiz.id}>
      <button type="button" className="quiz-library-item" onClick={() => open(quiz.id)}>
        <span className="quiz-pill" data-tone={quiz.status}>{labels[quiz.status]}</span>
        <strong>{quiz.title}</strong>
        <small>{audienceLabel(quiz.targetGroups, groups, clubAvailable)} · {quiz.questionCount === 1 ? '1 fråga' : `${quiz.questionCount} frågor`}
          {quiz.publishedAt && ` · ${dateLabel.format(new Date(quiz.publishedAt))}`}</small>
        <span className="quiz-library-arrow" aria-hidden="true">→</span>
      </button>
    </li>)}</ul>}
  </section>
}
