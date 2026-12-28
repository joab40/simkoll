import { plannedSwimTime } from './planned-swim-time.js'
import { calendarPlanComplements } from './calendar-plan-complements.js'
import { clubSlotActivity } from './checkin-activity.js'
import { calendarTrainingType } from './planning-calendar.js'

// References distinguish a published workout from a manual planning row.
export const workoutReference = (item) => item.workoutReference || (item.sourceWorkoutId ? `workout:${item.sourceWorkoutId}` : `${item.activityType ? 'plan' : 'workout'}:${item.id}`)

export function swimWorkoutOptions(workouts = [], plans = []) {
  plans = calendarPlanComplements(plans, { workoutIds: new Set(workouts.map(item => item.id)) }).rows
  const published = workouts.map((item) => {
    const linked = plans.find((plan) => plan.sourceWorkoutId === item.id && plan.calendarLink?.mode === 'linked')
    const linkedMinutes = plans.filter(plan => plan.sourceWorkoutId === item.id && plan.date === item.date && !plan.calendarLink?.detachedWorkoutId).map(plan => plan.durationMinutes)
    return { ...item, durationMinutes: plannedSwimTime(item.durationMinutes, linkedMinutes), ...(linked ? { calendarLink: linked.calendarLink, timeOfDay: linked.timeOfDay || item.timeOfDay, time: linked.calendarLink.time || '', location: linked.calendarLink.location || '' } : {}), activityType: 'swim', workoutReference: `workout:${item.id}` }
  })
  const manual = plans.filter((item) => item.activityType === 'swim' && !item.calendarLink?.detachedWorkoutId && !workouts.some((workout) => workout.id === item.sourceWorkoutId)).map((item) => ({ ...item, workoutReference: `plan:${item.id}` }))
  return [...published, ...manual]
}

// A calendar assignment takes precedence over the original workbook group:
// relinking one alternative to 19:00 must separate it from its 17:00 siblings.
export function groupSwimOccasions(items) {
  const groups = new Map()
  items.forEach((item, index) => {
    const calendar = item.calendarLink?.mode === 'linked' ? item.calendarLink : null
    const time = calendar?.time || item.time || item.calendarItems?.[0]?.time || ''
    const place = calendar?.location || item.location || item.calendarItems?.[0]?.location || ''
    const location = String(place).trim().toLowerCase()
    const timed = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) && time !== '00:00'
    const key = item.activityType !== 'swim' ? `single:${index}`
      : timed && location ? `${item.date}|${time}|${location}`
        : item.alternativeGroupId ? `alternatives:${item.alternativeGroupId}|${item.date}|${item.timeOfDay || ''}|${time}|${location}`
          : `single:${index}`
    if (!groups.has(key)) groups.set(key, { key, time, timeOfDay: item.timeOfDay || '', location: place, items: [] })
    groups.get(key).items.push(item)
  })
  return [...groups.values()]
}

export function planningAmountRange(items, field) {
  let min = 0, max = 0
  groupSwimOccasions(items).forEach((occasion) => {
    const values = occasion.items.map((item) => Number(item[field]) || 0)
    min += Math.min(...values); max += Math.max(...values)
  })
  return { min, max }
}

const workoutStartTime = item => (item.calendarLink?.mode === 'linked' && item.calendarLink.time) || item.time || ''

export function workoutPeriod(item) {
  if (['morning', 'afternoon'].includes(item.timeOfDay)) return item.timeOfDay
  const time = workoutStartTime(item)
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time ?? '') || time === '00:00') return null
  return Number(time.slice(0, 2)) < 12 ? 'morning' : 'afternoon'
}

const checkinSlots = [
  { slot: 'morning_swim', period: 'morning', clubLabel: '🌅 Klubbens morgonpass', timeLabel: '🌅 Simning på morgonen' },
  { slot: 'afternoon_swim', period: 'afternoon', clubLabel: '🌇 Klubbens eftermiddag / kväll', timeLabel: '🌇 Simning på eftermiddagen / kvällen' },
]

