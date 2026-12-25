import { CoachTitle } from './module-help.jsx'
import { useState, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import { WorkoutEditor } from './workout-panels.jsx'
import { workoutFeedbackLabel } from './workout-generator.jsx'
import WorkoutLibraryFilters, { DEFAULT_WORKOUT_LIBRARY_FILTERS, selectLibraryWorkouts } from './workout-library-filters.jsx'
import { WorkoutContent } from './workout-card.jsx'
import { WORKOUT_FOCUSES } from '../shared/workout-focuses.js'
import { todayKey } from './local-dates.js'

export default function WorkoutLibrary({ code, filter, availableGroups }) {
  const [library, setLibrary] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [filters, setFilters] = useState(DEFAULT_WORKOUT_LIBRARY_FILTERS)
  const [editingWorkout, setEditingWorkout] = useState(null)
  const focusLabels = Object.fromEntries(WORKOUT_FOCUSES)
  const load = (signal) => {
    setLoadError('')
    return apiRequest('/api/workouts?history=true&feedback=true', code, { signal })
      .then(setLibrary)
      .catch(error => { if (!signal?.aborted) setLoadError(error.message) })
  }
  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [code])
  const today = todayKey()
  const workouts = (library?.workouts || []).filter(filter.matchesActivity)
  const visible = selectLibraryWorkouts(workouts, library?.feedback, filters, today)
  const libraryError = loadError || (library && !library.feedback ? 'Kunde inte hämta passomdömena.' : '')
  if (editingWorkout) return <section className="workout-library-edit"><button className="back-button inline" onClick={() => { setEditingWorkout(null); load() }}>← Tillbaka till passbiblioteket</button><WorkoutEditor code={code} selectedGroups={filter.groups} availableGroups={availableGroups} initialWorkout={editingWorkout} onClose={() => { setEditingWorkout(null); load() }} /></section>
  return <section className="workout-library">
    <div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="workout-library" /></div><div className="big-count" role="status" aria-atomic="true"><strong>{library ? visible.length : '–'}</strong><span>pass</span></div></div>
    <WorkoutLibraryFilters workouts={workouts} filters={filters} setFilters={setFilters} />
    {!library && !libraryError && <p role="status">Hämtar pass och omdömen…</p>}
    {libraryError && <p role="alert">{libraryError} <button type="button" className="text-button" onClick={() => load()}>Försök igen</button></p>}
    {visible.length ? <div className="workout-library-list">{visible.map((workout) => {
      const incomplete = !workout.title || !workout.content || !focusLabels[workout.focus]
      const feedback = library.feedback?.[workout.id]
      return <article key={workout.id} className={`${workout.date >= today ? 'upcoming' : ''}${incomplete ? ' incomplete' : ''}`}>
        <div className="workout-library-title"><div><p className="eyebrow">{new Date(`${workout.date}T12:00:00`).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h2>{workout.title || 'Pass utan rubrik'}</h2><span className="workout-focus-pill">{focusLabels[workout.focus] || workout.focus || 'Ingen inriktning'}</span></div>{incomplete && <span className="workout-incomplete-flag" title="Passet behöver kompletteras">⚑</span>}</div>
        <p className="workout-content-preview">{workout.content}</p>
        <div className="workout-library-stats"><span>{workout.distanceMeters ? `${workout.distanceMeters.toLocaleString('sv-SE')} m` : '– m'}</span><span>{workout.durationMinutes ? `${workout.durationMinutes} min` : '– min'}</span>{feedback && <span>{workoutFeedbackLabel(feedback.workout, feedback.day)}</span>}</div>
        <details className="workout-library-details"><summary>Visa hela passet</summary><button type="button" className="secondary-button workout-edit-button" onClick={() => setEditingWorkout(workout)}>Redigera pass</button><WorkoutContent content={workout.content} />{workout.note && <aside><strong>Kommentar från tränaren</strong>{workout.note}</aside>}</details>
      </article>
    })}</div> : library && <p className="empty">Inga pass matchar urvalet ännu.</p>}
  </section>
}
