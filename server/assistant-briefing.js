import { planningAddDays } from '../shared/weekly-planning.js'
import { analyticsRows } from './analytics-rows.js'
import { assistantCoachMessages } from './assistant-messages.js'
import { assistantScheduleLabels, assistantSwimSlot } from './assistant-schedule.js'
import { canReadCompetition, competitionScope } from './competition-participation.js'

// The two-day overview is a fresh, read-only snapshot. Never fetch workout content,
// coach notes or talk answers for this broad question.
export async function swimmerBriefing(profile, today, calendar) {
  const tomorrow = planningAddDays(today, 1)
  const owner = 'profile_id=eq.' + encodeURIComponent(profile.id)
  const range = field => field + '=gte.' + today + '&' + field + '=lte.' + tomorrow
  const incomplete = new Set()
  async function rows(label, query) {
    try {
      const result = await analyticsRows(query)
      if (result.ok && !result.truncated) return await result.json()
    } catch { /* Show the other sources even if one fails. */ }
    incomplete.add(label)
    return []
  }
  const [plans, workouts, chosen, meets, goals, events, messages] = await Promise.all([
    rows('Veckoplanering', 'training_plans?' + range('plan_date') + '&select=plan_date,time_of_day,title,activity_type,focus,location,target_groups,calendar_link,hidden_from_weekly_planning,source_workout_id,source_competition_id,competition_calendar(' + competitionScope + ')&order=plan_date.asc,id.asc'),
    rows('Publicerade pass', 'daily_workouts?' + range('workout_date') + '&select=id,workout_date,time_of_day,title,focus,target_groups&order=workout_date.asc,id.asc'),
    rows('Min planering', 'planned_training_sessions?' + owner + '&' + range('planned_date') + '&select=planned_date,session_slot&order=planned_date.asc,id.asc'),
    rows('Tävlingar', 'competition_calendar?start_date=lte.' + tomorrow + '&end_date=gte.' + today + '&select=title,location,start_date,end_date,' + competitionScope + '&order=start_date.asc,id.asc'),
    rows('Mina mål', 'development_goals?' + owner + '&archived_at=is.null&status=neq.complete&select=title,next_step,target_date,status&order=target_date.asc.nullslast,id.asc'),
    calendar(today, tomorrow, () => incomplete.add('SportAdmin')).catch(() => { incomplete.add('SportAdmin'); return [] }),
    assistantCoachMessages(undefined, profile?.training_group),
  ])
  const visible = groups => !groups?.length || groups.includes(profile.training_group)
  const linked = new Set(plans.map(row => row.source_workout_id).filter(Boolean))
  const days = [today, tomorrow].map(date => {
    const personalSlots = incomplete.has('Min planering') ? null : chosen.filter(row => row.planned_date === date).map(row => row.session_slot)
    const activities = []
    function add(source, title, type, time, place, focus) {
      const labels = assistantScheduleLabels(date, time === '00:00' ? '' : time)
      const slot = type === 'swim' ? assistantSwimSlot(time) : null
      activities.push({ source, title, type, time: labels.time, dayPeriod: labels.dayPeriod, place, focus,
        plannedBySwimmer: slot && personalSlots ? personalSlots.includes(slot) : null })
    }
    for (const row of plans) {
      if (row.plan_date !== date || row.hidden_from_weekly_planning || row.calendar_link?.detachedWorkoutId) continue
      if (row.source_competition_id ? !canReadCompetition(row.competition_calendar, 'swimmer', profile) : !visible(row.target_groups)) continue
      add('Veckoplanering', row.title, row.activity_type, row.calendar_link?.time || row.time_of_day, row.location, row.focus)
    }
    for (const row of workouts) {
      if (row.workout_date === date && visible(row.target_groups) && !linked.has(row.id)) {
        add('Publicerat pass', row.title, 'swim', row.time_of_day, null, row.focus)
      }
    }
    for (const row of events) {
      if (row.date === date && visible(row.targetGroups)) add('SportAdmin', row.title, 'calendar', row.time, row.location)
    }
    const competitions = meets.filter(row => row.start_date <= date && row.end_date >= date && canReadCompetition(row, 'swimmer', profile))
      .map(row => ({ title: row.title, place: row.location, start: row.start_date, end: row.end_date }))
    activities.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
    return { date, weekday: assistantScheduleLabels(date).weekday, activities, personalSlots, competitions }
  })
  return { days, goals: goals.filter(row => row.status !== 'complete').slice(0, 3).map(row => ({
    title: row.title, nextStep: row.next_step?.slice(0, 250), targetDate: row.target_date,
  })), messages, incomplete: [...incomplete] }
}

export const briefingGuidance = `Ge en kort personlig överblick med två tydliga rubriker, Idag och Imorgon, vardera med veckodag och datum från briefing.days. Använd bara den nya sammanställningen. Ta med alla slags aktiviteter, även firanden, läger, möten, samlingar och annat som inte är simpass. Ange tid och plats där de finns. Slå ihop dubbletter. Markera passerade klockslag idag som tidigare idag. Hitta inte på ett firande utifrån datumet.
Skilj egna val från gruppens schema. En synlig tävling betyder inte att simmaren är anmäld. Lyft bara tränarinfo som tydligt gäller dessa dagar, tolka relativa datum från meddelandets sentAt i svensk tid. Vid motstridiga besked, ange källorna och be simmaren kontrollera med tränaren. Om en dag saknar aktiviteter, säg vad som syns i planeringen utan att lova ledighet. Nämn om underlag saknas i incomplete eller om meddelanden inte gick att läsa. Avsluta gärna med ett relevant nästa steg från ett aktuellt mål om det passar. Håll dig till några korta rader per dag.`
