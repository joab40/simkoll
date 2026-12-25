import { CoachTitle } from './module-help.jsx'
import { matchesCoachGroups } from '../shared/coach-group-filter.js'
import { useState, useRef, useMemo, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import { deferredPanel } from './deferred-panel.jsx'
import WorkoutOccasionChoice from './workout-occasion-choice.jsx'
import { occasionValidationKey, hasOccasionTarget, clearOccasionTarget } from '../shared/workout-occasion-selection.js'
import WorkoutGenerator, { WorkoutGenerationButtonContent, workoutFeedbackLabel, WorkoutGenerationResult } from './workout-generator.jsx'
import { WORKOUT_FOCUSES } from '../shared/workout-focuses.js'
import { workoutPaceSeconds, analyzeWorkoutDraft, usableWorkoutMeasures } from '../shared/workout-writer.js'
import WorkoutWriter, { loadWorkoutWriterPreferences, saveWorkoutWriterPreferences } from './workout-writer.jsx'
import WorkoutEditorDialog from './workout-editor-dialog.jsx'
import { SWIM_WORKBOOK_TYPES } from '../shared/swim-workbook.js'
import { confirmDestructive } from './coach-actions.js'
import { WorkoutPresentation } from './workout-panels.jsx'
import { todayKey } from './local-dates.js'

const WorkoutWorkbookReview = deferredPanel(() => import('./workout-workbook-review.jsx'))
const WorkoutPreview = deferredPanel(() => import('./workout-preview.jsx'), 'Öppnar förhandsvisningen…')

function rankWorkoutLibrary(workouts, feedback, criteria, focusPreference) {
  return workouts.map(workout => ({ ...workout, feedback: feedback?.[workout.id]?.workout })).sort((a, b) => {
    for (const key of criteria) {
      const value = (workout) => key === 'focus' ? (focusPreference ? Number(workout.focus === focusPreference) : Number(Boolean(workout.focus))) : key === 'distance' ? (workout.distanceMeters || 0) : key === 'duration' ? (workout.durationMinutes || 0) : (workout.feedback?.[key] ?? -1)
      const difference = value(b) - value(a)
      if (difference) return difference
    }
    return b.date.localeCompare(a.date)
  })
}

export default function WorkoutEditor({ code, aiEnabled = true, initialWorkout = null, onClose, selectedGroups = ['ungdom_orange', 'ungdom_svart', 'junior'], availableGroups = [['ungdom_orange', 'Ungdom Orange'], ['ungdom_svart', 'Ungdom Svart'], ['junior', 'Junior']] }) {
  const blankWorkout = () => ({ title: '', content: '', note: '', focus: '', distanceMeters: '', durationMinutes: '', timeOfDay: '', targetGroups: selectedGroups.length ? selectedGroups : availableGroups.map(([value]) => value) })
  const [date, setDate] = useState(initialWorkout?.date || todayKey())
  const [form, setForm] = useState(initialWorkout || blankWorkout())
  const [choiceValidation, setChoiceValidation] = useState(null)
  const occasionForm = { ...form, date, occasionMode: form.occasionMode || (form.id ? 'keep' : undefined) }
  const occasionValid = Boolean(occasionForm.occasionMode && choiceValidation?.key === occasionValidationKey(occasionForm) && choiceValidation.valid)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [poolViewOpen, setPoolViewOpen] = useState(false)
  const publication = useRef(null)
  const [writerPreferences, setWriterPreferences] = useState(loadWorkoutWriterPreferences)
  const writerReport = useMemo(() => {
    const { pool, paces, zonePaces } = writerPreferences
    const pace = workoutPaceSeconds(paces[pool])
    const zoneTimes = Object.fromEntries(Object.entries(zonePaces?.[pool] || {}).map(([zone, time]) => [zone, workoutPaceSeconds(time)]))
    return analyzeWorkoutDraft(form.content, { pool, pace, zonePaces: zoneTimes })
  }, [form.content, writerPreferences])
  const liveMeasures = usableWorkoutMeasures(writerReport)
  const publishedMeasures = {
    distanceMeters: form.distanceMeters || liveMeasures.distanceMeters,
    durationMinutes: form.durationMinutes || liveMeasures.durationMinutes,
  }
  const manualMeasures = (form.distanceMeters && liveMeasures.distanceMeters) || (form.durationMinutes && liveMeasures.durationMinutes)
  const previewDraft = { ...form, ...publishedMeasures, date, id: form.id || 'preview-draft' }
  useEffect(() => { saveWorkoutWriterPreferences(writerPreferences) }, [writerPreferences])
  const [existingWorkouts, setExistingWorkouts] = useState([])
  const [loading, setLoading] = useState(true)
  const [polishing, setPolishing] = useState(false)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const recorderRef = useRef(null)
  const [saved, setSaved] = useState(false)
  const [sourcePanel, setSourcePanel] = useState(null)
  const [library, setLibrary] = useState(null)
  const libraryOpen = sourcePanel === 'library'
  const [libraryLoading, setLibraryLoading] = useState(false)
  const [libraryError, setLibraryError] = useState('')
  const [librarySearch, setLibrarySearch] = useState('')
  const [libraryVisibleCount, setLibraryVisibleCount] = useState(20)
  const [selectingLibraryId, setSelectingLibraryId] = useState('')
  const driveOpen = sourcePanel === 'drive'
  const [driveFolderId, setDriveFolderId] = useState('')
  const [driveItems, setDriveItems] = useState([])
  const [driveLoading, setDriveLoading] = useState(false)
  const [driveError, setDriveError] = useState('')
  const [workbookImport, setWorkbookImport] = useState(null)
  const [publishedAlternatives, setPublishedAlternatives] = useState(0)
  const loadOccasionChoices = useMemo(() => (requestedDate, exclude, signal) => apiRequest(`/api/workouts?occasionChoices=true&includePlanning=true&date=${encodeURIComponent(requestedDate)}${exclude ? `&exclude=${encodeURIComponent(exclude)}` : ''}`, code, { signal }), [code])
  const loadSingleOccasions = useMemo(() => (signal) => loadOccasionChoices(date, form.id || '', signal), [loadOccasionChoices, date, form.id])
  const loadImportOccasions = useMemo(() => (requestedDate, exclude, signal) => apiRequest(`/api/workouts?occasionChoices=true&includePlanning=true&date=${encodeURIComponent(requestedDate)}`, code, { signal }), [code])
  const [criteria, setCriteria] = useState(['focus', 'pass', 'rpe'])
  const [focusPreference, setFocusPreference] = useState('')
  const generatorOpen = sourcePanel === 'generator'
  const [generating, setGenerating] = useState(false)
  const generatingRef = useRef(false)
  const [generationResult, setGenerationResult] = useState(null)
  const [generator, setGenerator] = useState({ focus: 'fart', distanceMeters: 4000, durationMinutes: 90, rpe: '6–7', groups: selectedGroups.length ? selectedGroups : availableGroups.map(([value]) => value), request: '', innovationLevel: 2 })
  const visibleExistingWorkouts = existingWorkouts.filter(workout => workout.date === date && matchesCoachGroups(workout, selectedGroups))
  const closeSourcePanel = () => setSourcePanel(null)
  const loadLibrary = async () => {
    setSourcePanel('library')
    if (library?.feedback || libraryLoading) return
    setLibraryLoading(true); setLibraryError('')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      const data = await apiRequest('/api/workouts?library=true&feedback=true', code, { signal: controller.signal })
      setLibrary(data)
      if (!data.feedback) setLibraryError('Kunde inte hämta passomdömena.')
    } catch (error) { setLibraryError(controller.signal.aborted ? 'Hämtningen tog för lång tid. Försök igen.' : error.message) }
    finally { window.clearTimeout(timeout); setLibraryLoading(false) }
  }
  const chooseLibraryWorkout = async (workout) => {
    setSelectingLibraryId(workout.id); setLibraryError('')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      const data = await apiRequest(`/api/workouts?libraryItem=${encodeURIComponent(workout.id)}`, code, { signal: controller.signal })
      const selected = data.workout
      setForm({ ...blankWorkout(), title: selected.title, content: selected.content, note: selected.note || '', focus: selected.focus || '', distanceMeters: selected.distanceMeters || '', durationMinutes: selected.durationMinutes || '', timeOfDay: selected.timeOfDay || '', targetGroups: selected.targetGroups || blankWorkout().targetGroups })
      setGenerationResult(null); closeSourcePanel(); setSaved(false)
    } catch (error) { setLibraryError(controller.signal.aborted ? 'Passet tog för lång tid att hämta. Välj det igen.' : error.message) }
    finally { window.clearTimeout(timeout); setSelectingLibraryId('') }
  }
  const loadDriveFolder = async (folderId = '') => {
    setSourcePanel('drive')
    setDriveLoading(true)
    setDriveError('')
    try {
      const data = await apiRequest(`/api/workouts?drive=true${folderId ? `&folderId=${encodeURIComponent(folderId)}` : ''}`, code)
      setDriveFolderId(data.folderId || folderId)
      setDriveItems(data.items || [])
    } catch (error) { setDriveError(error.message) } finally { setDriveLoading(false) }
  }
  const importDriveFile = async (item) => {
    setDriveLoading(true)
    try {
      const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'import-drive-file', fileId: item.id }) })
      setWorkbookImport(data); setPublishedAlternatives(0); setSaved(false); closeSourcePanel()
    } catch (error) { window.alert(error.message) } finally { setDriveLoading(false) }
  }
  const publishWorkbook = async (publication) => {
    const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'publish-workout-alternatives', ...publication }) })
    if (!data.workouts?.length) throw new Error('Publiceringen kunde inte bekräftas. Försök igen.')
    setExistingWorkouts((current) => [...current.filter((item) => !data.workouts.some((saved) => saved.id === item.id)), ...data.workouts])
    setDate(publication.date); setForm(data.workouts[0]); setPublishedAlternatives(data.workouts.length); setSaved(true); setGenerationResult(null); setWorkbookImport(null)
  }
  const rankedLibrary = useMemo(() => rankWorkoutLibrary((library?.workouts || []).filter(item => matchesCoachGroups(item, selectedGroups)), library?.feedback, criteria, focusPreference), [library, criteria, focusPreference, selectedGroups])
  const matchingLibrary = useMemo(() => {
    const search = librarySearch.trim().toLocaleLowerCase('sv-SE')
    return search ? rankedLibrary.filter((workout) => `${workout.title} ${WORKOUT_FOCUSES.find(([value]) => value === workout.focus)?.[1] || workout.focus} ${workout.date}`.toLocaleLowerCase('sv-SE').includes(search)) : rankedLibrary
  }, [rankedLibrary, librarySearch])
  const generateFromLibrary = async (event) => {
    event.preventDefault()
    if (generatingRef.current) return
    if (!aiEnabled) return window.alert('AI-stöd är avstängt i webapp-inställningarna.')
    if (!generator.groups.length) return window.alert('Välj minst en grupp.')
    const settings = { ...generator, groups: [...generator.groups] }
    generatingRef.current = true
    setGenerating(true); setGenerationResult(null)
    try {
      const history = await apiRequest('/api/workouts?history=true&feedback=true', code)
      if (!history.feedback) throw new Error('Kunde inte hämta betyg och RPE för passförslaget. Försök igen.')
      const targetRpe = Number(settings.rpe.split('–')[0]) + 0.5
      const candidates = (history.workouts || []).filter(workout => workout.focus !== 'tavling' && workout.content?.trim())
      const source = rankWorkoutLibrary(candidates, history.feedback, criteria, settings.focus).sort((a, b) =>
        Number(b.focus === settings.focus) - Number(a.focus === settings.focus)
        || (b.feedback?.pass ?? -1) - (a.feedback?.pass ?? -1)
        || Math.abs((a.feedback?.rpe ?? 99) - targetRpe) - Math.abs((b.feedback?.rpe ?? 99) - targetRpe)
      ).slice(0, 8)
      const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'generate-from-library', ...settings, request: String(settings.request || '').slice(0, 300), library: source }) })
      if (data.error) throw new Error(data.error)
      if (!data.draft?.content) throw new Error('Inget passförslag kunde hämtas. Försök igen.')
      const generatedMeasures = usableWorkoutMeasures(analyzeWorkoutDraft(data.draft.content))
      const distanceMeters = generatedMeasures.distanceMeters === data.draft.distanceMeters ? '' : data.draft.distanceMeters
      setForm((current) => ({ ...current, ...data.draft, distanceMeters, ...(current.occasionMode === 'existing' && hasOccasionTarget(current) && !current.requiresTimeOfDay ? { timeOfDay: current.timeOfDay } : {}), targetGroups: settings.groups }))
      setGenerationResult({ ...data.provenance, model: data.model })
      setSaved(false); closeSourcePanel()
    } catch (error) { window.alert(error.message) }
    finally { generatingRef.current = false; setGenerating(false) }
  }
  const polishContent = async () => { if (!form.content?.trim()) return; setPolishing(true); try { const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'polish-workout-content', content: form.content, title: form.title, focus: form.focus }) }); setForm((current) => ({ ...current, content: data.text || current.content })); setSaved(false) } catch (error) { window.alert(error.message) } finally { setPolishing(false) } }
  const importImage = async (event) => { const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) { window.alert('Välj en PNG-, JPG- eller WebP-bild.'); return } if (file.size > 6 * 1024 * 1024) { window.alert('Bilden är för stor. Välj en bild under cirka 6 MB.'); return } const reader = new FileReader(); reader.onload = async () => { setLoading(true); try { const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'interpret-workout-image', fileData: reader.result, mimeType: file.type, fileName: file.name }) }); if (data.error) throw new Error(data.error); setForm((current) => ({ ...current, ...data.draft })); setSaved(false) } catch (error) { window.alert(error.message) } finally { setLoading(false) } }; reader.readAsDataURL(file) }


  const startWorkoutRecording = async () => {
    if (!aiEnabled) return window.alert('AI-stöd är avstängt i webapp-inställningarna.')
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return window.alert('Den här webbläsaren stöder inte ljudinspelning.')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type)) || ''
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks = []
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        const reader = new FileReader()
        reader.onload = async () => {
          setTranscribing(true)
          try {
            const data = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'transcribe-audio', dataUrl: reader.result, mimeType: blob.type }) })
            if (data.error) throw new Error(data.error)
            setForm((current) => ({ ...current, content: current.content?.trim() ? `${current.content.trim()}\n\n${data.text || ''}`.trim() : (data.text || '') }))
            setSaved(false)
          } catch (error) { window.alert(error.message) } finally { setTranscribing(false) }
        }
        reader.readAsDataURL(blob)
      }
      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch (error) { window.alert(error.name === 'NotAllowedError' ? 'Mikrofontillstånd nekades. Tillåt mikrofonen i webbläsaren.' : 'Kunde inte starta inspelningen.') }
  }
  const stopWorkoutRecording = () => { recorderRef.current?.stop(); recorderRef.current = null; setRecording(false) }

  useEffect(() => {
    if (!initialWorkout) return
    setDate(initialWorkout.date)
    setForm(initialWorkout)
    setSaved(false)
  }, [initialWorkout])

  useEffect(() => {
    if (initialWorkout || !date) { setLoading(false); return }
    const controller = new AbortController()
    setLoading(true)
    apiRequest(`/api/workouts?date=${encodeURIComponent(date)}`, code, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setExistingWorkouts(data.workouts || (data.workout ? [data.workout] : [])) })
      .catch(error => { if (!controller.signal.aborted) window.alert(error.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [code, date, initialWorkout])

  const writerBusy = Boolean(loading) || polishing || recording || transcribing || generating || Boolean(selectingLibraryId)
  const groupNames = new Map(availableGroups)
  for (const group of form.targetGroups || []) if (!groupNames.has(group)) groupNames.set(group, group)
  const needsTime = occasionForm.occasionMode === 'existing' && form.requiresTimeOfDay && !form.timeOfDay
  const publicationPrompt = !date ? 'Välj datum' : !form.targetGroups?.length ? 'Välj träningsgrupp' : !occasionValid ? 'Kontrollera träningstillfälle' : needsTime ? 'Välj tid på dagen' : ''
  const publicationDate = date && new Date(`${date}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })
  const publicationSummary = [publicationDate, ...(form.targetGroups || []).map(group => groupNames.get(group))].filter(Boolean).join(' · ')

  function openPublication() {
    if (!publication.current) return
    publication.current.open = true
    publication.current.querySelector('summary')?.focus()
  }

  function changeWorkoutDate(event) {
    setSaved(false)
    setChoiceValidation(null)
    setDate(event.target.value)
    if (form.id) {
      setForm(blankWorkout())
      setGenerationResult(null)
    } else {
      setForm(current => ({ ...current, ...clearOccasionTarget, occasionMode: undefined }))
    }
  }

  const useLiveMeasures = () => {
    setForm(current => ({
      ...current,
      ...(liveMeasures.distanceMeters ? { distanceMeters: '' } : {}),
      ...(liveMeasures.durationMinutes ? { durationMinutes: '' } : {}),
    }))
    setSaved(false)
  }
  const save = async (event) => {
    event.preventDefault()
    if (writerBusy) return
    const occasionMode = occasionForm.occasionMode
    if (publicationPrompt || (occasionMode === 'existing' && !hasOccasionTarget(form))) { openPublication(); return }
    setLoading('publish')
    setSaved(false)
    try {
      const data = await apiRequest('/api/workouts', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, ...publishedMeasures, date, occasionMode }),
      })
      setForm({
        ...data.workout,
        distanceMeters: form.distanceMeters ? data.workout.distanceMeters : '',
        durationMinutes: form.durationMinutes ? data.workout.durationMinutes : '',
      })
      setExistingWorkouts((current) => current.some((item) => item.id === data.workout.id) ? current.map((item) => item.id === data.workout.id ? data.workout : item) : [...current, data.workout])
      setSaved(true)
    } catch (error) { window.alert(error.message) } finally { setLoading(false) }
  }

  const remove = async () => {
    if (!confirmDestructive(`Passet för ${date} försvinner för alla simmare.`)) return
    try {
      await apiRequest(`/api/workouts?id=${encodeURIComponent(form.id || '')}&date=${date}`, code, { method: 'DELETE' })
      setExistingWorkouts((current) => current.filter((item) => item.id !== form.id))
      setForm(blankWorkout())
      setSaved(false)
      if (onClose) onClose()
    } catch (error) { window.alert(error.message) }
  }

  if (workbookImport) return <section className="workout-editor"><WorkoutWorkbookReview workbook={workbookImport} date={date} timeOfDay={form.timeOfDay || ''} groups={form.targetGroups || selectedGroups} initialOccasion={form} loadChoices={loadImportOccasions} availableGroups={availableGroups} focuses={WORKOUT_FOCUSES} onPublish={publishWorkbook} onClose={() => setWorkbookImport(null)} /></section>

  const sourceBusy = generating || driveLoading || Boolean(selectingLibraryId)
  const sourceTitle = generatorOpen ? 'Skapa passförslag' : sourcePanel === 'published' ? 'Upplagda pass' : 'Hämta pass'

  return (
    <section className="workout-editor workout-editor-studio">
      <header className="workout-editor-hero coach-module-heading">
        <div><CoachTitle moduleKey="workout" as="h2">{form.id ? 'Redigera simpass' : 'Passbyggaren'}</CoachTitle></div>
        {!initialWorkout && <div className="editor-import-actions" role="group" aria-label="Utgångspunkt för passet">
          {aiEnabled && <button type="button" className={'secondary-button workout-generation-button' + (generating ? ' is-generating' : '')}
            aria-expanded={generatorOpen} aria-busy={generating} disabled={writerBusy} aria-haspopup="dialog" onClick={() => setSourcePanel('generator')}>
            <WorkoutGenerationButtonContent generating={generating} idleLabel="✨ Skapa passförslag" />
          </button>}
          <button type="button" className="secondary-button" aria-haspopup="dialog" disabled={writerBusy || libraryLoading} aria-busy={libraryLoading} onClick={loadLibrary}>{libraryLoading ? 'Hämtar…' : 'Hämta pass'}</button>
          {visibleExistingWorkouts.length > 0 && <button type="button" className="secondary-button" aria-haspopup="dialog" disabled={writerBusy}
            onClick={() => setSourcePanel('published')}>Upplagda pass ({visibleExistingWorkouts.length})</button>}
        </div>}
      </header>

      {sourcePanel && <WorkoutEditorDialog label={sourceTitle} busy={sourceBusy} onClose={closeSourcePanel}>
        {generatorOpen ? <WorkoutGenerator generator={generator} setGenerator={setGenerator} generating={generating} focuses={WORKOUT_FOCUSES}
          onSubmit={generateFromLibrary} onClose={closeSourcePanel} /> : <>
          <header className="workout-editor-dialog-heading">
            <h3>{sourceTitle}</h3>
            <button type="button" className="secondary-button" disabled={sourceBusy} onClick={closeSourcePanel}>Stäng</button>
          </header>

          {sourcePanel === 'published' ? <section className="workout-editor-source">
            <div className="existing-workout-list">{visibleExistingWorkouts.map(workout => <article key={workout.id}>
              <div><strong>{workout.title}</strong><small>{[
                workout.targetGroups?.map(group => groupNames.get(group) || group).join(' · '),
                WORKOUT_FOCUSES.find(([value]) => value === workout.focus)?.[1],
                workout.distanceMeters && Number(workout.distanceMeters).toLocaleString('sv-SE') + ' m',
                workout.durationMinutes && workout.durationMinutes + ' min',
              ].filter(Boolean).join(' · ')}</small></div>
              <button type="button" className="secondary-button" onClick={() => {
                setForm(workout); setSaved(false); setGenerationResult(null); closeSourcePanel()
              }}>Redigera</button>
            </article>)}</div>
            <button type="button" className="secondary-button" onClick={() => {
              setForm(blankWorkout()); setSaved(false); setGenerationResult(null); closeSourcePanel()
            }}>Nytt pass</button>
          </section> : <>
            <div className="workout-editor-source-tabs" role="group" aria-label="Källa">
              <button type="button" aria-pressed={libraryOpen} disabled={sourceBusy} onClick={loadLibrary}>Passbibliotek</button>
              <button type="button" aria-pressed={driveOpen} disabled={sourceBusy} onClick={() => loadDriveFolder()}>Google Drive</button>
            </div>

            {driveOpen && <section className="workout-editor-source" aria-label="Välj fil från Google Drive" aria-busy={driveLoading}>
              <p>Välj ett kalkylblad för att granska vilka flikar som ska importeras.</p>
              {driveLoading && <p role="status">Hämtar från Google Drive…</p>}
              {driveError && <div className="workout-picker-error" role="alert">
                <span>{driveError}</span><button type="button" className="secondary-button" onClick={() => loadDriveFolder()}>Öppna huvudmappen</button>
              </div>}
              <div className="drive-picker-list">
                {driveFolderId && <button type="button" className="drive-item drive-back" onClick={() => loadDriveFolder()} disabled={driveLoading}>← Till huvudmappen</button>}
                {driveItems.map(item => <button type="button" className="drive-item" key={item.id}
                  onClick={() => item.folder ? loadDriveFolder(item.id) : importDriveFile(item)}
                  disabled={driveLoading || (!item.folder && !Object.hasOwn(SWIM_WORKBOOK_TYPES, item.mimeType))}>
                  <span aria-hidden="true">{item.folder ? '📁' : '▤'}</span>
                  <span><strong>{item.name}</strong><small>{item.folder ? 'Mapp' : SWIM_WORKBOOK_TYPES[item.mimeType] ? 'Kalkylblad' : 'Formatet stöds inte'}</small></span>
                  <b>{item.folder ? 'Öppna →' : 'Granska →'}</b>
                </button>)}
                {!driveItems.length && !driveLoading && !driveError && <p className="empty">Här finns inga filer.</p>}
              </div>
            </section>}

            {libraryOpen && <section className="workout-editor-source" aria-label="Välj ett tidigare pass">
              {libraryLoading && <p role="status">Hämtar passbiblioteket…</p>}
              {libraryError && <div className="workout-picker-error" role="alert">
                <span>{libraryError}</span><button type="button" className="secondary-button" onClick={loadLibrary}>Försök igen</button>
              </div>}
              {library && <>
                <label className="workout-picker-search">Sök pass<input type="search" value={librarySearch} onChange={event => {
                  setLibrarySearch(event.target.value); setLibraryVisibleCount(20)
                }} placeholder="Rubrik, inriktning eller datum" /></label>
                <details className="workout-editor-disclosure">
                  <summary>Sortera pass</summary>
                  <div className="workout-picker-criteria">{[0, 1, 2].map(index => <label key={index}>{index + 1}. prioritet
                    <select value={criteria[index]} onChange={event => setCriteria(criteria.map((value, i) => i === index ? event.target.value : value))}>
                      <option value="focus">Huvudinriktning</option><option value="pass">Passbetyg</option><option value="rpe">RPE</option><option value="distance">Meter</option><option value="duration">Tidsåtgång</option>
                    </select>
                  </label>)}</div>
                  {criteria.includes('focus') && <label>Önskad inriktning<select value={focusPreference} onChange={event => setFocusPreference(event.target.value)}>
                    <option value="">Alla inriktningar</option>
                    {WORKOUT_FOCUSES.filter(([value]) => value !== 'tavling').map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select></label>}
                </details>
                <small className="workout-picker-count">Visar {Math.min(libraryVisibleCount, matchingLibrary.length)} av {matchingLibrary.length} pass{library.workouts.length >= 1000 ? ' · de 1 000 senaste finns i listan' : ''}</small>
                <div className="workout-picker-list">{matchingLibrary.slice(0, libraryVisibleCount).map(workout => <button aria-busy={selectingLibraryId === workout.id} type="button" key={workout.id}
                  disabled={Boolean(selectingLibraryId)} onClick={() => chooseLibraryWorkout(workout)}>
                  <span><strong>{workout.title}</strong><small>{workout.date} · {WORKOUT_FOCUSES.find(([value]) => value === workout.focus)?.[1] || 'Ingen inriktning'} · {workout.distanceMeters ? workout.distanceMeters + ' m' : 'meter saknas'}</small>
                    {library.feedback && <small>{workoutFeedbackLabel(workout.feedback, library.feedback[workout.id]?.day)}</small>}
                  </span><b>{selectingLibraryId === workout.id ? 'Hämtar…' : 'Välj →'}</b>
                </button>)}
                  {!matchingLibrary.length && <p className="empty">{library.workouts.length ? 'Inga pass matchar sökningen.' : 'Inga tidigare pass finns i biblioteket.'}</p>}
                </div>
                {libraryVisibleCount < matchingLibrary.length && <button type="button" className="secondary-button workout-picker-more" onClick={() => setLibraryVisibleCount(count => count + 20)}>Visa fler pass ↓</button>}
              </>}
            </section>}
          </>}
        </>}
      </WorkoutEditorDialog>}

      {publishedAlternatives > 0 && <p className="push-feedback" role="status">✓ {publishedAlternatives} {publishedAlternatives === 1 ? 'pass har publicerats' : 'passalternativ har publicerats för samma träning'}. De visas i veckoplaneringen och som val i efterincheckningen.</p>}

      <form className="workout-editor-form" onSubmit={save} onInvalidCapture={event => {
        for (let details = event.target.closest('details'); details; details = details.parentElement?.closest('details')) details.open = true
      }}>
        <div className="workout-editor-identity">
          <label>Passnamn<input required maxLength={80} disabled={writerBusy} placeholder="Till exempel: Tröskel + teknik" value={form.title || ''}
            onChange={event => { setSaved(false); setForm(current => ({ ...current, title: event.target.value })) }} /></label>
          <label>Huvudinriktning<select disabled={writerBusy} value={form.focus || ''} onChange={event => { setSaved(false); setForm(current => ({ ...current, focus: event.target.value })) }}>
            <option value="">Välj inriktning…</option>
            {WORKOUT_FOCUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>
        {generationResult && <WorkoutGenerationResult result={generationResult} />}

        <WorkoutWriter code={code} generation={generationResult} content={form.content || ''} preferences={writerPreferences} onPreferences={setWriterPreferences}
          report={writerReport} disabled={writerBusy} onChange={content => { setSaved(false); setForm(current => ({ ...current, content })) }}
          onPoolView={() => setPoolViewOpen(true)}>
          {aiEnabled && <button aria-busy={polishing} type="button" className={'secondary-button' + (polishing ? ' ai-working' : '')}
            onClick={polishContent} disabled={writerBusy || !form.content?.trim()}>{polishing ? 'Förbättrar passet…' : 'Förbättra med AI'}</button>}
          {aiEnabled && <button type="button" className={recording ? 'recording-button' : 'secondary-button'}
            onClick={recording ? stopWorkoutRecording : startWorkoutRecording}
            disabled={writerBusy && !recording}>{recording ? 'Stoppa inspelning' : transcribing ? 'Transkriberar…' : 'Läs in med röst'}</button>}
          <label className="secondary-button workout-upload-button">Tolka bild av pass
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={importImage} disabled={writerBusy} />
          </label>
        </WorkoutWriter>

        <details ref={publication} className="workout-editor-publication">
          <summary>
            <span><strong>Publicering</strong><small>{publicationSummary}</small></span>
            {publicationPrompt && <span className="workout-editor-publication-status">{publicationPrompt}</span>}
          </summary>
          <div className="workout-editor-publication-fields">
            <div className="workout-editor-schedule">
              <label>Datum<input type="date" required disabled={writerBusy} readOnly={Boolean(initialWorkout)} value={date} onChange={changeWorkoutDate} /></label>
              <fieldset className="workout-editor-groups" disabled={writerBusy}>
                <legend>Träningsgrupper</legend>
                <div>{Array.from(groupNames, ([value, label]) => <label key={value}>
                  <input type="checkbox" checked={(form.targetGroups || []).includes(value)} onChange={event => {
                    setSaved(false)
                    const groups = new Set(form.targetGroups || [])
                    if (event.target.checked) groups.add(value)
                    else groups.delete(value)
                    setForm(current => ({ ...current, targetGroups: [...groups] }))
                  }} />{label}
                </label>)}</div>
              </fieldset>
            </div>
            <WorkoutOccasionChoice autoDefault={!form.id} form={occasionForm} loadChoices={loadSingleOccasions} disabled={writerBusy} onValidationChange={setChoiceValidation}
              onChange={update => { setChoiceValidation(null); setForm(current => ({ ...current, ...update })); setSaved(false) }} />
            {(occasionForm.occasionMode !== 'existing' || form.requiresTimeOfDay) && <label>Tid på dagen
              <select required={occasionForm.occasionMode === 'existing'} disabled={writerBusy} value={form.timeOfDay || ''} onChange={event => {
                setSaved(false); setForm(current => ({ ...current, timeOfDay: event.target.value }))
              }}><option value="">Välj tid…</option><option value="morning">Förmiddag / morgon</option><option value="afternoon">Eftermiddag / kväll</option></select>
            </label>}
            <details className="workout-writer-publish-amounts">
              <summary>Längd och tid att publicera <span>{[
                publishedMeasures.distanceMeters && Number(publishedMeasures.distanceMeters).toLocaleString('sv-SE') + ' m',
                publishedMeasures.durationMinutes && publishedMeasures.durationMinutes + ' min',
              ].filter(Boolean).join(' · ')}</span></summary>
              <div className="workout-meta-fields">
                <label>Längd (meter)<input type="number" min="1" max="50000" disabled={writerBusy} placeholder={liveMeasures.distanceMeters || 'Meter'}
                  value={form.distanceMeters ?? ''} onChange={event => { setSaved(false); setForm(current => ({ ...current, distanceMeters: event.target.value })) }} /></label>
                <label>Tidsåtgång (minuter)<input type="number" min="1" max="600" disabled={writerBusy} placeholder={liveMeasures.durationMinutes || 'Minuter'}
                  value={form.durationMinutes ?? ''} onChange={event => { setSaved(false); setForm(current => ({ ...current, durationMinutes: event.target.value })) }} /></label>
              </div>
              <small>Tomma fält använder passets beräkning när underlaget räcker. Planeringen avrundar tiden uppåt till hela minuter.</small>
              {manualMeasures ? <button type="button" className="secondary-button" disabled={writerBusy} onClick={useLiveMeasures}>Använd passets beräkning</button> : null}
            </details>
            <label>Meddelande till simmarna <small>Frivilligt</small><textarea className="short" maxLength={500} disabled={writerBusy}
              placeholder="Fokus för dagen eller något att tänka på…" value={form.note || ''}
              onChange={event => { setSaved(false); setForm(current => ({ ...current, note: event.target.value })) }} /></label>
            {form.id && <button type="button" className="delete-workout" disabled={writerBusy} onClick={remove}>Radera pass</button>}
          </div>
        </details>

        <footer className="editor-actions">
          <span role="status">{saved ? '✓ Sparat och publicerat' : ''}</span>
          {onClose && <button type="button" className="secondary-button" disabled={writerBusy} onClick={onClose}>Avbryt</button>}
          <button type="button" className="secondary-button" disabled={writerBusy} onClick={() => setPreviewOpen(true)}>Förhandsgranska som simmare</button>
          {publicationPrompt ? <button type="button" className="primary-button" disabled={writerBusy} onClick={openPublication}>Kontrollera publicering</button>
            : <button aria-busy={loading === 'publish'} type="submit" className="primary-button" disabled={writerBusy}>{loading === 'publish' ? (form.id ? 'Sparar…' : 'Publicerar…') : form.id ? 'Spara ändringar →' : 'Publicera passet →'}</button>}
        </footer>
      </form>
      {previewOpen && <WorkoutPreview workouts={[previewDraft]} date={date} timeOfDay={form.timeOfDay} onClose={() => setPreviewOpen(false)} />}
      {poolViewOpen && <WorkoutPresentation workouts={[previewDraft]} date={date} groups={availableGroups} poolLength={writerPreferences.pool} onClose={() => setPoolViewOpen(false)} />}
    </section>
  )
}
