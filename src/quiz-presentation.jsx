import QuizPodium from './quiz-podium.jsx'
import { isWritten, isScored, activityNames } from '../shared/quiz.js'
import { ScaleMean, TeamTable, WrittenResults } from './quiz-activities.jsx'
import React, { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { enterBalanceFullscreen as enterFullscreen, exitBalanceFullscreen as exitFullscreen } from './balance-fullscreen.js'
import { useScreenWakeLock } from './use-screen-wake-lock.js'
import { quizOptionLabel } from '../shared/quiz.js'
import { QuizImage } from './quiz-question-image.jsx'

export function QuizDistribution({ question, counts = [], total, showCorrect, showVotes = true }) {
  return <ul className="quiz-distribution">
    {question.options.map((option, index) => {
      const count = counts[index] || 0
      const share = total ? Math.round(count / total * 100) : 0
      const correct = showCorrect && index === question.correctIndex
      return <li className="quiz-distribution-option" data-choice={index} data-correct={correct || undefined} key={index}>
        <div className="quiz-distribution-label">
          <span className="quiz-option-letter" aria-hidden="true">{quizOptionLabel(index)}</span>
          <strong>{option}</strong>
          {correct && <span className="quiz-correct-pill">✓ Rätt svar</span>}
          {showVotes && <span className="quiz-distribution-count">
            <strong>{share} %</strong><small>{count} svar</small>
          </span>}
        </div>
        {showVotes && <div className="quiz-distribution-track" aria-hidden="true"><i style={{ '--quiz-share': `${share}%` }} /></div>}
      </li>
    })}
  </ul>
}

export function QuizStage({ title, subtitle, total, position, page = position, onClose, onKeyDown, children, actions, closeLabel = 'Stäng' }) {
  const [fullscreen, setFullscreen] = useState(false)
  const dialog = useRef(null)
  const stage = useRef(null)
  const close = useRef(null)
  const content = useRef(null)
  const id = useId()
  const canFullscreen = document.fullscreenEnabled || document.webkitFullscreenEnabled

  useScreenWakeLock()
  useEffect(() => {
    const element = dialog.current
    const target = stage.current
    const restoreFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    const sync = () => setFullscreen((document.fullscreenElement || document.webkitFullscreenElement) === target)
    document.body.style.overflow = 'hidden'
    element.showModal()
    close.current?.focus({ preventScroll: true })
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
      void exitFullscreen(target, document).catch(() => {})
      element.close()
      document.body.style.overflow = previousOverflow
      restoreFocus?.focus?.({ preventScroll: true })
    }
  }, [])

  useEffect(() => { content.current?.scrollTo({ top: 0 }) }, [page])
  const fullscreenToggle = async () => {
    const target = stage.current
    if (fullscreen) await exitFullscreen(target, document).catch(() => {})
    else {
      await enterFullscreen(target, document)
      if (!target.isConnected) await exitFullscreen(target, document).catch(() => {})
    }
  }

  return createPortal(<dialog className="quiz-presentation" ref={dialog} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); onClose() }} onKeyDown={onKeyDown}>
    <div className="quiz-stage" ref={stage}>
      <header className="quiz-stage-header">
        <div><h2 id={id}>{title}</h2><p>{subtitle}</p></div>
        <div className="quiz-stage-controls">
          {canFullscreen && <button type="button" onClick={fullscreenToggle}>{fullscreen ? 'Lämna helskärm' : '⛶ Helskärm'}</button>}
          <button type="button" onClick={onClose} ref={close}>{closeLabel} <span aria-hidden="true">×</span></button>
        </div>
      </header>
      <progress className="quiz-stage-progress" aria-label="Genomgångens framsteg"
        value={position} max={total} />
      <div className="quiz-stage-scroll" ref={content}>
        <section className="quiz-stage-content">{children}</section>
      </div>
      <footer className="quiz-stage-footer">{actions}</footer>
    </div>
  </dialog>, document.body)
}

