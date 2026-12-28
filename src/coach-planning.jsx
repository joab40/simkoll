import { CoachTitle } from './module-help.jsx'
import { matchesCoachGroups } from '../shared/coach-group-filter.js'
import { useState, useEffect, useMemo } from 'react'
import { calendarPlanComplements } from '../shared/calendar-plan-complements.js'
import { linkedWorkoutForPlan } from '../shared/planning-workout-link.js'
import PlanningFoundation from './planning-foundation.jsx'
import { apiRequest } from './api-request.js'
import { CoachCategorizedCard } from './coach-card-categories.jsx'
import { WorkoutEditor } from './workout-panels.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import { planningAmountRange, groupSwimOccasions } from '../shared/swim-workout-options.js'
import { calendarActivityKey, calendarDurationMinutes, calendarTrainingType, explicitCalendarMatches, calendarFormValues, selectPlanningCalendarActivity, calendarLinkKeys } from '../shared/planning-calendar.js'
import { trainingGroupId } from '../shared/club-modules.js'
import PlanningWeekLabel from './planning-week-label.jsx'
import PlanningWeekTypes from './planning-week-types.jsx'
import { WORKOUT_FOCUSES } from '../shared/workout-focuses.js'
import { HiddenCompetitionPlans, CompetitionPlanVisibilityButton, CalendarVisibilityButton, HiddenCalendarActivities } from './calendar-visibility.jsx'
import { isoWeek } from '../shared/planning-import.js'
import { dateKey, todayKey } from './local-dates.js'
import { amountRangeLabel, PlanningPastDay, SwimOccasion } from './planning-occasion.jsx'


const PlanningImport = deferredPanel(() => import('./planning-import.jsx'), 'Öppnar planeringsimporten…')

const NO_PLANNING_ROWS = Object.freeze([])

