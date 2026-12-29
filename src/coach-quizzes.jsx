import QuizTeams, { arrangeTeams, starterTeams } from './quiz-teams.jsx'
import QuizPodium from './quiz-podium.jsx'
import { activityNames, isScored, isWritten } from '../shared/quiz.js'
import { activityExample, ActivityPicker, ActivityHint, WrittenResults, TeamTable, ScaleMean } from './quiz-activities.jsx'
import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { startVisiblePolling } from './visible-refresh.js'
import { LIVE_QUIZ_SECONDS, normalizeQuizDraft, quizOptionLabel, QUIZ_LIMITS } from '../shared/quiz.js'
import QuizPresentation, { QuizDistribution } from './quiz-presentation.jsx'
import { LiveQuizHost } from './live-quiz.jsx'
import QuizAudience, { useQuizPeople } from './quiz-audience.jsx'
import QuizImageEditor, { QuizImage } from './quiz-question-image.jsx'
import QuizParticipation from './quiz-participation.jsx'
import QuizImport from './quiz-import.jsx'
import './quiz.css'

const quizApi = '/api/community'
const labels = { draft: 'Utkast', open: 'Öppet', closed: 'Avslutat' }
const dateLabel = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Stockholm' })
const emptyQuestion = () => ({ prompt: '', options: ['', ''], correctIndex: null, explanation: '' })
const withEditorKey = question => ({ ...question, editorKey: crypto.randomUUID() })
const hasEmptySlot = questions => {
  const last = questions.at(-1)
  return last && !last.prompt && !last.options.some(Boolean) && last.correctIndex == null &&
    !last.explanation && !last.image && last.timeLimitSeconds == null
}
function appendImport(draft, imported) {
  const questions = hasEmptySlot(draft.questions) ? draft.questions.slice(0, -1) : draft.questions
  return { ...draft, title: draft.title.trim() ? draft.title : imported.title,
    questions: [...questions, ...imported.questions.map(withEditorKey)] }
}
const requestChange = (request, code, body) => request(quizApi, code, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

function audienceLabel(quiz, groups, clubAvailable) {
  const ids = quiz.targetGroups
  const names = new Map(groups)
  if (quiz.targetCount != null) {
    if (!ids.every(id => names.has(id))) return 'Valda simmare'
    return quiz.targetCount === 1 ? '1 vald simmare' : `${quiz.targetCount} valda simmare`
  }
  if (clubAvailable) return ids.length ? ids.map(id => names.get(id) || id).join(', ') : 'Hela klubben'
  return groups.filter(([id]) => !ids.length || ids.includes(id)).map(([, name]) => name).join(', ') || 'Valda grupper'
}

function QuizDraftEditor({ initial, imported, groups, clubAvailable, aiEnabled, code, request, onBack, onSave }) {
  const kind = initial.kind || 'knowledge'
  const scored = isScored(kind)
  const initialMode = initial.teams ? 'custom' : initial.targetProfiles ? 'people' : !initial.copyFrom && kind !== 'team' && clubAvailable && !initial.targetGroups.length ? 'club' : 'groups'
  const [draft, setDraft] = useState(() => {
    const base = { ...initial, questions: initial.questions.map(withEditorKey), targetProfiles: initial.targetProfiles || [] }
    return imported ? appendImport(base, imported) : base
  })
  const [createId] = useState(() => initial.id ? undefined : crypto.randomUUID())
  const [mode, setMode] = useState(initialMode)
  const [teams, setTeams] = useState(initial.teams || starterTeams)
  const custom = mode === 'custom'
  const [busy, setBusy] = useState('')
  const [imageTasks, setImageTasks] = useState(0)
  const [error, setError] = useState('')
  const saving = useRef(false)
  const titleRef = useRef(null)
  const recipients = useQuizPeople(code, request, mode === 'people' || custom)
  const questions = draft.questions.map(({ editorKey, ...question }) => question)
  const changed = draft.anonymousResults !== initial.anonymousResults || draft.title !== initial.title || mode !== initialMode || Boolean(draft.liveMode) !== Boolean(initial.liveMode)
    || (custom && JSON.stringify(teams) !== JSON.stringify(initial.teams))
    || JSON.stringify(draft.targetGroups) !== JSON.stringify(initial.targetGroups)
    || JSON.stringify(draft.targetProfiles) !== JSON.stringify(initial.targetProfiles || [])
    || JSON.stringify(questions) !== JSON.stringify(initial.questions)

  useEffect(() => { titleRef.current?.focus({ preventScroll: true }) }, [])

  const changeQuestion = (index, update) => setDraft(current => ({ ...current,
    questions: current.questions.map((question, position) => position === index ? update(question) : question),
  }))
  const save = async publish => {
    if (saving.current || imageTasks > 0) return
    setError('')
    let data
    try {
      let targetGroups = mode === 'club' ? [] : draft.targetGroups
      let targetProfiles
      if (mode === 'people' || custom) {
        targetProfiles = draft.targetProfiles
        if (!recipients.people) throw new Error('Hämta simmarna innan du sparar.')
        if (!targetProfiles.length) throw new Error('Välj minst en simmare.')
        const selected = new Set(targetProfiles)
        const allowed = new Set(groups.map(([id]) => id))
        const people = recipients.people.filter(person => selected.has(person.id) && allowed.has(person.group))
        if (people.length !== selected.size) throw new Error('Rensa otillgängliga val i mottagarlistan.')
        targetGroups = [...new Set(people.map(person => person.group))].sort()
      }
      if (mode === 'groups' && !targetGroups.length) throw new Error('Välj minst en träningsgrupp.')
      data = normalizeQuizDraft({ kind, teams: custom ? teams : undefined, title: draft.title, targetGroups, targetProfiles, questions, liveMode: draft.liveMode }, { publish })
    } catch (reason) { setError(reason.message); return }
    saving.current = true
    setBusy(publish ? 'publish' : 'draft')
    try {
      const { quiz } = await requestChange(request, code, {
        action: 'save-quiz', quizId: initial.id, createId, copyFrom: initial.copyFrom, revision: initial.revision, draft: { ...data, liveMode: draft.liveMode === true,
          ...(kind === 'knowledge' ? { anonymousResults: Boolean(draft.anonymousResults) } : {}) }, publish,
      })
      onSave(quiz, publish ? 'Publicerat! Simmarna kan nu svara från startsidan.' : 'Utkastet är sparat.')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
      saving.current = false
    }
  }

  return <section className="quiz-coach quiz-editor">
    <button type="button" className="back-button inline" disabled={Boolean(busy)} onClick={() => {
      if ((!changed && imageTasks === 0) || window.confirm('Gå tillbaka och lämna de osparade ändringarna?')) onBack()
    }}>← Alla aktiviteter</button>
    <header className="quiz-coach-heading">
      <h1>{activityNames[kind]}</h1>
      {initial.id && <span className="quiz-pill" data-tone="draft">Utkast</span>}
      {scored && <QuizImport kind={kind} title={draft.title} disabled={Boolean(busy) || imageTasks > 0}
        capacity={QUIZ_LIMITS.questions - questions.length + (hasEmptySlot(questions) ? 1 : 0)}
        onImport={result => {
          setDraft(current => appendImport(current, result))
          setError('')
          titleRef.current?.focus({ preventScroll: true })
        }} />}
    </header>
    <form className="quiz-editor-form" onSubmit={event => event.preventDefault()}>
      <fieldset className="quiz-settings-panel" disabled={Boolean(busy)}>
        {!initial.id && !draft.questions[0].prompt && !draft.questions[0].options.some(Boolean) &&
          <button type="button" className="text-button" onClick={() => {
            const example = activityExample(kind)
            setDraft(current => ({ ...current, title: current.title || example.title,
              questions: current.questions.map((q,i) => i === 0 ? { ...q, ...example.question } : q) }))
          }}>＋ Fyll i en exempelfråga</button>}
        <label>Titel<input ref={titleRef} value={draft.title} maxLength={QUIZ_LIMITS.title} placeholder={activityExample(kind).title}
          onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} /></label>
        {scored ? <fieldset className="quiz-audience">
          <legend>Hur ska quizet spelas?</legend>
          <div className="quiz-group-pills">
            <label><input type="radio" name="quiz-play-mode" checked={!draft.liveMode}
              onChange={() => setDraft(current => ({ ...current, liveMode: false }))} /> I egen takt</label>
            <label><input type="radio" name="quiz-play-mode" checked={Boolean(draft.liveMode)}
              onChange={() => setDraft(current => ({ ...current, liveMode: true }))} /> Live på tv</label>
          </div>
          {draft.liveMode && <p className="quiz-live-editor-note">Du startar frågorna från tränarvyn. Sätt svarstiden vid varje fråga. Ange 0 för fri tid.</p>}
          {kind === 'team' ? <p className="quiz-live-editor-note">{draft.liveMode
            ? 'Lagens snittpoäng avgör. Varje rätt svar ger 500 poäng. Med tid kan ett snabbt svar ge upp till 500 extra.'
            : 'Högst andel rätt bland lagets deltagare vinner.'} Välj egna lag för att blanda grupper.</p> : <label className="quiz-anonymous">
            <input type="checkbox" checked={Boolean(draft.anonymousResults)}
              onChange={event => setDraft(current => ({ ...current, anonymousResults: event.target.checked }))} />
            <span><strong>Anonyma resultat</strong>
              <small>{draft.anonymousResults
                ? 'Bara gruppens resultat visas. Du ser fortfarande vilka som har svarat och kan påminna övriga.'
                : 'Efter avslut visas namn och poäng på topplistan. Du kan visa prispallen på storbild.'} Valet låses när du publicerar.</small>
            </span>
          </label>}
        </fieldset> : <ActivityHint kind={kind} />}
        <QuizAudience teamMode={kind === 'team'} mode={mode} clubAvailable={kind !== 'team' && clubAvailable} groups={groups} targetGroups={draft.targetGroups}
          targetProfiles={draft.targetProfiles} recipients={recipients} onMode={next => {
            if (next === 'custom') setTeams(current => arrangeTeams(current, draft.targetProfiles))
            setMode(next)
          }}
          onGroups={targetGroups => setDraft(current => ({ ...current, targetGroups }))}
          onProfiles={targetProfiles => {
            setDraft(current => ({ ...current, targetProfiles }))
            if (kind === 'team') setTeams(current => arrangeTeams(current, targetProfiles))
          }} />
        {custom && recipients.people && <QuizTeams ids={draft.targetProfiles} people={recipients.people} teams={teams} onChange={setTeams}/>}
      </fieldset>
      <div className="quiz-editor-questions">
        {draft.questions.map((question, index) => <fieldset className="quiz-editor-question" disabled={Boolean(busy)} key={question.editorKey}>
          <legend>Fråga {index + 1}</legend>
          <div className="quiz-question-top">
            <label>Fråga<input value={question.prompt} maxLength={QUIZ_LIMITS.prompt} placeholder="Skriv frågan"
              onChange={event => changeQuestion(index, current => ({ ...current, prompt: event.target.value }))} /></label>
            {draft.questions.length > 1 && <button type="button" className="quiz-remove" disabled={imageTasks > 0}
              aria-label={`Ta bort fråga ${index + 1}`}
              onClick={() => setDraft(current => ({ ...current, questions: current.questions.filter((_, position) => position !== index) }))}>Ta bort</button>}
          </div>
          {draft.liveMode && <><div className="quiz-group-pills quiz-clock-presets">
            {[0, 10, 20, 30, 60].map(seconds => <button key={seconds} type="button"
              aria-pressed={(question.timeLimitSeconds ?? LIVE_QUIZ_SECONDS.default) === seconds}
              onClick={() => changeQuestion(index, current => ({ ...current, timeLimitSeconds: seconds }))}>
              {seconds ? seconds + ' s' : 'Fri tid'}
            </button>)}
          </div><label className="quiz-live-time-field">
            Svarstid i sekunder
            <input type="number" inputMode="numeric" min="0" max={LIVE_QUIZ_SECONDS.max} step="1"
              value={question.timeLimitSeconds ?? LIVE_QUIZ_SECONDS.default}
              onChange={event => {
                const value = event.target.value === '' ? '' : event.target.valueAsNumber
                changeQuestion(index, current => ({ ...current, timeLimitSeconds: value }))
              }} />
          </label></>}
          <QuizImageEditor image={question.image} aiEnabled={aiEnabled}
            onChange={image => changeQuestion(index, current => ({ ...current, image }))}
            onBusy={active => setImageTasks(current => current + (active ? 1 : -1))}
            requestImage={body => requestChange(request, code, body)} />
          {kind === 'scale' ? <div className="qa-range"><span>1 · Väldigt lite</span><span>2</span><span>3</span><span>4</span><span>5 · Väldigt mycket</span></div>
            : isWritten(kind) ? <p>{kind === 'cloud' ? 'Simmaren svarar med ett ord.' : 'Simmaren svarar med egen text.'}</p> : <>
          <div className="quiz-option-head"><span>Svarsalternativ</span>{scored && <span>Rätt svar</span>}</div>
          <ol className="quiz-editor-options">
            {question.options.map((option, choice) => <li data-choice={choice} key={choice}>
              <span className="quiz-option-letter" aria-hidden="true">{quizOptionLabel(choice)}</span>
              <input aria-label={`Alternativ ${quizOptionLabel(choice)} för fråga ${index + 1}`} value={option} maxLength={QUIZ_LIMITS.option}
                onChange={event => changeQuestion(index, current => ({ ...current, options: current.options.map((item, position) =>
                  position === choice ? event.target.value : item) }))} />
              {scored && <label className="quiz-correct-select" title="Markera som rätt svar">
                <input type="radio" name={`quiz-correct-${index}`} aria-label={`Alternativ ${quizOptionLabel(choice)} är rätt`}
                  checked={question.correctIndex === choice}
                  onChange={() => changeQuestion(index, current => ({ ...current, correctIndex: choice }))} />
              </label>}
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
          </>}
          {scored && <details className="quiz-explanation" open={question.explanation ? true : undefined}>
            <summary>Förklaring i facit</summary>
            <textarea aria-label={`Förklaring till fråga ${index + 1}`} maxLength={QUIZ_LIMITS.explanation} rows={2}
              value={question.explanation} onChange={event => changeQuestion(index, current => ({ ...current, explanation: event.target.value }))}
              placeholder="Valfritt" />
          </details>}
        </fieldset>)}
      </div>
      {draft.questions.length < QUIZ_LIMITS.questions && <button type="button" className="quiz-add-question" disabled={Boolean(busy)}
        onClick={() => setDraft(current => ({ ...current, questions: [...current.questions, withEditorKey(emptyQuestion())] }))}>+ Lägg till fråga</button>}
      <footer className="quiz-editor-footer">
        {error && <p role="alert" className="quiz-error">{error}</p>}
        <div className="quiz-editor-actions">
          <button aria-busy={busy === 'draft'} type="button" className="secondary-button" disabled={Boolean(busy) || imageTasks > 0} onClick={() => save(false)}>
            {busy === 'draft' ? 'Sparar…' : 'Spara utkast'}
          </button>
          <button aria-busy={busy === 'publish'} type="button" className="primary-button" disabled={Boolean(busy) || imageTasks > 0} onClick={() => save(true)}>
            {busy === 'publish' ? 'Publicerar…' : mode === 'club' ? 'Publicera till hela klubben' : 'Publicera till valda mottagare'}
          </button>
        </div>
      </footer>
    </form>
  </section>
}

function QuizResultView({ quiz, onDeleted, onReuse, results, groups, clubAvailable, code, request, onBack, onSave,
  scoreGroup, onScoreGroup, scorePending, onReload, loadError }) {
  const scored = isScored(quiz.kind)
  const [approved, setApproved] = useState({})
  const [podium, setPodium] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [hosting, setHosting] = useState(false)
  const [closing, setClosing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  async function changeVisibility() {
    if (closing) return
    setClosing(true)
    setError('')
    try {
      const { hidden } = await requestChange(request, code, {
        action: 'quiz-card-visibility', quizId: quiz.id, revision: quiz.revision, hidden: !quiz.cardsHidden,
      })
      onSave(quiz, hidden ? 'Dolt för alla simmare. Frågor och svar är kvar i tränarvyn.' :
        'Kortet kan visas igen inom 30 dagar efter avslut. Individuellt dolda kort förblir dolda.')
    } catch (reason) { setError(reason.message) }
    finally { setClosing(false) }
  }
  const remove = async () => {
    if (closing || !confirmDelete || !quiz.canDelete) return
    setClosing(true)
    setError('')
    try {
      const { deleted } = await requestChange(request, code, { action: 'delete-quiz', quizId: quiz.id, revision: quiz.revision })
      onDeleted(deleted)
    } catch (reason) { setError(reason.message) }
    finally { setClosing(false) }
  }
  const [error, setError] = useState('')
  const open = quiz.status === 'open'
  const resultGroups = groups.filter(([id]) => !quiz.targetGroups.length || quiz.targetGroups.includes(id))
  const presentedGroup = scoreGroup || (quiz.targetGroups.length === 1 ? quiz.targetGroups[0] : '')
  const groupName = resultGroups.find(([id]) => id === presentedGroup)?.[1]
  const average = results.respondents && Number.isFinite(results.correctTotal) && quiz.questionCount
    ? Math.round(results.correctTotal / (results.respondents * quiz.questionCount) * 100) : null
  const close = async () => {
    if (closing || !window.confirm(scored ? 'Stäng quizet och visa facit för simmarna som har svarat?' : 'Stäng aktiviteten för fler svar?')) return
    setClosing(true)
    setError('')
    try {
      const { quiz: updated } = await requestChange(request, code, { action: 'close-quiz', quizId: quiz.id })
      onSave(updated, scored ? 'Quizet är avslutat och facit visas för deltagarna.' : 'Aktiviteten är avslutad.')
    } catch (reason) { setError(reason.message) }
    finally { setClosing(false) }
  }
  return <section className="quiz-coach quiz-results">
    <button type="button" className="back-button inline" onClick={onBack} disabled={closing}>← Alla aktiviteter</button>
    <header className="quiz-coach-heading">
      <div><span className="quiz-pill" data-tone={quiz.status}>{quiz.liveMode ? `Livequiz · ${labels[quiz.status]}` : labels[quiz.status]}</span><h1>{quiz.title}</h1>
        <p>{audienceLabel(quiz, groups, clubAvailable)}</p></div>
      <div className="quiz-result-actions">
        {!open && !confirmDelete && <>
          {quiz.canDelete && <button type="button" className="secondary-button" disabled={closing} onClick={changeVisibility}>
            {quiz.cardsHidden ? 'Visa för simmarna igen' : 'Dölj för alla simmare'}
          </button>}
          <button type="button" className="primary-button" disabled={closing} onClick={() => onReuse(quiz)}>Återanvänd</button>
        </>}
        {!open && quiz.canDelete && !confirmDelete && <button type="button" className="text-button quiz-delete-link"
          disabled={closing} onClick={() => setConfirmDelete(true)}>Ta bort permanent</button>}
        {open && <button aria-busy={closing} type="button" className="secondary-button" onClick={close} disabled={closing}>{closing ? 'Stänger…' : 'Avsluta'}</button>}
        {quiz.liveMode && (open || !quiz.anonymousResults) && <button type="button" className="primary-button" disabled={closing} onClick={() => setHosting(true)}>
          {open ? '⛶ Öppna livevisningen' : quiz.kind === 'team' ? '⛶ Lagresultat' : '⛶ Topplista'}
        </button>}
        {(!open || !quiz.liveMode) && <button type="button" className={quiz.liveMode ? 'secondary-button' : 'primary-button'}
          disabled={closing || scorePending} onClick={() => setPresenting(true)}>⛶ Presentera</button>}
      </div>
    </header>
    {!open && !confirmDelete && <p className="quiz-visibility">{quiz.cardsHidden
      ? 'Dolt för simmarna. Frågor och resultat finns kvar här.'
      : quiz.canDelete && 'Under Svarstatus kan du dölja kortet för enskilda simmare. Svaren sparas.'}
      {' '}Välj <strong>Återanvänd</strong> för att starta en ny omgång utan gamla mottagare eller svar.</p>}
    {confirmDelete && !open && quiz.canDelete && <div className="quiz-delete-confirm">
      <strong>Ta bort ”{quiz.title}” för alla?</strong>
      <p>Aktiviteten försvinner från simmarnas startsida och tränarnas lista. Alla svar och resultat raderas permanent, även för andra grupper.</p>
      <div className="quiz-result-actions">
        <button type="button" className="secondary-button" disabled={closing} onClick={() => setConfirmDelete(false)}>Avbryt</button>
        <button aria-busy={closing} type="button" className="quiz-delete-final" disabled={closing} onClick={remove}>{closing ? 'Tar bort…' : 'Ja, ta bort permanent'}</button>
      </div>
    </div>}
    {(error || loadError) && <p className="quiz-error" role="status">{error || loadError}
      {!error && <>{' '}<button type="button" className="text-button" onClick={onReload}>Hämta igen</button></>}
    </p>}
    {!quiz.kind && <p className="quiz-visibility">{quiz.anonymousResults
      ? 'Anonyma resultat · Ingen namngiven topplista'
      : open ? 'Namn och poäng visas när quizet avslutas.' : 'Namngivna resultat · 500 poäng per rätt svar' + (quiz.liveMode ? ' plus tidsbonus' : '')}</p>}
    <QuizParticipation quiz={quiz} groups={groups} code={code} request={request} requestChange={requestChange} />
    {resultGroups.length > 1 && <label className="quiz-score-filter">Resultat för
      <select value={scoreGroup} onChange={event => { setApproved({}); onScoreGroup(event.target.value) }}>
        <option value="">Alla deltagargrupper</option>
        {resultGroups.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
      </select>
    </label>}
    {scorePending ? !loadError && <p className="empty" role="status">Hämtar resultat…</p> : <>
      <div className="quiz-result-stats">
        <article><span>Inskickade svar</span><strong aria-live="polite">{results.respondents}</strong></article>
        {scored && <article><span>Rätt i snitt</span><strong>{average == null ? '—' : `${average} %`}</strong></article>}
        <article><span>Frågor</span><strong>{quiz.questionCount}</strong></article>
      </div>
      {!open && !quiz.liveMode && !quiz.kind && quiz.anonymousResults === false && results.leaderboard?.length > 0 &&
        <section className="quiz-winners">
          <div><h2>Topplista</h2><button className="primary-button" type="button" onClick={()=>setPodium(true)}>⛶ Visa prispall</button></div>
          <details><summary>Visa namn och poäng</summary>
            <QuizPodium entries={results.leaderboard} questionCount={quiz.questionCount} compact />
          </details>
        </section>}
      {quiz.kind === 'team' && <TeamTable results={results} groups={groups} questionCount={quiz.questionCount}/>}
      <div className="quiz-result-questions">
        {quiz.questions.map((question, index) => <details className="quiz-result-question" key={index} open={index === 0 ? true : undefined}>
          <summary><span className="quiz-result-index">{index + 1}</span><strong>{question.prompt}</strong></summary>
          <QuizImage image={question.image} />
          {quiz.kind === 'scale' && <ScaleMean counts={results.counts[index] || []}/>}
          {isWritten(quiz.kind) ? <WrittenResults kind={quiz.kind} items={results.texts?.[index] || []} selected={approved[index] || []}
            onSelect={values => setApproved(current => ({ ...current, [index]: values }))}/> : <QuizDistribution question={question} counts={results.counts[index]}
            total={(results.counts[index] || []).reduce((sum, count) => sum + count, 0)} showCorrect={scored} />}
          {question.explanation && <p>{question.explanation}</p>}
        </details>)}
      </div>
    </>}
    {podium && !scorePending && results.leaderboard && <QuizPresentation quiz={quiz} results={results}
      podiumOnly groupName={groupName} onClose={()=>setPodium(false)}/>}
    {presenting && <QuizPresentation approved={approved} groups={groups} quiz={quiz} results={results} groupName={groupName} onClose={() => setPresenting(false)} />}
    {hosting && <LiveQuizHost groups={groups} quiz={quiz} code={code} request={request} onClose={() => { setHosting(false); onReload() }} />}
  </section>
}

function CoachQuizDetail({ id, onDeleted, onReuse, code, request, onBack, onSave, groups, clubAvailable, aiEnabled }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [scoreGroup, setScoreGroup] = useState('')
  const hasDetail = useRef(false)
  const live = data?.quiz.status === 'open'
  const reload = () => { setError(''); setAttempt(current => current + 1) }
  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      try {
        const groupQuery = scoreGroup ? `&group=${encodeURIComponent(scoreGroup)}` : ''
        const view = hasDetail.current ? 'scores' : 'detail'
        const detail = await request(`${quizApi}?quiz=${view}&id=${encodeURIComponent(id)}${groupQuery}`, code, {
          signal: controller.signal, retry: false,
        })
        if (!controller.signal.aborted) {
          hasDetail.current = true
          setData(previous => ({ ...detail, quiz: { ...previous?.quiz, ...detail.quiz }, scoreGroup }))
          setError('')
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          if (reason.status === 403 || reason.status === 404) { hasDetail.current = false; setData(null) }
          setError(reason.message)
        }
        throw reason
      }
    }
    const stop = live ? startVisiblePolling(load, 8000, { events: ['focus'], freshFor: 6500 }) : null
    if (!stop) void load().catch(() => {})
    return () => { controller.abort(); stop?.() }
  }, [code, id, request, live, attempt, scoreGroup])
  if (!data) return <section className="quiz-coach">
    <button type="button" className="back-button inline" onClick={onBack}>← Alla aktiviteter</button>
    {error ? <p className="quiz-error" role="alert">{error} <button type="button" className="text-button" onClick={reload}>Hämta igen</button></p>
      : <p className="empty" role="status">Hämtar quizet…</p>}
  </section>
  if (data.quiz.status === 'draft') return <QuizDraftEditor initial={data.quiz} groups={groups}
    clubAvailable={clubAvailable} aiEnabled={aiEnabled} code={code} request={request} onBack={onBack} onSave={onSave} />
  return <QuizResultView {...data} onDeleted={onDeleted} onReuse={onReuse} groups={groups} clubAvailable={clubAvailable} code={code} request={request}
    onBack={onBack} onSave={onSave} loadError={error} scoreGroup={scoreGroup} onScoreGroup={setScoreGroup}
    scorePending={data.scoreGroup !== scoreGroup} onReload={reload} />
}

export default function CoachQuizzes({ code, groups, clubAvailable, aiEnabled, request = apiRequest }) {
  const [quizzes, setQuizzes] = useState(null)
  const [selection, setSelection] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [limit, setLimit] = useState(24)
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
  const onReuse = ({ id, kind, title, questions, liveMode, anonymousResults }) => {
    setSelection({ id: 'new', version: 0, copy: {
      copyFrom: id, kind, title, questions, liveMode, anonymousResults, targetGroups: [],
    } })
    setNotice('Ny omgång. Välj mottagare och spara som utkast eller publicera när du är redo. Originalet ligger kvar.')
  }
  const onDeleted = id => {
    setQuizzes(current => current?.filter(item => item.id !== id) ?? null)
    setSelection(null)
    setNotice('Aktiviteten har tagits bort för alla.')
  }
  const onSave = (quiz, message) => {
    setSelection(current => ({ id: quiz.id, version: current.version + 1 }))
    setNotice(message)
  }
  if (selection) return <>
    {notice && <p className="quiz-coach quiz-success" role="status">{notice}</p>}
    {selection.id === 'new'
      ? <QuizDraftEditor imported={selection.imported} initial={selection.copy || { kind: selection.kind, title: '', targetGroups: clubAvailable && selection.kind !== 'team' ? [] : groups.map(([id]) => id), questions: [emptyQuestion()] }}
        groups={groups} clubAvailable={clubAvailable} aiEnabled={aiEnabled} code={code} request={request} onBack={onBack} onSave={onSave} />
      : <CoachQuizDetail onDeleted={onDeleted} onReuse={onReuse} key={`${selection.id}:${selection.version}`} id={selection.id} code={code} request={request}
        groups={groups} clubAvailable={clubAvailable} aiEnabled={aiEnabled} onBack={onBack} onSave={onSave} />}
  </>

  const search = query.trim().toLocaleLowerCase('sv-SE')
  const matches = quizzes?.filter(q => (filter === 'all' || q.status === filter || (filter === 'hidden' && q.cardsHidden))
    && q.title.toLocaleLowerCase('sv-SE').includes(search)) || []
  return <section className="quiz-coach quiz-library">
    {notice && <p className="quiz-success" role="status">{notice}</p>}
    <ActivityPicker choose={kind => { setNotice(''); setSelection({ id: 'new', kind, version: 0 }) }}>
      <QuizImport onImport={imported => { setNotice(''); setSelection({ id: 'new', kind: imported.kind, imported, version: 0 }) }} />
    </ActivityPicker>
    <h2>Mina aktiviteter</h2>
    {(quizzes?.length > 1 || query || filter !== 'all') && <div className="quiz-library-filter">
      <input type="search" aria-label="Sök på aktivitetens titel" placeholder="Sök på titel…" value={query}
        onChange={event => { setQuery(event.target.value); setLimit(24) }} />
      <select aria-label="Visa aktiviteter" value={filter} onChange={event => { setFilter(event.target.value); setLimit(24) }}>
        <option value="all">Alla aktiviteter</option><option value="open">Öppna</option>
        <option value="draft">Utkast</option><option value="closed">Avslutade</option>
        <option value="hidden">Dolda för alla simmare</option>
      </select>
    </div>}
    {error && <p className="quiz-error" role="alert">{error} <button type="button" className="text-button"
      onClick={() => { setError(''); setAttempt(current => current + 1) }}>Hämta igen</button></p>}
    {!quizzes && !error && <p className="empty" role="status">Hämtar klubbens quiz…</p>}
    {quizzes?.length === 0 && <div className="quiz-library-empty">
      <strong>Inga aktiviteter ännu</strong><p>Skapa frågor om till exempel tävlingsrutiner, regler eller teknik.</p>
    </div>}
    {quizzes?.length > 0 && !matches.length && <p className="empty" role="status">Inga aktiviteter matchar ditt urval.</p>}
    {matches.length > 0 && <ul className="quiz-library-list">{matches.slice(0, limit).map(quiz => <li key={quiz.id}>
      <button type="button" className="quiz-library-item" onClick={() => open(quiz.id)}>
        <span className="quiz-pill" data-tone={quiz.status}>{quiz.cardsHidden ? 'Dolt för simmare' : labels[quiz.status]}</span>
        <strong>{quiz.title}</strong>
        <small>{quiz.liveMode ? (quiz.kind === 'team' ? 'Lagtävling live' : 'Livequiz') : activityNames[quiz.kind || 'knowledge']} · {audienceLabel(quiz, groups, clubAvailable)} · {quiz.questionCount === 1 ? '1 fråga' : `${quiz.questionCount} frågor`}
          {quiz.publishedAt && ` · ${dateLabel.format(new Date(quiz.publishedAt))}`}</small>
        <span className="quiz-library-arrow" aria-hidden="true">→</span>
      </button>
    </li>)}</ul>}
    {matches.length > limit && <button className="secondary-button" type="button" onClick={() => setLimit(limit + 24)}>
      Visa fler · {limit} av {matches.length}
    </button>}
  </section>
}
