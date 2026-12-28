// SportAdmin uses both "Träning styrka" and "Styrketräning". Test the
// specific activity before treating an unqualified "Träning" as a swim.
export function calendarTrainingType(title = '') {
  if (/tävling|tavling|anmäl|anmal|läger|lager|möte|mote|landtr[äa]|inst[äa]lld/i.test(title)) return null
  if (/\b(?:styrka|styrke(?:tr[äa]ning|pass)|gym(?:met|pass|tr[äa]ning)?)\b/i.test(title)) return 'strength'
  if (/styrk/i.test(title)) return null
  return /sim|tr[äa]ning|training|swim/i.test(title) ? 'swim' : null
}

export function calendarDurationMinutes(activities) {
  const durations = [...new Set(activities.map(item => item.durationMinutes).filter(value => Number.isInteger(value) && value > 0 && value <= 600))]
  return durations.length === 1 ? durations[0] : null
}

// UID survives reordering and title/time edits in an iCalendar feed. Include
// the date because recurring events can share a UID across several days.
export function calendarActivityKey(item) {
  if (item.calendarKey) return item.calendarKey
  return JSON.stringify(item.uid
    ? [item.calendarId || '', item.uid, item.date]
    : [item.calendarId || '', item.date, item.time || '', item.location || '', item.title || ''])
}

export function explicitCalendarMatches(plan, activities) {
  if (!plan.calendarLink) return null // legacy automatic matching
  if (plan.calendarLink.detachedCalendarAuto) return null // workout detached while legacy calendar matching stays automatic
  if (plan.calendarLink.mode === 'none') return []
  const keys = calendarLinkKeys(plan.calendarLink)
  return activities.filter((item) => item.date === plan.date &&
    (item.calendarItems || [item]).some((original) => keys.includes(calendarActivityKey(original))))
}

export function calendarLinkKeys(link) {
  return link?.mode === 'linked' ? [...new Set(Array.isArray(link.keys) ? link.keys : [link.key])].filter(Boolean) : []
}

export function sameCalendarOccasion(activities) {
  const first = activities[0]
  if (!first || activities.length === 1) return Boolean(first)
  const location = (value) => String(value || '').trim().toLocaleLowerCase('sv-SE')
  const activityType = calendarTrainingType(first.title)
  return Boolean(first.time && first.time !== '00:00' && first.location && activities.every((item) =>
    item.date === first.date && item.time === first.time && location(item.location) === location(first.location) &&
    calendarTrainingType(item.title) === activityType))
}

export function calendarFormValues(value) {
  const activities = Array.isArray(value) ? value : [value]
  const activity = activities[0]
  const keys = [...new Set(activities.map(calendarActivityKey))]
  const time = /^\d{2}:\d{2}$/.test(activity.time || '') && activity.time !== '00:00' ? activity.time : ''
  return {
    calendarLink: {
      mode: 'linked', key: keys[0], keys, title: [...new Set(activities.map((item) => item.title || ''))].join(' / '),
      date: activity.date, time, location: activity.location || '',
      // Preserve the booked end independently of any shorter workout in Excel.
      // An explicit null means that the selected calendars disagree.
      ...(activities.some(item => item.durationMinutes != null) && { durationMinutes: calendarDurationMinutes(activities) }),
    },
    timeOfDay: time ? Number(time.slice(0, 2)) < 12 ? 'morning' : 'afternoon' : '',
    location: activity.location || '',
    targetGroups: [...new Set(activities.flatMap((item) => item.targetGroups || []))],
  }
}

// Calendar checkboxes represent groups at one training occasion. Selecting a
// different start time switches this plan's occasion instead of requiring the
// coach to first clear every old group checkbox by hand.
export function selectPlanningCalendarActivity(form, key, activities) {
  const activity = activities.find(item => calendarActivityKey(item) === key)
  const keys = calendarLinkKeys(form.calendarLink)
  let selected
  if (keys.includes(key)) {
    selected = keys.filter(value => value !== key).map(value => activities.find(item => calendarActivityKey(item) === value))
    if (selected.some(item => !item)) throw new Error('En tidigare vald kalenderaktivitet saknas. Välj ett nytt träningstillfälle.')
  } else {
    if (!activity) throw new Error('Kalenderaktiviteten finns inte längre. Hämta planeringen igen.')
    const previous = keys.map(value => activities.find(item => calendarActivityKey(item) === value))
    if (previous.every(Boolean) && sameCalendarOccasion([...previous, activity])) selected = [...previous, activity]
    else selected = activities.filter(item => sameCalendarOccasion([activity, item]))
  }
  const values = selected.length ? calendarFormValues(selected) : { calendarLink: { mode: 'none' }, location: '', timeOfDay: '' }
  return { ...values, targetGroups: [...new Set([...(form.targetGroups || []), ...(values.targetGroups || [])])] }
}

export function validateCalendarLink(value) {
  if (value == null) return true
  const validKey = (key) => typeof key === 'string' && key.length > 0 && key.length <= 2000
  return typeof value === 'object' && !Array.isArray(value) &&
    ((value.mode === 'none' && (value.detachedWorkoutId === undefined || (typeof value.detachedWorkoutId === 'string' && /^[0-9a-f-]{36}$/i.test(value.detachedWorkoutId)))) || (value.mode === 'linked' && validKey(value.key) &&
      (value.keys === undefined || (Array.isArray(value.keys) && value.keys.length >= 1 && value.keys.length <= 20 && value.keys.every(validKey) && value.keys.includes(value.key)))))
}