export default function CoachPlanning({ code, allSwimmers, selectedGroups = ['ungdom_orange', 'ungdom_svart', 'junior'], availableGroups = [['ungdom_orange', 'Ungdom Orange'], ['ungdom_svart', 'Ungdom Svart'], ['junior', 'Junior']] }) {
  const [weekResult, setWeekResult] = useState(null)
  const [calendarResult, setCalendarResult] = useState(null)
  const [calendarRevision, setCalendarRevision] = useState(0)
  const [importOpen, setImportOpen] = useState(false)
  const [planningRevision, setPlanningRevision] = useState(0)
  const [cycles, setCycles] = useState([])
  const [cyclesLoading, setCyclesLoading] = useState(true)
  const [cyclesLoadError, setCyclesLoadError] = useState('')
  const [cyclesRevision, setCyclesRevision] = useState(0)
  const cyclesAvailable = !cyclesLoading && !cyclesLoadError
  const [planningView, setPlanningView] = useState('week')
  const [cycleDraft, setCycleDraft] = useState(null)
  const [cycleSaving, setCycleSaving] = useState(false)
  const [cycleError, setCycleError] = useState('')
  const [workoutToEdit, setWorkoutToEdit] = useState(null)
  const [weekOffset, setWeekOffset] = useState(0)
  const group = selectedGroups
  useEffect(() => {
    const openWorkout = (event) => setWorkoutToEdit(event.detail || null)
    window.addEventListener('simkoll-open-workout', openWorkout)
    return () => window.removeEventListener('simkoll-open-workout', openWorkout)
  }, [])
  useEffect(() => {
    const removeDetachedPlan = (event) => {
      const id = event.detail?.id
      if (id) setWeekResult(current => current?.plans
        ? { ...current, plans: current.plans.filter(item => item.id !== id) } : current)
    }
    window.addEventListener('simkoll-plan-detached', removeDetachedPlan)
    return () => window.removeEventListener('simkoll-plan-detached', removeDetachedPlan)
  }, [])
  useEffect(() => {
    const refresh = () => setCalendarRevision(value => value + 1)
    window.addEventListener('simkoll-calendar-visibility', refresh)
    return () => window.removeEventListener('simkoll-calendar-visibility', refresh)
  }, [])

  const baseMonday = useMemo(() => {
    const value = new Date()
    value.setHours(0, 0, 0, 0)
    value.setDate(value.getDate() - ((value.getDay() + 6) % 7))
    return value
  }, [])
  const monday = useMemo(() => {
    const value = new Date(baseMonday)
    value.setDate(value.getDate() + weekOffset * 7)
    return value
  }, [baseMonday, weekOffset])
  const weekStart = dateKey(monday)
  const week = weekResult?.weekStart === weekStart ? weekResult : null
  const calendar = calendarResult?.weekStart === weekStart && calendarResult.revision === calendarRevision ? calendarResult : null
  const loading = !week
  const plans = week?.plans ?? NO_PLANNING_ROWS
  const matchesGroup = useMemo(() => item => allSwimmers || matchesCoachGroups(item, selectedGroups), [allSwimmers, selectedGroups])
  const workouts = useMemo(() => (week?.workouts ?? NO_PLANNING_ROWS).filter(matchesGroup), [week, matchesGroup])
  const sportAdminActivities = useMemo(() => (calendar?.sportAdminActivities ?? NO_PLANNING_ROWS).filter(matchesGroup), [calendar, matchesGroup])
  const hiddenCalendarActivities = calendar?.hiddenCalendarActivities ?? NO_PLANNING_ROWS

  useEffect(() => {
    if (planningView !== 'week') return
    const controller = new AbortController()
    apiRequest(`/api/workouts?coachPlanningWeek=${weekStart}`, code, { signal: controller.signal, retry: false })
      .then(data => {
        if (!controller.signal.aborted) setWeekResult({ weekStart, ...data })
      })
      .catch(error => {
        if (!controller.signal.aborted) setWeekResult(current => ({
          ...(current?.weekStart === weekStart ? current : {}), weekStart, error: error.message,
        }))
      })
    return () => controller.abort()
  }, [code, weekStart, planningRevision, planningView])
  useEffect(() => {
    if (planningView !== 'week') return
    const controller = new AbortController()
    const finish = result => {
      if (!controller.signal.aborted) setCalendarResult({ weekStart, revision: calendarRevision, ...result })
    }
    apiRequest(`/api/workouts?planningCalendar=${weekStart}`, code, { signal: controller.signal, retry: false })
      .then(finish).catch(error => finish({ error: error.message }))
    return () => controller.abort()
  }, [code, weekStart, calendarRevision, planningView])
  useEffect(() => {
    const controller = new AbortController()
    setCyclesLoading(true)
    setCyclesLoadError('')
    apiRequest('/api/workouts?planningCycles=true', code, { signal: controller.signal, retry: false })
      .then(data => { if (!controller.signal.aborted) setCycles(data.cycles || []) })
      .catch(error => { if (!controller.signal.aborted) setCyclesLoadError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setCyclesLoading(false) })
    return () => controller.abort()
  }, [code, cyclesRevision])

  const updateWeekRows = (field, update) => setWeekResult(current =>
    current?.weekStart === weekStart && current[field] ? { ...current, [field]: update(current[field]) } : current)
  const setPlans = update => updateWeekRows('plans', update)
  const setWorkouts = update => updateWeekRows('workouts', update)
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    const key = dateKey(date)
    const workoutFingerprint = (item) => [item.date || item.workoutDate || '', item.title || '', item.focus || '', item.distanceMeters || '', item.durationMinutes || '', item.timeOfDay || '', Array.isArray(item.targetGroups) ? [...item.targetGroups].sort().join(',') : '', item.content || ''].join('|')
    const uniqueActivities = (items, keyFor) => { const seen = new Set(); return items.filter((item) => { const keyValue = keyFor(item); if (seen.has(keyValue)) return false; seen.add(keyValue); return true }) }
    const findLinkedWorkout = plan => linkedWorkoutForPlan(plan, workouts, key)
    const displayPlans = calendarPlanComplements(plans.filter(item => item.date === key && matchesGroup(item) && !item.hiddenFromWeeklyPlanning), { workoutIds: new Set(workouts.map(item => item.id)) }).rows
    const planned = uniqueActivities(displayPlans.map((item) => { const linkedWorkout = findLinkedWorkout(item); return { ...item, alternativeGroupId: item.alternativeGroupId || linkedWorkout?.alternativeGroupId || null, linkedWorkout } }), (item) => item.sourceWorkoutId ? `workout:${item.sourceWorkoutId}` : `plan:${item.date}|${item.activityType}|${item.title}|${item.focus}|${item.distanceMeters}|${item.durationMinutes}|${item.timeOfDay}|${(item.targetGroups || []).slice().sort().join(',')}`)
    const linkedIds = new Set(planned.map((item) => item.sourceWorkoutId).filter(Boolean))
    const linkedFingerprints = new Set(planned.map((item) => item.linkedWorkout).filter(Boolean).map(workoutFingerprint))
    const published = uniqueActivities(workouts.filter((workout) => workout.date === key && !linkedIds.has(workout.id) && !linkedFingerprints.has(workoutFingerprint(workout))).map((workout) => ({ id: `workout-${workout.id}`, date: key, activityType: 'swim', title: workout.title, focus: workout.focus, distanceMeters: workout.distanceMeters, durationMinutes: workout.durationMinutes, targetGroups: workout.targetGroups, sourceWorkoutId: workout.id, alternativeGroupId: workout.alternativeGroupId || null, timeOfDay: workout.timeOfDay, linkedWorkout: workout, syncStatus: 'linked' })), (item) => `workout-fingerprint:${workoutFingerprint(item.linkedWorkout || item)}`)
    const cleanCalendarTitle = (title) => String(title || 'Kalenderaktivitet').replace(/\s*(?:-|·)\s*(?:träning\s*-\s*)?(?:ungdoms?\s*(?:orange|svart)|junior)\s*$/i, '').trim() || 'Kalenderaktivitet'
    const importedRows = sportAdminActivities.filter((activity) => activity.date === key).map((activity) => ({ ...activity, calendarKey: calendarActivityKey(activity), id: `sportadmin-${activity.id}`, date: key, activityType: 'sportadmin', title: cleanCalendarTitle(activity.title), time: activity.time, location: activity.location, notes: activity.notes, targetGroups: activity.targetGroups || [], source: 'SportAdmin' }))
    // Grupper kan dela pass, men simning och styrka kan pågå samtidigt.
    const importedBySlot = importedRows.reduce((all, item) => {
      const slot = `${calendarTrainingType(item.title)}|${item.date}|${item.time || ''}|${item.location || ''}`
      const current = all.get(slot)
      if (!current) all.set(slot, { ...item, targetGroups: [...new Set(item.targetGroups)], calendarItems: [item] })
      else {
        current.targetGroups = [...new Set([...current.targetGroups, ...(item.targetGroups || [])])]
        current.title = [...new Set([current.title, item.title].filter(Boolean))].join(' · ')
        current.calendarItems.push(item)
      }
      return all
    }, new Map())
    const imported = [...importedBySlot.values()]
    const timeOfDayFor = (time) => { const hour = Number(String(time || '').split(':')[0]); return Number.isFinite(hour) ? (hour < 12 ? 'morning' : 'afternoon') : '' }
    const calendarForPlan = (plan) => {
      const explicit = explicitCalendarMatches(plan, imported)
      if (explicit !== null) return explicit
      const candidates = plan.timeOfDay ? imported.filter((item) => timeOfDayFor(item.time) === plan.timeOfDay) : imported
      const slotKey = (item) => `${item.time || ''}|${item.location || ''}`
      const slots = new Set(candidates.map(slotKey))
      if (slots.size <= 1) return candidates
      const planGroups = new Set(plan.targetGroups || [])
      const overlapping = candidates.filter((item) => (item.targetGroups || []).some((value) => planGroups.has(value)))
      const overlappingSlots = new Set(overlapping.map(slotKey))
      return overlappingSlots.size === 1 ? overlapping : []
    }
    const linkedCalendarIds = new Set()
    const plannedWithCalendar = [...planned, ...published].map((plan) => {
      const matching = calendarForPlan(plan)
      matching.forEach((item) => linkedCalendarIds.add(item.id))
      if (!matching.length) return plan
      const calendarNote = matching.map((item) => [item.time, item.location, item.notes].filter(Boolean).join(' · ')).filter(Boolean).join(' | ')
      return { ...plan, time: matching[0]?.time || plan.time || '', location: plan.location || matching.find((item) => item.location)?.location || '', notes: calendarNote || plan.notes || '', originalNotes: plan.notes || '', targetGroups: plan.calendarLink ? plan.targetGroups : [...new Set([...(plan.targetGroups || []), ...matching.flatMap((item) => item.targetGroups || [])])], calendarItems: matching }
    })
    const rawActivities = [...plannedWithCalendar, ...imported.filter((item) => !linkedCalendarIds.has(item.id))]
    // A pass can exist both as an older grundplan row and as an imported or
    // linked workout. Treat identical session data as one activity, while
    // keeping separate morning/afternoon sessions visible.
    const activityRank = (item) => (item.sourceWorkoutId ? 8 : 0) + (item.location ? 2 : 0) + (item.focus ? 2 : 0) + (item.notes ? 1 : 0) + (item.title && !/^image\.jpg$|^importerat träningspass$/i.test(item.title) ? 1 : 0)
    const deduplicated = []
    const duplicateKeys = new Map()
    rawActivities.forEach((item) => {
      const groups = [...new Set((item.targetGroups || []).map(trainingGroupId).filter(Boolean))].sort().join(',')
      const baseKey = [item.date || key, item.activityType || '', item.distanceMeters || '', item.durationMinutes || '', groups, item.sourceWorkoutId || item.title || ''].join('|')
      // SportAdmin can have a morning and an afternoon event with identical
      // group metadata. Their clock time is therefore part of the identity;
      // otherwise the later row is treated as a duplicate and disappears.
      const activityKey = `${baseKey}|${item.activityType === 'sportadmin' ? (item.time || '') : ''}|${item.timeOfDay || ''}`
      // An unspecified time is a wildcard for duplicate cleanup, but two
      // explicit sessions (morning vs afternoon) must remain separate.
      const previousIndex = item.activityType === 'sportadmin' ? duplicateKeys.get(activityKey) : duplicateKeys.get(activityKey) ?? duplicateKeys.get(`${baseKey}||`) ?? [...duplicateKeys.entries()].find(([candidate]) => candidate.startsWith(`${baseKey}|`) && (!candidate.split('|').pop() || !item.timeOfDay))?.[1]
      if (previousIndex == null) { duplicateKeys.set(activityKey, deduplicated.length); deduplicated.push(item); return }
      const previous = deduplicated[previousIndex]
      const preferred = activityRank(item) > activityRank(previous) ? item : previous
      const mergedGroups = [...new Set([...(previous.targetGroups || []), ...(item.targetGroups || [])])]
      deduplicated[previousIndex] = { ...preferred, targetGroups: mergedGroups, calendarItems: [...(previous.calendarItems || []), ...(item.calendarItems || [])] }
    })
    const timeOrder = (item) => item.timeOfDay === 'morning' ? 0 : item.timeOfDay === 'afternoon' ? 1 : 2
    const activities = deduplicated.sort((a, b) => timeOrder(a) - timeOrder(b) || String(a.time || '').localeCompare(String(b.time || '')) || activityRank(b) - activityRank(a))
    return { date, key, activities }
  }), [group, monday, plans, workouts, sportAdminActivities, matchesGroup])
  const totalMeters = amountRangeLabel(planningAmountRange(days.flatMap((day) => day.activities.filter((item) => item.activityType === 'swim')), 'distanceMeters'))
  const totalMinutes = amountRangeLabel(planningAmountRange(days.flatMap((day) => day.activities), 'durationMinutes'))
  const removePass = ({ planId, workoutId }) => {
    setPlans(current => current.filter(item => item.id !== planId && (!workoutId || item.sourceWorkoutId !== workoutId)))
    if (workoutId) setWorkouts(current => current.filter(item => item.id !== workoutId))
  }
  const savePlan = saved => setPlans(current => [...current.filter(item => item.id !== saved.id), saved])
  const weekLabel = `${monday.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}–${days[6].date.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}`
  const focusLabel = (focus) => WORKOUT_FOCUSES.find(([value]) => value === focus)?.[1] || 'Ingen inriktning'
  const groupLabel = (value) => Array.isArray(value) ? value.map((item) => ({ ungdom_orange: 'Ungdom Orange', ungdom_svart: 'Ungdom Svart', junior: 'Junior' }[item] || item)).join(' · ') : ({ ungdom_orange: 'Ungdom Orange', ungdom_svart: 'Ungdom Svart', junior: 'Junior' }[value] || value)
  const typeLabel = (type) => ({ swim: 'Simning', strength: 'Styrka', dryland: 'Landträning', competition: 'Tävling', sportadmin: 'Kalender' }[type] || type)
  const cyclePhases = [['adaptation', 'Anpassning'], ['build', 'Uppbyggnad'], ['specific', 'Tävlingsspecifik'], ['taper', 'Formtoppning'], ['recovery', 'Återhämtning']]
  const cycleDateLabel = (start, end) => `${new Date(`${start}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}–${new Date(`${end}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })}`
  const startCycleDraft = (type, parent = null, cycle = null) => {
    const now = new Date()
    const year = now.getFullYear()
    const fallTerm = now.getMonth() >= 6
    const defaultStart = `${year}-${fallTerm ? '08-10' : '01-10'}`
    const defaultEnd = `${year}-${fallTerm ? '12-20' : '06-15'}`
    const startDate = cycle?.startDate || (parent ? parent.startDate : defaultStart)
    const endDate = cycle?.endDate || (parent ? parent.endDate : defaultEnd)
    setCycleError('')
    setCycleDraft({ id: cycle?.id || '', type, parentId: parent?.id || cycle?.parentId || '', name: cycle?.name || (type === 'term' ? 'Hösttermin' : ''), startDate, endDate, targetGroups: cycle?.targetGroups?.length ? cycle.targetGroups : (selectedGroups || []), focus: cycle?.focus || '', goal: cycle?.goal || '', phase: cycle?.phase || 'build', notes: cycle?.notes || '' })
  }
  const saveCycle = async (event) => {
    event.preventDefault(); if (!cycleDraft) return
    setCycleSaving(true); setCycleError('')
    try {
      const result = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-training-cycle', ...cycleDraft }) })
      setCycles((current) => [...current.filter((item) => item.id !== result.cycle.id), result.cycle].sort((a, b) => a.startDate.localeCompare(b.startDate)))
      setCycleDraft(null)
    } catch (error) { setCycleError(error.message || 'Planeringsperioden kunde inte sparas.') }
    finally { setCycleSaving(false) }
  }
  const deleteCycle = async (cycle) => {
    if (!window.confirm(cycle.type === 'term' ? 'Ta bort terminen och dess träningsblock? Veckoplaneringen påverkas inte.' : 'Ta bort träningsblocket? Veckoplaneringen påverkas inte.')) return
    try {
      await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-training-cycle', id: cycle.id }) })
      setCycles((current) => current.filter((item) => item.id !== cycle.id && item.parentId !== cycle.id))
    } catch (error) { setCycleError(error.message || 'Perioden kunde inte tas bort.') }
  }
  const selectCycleWeek = (date) => {
    const target = new Date(`${date}T12:00:00`)
    const targetMonday = new Date(target); targetMonday.setDate(target.getDate() - ((target.getDay() + 6) % 7))
    setWeekOffset(Math.round((targetMonday - baseMonday) / (7 * 24 * 60 * 60 * 1000)))
    setPlanningView('week')
  }
  const closeWorkout = () => {
    setWorkoutToEdit(null)
    setPlanningRevision(value => value + 1)
  }
  if (workoutToEdit) return <section className="workout-library-edit"><button className="back-button inline" onClick={closeWorkout}>← Tillbaka till veckoplaneringen</button><WorkoutEditor code={code} initialWorkout={workoutToEdit} selectedGroups={selectedGroups} availableGroups={availableGroups} onClose={closeWorkout} /></section>
  const currentDay = todayKey()
  return <section className="coach-planning">
    <div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="planning">{planningView === 'week' ? 'Veckans grundplan' : planningView === 'blocks' ? 'Träningsblock' : 'Terminsplanering'}</CoachTitle>{planningView === 'week' && <small>{`Vecka ${isoWeek(days[0].key).week} · ${weekLabel} · ${selectedGroups.map(id => availableGroups.find(([key]) => key === id)?.[1] || id).join(' · ')}`}</small>}</div><div className="big-count"><strong>{planningView === 'week' ? days.reduce((sum, day) => sum + groupSwimOccasions(day.activities).length, 0) : cycles.filter((item) => planningView === 'term' ? item.type === 'term' : item.type === 'block').length}</strong><span>{planningView === 'week' ? 'aktiviteter' : planningView === 'term' ? 'terminer' : 'träningsblock'}</span></div></div>
    <nav className="planning-horizon-tabs" aria-label="Planeringsnivå"><button className={planningView === 'term' ? 'active' : ''} onClick={() => setPlanningView('term')}>🧭 Termin</button><button className={planningView === 'blocks' ? 'active' : ''} onClick={() => setPlanningView('blocks')}>📈 Träningsblock</button><button className={planningView === 'week' ? 'active' : ''} onClick={() => setPlanningView('week')}>📅 Vecka</button></nav>
    <div className="planning-import-launch">
      <button type="button" className="secondary-button" aria-expanded={importOpen} onClick={() => setImportOpen(value => !value)}>📊 Importera veckoplanering</button>
      {planningView !== 'week' && <small>Nu: vecka {isoWeek(todayKey()).week}</small>}
    </div>
    {importOpen && <PlanningImport code={code} selectedGroups={selectedGroups} availableGroups={availableGroups} initialMonday={days[0].key} onClose={() => setImportOpen(false)} onSaved={date => { selectCycleWeek(date); setPlanningRevision(value => value + 1) }} />}
    {planningView === 'week' && <>
      <PlanningWeekLabel monday={weekStart} />
      <div className="planning-controls"><button className="secondary-button" onClick={() => setWeekOffset(value => value - 1)}>← Föregående vecka</button><button className="secondary-button" onClick={() => setWeekOffset(0)}>Den här veckan</button><button className="secondary-button" onClick={() => setWeekOffset(value => value + 1)}>Nästa vecka →</button></div>
      <CoachCategorizedCard id="planning-week-types"><PlanningWeekTypes key={weekStart} weekStart={weekStart} groups={availableGroups.filter(([id]) => selectedGroups.includes(id))}
        cycles={cycles} code={code} request={apiRequest} /></CoachCategorizedCard>
      {!calendar ? <p className="planning-empty" role="status">Hämtar SportAdmin-kalendern…</p>
        : calendar.error || calendar.incomplete ? <p className="planning-empty" role="status">
          {calendar.error || 'Alla SportAdmin-kalendrar kunde inte hämtas.'} <button type="button" className="text-button" onClick={() => setCalendarRevision(value => value + 1)}>Försök igen</button>
        </p> : null}
      {loading ? <p className="empty" role="status">Hämtar planering…</p> : week.error ? <p className="form-error" role="alert">
        {week.error} <button type="button" className="text-button" onClick={() => { setWeekResult(current => current?.plans ? { ...current, error: '' } : null); setPlanningRevision(value => value + 1) }}>Försök igen</button>
      </p> : null}
      {week?.plans && <>
      <HiddenCompetitionPlans code={code} request={apiRequest} plans={plans} onSaved={savePlan}
        from={days[0].key} to={days[6].key} groups={selectedGroups} groupLabels={Object.fromEntries(availableGroups)} />
      <div className="planning-summary"><CoachCategorizedCard id="planned-meters"><div><strong>{totalMeters ? totalMeters.toLocaleString('sv-SE') : '–'}</strong><span>simmetrar</span></div></CoachCategorizedCard><CoachCategorizedCard id="planned-minutes"><div><strong>{totalMinutes || '–'}</strong><span>minuter</span></div></CoachCategorizedCard><CoachCategorizedCard id="planned-activities"><div><strong>{days.reduce((sum, day) => sum + groupSwimOccasions(day.activities).length, 0)}</strong><span>aktiviteter</span></div></CoachCategorizedCard></div><div className="planning-day-list">{days.map((day) => <PlanningPastDay key={day.key} date={day.key} past={day.key < currentDay} defer><article className={`planning-day${day.activities.length ? ' has-workout' : ''}${day.key < currentDay ? ' is-past' : ''}${day.key === currentDay ? ' is-today' : ''}`} key={day.key}><header><div><strong>{day.date.toLocaleDateString('sv-SE', { weekday: 'long' })}</strong><small>{day.date.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })}{day.key === currentDay && <b className="planning-today-label">Idag</b>}</small></div><div className="planning-day-actions"><PlanningEditButton availableGroups={availableGroups} code={code} calendarActivities={sportAdminActivities} date={day.key} group={group} onSaved={(saved) => setPlans((current) => [...current, saved])} label="+ Lägg till" />{allSwimmers && <PlanningDayDeleteButton code={code} date={day.key} onDeleted={() => setPlans((current) => current.filter((item) => item.date !== day.key))} />}</div></header>{day.activities.length ? groupSwimOccasions(day.activities).map((occasion) => <SwimOccasion key={occasion.key} occasion={occasion}>{occasion.items.map((plan) => <div className="planning-workout" key={plan.id}><div className="planning-activity-title"><span className={`planning-type planning-type-${plan.activityType}`}>{typeLabel(plan.activityType)}</span><h2>{plan.title}</h2></div>{plan.focus && <span className="workout-focus-pill">{focusLabel(plan.focus)}</span>}<div className="workout-library-stats">{plan.distanceMeters && <span>{Number(plan.distanceMeters).toLocaleString('sv-SE')} m</span>}{plan.durationMinutes && <span>{plan.durationMinutes} min</span>}{plan.location && <span>{plan.location}</span>}</div>{plan.notes && <p>{plan.notes}</p>}<PlanningEditButton availableGroups={availableGroups} code={code} calendarActivities={sportAdminActivities} plan={plan} date={day.key} group={group} onSaved={(saved) => setPlans((current) => [...current.filter((item) => item.id !== saved.id), saved])} /><PlanningPassDeleteButton code={code} plan={plan} onDeleted={removePass} /><CompetitionPlanVisibilityButton code={code} request={apiRequest} plan={plan} onSaved={savePlan} /><CalendarVisibilityButton code={code} activities={plan.calendarItems || (plan.source === 'SportAdmin' ? [plan] : [])} /></div>)}</SwimOccasion>) : <p className="planning-empty">Ingen aktivitet planerad</p>}</article></PlanningPastDay>)}</div></>}
      {calendar?.hiddenCalendarActivities && <HiddenCalendarActivities code={code} activities={hiddenCalendarActivities} from={days[0].key} to={days[6].key} groups={selectedGroups} groupLabels={Object.fromEntries(availableGroups)} />}
    </>}
    {planningView !== 'week' && <><div className="planning-cycle-intro"><div><strong>{planningView === 'term' ? 'Sätt riktningen för säsongen' : 'Dela upp terminen i träningsfaser'}</strong><p>{planningView === 'term' ? 'Terminen ramar in helheten. Träningsblocken och veckopassen ligger kvar under den.' : 'Blocken kan till exempel vara uppbyggnad, tävlingsspecifik träning eller återhämtning.'}</p></div><button className="primary-button" disabled={!cyclesAvailable} onClick={() => planningView === 'term' ? startCycleDraft('term') : (cycles.find((item) => item.type === 'term') ? startCycleDraft('block', cycles.find((item) => item.type === 'term')) : setCycleError('Skapa en termin först så kan träningsblocken kopplas till den.'))}>＋ {planningView === 'term' ? 'Ny termin' : 'Nytt träningsblock'}</button></div>{cyclesLoading && <p className="empty" role="status">Hämtar terminer och träningsblock…</p>}
    {cyclesLoadError && <p className="form-error" role="alert">{cyclesLoadError} <button type="button" className="text-button" onClick={() => setCyclesRevision(value => value + 1)}>Försök igen</button></p>}{cycleError && !cycleDraft && <p className="form-error">{cycleError}</p>}{cycleDraft && <form className="planning-cycle-form" onSubmit={saveCycle}><div className="planning-cycle-form-heading"><div><span>{cycleDraft.type === 'term' ? 'TERMINSPLAN' : 'TRÄNINGSBLOCK'}</span><h2>{cycleDraft.id ? 'Redigera period' : cycleDraft.type === 'term' ? 'Planera en termin' : 'Lägg in ett träningsblock'}</h2></div><button type="button" className="text-button" onClick={() => setCycleDraft(null)}>Stäng</button></div><div className="planning-cycle-fields"><label>Namn<input required maxLength="100" value={cycleDraft.name} onChange={(event) => setCycleDraft({ ...cycleDraft, name: event.target.value })} placeholder={cycleDraft.type === 'term' ? 'Hösttermin 2026' : 'Uppbyggnad · aerob kapacitet'} /></label><label>Startdatum<input required type="date" value={cycleDraft.startDate} onChange={(event) => setCycleDraft({ ...cycleDraft, startDate: event.target.value })} /></label><label>Slutdatum<input required type="date" value={cycleDraft.endDate} onChange={(event) => setCycleDraft({ ...cycleDraft, endDate: event.target.value })} /></label><label>Fas<select value={cycleDraft.phase} onChange={(event) => setCycleDraft({ ...cycleDraft, phase: event.target.value })}>{cyclePhases.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Fokus<input value={cycleDraft.focus} maxLength="160" onChange={(event) => setCycleDraft({ ...cycleDraft, focus: event.target.value })} placeholder="Ex. aerob kapacitet och teknik" /></label><label>Mål<textarea value={cycleDraft.goal} maxLength="500" onChange={(event) => setCycleDraft({ ...cycleDraft, goal: event.target.value })} placeholder="Vad vill ni att gruppen ska utveckla under perioden?" /></label><label className="wide">Anteckningar<textarea value={cycleDraft.notes} maxLength="2000" onChange={(event) => setCycleDraft({ ...cycleDraft, notes: event.target.value })} placeholder="Valfri information till tränarteamet" /></label></div><fieldset className="competition-form"><legend>Berörda grupper</legend><div className="competition-group-checkboxes">{availableGroups.map(([value, label]) => <label key={value}><input type="checkbox" checked={cycleDraft.targetGroups.includes(value)} onChange={(event) => setCycleDraft({ ...cycleDraft, targetGroups: event.target.checked ? [...cycleDraft.targetGroups, value] : cycleDraft.targetGroups.filter((item) => item !== value) })} />{label}</label>)}</div></fieldset>{cycleError && <p className="form-error">{cycleError}</p>}<div className="planning-cycle-form-actions"><button type="button" className="secondary-button" onClick={() => setCycleDraft(null)}>Avbryt</button><button aria-busy={cycleSaving} className="primary-button" disabled={cycleSaving || !cyclesAvailable}>{cycleSaving ? 'Sparar…' : 'Spara planering'}</button></div></form>}
    {(planningView === 'term' ? cycles.filter((item) => item.type === 'term' && matchesGroup(item)) : cycles.filter((item) => item.type === 'block' && matchesGroup(item))).map((cycle) => { const term = cycle.type === 'term' ? cycle : cycles.find((item) => item.id === cycle.parentId); const blocks = cycles.filter((item) => item.type === 'block' && item.parentId === (cycle.type === 'term' ? cycle.id : cycle.parentId) && matchesGroup(item)); const shownBlocks = cycle.type === 'term' ? blocks : [cycle]; return <article className={`planning-cycle-card planning-cycle-${cycle.type}`} key={cycle.id}><header><div><span className="planning-cycle-kicker">{cycle.type === 'term' ? 'MACROCYKEL · TERMIN' : 'MESOCYKEL · TRÄNINGSBLOCK'}</span><h2>{cycle.name}</h2><small>{cycleDateLabel(cycle.startDate, cycle.endDate)}</small></div><div className="planning-cycle-actions"><button className="text-button" onClick={() => startCycleDraft(cycle.type, term, cycle)}>Redigera</button><button className="text-button" onClick={() => deleteCycle(cycle)}>Ta bort</button></div></header>{cycle.type === 'term' && <div className="planning-term-progress"><span>{blocks.length} träningsblock</span><button className="secondary-button" onClick={() => startCycleDraft('block', cycle)}>＋ Lägg till block</button></div>}{cycle.focus && <p><strong>Fokus:</strong> {cycle.focus}</p>}{cycle.goal && <p><strong>Mål:</strong> {cycle.goal}</p>}{cycle.notes && <p className="planning-cycle-notes">{cycle.notes}</p>}{cycle.targetGroups.length > 0 && <div className="planning-group-pills">{cycle.targetGroups.map((value) => <span key={value}>{groupLabel(value)}</span>)}</div>}{cycle.type === 'term' && <div className="planning-block-list">{shownBlocks.map((block) => <div className="planning-block-row" key={block.id}><div><span className={`planning-phase phase-${block.phase}`}>{cyclePhases.find(([value]) => value === block.phase)?.[1] || 'Uppbyggnad'}</span><strong>{block.name}</strong><small>{cycleDateLabel(block.startDate, block.endDate)}{block.focus ? ` · ${block.focus}` : ''}</small></div><button className="text-button" onClick={() => selectCycleWeek(block.startDate)}>Visa veckor →</button></div>)}{!blocks.length && <p className="planning-empty">Lägg till träningsblock när terminsriktningen är på plats.</p>}</div>}{cycle.type === 'block' && <button className="secondary-button" onClick={() => selectCycleWeek(cycle.startDate)}>Öppna veckoplaneringen →</button>}</article>})}{cyclesAvailable && !cycles.some((item) => item.type === (planningView === 'term' ? 'term' : 'block') && matchesGroup(item)) && <div className="planning-cycle-empty"><span>🧭</span><h2>{planningView === 'term' ? 'Börja med terminsriktningen' : 'Inga träningsblock ännu'}</h2><p>{planningView === 'term' ? 'Skapa en gemensam ram för perioden. Därefter kan du dela upp den i block och lägga de konkreta passen i veckoplaneringen.' : 'Träningsblocken placeras inom en termin och beskriver periodens fokus och mål.'}</p></div>}</>}
  </section>
}

