import React, { useId, useRef } from 'react'
import { WORKOUT_FOCUSES } from '../shared/workout-focuses.js'
import './workout-library-filters.css'

const categories = [['training', 'Träning'], ['competition', 'Tävlingsrelaterat'], ['all', 'Alla pass']]
const periods = [['all', 'Alla datum'], ['past', 'Tidigare'], ['upcoming', 'Kommande']]
const sortOptions = [
  ['date', 'Nyast först'], ['oldest', 'Äldst först'], ['distance', 'Distans'], ['duration', 'Längst tid'],
  ['rpe', 'Högsta RPE'], ['pass', 'Passbetyg'], ['setup', 'Upplägg'],
]

const focusLabels = new Map(WORKOUT_FOCUSES)
const focusLabel = (focus) => focusLabels.get(focus) ?? (focus || 'Utan inriktning')
const categoryMatches = (focus, category) => category === 'all'
  || (category === 'competition') === ['tavlingsinsim', 'tavling'].includes(focus)

export const DEFAULT_WORKOUT_LIBRARY_FILTERS = { category: 'training', period: 'all', focuses: [], sort: 'date' }

export function selectLibraryWorkouts(workouts, feedback, filters, today) {
  const { category, period, focuses, sort } = filters
  const measurement = { distance: 'distanceMeters', duration: 'durationMinutes' }[sort]
  const sortValue = (workout) => measurement ? workout[measurement] : feedback?.[workout.id]?.workout?.[sort]
  return workouts.filter(workout =>
    categoryMatches(workout.focus, category)
    && (!focuses.length || focuses.includes(workout.focus || ''))
    && (period === 'all' || (period === 'upcoming') === (workout.date >= today))
  ).sort((a, b) => {
    const newestFirst = b.date.localeCompare(a.date)
    if (sort === 'date') return newestFirst
    if (sort === 'oldest') return -newestFirst
    return (sortValue(b) ?? -1) - (sortValue(a) ?? -1) || newestFirst
  })
}

function LibrarySelect({ label, options, value, onChange }) {
  return <label className="workout-library-select">
    <span>{label}</span>
    <span className="workout-library-select-field">
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </span>
  </label>
}

export default function WorkoutLibraryFilters({ workouts, filters, setFilters }) {
  const categoryGroup = useId()
  const focusSummary = useRef(null)
  const { category, period, sort, focuses } = filters
  const available = new Set(workouts.filter(workout => categoryMatches(workout.focus, category)).map(workout => workout.focus || ''))
  const options = [
    ...WORKOUT_FOCUSES.filter(([value]) => available.has(value)),
    ...[...available].filter(value => !focusLabels.has(value)).map(value => [value, focusLabel(value)]),
  ]
  const selectionLabel = focuses.length ? focuses.map(focusLabel).join(', ') : 'Alla inriktningar'
  const filtered = category !== DEFAULT_WORKOUT_LIBRARY_FILTERS.category || period !== 'all' || focuses.length > 0
  const update = (changes) => setFilters(current => ({ ...current, ...changes }))
  const changeCategory = (category) => setFilters(current => ({
    ...current, category, focuses: current.focuses.filter(focus => categoryMatches(focus, category)),
  }))
  const toggleFocus = (focus) => setFilters(current => ({
    ...current,
    focuses: current.focuses.includes(focus) ? current.focuses.filter(value => value !== focus) : [...current.focuses, focus],
  }))
  const resetFilters = () => {
    update({ ...DEFAULT_WORKOUT_LIBRARY_FILTERS, sort })
    focusSummary.current?.focus()
  }

  return <section className="workout-library-filters" aria-label="Filtrera och sortera pass">
    <div className="workout-library-filter-bar">
      <fieldset className="workout-library-category">
        <legend>Typ av pass</legend>
        <div className="workout-library-segments">
          {categories.map(([value, label]) => <label key={value}>
            <input className="sr-only" type="radio" name={categoryGroup} value={value} checked={value === category} onChange={() => changeCategory(value)} />
            <span>{label}</span>
          </label>)}
        </div>
      </fieldset>
      <LibrarySelect label="Period" options={periods} value={period} onChange={period => update({ period })} />
      <LibrarySelect label="Sortera efter" options={sortOptions} value={sort} onChange={sort => update({ sort })} />
    </div>
    <details className="workout-library-focus">
      <summary ref={focusSummary}>
        <span>Passinriktning</span>
        <span className="workout-library-focus-value" title={selectionLabel}>{selectionLabel}</span>
      </summary>
      {options.length ? <div className="workout-library-focus-options" role="group" aria-label="Välj en eller flera passinriktningar">
        <button type="button" aria-pressed={!focuses.length} onClick={() => update({ focuses: [] })}>
          <span className="workout-library-focus-check" aria-hidden="true" />Alla inriktningar
        </button>
        {options.map(([value, label]) => <button type="button" key={value} aria-pressed={focuses.includes(value)} onClick={() => toggleFocus(value)}>
          <span className="workout-library-focus-check" aria-hidden="true" />{label}
        </button>)}
      </div> : <p className="workout-library-focus-empty">Inga passinriktningar i den här kategorin.</p>}
    </details>
    {filtered && <button type="button" className="workout-library-clear" onClick={resetFilters}>Återställ filter</button>}
  </section>
}