export default function QuizPresentation({ quiz, results, groupName, groups, approved, podiumOnly = false, onClose }) {
  const scored = isScored(quiz.kind)
  const written = isWritten(quiz.kind)
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState(0)
  const summary = index === quiz.questionCount
  const canShowPodium = quiz.status === 'closed' && quiz.anonymousResults === false && results.leaderboard?.length > 0
  const [podium, setPodium] = useState(podiumOnly)
  if (podium && canShowPodium) return <QuizStage title={quiz.title} subtitle={groupName || 'Alla deltagargrupper'}
    position={1} total={1} onClose={onClose} actions={<button type="button" className="quiz-reveal-button"
      onClick={() => podiumOnly ? onClose() : setPodium(false)}>Till resultatet →</button>}>
    <QuizPodium entries={results.leaderboard} questionCount={quiz.questionCount}/>
  </QuizStage>
  const question = quiz.questions[index]
  const average = scored && results.respondents ? Math.round(results.correctTotal / (results.respondents * quiz.questionCount) * 100) : null
  const move = (next, step = 0) => {
    if (next < 0 || next > quiz.questionCount || next === index) return
    setIndex(next)
    setPhase(step)
  }
  const keys = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    move(index + (event.key === 'ArrowLeft' ? -1 : 1))
  }
  return <QuizStage title={quiz.title} subtitle={`${groupName || 'Alla deltagargrupper'} · ${quiz.status === 'open' ? 'Öppet' : 'Avslutat'}`}
    total={quiz.questionCount} position={Math.min(index + 1, quiz.questionCount)} page={index} onClose={onClose} onKeyDown={keys}
    actions={<>
      <button type="button" disabled={index === 0} onClick={() => move(index - 1)}>← Föregående</button>
      {!summary && <button type="button" className="quiz-reveal-button"
        onClick={() => setPhase(current => (current + 1) % (scored ? 3 : 2))}>
        {scored ? ['Visa svarsfördelning', 'Visa facit', 'Visa frågan igen'][phase] : phase ? 'Dölj svar' : 'Visa svar'}
      </button>}
      {summary && canShowPodium ? <button type="button" className="quiz-reveal-button" onClick={()=>setPodium(true)}>Visa prispall →</button>
        : <button type="button" disabled={summary} onClick={() => move(index + 1)}>{index === quiz.questionCount - 1 ? 'Sammanfattning →' : 'Nästa →'}</button>}
    </>}>
          {summary ? <div className="quiz-stage-summary">
            <h3>{activityNames[quiz.kind || 'knowledge']}</h3>
            {quiz.kind === 'team' && <TeamTable groups={groups} results={results} questionCount={quiz.questionCount}/>}
            <div className="quiz-stage-stats">
              <article><span>Inskickade svar</span><strong aria-live="polite">{results.respondents}</strong></article>
              {scored && <article><span>Rätt i snitt</span><strong>{average == null ? '—' : `${average} %`}</strong></article>}
              <article><span>Frågor</span><strong>{quiz.questionCount}</strong></article>
            </div>
            <ol className="quiz-stage-review">
              {quiz.questions.map((item, position) => {
                const correct = results.counts[position]?.[item.correctIndex] || 0
                const total = (results.counts[position] || []).reduce((sum, count) => sum + count, 0)
                const share = total ? Math.round(correct / total * 100) : null
                return <li key={position}><button type="button" onClick={() => move(position, scored ? 2 : 1)}>
                  <span className="quiz-stage-review-number">{position + 1}</span><strong>{item.prompt}</strong>
                  <span>{!scored ? 'Visa svar' : share == null ? 'Inga svar' : `${share} % rätt`}</span><span aria-hidden="true">→</span>
                </button></li>
              })}
            </ol>
          </div> : <>
            <div className="quiz-stage-meta">
              <span>Fråga {index + 1} av {quiz.questionCount}</span>
              {phase > 0 && <span aria-live="polite">{written ? results.respondents : (results.counts[index] || []).reduce((sum, count) => sum + count, 0)} svar</span>}
            </div>
            <h3>{question.prompt}</h3>
            <div className="quiz-stage-question" data-image={Boolean(question.image?.url)}>
              <QuizImage image={question.image} />
              {written ? phase > 0 && <WrittenResults kind={quiz.kind} items={results.texts?.[index] || []} selected={approved[index] || []}/> : <div>
              {quiz.kind === 'scale' && phase > 0 && <ScaleMean counts={results.counts[index] || []}/>}
              <QuizDistribution question={question} counts={results.counts[index]} total={(results.counts[index] || []).reduce((sum, count) => sum + count, 0)}
                showCorrect={phase === 2} showVotes={phase > 0} /></div>}
            </div>
            {phase === 2 && question.explanation && <p className="quiz-stage-explanation">{question.explanation}</p>}
          </>}
  </QuizStage>
}
