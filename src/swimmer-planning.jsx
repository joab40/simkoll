import { PLANNING_WEEK_TYPES } from '../shared/planning-week-types.js'
import React, { useState, useEffect } from 'react'
import { calendarPlanComplements } from '../shared/calendar-plan-complements.js'
import { apiRequest } from './api-request.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import PersonalTrainingPlanner from './personal-training.jsx'
import { planningAmountRange, groupSwimOccasions, scheduleCheckinTarget } from '../shared/swim-workout-options.js'
import { calendarLinkKeys, calendarTrainingType, explicitCalendarMatches } from '../shared/planning-calendar.js'
import { clubCheckinStatuses } from './checkin-status.js'
import { WorkoutContent } from './workout-card.jsx'
import { planningAddDays, planningMonday } from '../shared/weekly-planning.js'
import { isoWeek } from '../shared/planning-import.js'
import { amountRangeLabel, PlanningPastDay, SwimOccasion } from './planning-occasion.jsx'

function SwimmerPlanningWorkout({ code, id }) {
  const [result, setResult] = useState(null)
  const load = async () => {
    setResult({ loading: true })
    try {
      const { workout } = await apiRequest(`/api/workouts?planningWorkout=${encodeURIComponent(id)}`, code)
      setResult({ workout })
    } catch (error) { setResult({ error: error.message }) }
  }
  return <details className="swimmer-planning-pm" onToggle={event => { if (event.currentTarget.open && !result) void load() }}>
    <summary>Öppna upplagt pass <span>↓</span></summary>
    {result?.loading && <p role="status">Hämtar passet…</p>}
    {result?.error && <p role="status">{result.error} <button type="button" className="text-button" onClick={load}>Försök igen</button></p>}
    {result?.workout && <><WorkoutContent content={result.workout.content} />{result.workout.note && <p>{result.workout.note}</p>}</>}
  </details>
}

