import { TeamTable } from './quiz-activities.jsx'
import QuizPodium from './quiz-podium.jsx'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { startVisiblePolling } from './visible-refresh.js'
import { LIVE_QUIZ_CORRECT_POINTS, quizOptionLabel } from '../shared/quiz.js'
import { QuizDistribution, QuizStage } from './quiz-presentation.jsx'
import { QuizImage } from './quiz-question-image.jsx'

const quizApi = '/api/community'
const pointsLabel = new Intl.NumberFormat('sv-SE')
const nameOrder = new Intl.Collator('sv-SE')
const submit = (request, code, body, options) => request(quizApi, code, {
  ...options, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

function useLiveQuiz(quizId, code, request, player = false) {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const previous = useRef(null)
  const finished = state?.phase === 'finished'

  useEffect(() => {
    if (finished) return
    const controller = new AbortController()
    const stop = startVisiblePolling(async () => {
      try {
        const loaded = previous.current
        const round = loaded?.question ? String(loaded.round) : undefined
        const options = { signal: controller.signal, retry: false }
        const knownRound = round === undefined ? '' : `&round=${round}`
        const next = player
          ? await submit(request, code, { action: 'join-live-lobby', quizId, round }, options)
          : await request(`${quizApi}?quiz=live&id=${encodeURIComponent(quizId)}${knownRound}`, code, options)
        if (controller.signal.aborted) return
        const remaining = Date.parse(next.roundEndsAt) - Date.parse(next.serverNow)
        next.deadline = Number.isFinite(remaining) ? performance.now() + remaining : null
        if (next.question && loaded?.round === next.round && !next.question.image && loaded.question?.image) {
          next.question.image = loaded.question.image
        }
        previous.current = next
        setState(next)
        setError('')
      } catch (reason) {
        if (!controller.signal.aborted) {
          if (reason.status === 403 || reason.status === 404) { previous.current = null; setState(null) }
          setError(reason.message)
        }
        throw reason
      }
    }, 2000, { events: ['focus'] })
    return () => { controller.abort(); stop() }
  }, [attempt, code, finished, player, quizId, request])

  const refresh = useCallback(() => setAttempt(current => current + 1), [])
  return { state, error, refresh }
}

function useLiveCountdown(state, refresh) {
  const deadline = state?.phase === 'question' ? state.deadline : null
  const [now, setNow] = useState(() => performance.now())
  const refreshedRound = useRef(null)
  const remaining = deadline == null ? null : Math.max(0, deadline - now)
  const expired = remaining === 0

  useEffect(() => {
    if (deadline == null || expired) return
    const tick = () => setNow(performance.now())
    tick()
    const timer = window.setInterval(tick, 150)
    return () => window.clearInterval(timer)
  }, [deadline, expired])
  useEffect(() => {
    if (!expired || refreshedRound.current === state.round) return
    refreshedRound.current = state.round
    refresh()
  }, [expired, refresh, state?.round])

  if (remaining == null) return null
  const duration = Date.parse(state.roundEndsAt) - Date.parse(state.roundStartedAt)
  return { seconds: Math.ceil(Math.min(remaining, duration) / 1000), remaining, duration, expired }
}

function LiveTimer({ timer }) {
  if (!timer) return null
  return <div className="quiz-live-timer" data-ending={timer.seconds <= 5 || undefined}>
    <span role="timer" aria-label="Tid kvar">{timer.seconds} <small>s</small></span>
    <progress aria-label="Återstående svarstid" max={timer.duration} value={timer.remaining} />
  </div>
}

function LiveParticipantList({ participants }) {
  const names = [...participants].sort((a, b) => nameOrder.compare(a.name, b.name))
  return <ul className="quiz-live-attendance-list" role="list">
    {names.map(person => <li key={person.id}>
      {person.emoji && <span aria-hidden="true">{person.emoji}</span>}
      <strong>{person.name}</strong>
    </li>)}
  </ul>
}

function LobbyAttendance({ participants }) {
  const count = participants.length
  return <section className="quiz-live-attendance" aria-label="Deltagare i lobbyn">
    <p className="quiz-live-attendance-count" role="status">
      <strong>{count}</strong> {count === 1 ? 'simmare ansluten' : 'simmare anslutna'}
    </p>
    {count > 0 && <details>
      <summary>Vilka är anslutna?</summary>
      <LiveParticipantList participants={participants} />
    </details>}
  </section>
}

function LiveAnswerProgress({ answered, pending }) {
  const total = pending ? answered + pending.length : 0
  const complete = total > 0 && answered === total
  let label = `${answered} svar`
  if (complete) label = `Alla har svarat · ${answered} av ${total}`
  else if (total > 0) label = `${answered} av ${total} har svarat`

  return <div className="quiz-live-answer-progress">
    <span className="quiz-live-count" role="status" data-complete={complete || undefined}>{label}</span>
    {pending?.length > 0 && <details>
      <summary>Vilka har kvar?</summary>
      <div className="quiz-live-pending-panel"><LiveParticipantList participants={pending} /></div>
    </details>}
  </div>
}

export function LiveQuizHost({ quiz, groups, code, request, onClose }) {
  const teamMode = quiz.kind === 'team'
  const { state, error, refresh } = useLiveQuiz(quiz.id, code, request)
  const timer = useLiveCountdown(state, refresh)
  const [sending, setSending] = useState(false)
  const [nextRevision, setNextRevision] = useState(0)
  const [commandError, setCommandError] = useState('')
  const locked = useRef(false)
  const phase = state?.phase
  const revealed = phase === 'results'
  const [standingsRound, setStandingsRound] = useState(null)
  const standings = teamMode && revealed && standingsRound === state.round
  const last = state?.round === quiz.questionCount - 1
  const pending = sending || (state && nextRevision > state.revision)
  const command = phase === 'question' ? 'reveal' : revealed && last ? 'finish' : 'next'
  const button = phase === 'lobby' ? 'Starta första frågan' : phase === 'question' ? 'Visa gruppens svar'
    : last ? 'Avsluta livequizet' : 'Nästa fråga →'

  const advance = async () => {
    if (!state || error || locked.current || pending) return
    locked.current = true
    setSending(true)
    setCommandError('')
    try {
      const { revision } = await submit(request, code, { action: 'control-live-quiz', quizId: quiz.id, command, revision: state.revision })
      setNextRevision(revision)
    } catch (reason) { setCommandError(reason.message) }
    finally { locked.current = false; setSending(false); refresh() }
  }
  const responseCount = state?.responseCount ?? 0
  const question = state?.question
  const title = teamMode ? 'Lagtävling live' : 'Livequiz'
  return <QuizStage title={quiz.title} subtitle={phase === 'finished' ? title + ' · Avslutat' : title} total={quiz.questionCount}
    position={(state?.round ?? -1) + 1} page={standings ? 'teams' : phase === 'finished' ? quiz.questionCount : state?.round}
    onClose={onClose} closeLabel="Stäng visning"
    actions={<div className="quiz-live-stage-actions">
      {teamMode && revealed && <button type="button" disabled={pending} onClick={() => setStandingsRound(standings ? null : state.round)}>
        {standings ? 'Visa frågans svar' : 'Visa lagställning'}</button>}
      {state && phase !== 'finished' && <button aria-busy={pending} type="button" className="quiz-reveal-button" disabled={Boolean(pending || error)}
        onClick={advance}>{pending ? 'Uppdaterar…' : button}</button>}
      {phase === 'finished' && <button type="button" className="quiz-reveal-button" onClick={onClose}>Till resultatet →</button>}
    </div>}>
    {(error || commandError) && <p className="quiz-error" role="alert">{error || commandError}{' '}
      {error && <button type="button" onClick={refresh}>Hämta igen</button>}</p>}
    {!state && !error && <p role="status">Öppnar livequizet…</p>}
    {phase === 'lobby' && <div className="quiz-live-lobby">
      <span className="quiz-live-label">● {teamMode ? 'Lagtävling live' : 'Livequiz'}</span>
      <h3>Gör er redo</h3>
      <p>Öppna Simkoll på mobilen och tryck på <strong>Gå med live</strong> vid <strong>{quiz.title}</strong>.</p>
      <LobbyAttendance participants={state.lobbyParticipants || []} />
      {teamMode && <p>Högst snittpoäng bland lagets deltagare vinner.</p>}
      <p className="quiz-live-rules">{LIVE_QUIZ_CORRECT_POINTS} poäng för rätt svar. På frågor med tid ger ett snabbt rätt svar upp till {LIVE_QUIZ_CORRECT_POINTS} poäng extra.</p>
    </div>}
    {standings && <TeamTable results={state} groups={groups} questionCount={quiz.questionCount}/>}
    {question && !standings && <>
      <div className="quiz-stage-meta"><span>Fråga {state.round + 1} av {quiz.questionCount}</span>
        <div className="quiz-live-status"><LiveTimer timer={timer} />
          <LiveAnswerProgress key={state.round} answered={responseCount} pending={state.pendingParticipants} />
        </div>
      </div>
      <h3>{question.prompt}</h3>
      <div className="quiz-stage-question" data-image={Boolean(question.image?.url)}>
        <QuizImage image={question.image} />
        <QuizDistribution question={question} counts={state.counts || []} total={responseCount}
          showVotes={revealed} showCorrect={revealed} />
      </div>
      {revealed && question.explanation && <p className="quiz-stage-explanation">{question.explanation}</p>}
    </>}
    {phase === 'finished' && (teamMode
      ? <TeamTable results={state} groups={groups} questionCount={quiz.questionCount} final/>
      : quiz.anonymousResults
      ? <div className="quiz-stage-summary"><h3>Quizet är klart!</h3><p>Anonyma resultat · Tack för att ni var med!</p></div>
      : <QuizPodium entries={state.leaderboard || []} questionCount={quiz.questionCount} />)}
  </QuizStage>
}

function LiveQuestion({ quizId, state, code, request, refresh, connected }) {
  const timer = useLiveCountdown(state, refresh)
  const [saved, setSaved] = useState(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const locked = useRef(false)
  const heading = useRef(null)
  const { round, question, phase } = state
  const choice = saved ?? state.choice
  const revealed = phase === 'results'
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const choose = async index => {
    if (locked.current || choice != null || revealed || timer?.expired || !connected) return
    locked.current = true
    setSending(true)
    setError('')
    try {
      const vote = await submit(request, code, { action: 'vote-live-quiz', quizId, round, choice: index })
      setSaved(vote.choice)
    } catch (reason) { setError(reason.message); refresh() }
    finally { locked.current = false; setSending(false) }
  }
  return <section className="quiz-play quiz-live-question">
    <div className="quiz-progress"><span>Fråga {round + 1} av {state.questionCount}</span>
      <progress aria-label="Fråga i quizet" value={round + 1} max={state.questionCount} /></div>
    <LiveTimer timer={timer} />
    <h2 ref={heading} tabIndex={-1}>{question.prompt}</h2>
    <QuizImage image={question.image} />
    <div className="quiz-live-choices">
      {question.options.map((option, index) => <button type="button" key={index} className="quiz-choice" data-choice={index}
        data-selected={choice === index || undefined} data-correct={revealed && question.correctIndex === index || undefined}
        disabled={sending || choice != null || revealed || timer?.expired || !connected} onClick={() => choose(index)}>
        <span className="quiz-option-letter" aria-hidden="true">{quizOptionLabel(index)}</span><strong>{option}</strong>
        {revealed && question.correctIndex === index && <span className="quiz-correct-pill">✓ Rätt svar</span>}
      </button>)}
    </div>
    {choice != null && !revealed && <p className="quiz-success" role="status">Ditt svar är registrerat. Invänta resultatet.</p>}
    {timer?.expired && choice == null && <p role="status">Tiden är ute.</p>}
    {revealed && state.roundPoints != null && <p className="quiz-success" role="status">
      {question.correctIndex === choice ? 'Rätt svar' : 'Fel svar'} · {pointsLabel.format(state.roundPoints)} poäng
    </p>}
    {revealed && question.explanation && <p>{question.explanation}</p>}
    {error && <p className="quiz-error" role="alert">{error}</p>}
  </section>
}

export function LiveQuizPlayer({ quiz, code, request, onBack, onResults }) {
  const { state, error, refresh } = useLiveQuiz(quiz.id, code, request, true)
  return <section className="quiz-session" aria-labelledby="swimmer-live-title">
    <button type="button" className="back-button inline" onClick={onBack}>← Till startsidan</button>
    <header className="quiz-session-heading"><h1 id="swimmer-live-title">{quiz.title}</h1>
      <span className="quiz-pill" data-tone="open">Livequiz</span></header>
    {error && <p className="quiz-error" role="alert">{error}{' '}
      <button type="button" className="text-button" onClick={refresh}>Hämta igen</button></p>}
    {quiz.kind === 'team' ? <p className="quiz-team-badge">{quiz.teamName ? 'Ditt lag · ' + quiz.teamName : 'Du tävlar för din träningsgrupp'} · Lagets snittpoäng räknas</p>
      : <p className="quiz-visibility">{quiz.anonymousResults ? 'Anonyma resultat · Ditt namn visas inte med poängen.' : 'Ditt namn och dina poäng kan visas på topplistan.'}</p>}
    {!state && !error && <p role="status">Ansluter till livequizet…</p>}
    {state?.phase === 'lobby' && <section className="quiz-play quiz-live-wait" role="status">
      <h2>Du är redo</h2><p>Första frågan dyker upp här när tränaren startar.</p></section>}
    {state?.question && <LiveQuestion key={state.round} quizId={quiz.id} state={state} code={code} request={request}
      refresh={refresh} connected={!error} />}
    {state?.phase === 'finished' && <section className="quiz-play quiz-live-wait">
      <h2>Livequizet är klart</h2>
      {state.participated && <button className="secondary-button" type="button" onClick={onResults}>Se mina svar</button>}</section>}
  </section>
}