function PlanningEditButton({ availableGroups, code, plan, date, group, calendarActivities = [], calendarActivity = null, onSaved, onDetached, onOpenWorkout, label = 'Redigera' }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(null)
  const [customDistance, setCustomDistance] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [calendarOnly, setCalendarOnly] = useState(false)
  const dayCalendar = [...new Map(calendarActivities.filter((item) => item.date === date).map((item) => [calendarActivityKey(item), item])).values()]
  const swimDistanceOptions = Array.from({ length: 13 }, (_, index) => 1000 + index * 500)
  const types = [['swim', 'Simning'], ['strength', 'Styrketräning'], ['dryland', 'Landträning'], ['competition', 'Tävling']]
  const suggestions = { swim: 'Träningspass', strength: 'Styrkepass', dryland: 'Landträningspass', competition: 'Tävlingsdag' }
  const detach = async () => {
    if (!window.confirm('Koppla loss det upplagda passet från grundplaneringen? Själva passet finns kvar i passbiblioteket.')) return
    try {
      const result = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'detach-plan', id: plan.id }) })
      window.dispatchEvent(new CustomEvent('simkoll-plan-detached', { detail: result.plan }))
    } catch (error) { window.alert(error.message || 'Kunde inte koppla loss passet.') }
  }
  useEffect(() => {
    if (!plan?.sourceWorkoutId || String(plan.id || '').startsWith('workout-')) return undefined
    const card = [...document.querySelectorAll('.planning-workout')].find((element) => element.querySelector('h2')?.textContent === plan.title)
    if (!card || card.querySelector('.planning-detach-button')) return undefined
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'text-button planning-detach-button'
    button.textContent = 'Koppla loss pass'
    button.title = 'Koppla loss passet från grundplaneringen'
    button.addEventListener('click', detach)
    card.appendChild(button)
    return () => { button.removeEventListener('click', detach); button.remove() }
  }, [plan?.id, plan?.sourceWorkoutId, plan?.title])
  const openEditor = (onlyCalendar = false) => {
    if (plan?.linkedWorkout && !onlyCalendar) { window.dispatchEvent(new CustomEvent('simkoll-open-workout', { detail: plan.linkedWorkout })); return }
    setCalendarOnly(Boolean(plan?.linkedWorkout && onlyCalendar))
    const editingPlan = plan?.foundationOriginal || plan
    const activities = calendarActivity?.calendarItems?.length ? calendarActivity.calendarItems : calendarActivity ? [calendarActivity] : []
    const values = activities.length ? calendarFormValues(activities) : null
    const activityType = editingPlan?.activityType || calendarTrainingType(activities[0]?.title) || 'swim'
    const durationMinutes = editingPlan?.durationMinutes || calendarDurationMinutes(activities) || (activityType === 'swim' ? 120 : '')
    const defaultGroups = group === 'all' ? availableGroups.map(([id]) => id) : Array.isArray(group) ? group : [group]
    const targetGroups = editingPlan?.targetGroups?.length ? editingPlan.targetGroups : values?.targetGroups.length ? values.targetGroups : defaultGroups
    const distance = Number(editingPlan?.distanceMeters) || ''
    setCustomDistance(Boolean(distance && !swimDistanceOptions.includes(distance)))
    setForm({
      activityType, title: editingPlan?.title || suggestions[activityType], focus: editingPlan?.focus || '',
      distanceMeters: distance, durationMinutes, targetGroups,
      timeOfDay: values?.timeOfDay || editingPlan?.timeOfDay || '', location: values?.location || editingPlan?.location || '',
      notes: editingPlan?.originalNotes ?? editingPlan?.notes ?? '', calendarLink: values?.calendarLink || editingPlan?.calendarLink || null,
    })
    setSaveError('')
    setOpen(true)
  }
  const selectType = (activityType) => setForm((current) => ({ ...current, activityType, title: current.title === suggestions[current.activityType] || !current.title ? suggestions[activityType] : current.title, durationMinutes: activityType === 'swim' && !current.durationMinutes ? 120 : current.durationMinutes }))
  if (plan?.linkedWorkout) label = 'Öppna upplagt pass →'
  const selectCalendar = (key) => {
    try {
      const update = selectPlanningCalendarActivity(form, key, dayCalendar)
      setForm(current => ({ ...current, ...update }))
      setSaveError('')
    } catch (error) { setSaveError(error.message) }
  }
  const save = async (event) => {
    event.preventDefault(); if (saving) return
    setSaving(true); setSaveError('')
    try {
      const result = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-plan', id: plan?.id && !String(plan.id).startsWith('workout-') ? plan.id : undefined, sourceWorkoutId: plan?.sourceWorkoutId || undefined, date, ...form }) })
      onSaved(result.plan); setOpen(false)
    } catch (error) { setSaveError(error.message || 'Planeringen kunde inte sparas.') }
    finally { setSaving(false) }
  }
  if (plan?.source === 'SportAdmin') return <div className="sportadmin-planning-meta">{plan.time || plan.location ? <small>{plan.time ? `⏰ ${plan.time}` : ''}{plan.location ? ` · ${plan.location}` : ''}</small> : null}<div className="planning-group-pills">{plan.targetGroups?.length ? plan.targetGroups.map((value) => <span className="planning-type" key={value}>{({ ungdom_orange: 'Orange', ungdom_svart: 'Svart', junior: 'Junior' }[value] || value)}</span>) : <span className="planning-type">Alla grupper</span>}</div><PlanningEditButton availableGroups={availableGroups} code={code} date={date} group={group} calendarActivities={calendarActivities} calendarActivity={plan} onSaved={onSaved} label="＋ Lägg till pass här" /></div>
  return <>
    <div className="planning-group-pills">{plan?.targetGroups?.length ? plan.targetGroups.map((value) => <span className="planning-type" key={value}>{({ ungdom_orange: 'Orange', ungdom_svart: 'Svart', junior: 'Junior' }[value] || value)}</span>) : null}</div>
    <button type="button" className="text-button" onClick={() => openEditor()}>{label}</button>
    {plan?.linkedWorkout && <button type="button" className="text-button" onClick={() => openEditor(true)}>Ändra kalenderkoppling</button>}
    <PlanningFoundation plans={plan?.foundationPlans} renderEditor={base => <PlanningEditButton availableGroups={availableGroups} code={code} plan={base} date={date} group={group} calendarActivities={calendarActivities} onSaved={onSaved} label="Redigera grundplan" />} />
    {open && form && <div className="planning-editor-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}>
      <form className="planning-editor" onSubmit={save}>
        <div className="planning-editor-head"><h2>{calendarOnly ? `Kalenderkoppling · ${plan.title}` : plan ? 'Redigera aktivitet' : 'Lägg till aktivitet'}</h2><button type="button" className="text-button" onClick={() => setOpen(false)}>Stäng</button></div>
        {!calendarOnly && <fieldset><legend>Vad planeras?</legend><div className="planning-type-buttons">{types.map(([value, text]) => <button type="button" className={form.activityType === value ? 'active' : ''} key={value} onClick={() => selectType(value)}>{text}</button>)}</div></fieldset>}
        <fieldset className="planning-calendar-choice"><legend>Koppla till kalenderaktiviteter</legend>
          <div className="planning-calendar-modes"><button type="button" aria-pressed={!form.calendarLink} onClick={() => { setSaveError(''); setForm((current) => ({ ...current, calendarLink: null, location: '', timeOfDay: '' })) }}>Automatisk koppling</button><button type="button" aria-pressed={form.calendarLink?.mode === 'none'} onClick={() => { setSaveError(''); setForm((current) => ({ ...current, calendarLink: { mode: 'none' }, location: '', timeOfDay: '' })) }}>Ingen koppling</button></div>
          <p>Välj träningstillfälle för det här passet. Klickar du på ett annat klockslag ersätts den tidigare kalenderkopplingen direkt. Andra upplagda pass behåller sina tider. Grupper som har samma typ av träning på samma tid och plats kan väljas tillsammans.</p>
          <div className="planning-calendar-list">{dayCalendar.map((item) => <label className="planning-calendar-option" key={calendarActivityKey(item)}><input type="checkbox" checked={calendarLinkKeys(form.calendarLink).includes(calendarActivityKey(item))} onChange={() => selectCalendar(calendarActivityKey(item))} /><span><strong>{item.time || 'Tid saknas'} · {item.title}</strong><small>{[item.location, item.targetGroups?.map((value) => ({ junior: 'Junior', ungdom_svart: 'Svart', ungdom_orange: 'Orange' }[value] || value)).join(', ')].filter(Boolean).join(' · ')}</small></span></label>)}{calendarLinkKeys(form.calendarLink).filter((key) => !dayCalendar.some((item) => calendarActivityKey(item) === key)).map((key) => <label className="planning-calendar-option" key={key}><input type="checkbox" checked onChange={() => selectCalendar(key)} /><span><strong>{form.calendarLink.title}</strong><small>Tidigare vald aktivitet saknas i kalendern. Avmarkera för att ta bort kopplingen.</small></span></label>)}</div>
          {!dayCalendar.length && <p>Inga kalenderaktiviteter hittades för dagen.</p>}
        </fieldset>
        {!calendarOnly && <div className="planning-editor-fields">
        {form.activityType === 'swim' && <>
          <label>Huvudinriktning<select value={form.focus} onChange={(event) => setForm({ ...form, focus: event.target.value })}><option value="">Välj inriktning</option>{WORKOUT_FOCUSES.map(([value, text]) => <option value={value} key={value}>{text}</option>)}</select></label>
          <label>Tid på dagen<select value={form.timeOfDay} onChange={(event) => setForm({ ...form, timeOfDay: event.target.value, durationMinutes: event.target.value === 'morning' ? 90 : event.target.value === 'afternoon' ? 120 : form.durationMinutes })}><option value="">Välj tid</option><option value="morning">Förmiddag / morgon</option><option value="afternoon">Eftermiddag / kväll</option></select></label>
        </>}
        <label className="planning-editor-wide">Rubrik<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
        {form.activityType === 'swim' && <>
          <label>Distans<select value={customDistance ? 'custom' : form.distanceMeters} onChange={(event) => {
            if (event.target.value === 'custom') { setCustomDistance(true); setForm((current) => ({ ...current, distanceMeters: '' })) }
            else { setCustomDistance(false); setForm((current) => ({ ...current, distanceMeters: event.target.value ? Number(event.target.value) : '' })) }
          }}><option value="">Välj meter</option>{swimDistanceOptions.map((value) => <option value={value} key={value}>{value.toLocaleString('sv-SE')} m</option>)}<option value="custom">Annat (skriv nedan)</option></select></label>
          {customDistance && <label>Egen distans<input type="number" min="1" max="50000" step="1" required inputMode="numeric" value={form.distanceMeters} onChange={(event) => setForm((current) => ({ ...current, distanceMeters: event.target.value ? Number(event.target.value) : '' }))} placeholder="Ange meter" /></label>}
        </>}
        <label>Tidsåtgång<select value={form.durationMinutes} onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })}>
          <option value="">Välj tid</option>
          {form.durationMinutes && ![60, 90, 120].includes(Number(form.durationMinutes)) && <option value={form.durationMinutes}>{form.durationMinutes} min</option>}
          <option value="60">1 timme</option><option value="90">1,5 timmar</option><option value="120">2 timmar</option>
        </select></label>
        <fieldset className="planning-editor-wide"><legend>Berörda grupper</legend><div className="competition-group-checkboxes">{availableGroups.map(([value, text]) => <label key={value}><input type="checkbox" checked={form.targetGroups.includes(value)} onChange={(event) => setForm({ ...form, targetGroups: event.target.checked ? [...form.targetGroups, value] : form.targetGroups.filter((item) => item !== value) })} />{text}</label>)}</div></fieldset>
        <label className="planning-editor-wide">Kommentar eller plats<textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label></div>}
        {saveError && <p className="form-error" role="alert">{saveError}</p>}
        <button aria-busy={saving} className="primary-button" type="submit" disabled={saving}>{saving ? 'Sparar planering…' : 'Spara planering'}</button>
      </form>
    </div>}
  </>
}