export default function SwimmerPlanning({ code, onBack, theme = 'none', onCheckin, previousCheckins = [] }) {
  const [weekOffset, setWeekOffset] = useState(0)
  const [weekAttempt, retryWeek] = useState(0)
  const [calendarAttempt, retryCalendar] = useState(0)
  const [weekResult, setWeekResult] = useState(null)
  const [calendarResult, setCalendarResult] = useState(null)
  const currentDate = stockholmActivityDay()
  const statuses = clubCheckinStatuses(previousCheckins, currentDate)
  const startKey = planningAddDays(planningMonday(currentDate), weekOffset * 7)
  const endKey = planningAddDays(startKey, 6)
  const week = weekResult?.date === startKey && weekResult.code === code && weekResult.attempt === weekAttempt ? weekResult : null
  const calendar = calendarResult?.date === startKey && calendarResult.code === code && calendarResult.attempt === calendarAttempt ? calendarResult : null
  useEffect(() => {
    const controller = new AbortController()
    const finish = result => {
      if (!controller.signal.aborted) setWeekResult({ date: startKey, code, attempt: weekAttempt, ...result })
    }
    apiRequest(`/api/workouts?planningWeek=${startKey}`, code, { signal: controller.signal, retry: false })
      .then(data => finish({ data })).catch(() => finish({ error: true }))
    return () => controller.abort()
  }, [code, startKey, weekAttempt])
  useEffect(() => {
    const controller = new AbortController()
    const finish = result => {
      if (!controller.signal.aborted) setCalendarResult({ date: startKey, code, attempt: calendarAttempt, ...result })
    }
    apiRequest(`/api/workouts?planningCalendar=${startKey}`, code, { signal: controller.signal, retry: false })
      .then(data => finish({ data })).catch(() => finish({ error: true }))
    return () => controller.abort()
  }, [code, startKey, calendarAttempt])
  const { plans = [], workouts = [], locked = true, weekType, followUpDate } = week?.data ?? {}
  const sportAdminActivities = calendar?.data?.sportAdminActivities ?? []
  const calendarTimeOfDay = (time) => { const hour = Number(String(time || '').split(':')[0]); return Number.isFinite(hour) ? (hour < 12 ? 'morning' : 'afternoon') : '' }
  const displayPlans = calendarPlanComplements(plans, { workoutIds: new Set(workouts.map(item => item.id)) }).rows
  const linkedWorkoutIds = new Set(displayPlans.map((plan) => plan.sourceWorkoutId).filter(Boolean))
  const publishedWorkoutPlans = workouts.filter((workout) => !linkedWorkoutIds.has(workout.id)).map((workout) => ({ ...workout, activityType: 'swim', sourceWorkoutId: workout.id, syncStatus: 'linked' }))
  const planningRows = [...displayPlans, ...publishedWorkoutPlans].filter((plan) => plan.date >= startKey && plan.date <= endKey)
  // Äldre importer kan ha lämnat flera identiska planeringskort efter sig.
  // Behåll den mest informativa raden, men slå inte ihop separata morgon- och
  // eftermiddagspass (timeOfDay ingår därför i nyckeln).
  const planningPlaceholder = (title) => /^(image\.jpg|importerat träningspass)$/i.test(String(title || '').trim())
  const planningRank = (plan) => (plan.sourceWorkoutId ? 4 : 0) + (plan.focus ? 2 : 0) + (plan.location ? 1 : 0) + (plan.title && !planningPlaceholder(plan.title) ? 2 : 0)
  const deduplicatedPlanningRows = []
  const planningDuplicates = new Map()
  planningRows.forEach((plan) => {
    const groups = [...new Set((plan.targetGroups || []).map((group) => String(group).trim()).filter(Boolean))].sort().join(',')
    const fingerprint = [plan.date, plan.activityType, plan.distanceMeters || '', plan.durationMinutes || '', plan.timeOfDay || '', plan.calendarLink?.time || plan.time || '', calendarLinkKeys(plan.calendarLink).slice().sort().join(','), groups].join('|')
    const previousIndex = planningDuplicates.get(fingerprint)
    if (previousIndex == null) {
      planningDuplicates.set(fingerprint, deduplicatedPlanningRows.length)
      deduplicatedPlanningRows.push(plan)
      return
    }
    const previous = deduplicatedPlanningRows[previousIndex]
    const sameMeaningfulTitle = previous.title === plan.title && !planningPlaceholder(previous.title) && !planningPlaceholder(plan.title)
    if (sameMeaningfulTitle || planningPlaceholder(previous.title) || planningPlaceholder(plan.title)) {
      if (planningRank(plan) > planningRank(previous)) deduplicatedPlanningRows[previousIndex] = plan
    } else {
      // Två riktiga pass med samma siffror får fortfarande visas separat.
      deduplicatedPlanningRows.push(plan)
    }
  })
  const uniquePlanningRows = deduplicatedPlanningRows
  const calendarRows = sportAdminActivities.filter((item) => item.date >= startKey && item.date <= endKey).map((item) => ({ ...item, id: `sportadmin-${item.id}`, activityType: 'sportadmin', title: item.title || 'Kalenderaktivitet', time: item.time || '', source: 'SportAdmin' }))
  const matchedCalendarIds = new Set()
  const mergedPlans = uniquePlanningRows.map((plan) => {
    const planGroups = new Set(plan.targetGroups || [])
    const sameCalendarEvent = (item) => {
      const titleMatch = item.title && plan.title && (item.title === plan.title || item.title.includes(plan.title) || plan.title.includes(item.title))
      const locationMatch = item.location && plan.location && (item.location === plan.location || item.location.includes(plan.location) || plan.location.includes(item.location))
      return titleMatch || locationMatch
    }
    const candidates = calendarRows.filter((item) => {
      const training = calendarTrainingType(item.title)
      if (training && ['swim','strength'].includes(plan.activityType) && training !== plan.activityType) return false
      return (item.date === plan.date || (plan.activityType === 'competition' && sameCalendarEvent(item))) && (!planGroups.size || !item.targetGroups?.length || item.targetGroups.some((group) => planGroups.has(group))) && (!plan.timeOfDay || !item.time || calendarTimeOfDay(item.time) === plan.timeOfDay)
    })
    const locationMatches = plan.location ? candidates.filter((item) => item.location && (item.location === plan.location || item.location.includes(plan.location) || plan.location.includes(item.location))) : []
    const matching = explicitCalendarMatches(plan, calendarRows) ?? (locationMatches.length === 1 ? locationMatches : candidates.length === 1 ? candidates : [])
    if (!matching.length) return plan
    matching.forEach((item) => matchedCalendarIds.add(item.id))
    const first = matching[0]
    const sameDate = matching.find((item) => item.date === plan.date)
    return { ...plan, time: plan.time || (sameDate?.time && sameDate.time !== '00:00' ? sameDate.time : ''), location: plan.location || first.location || '', notes: first.notes || plan.notes || '' }
  })
  const normalizeCalendarText = (value) => String(value || '').toLocaleLowerCase('sv-SE').replace(/[^a-zåäö0-9]+/g, ' ').trim()
  // If the plan already contains the detailed/processed SportAdmin text,
  // suppress the raw calendar copy of the same message.
  calendarRows.forEach((item) => {
    const rawText = normalizeCalendarText(item.notes)
    if (rawText.length < 120) return
    const duplicate = planningRows.find((plan) => {
      const groupsOverlap = !plan.targetGroups?.length || !item.targetGroups?.length || item.targetGroups.some((group) => plan.targetGroups.includes(group))
      const planText = normalizeCalendarText(plan.notes)
      return plan.date === item.date && groupsOverlap && planText.length >= 120 && (planText.slice(0, 100) === rawText.slice(0, 100) || planText.includes(rawText.slice(0, 100)) || rawText.includes(planText.slice(0, 100)))
    })
    if (duplicate) matchedCalendarIds.add(item.id)
  })
  const visiblePlans = [...mergedPlans, ...calendarRows.filter((item) => !matchedCalendarIds.has(item.id))].sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')))
  const weekLabel = new Intl.DateTimeFormat('sv-SE', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Stockholm',
  }).formatRange(new Date(startKey), new Date(endKey))
  const groupLabels = { ungdom_orange: 'Orange', ungdom_svart: 'Svart', junior: 'Junior' }
  const activityLabels = { swim: ['🏊', 'Simning'], strength: ['🏋️', 'Styrka'], dryland: ['🤸', 'Landträning'], sportadmin: ['📅', 'Kalender'], competition: ['🏆', 'Tävling'] }
  const swimmerPlanningMeters = amountRangeLabel(planningAmountRange(visiblePlans, 'distanceMeters'))
  const swimmerPlanningMinutes = amountRangeLabel(planningAmountRange(visiblePlans, 'durationMinutes'))
  const cleanSwimmerCompetitionPm = (value) => String(value || '').replace(/\r\n?/g, '\n').split('\n').filter((line) => !/^\s*(?:egen\s*avgift|anmälningsavgift|kostnad)\s*:/i.test(line) && !/\bergenavgift\b/i.test(line)).join('\n').replace(/\n{3,}/g, '\n\n').trim()
  const competitionInfoFor = (plan) => {
    const sameEvent = (item) => {
      const titleMatch = item.title && plan.title && (item.title === plan.title || item.title.includes(plan.title) || plan.title.includes(item.title))
      const locationMatch = item.location && plan.location && (item.location === plan.location || item.location.includes(plan.location) || plan.location.includes(item.location))
      return titleMatch || locationMatch
    }
    const notes = [plan.notes, ...sportAdminActivities.filter((item) => (item.date === plan.date || (plan.activityType === 'competition' && sameEvent(item))).length).map((item) => item.notes)].filter(Boolean)
    return cleanSwimmerCompetitionPm(notes.join('\n\n'))
  }
  const occasions = groupSwimOccasions(visiblePlans)
  const occasionsByDate = new Map()
  for (const occasion of occasions) {
    const date = occasion.items[0].date
    if (!occasionsByDate.has(date)) occasionsByDate.set(date, [])
    occasionsByDate.get(date).push(occasion)
  }
  const publishedIds = new Set(workouts.map(workout => workout.id))
  const dateClass = date => date < currentDate ? ' planning-past' : date === currentDate ? ' planning-today' : ''

  const published = week && !week.error
  const rest = weekType === 'rest'
  const calendarPartial = calendar?.error || calendar?.data?.incomplete

  return <section className={`swimmer-planning theme-${theme}`} aria-label="Veckoplanering">
    <div className="schedule-links">
      <button type="button" onClick={onBack}>← Tillbaka</button>
      {weekOffset !== 0 && <button type="button" onClick={() => setWeekOffset(0)}>Till den här veckan</button>}
    </div>
    <div className="schedule-overview">
      <header className="schedule-heading">
        <div aria-live="polite" aria-atomic="true">
          <p className="eyebrow">Veckoplanering</p>
          <div className="schedule-title">
            <h1>Vecka {isoWeek(startKey).week}</h1>
            {PLANNING_WEEK_TYPES[weekType] && <span>{PLANNING_WEEK_TYPES[weekType]}</span>}
          </div>
          <p className="schedule-period">{weekLabel}</p>
        </div>
        <div className="schedule-controls" role="group" aria-label="Byt vecka">
          <button type="button" aria-label="Förra veckan" title="Förra veckan" onClick={() => setWeekOffset(value => value - 1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
          </button>
          <button type="button" aria-label="Nästa vecka" title="Nästa vecka" onClick={() => setWeekOffset(value => value + 1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
          </button>
        </div>
      </header>
      {!week ? <div className="swimmer-planning-loading" role="status"><span aria-hidden="true">〰</span><strong>Hämtar din veckoplanering…</strong></div>
        : week.error ? <p className="schedule-status" role="status">Veckoplaneringen kunde inte hämtas. <button type="button" className="text-button" onClick={() => retryWeek(value => value + 1)}>Försök igen</button></p>
        : <>
          {occasions.length > 0 ? <div className="schedule-stats" role="group" aria-label="Gruppens planering">
            <div><strong>{occasions.length}</strong><span>{occasions.length === 1 ? 'Aktivitet' : 'Aktiviteter'}</span></div>
            <div><strong>{swimmerPlanningMeters}</strong><span>Simmeter</span></div>
            <div><strong>{swimmerPlanningMinutes}</strong><span>Minuter</span></div>
          </div> : calendar && !calendarPartial && <div className="schedule-empty">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {rest ? <path d="M4 14a8 8 0 0 1 7-11 7 7 0 0 0 9 9l-1 2M2 17q2-1.6 5 0t5 0 5 0 5 0M2 21q2-1.6 5 0t5 0 5 0 5 0" />
                : <path d="M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-12 5h6" />}
            </svg>
            <div><strong>{rest ? 'Ledigt från gruppträningen' : 'Inga gruppaktiviteter ännu'}</strong>
              <p>{rest ? 'Du kan fortfarande planera egna pass.' : 'Här visas passen när tränaren publicerar dem.'}</p>
            </div>
          </div>}
          {!calendar ? <p className="schedule-status" role="status">Hämtar händelser från SportAdmin…</p>
            : calendarPartial && <p className="schedule-status" role="status">Vissa kalenderhändelser kunde inte hämtas. <button type="button" className="text-button" onClick={() => retryCalendar(value => value + 1)}>Försök igen</button></p>}
        </>}
    </div>
    {published && occasions.length > 0 && <div className="swimmer-planning-list">{[...occasionsByDate].map(([date, dayOccasions]) => {
      const headingDate = new Date(`${date}T12:00:00Z`)
      return <PlanningPastDay key={date} date={date} past={date < currentDate}>
        {date >= currentDate && <div className={`planning-day-heading${dateClass(date)}`}>
          <strong>{headingDate.toLocaleDateString('sv-SE', { weekday: 'long', timeZone: 'Europe/Stockholm' })}</strong>
          <small>{headingDate.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', timeZone: 'Europe/Stockholm' })}</small>
          {date === currentDate && <span>Idag</span>}
        </div>}
        {dayOccasions.map(occasion => <SwimOccasion key={occasion.key} occasion={occasion}>{occasion.items.map(plan => {
          const requiresCheckIn = plan.date === currentDate && plan.activityType === 'swim' && Boolean(plan.sourceWorkoutId) && locked
          const activity = activityLabels[plan.activityType] || ['•', 'Aktivitet']
          const fromCalendar = plan.source === 'SportAdmin' || plan.activityType === 'sportadmin'
          const target = onCheckin && date === currentDate && scheduleCheckinTarget(plan)
          const status = target && statuses.get(target.slot)?.type
          const competitionInfo = !requiresCheckIn && (plan.activityType === 'competition' || fromCalendar) ? competitionInfoFor(plan) : ''
          return <article key={plan.id} className={`${fromCalendar ? 'calendar-planning-item' : ''}${dateClass(plan.date)}${requiresCheckIn ? ' planning-locked-item' : ''}`}>
            <div className="schedule-meta">
              {plan.time && plan.time !== '00:00' && <strong>{plan.time}</strong>}
              <span className={`planning-type planning-type-${plan.activityType}`}>{activity[0]} {activity[1]}</span>
              {plan.targetGroups?.length > 0 && <span>{plan.targetGroups.map(group => groupLabels[group] || group).join(' · ')}</span>}
            </div>
            <h2>{plan.title}</h2>
            {plan.focus && <span className="workout-focus-pill">{plan.focus}</span>}
            <div className="schedule-details">
              {[plan.location, plan.distanceMeters && `${Number(plan.distanceMeters).toLocaleString('sv-SE')} m`, plan.durationMinutes && `${plan.durationMinutes} min`].filter(Boolean).join(' · ')}
            </div>
            {requiresCheckIn ? <div className="planning-checkin-lock"><strong>{followUpDate ? '🔒 Du checkade in före träningen igår' : '🔒 Checka in för att se passets upplägg'}</strong>
                <small>{followUpDate ? 'Vi saknar svaret efteråt. Följ upp gårdagens pass under Dagens pass på startsidan.' : 'Serier och tränarens instruktioner låses upp efter dagens check-in.'}</small></div>
              : competitionInfo ? <details className="swimmer-planning-pm"><summary>{plan.activityType === 'competition' ? '📄 Tävlingsinformation' : '📅 Information från SportAdmin'} <span>Visa</span></summary><div>{competitionInfo.split('\n').map((line, index) => <React.Fragment key={index}>{index ? <br /> : null}{line}</React.Fragment>)}</div></details>
              : !fromCalendar && plan.notes && <small>{plan.notes}</small>}
            {!requiresCheckIn && date <= currentDate && publishedIds.has(plan.sourceWorkoutId) &&
              <SwimmerPlanningWorkout key={plan.sourceWorkoutId} id={plan.sourceWorkoutId} code={code} />}
            {target && <div className="schedule-checkin" role="group" aria-label={`Incheckning ${target.time} ${target.title}`}>
              {status ? <strong>✓ {status === 'before' ? 'Incheckad' : 'Återkoppling klar'}</strong>
                : <button type="button" onClick={() => onCheckin({ ...target, type: 'before' })}>Checka in</button>}
              {status !== 'after' && <button type="button" onClick={() => onCheckin({ ...target, type: 'after' })}>Ge återkoppling</button>}
            </div>}
          </article>
        })}</SwimOccasion>)}
      </PlanningPastDay>
    })}</div>}
    <PersonalTrainingPlanner weeklyView key={startKey} code={code} start={startKey} end={endKey} />
  </section>
}