export function checkinSwimChoices(plans, { allowUnplanned = false } = {}) {
  const ordered = plans.filter(item => !item.activityType || item.activityType === 'swim').sort((a, b) => workoutStartTime(a).localeCompare(workoutStartTime(b)))
  const untimed = ordered.filter(plan => workoutPeriod(plan) == null)
  return checkinSlots.flatMap(({ slot, period, clubLabel, timeLabel }) => {
    const scheduled = ordered.filter(plan => workoutPeriod(plan) === period)
    if (!scheduled.length && !untimed.length && !allowUnplanned) return []
    return [{
      slot,
      label: scheduled.length ? clubLabel : timeLabel,
      description: scheduled.length
        ? scheduled.map(plan => plan.title).filter(Boolean).join(' · ')
        : untimed.length ? 'Klubbpass utan angiven starttid' : 'Pass som saknas i planeringen',
      options: [...scheduled, ...untimed],
    }]
  })
}

// Keep swimming alternatives together, but never offer the gym as an
// alternative swim, even when both take place during the same half-day.
export function checkinClubChoices(plans, settings) {
  const swims = checkinSwimChoices(plans, settings).map(choice => ({ ...choice, activityType: 'swim' }))
  const strength = plans.filter(item => item.activityType === 'strength').map(item => ({
    slot: 'strength', activityType: 'strength', label: '🏋️ Styrketräning', options: [item],
    description: /^(styrketräning|träning styrka)$/i.test(item.title) ? '' : item.title,
  }))
  return [...swims, ...strength].map(choice => {
    const [item] = choice.options
    const single = choice.options.length === 1
    const times = [...new Set(choice.options.map(workoutStartTime).filter(time => time && time !== '00:00'))]
    const time = times.length === 1 ? times[0] : ''
    const period = choice.slot === 'strength' ? workoutPeriod(item) : choice.slot === 'morning_swim' ? 'morning' : 'afternoon'
    const label = choice.slot === 'strength' || !time ? choice.label : '🏊 Simträning'
    const description = [choice.description, single && item.location, single && item.durationMinutes && `${item.durationMinutes} min`].filter(Boolean).join(' · ')
    return { ...choice, label, description, time, period }
  }).sort((a, b) => (a.time || (a.period === 'morning' ? '06:00' : '17:00')).localeCompare(b.time || (b.period === 'morning' ? '06:00' : '17:00')))
}

// A weekly schedule card is only a shortcut. Re-resolve its target against
// the swimmer's current options before starting a check-in.
export function scheduleCheckinTarget(plan) {
  const raw = plan.activityType === 'sportadmin'
  const activityType = raw ? calendarTrainingType(plan.title) : plan.activityType
  const period = workoutPeriod(plan)
  if (!['swim', 'strength'].includes(activityType) || (!period && (raw || activityType === 'swim'))) return null
  return {
    date: plan.date, time: workoutStartTime(plan), title: plan.title,
    slot: activityType === 'strength' ? 'strength' : `${period}_swim`,
    reference: raw ? null : workoutReference(plan),
  }
}

export function resolveScheduleCheckin(options, target) {
  const matches = options.filter(item => {
    if (item.date !== target.date || clubSlotActivity(target.slot) !== item.activityType) return false
    if (target.time && item.time && item.time !== target.time) return false
    const period = workoutPeriod(item)
    if (item.activityType === 'swim' && period && target.slot !== `${period}_swim`) return false
    if (target.reference) return item.workoutReference === target.reference
    return item.workoutReference?.startsWith('calendar:') && item.time === target.time && item.title === target.title
  })
  return matches.length === 1 ? matches[0] : null
}

export function validWorkoutOption(option, { date, slot, trainingGroup }) {
  if (!option || option.date !== date || (option.activityType || 'swim') !== clubSlotActivity(slot)) return false
  if (option.targetGroups?.length && (!trainingGroup || !option.targetGroups.includes(trainingGroup))) return false
  const period = workoutPeriod(option)
  return slot === 'strength' || !period || slot === `${period}_swim`
}