function PlanningPassDeleteButton({ code, plan, onDeleted }) {
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  if (plan.source === 'SportAdmin' || plan.activityType === 'competition') return null
  const workoutId = plan.sourceWorkoutId
  const planId = workoutId ? null : plan.id
  const remove = async () => {
    const title = [plan.title, plan.time, plan.date].filter(Boolean).join(' · ')
    if (removing || !window.confirm(`Ta bort ${title} från planeringen?${workoutId ? ' Det upplagda passet tas också bort.' : ''}`)) return
    setRemoving(true)
    setError('')
    try {
      const query = workoutId ? `id=${encodeURIComponent(workoutId)}` : `planning=true&id=${encodeURIComponent(planId)}`
      await apiRequest(`/api/workouts?${query}`, code, { method: 'DELETE' })
      onDeleted({ planId, workoutId })
    } catch (error) {
      setError(error.message)
    } finally {
      setRemoving(false)
    }
  }
  return <>
    <button aria-busy={removing} type="button" className="text-button planning-delete-button" disabled={removing}
      aria-label={`Ta bort passet ${plan.title}`} onClick={remove}>{removing ? 'Tar bort…' : 'Ta bort pass'}</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </>
}

function PlanningDayDeleteButton({ code, date, onDeleted }) {
  const remove = async () => {
    if (!window.confirm(`Ta bort all planering för ${date}? Detta kan inte ångras.`)) return
    try {
      await apiRequest(`/api/workouts?planning=true&date=${encodeURIComponent(date)}`, code, { method: 'DELETE' })
      onDeleted?.()
    } catch (error) { window.alert(error.message || 'Kunde inte ta bort dagen.') }
  }
  return <button type="button" className="text-button planning-delete-button" onClick={remove} title="Ta bort hela dagens planering">Ta bort dag</button>
}
