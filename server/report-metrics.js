import { buildCoachWeek, coachWeekMonday, coachWeekAddDays as shift } from '../shared/coach-week.js'
import { validPain } from '../shared/checkin-pain.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { lengthDays } from '../shared/reports.js'
import { deduplicatePlannedActivities } from './planned-activities.js'

const distinct = (rows, key) => new Set(rows.map(row => row[key])).size
const average = (rows, key) => rows.length ? rows.reduce((sum,row) => sum + row[key],0) / rows.length : null
const percentage = (n,d) => d ? 100 * n / d : null
const inside = ({start,end}, date) => date >= start && date <= end

// Build each week once, including corrections and attendance overrides exactly as in Veckan.
export function passRows(profiles, data, ranges) {
  const roster = profiles.map(p => ({id:p.id,displayName:p.id}))
  const weeks = new Map()
  for (const {start,end} of ranges) {
    for (let date = coachWeekMonday(start); date <= end; date = shift(date,7)) weeks.set(date,{})
  }
  for (const key of ['plans','sessions','responses','attendance']) {
    for (const row of data[key] || []) {
      const week = weeks.get(coachWeekMonday(row.date))
      if (week) (week[key] ||= []).push(row)
    }
  }
  const passes = []
  for (const [monday, rows] of weeks) {
    for (const cell of buildCoachWeek(roster, rows, monday).cells) {
      for (const entry of cell.entries) {
        if (entry.completed || entry.planned || entry.absent) passes.push({
          id:entry.profileId, date:cell.date, type:cell.slot.endsWith('_swim') ? 'swim' : cell.slot,
          planned:entry.planned, completed:entry.completed, absent:entry.absent,
        })
      }
    }
  }
  return passes
}

function raceRows(results) {
  const best = new Map(), races = []
  for (const row of results) {
    if (!(row.result_time > 0)) continue
    const key = [row.profile_id,row.event,row.pool].join('|')
    const previous = best.get(key)
    const improved = previous != null && Number(row.result_time) < previous
    if (previous == null || improved) best.set(key,Number(row.result_time))
    races.push({ id:row.profile_id, date:row.result_date, first:previous == null, improved })
  }
  return races
}

export function targetDays(targets, ranges) {
  const days = new Map()
  // The query orders overlapping goals by newest start first.
  for (const row of targets) {
    for (const range of ranges) {
      const first = row.start_date < range.start ? range.start : row.start_date
      const end = row.end_date > range.end ? range.end : row.end_date
      for (let date = first; date <= end; date = shift(date,1)) {
        const key = row.profile_id + date
        if (!days.has(key)) days.set(key,{id:row.profile_id,date,weekly:row.target_sessions_per_week})
      }
    }
  }
  return days
}

function seriesRanges(range) {
  const length = lengthDays(range)
  const periods = []
  for (let start = range.start; start <= range.end;) {
    const next = length <= 14 ? shift(start,1) : length <= 100 ? shift(start,7)
      : shift(start.slice(0,7)+'-01',32).slice(0,7)+'-01'
    periods.push({start, end: next > range.end ? range.end : shift(next,-1)})
    start = next
  }
  return periods
}

export function aggregateReport({ profiles, groups, data, ranges, keys, board, compareGroups }) {
  const passes = data.sessions ? passRows(profiles, data, ranges) : []
  const targets = targetDays(data.targets || [],ranges)
  const races = raceRows(data.results || [])
  const goals = (data.goals || []).map(row => ({ id:row.development_goals?.profile_id, goal:row.goal_id, date:stockholmActivityDay(new Date(row.created_at)) }))
  const output = (scope, range) => {
    const members = new Set(profiles.filter(p => scope.has(p.group)).map(p => p.id))
    const select = (rows, day = 'activity_date', owner = 'profile_id') => (rows || []).filter(row => members.has(row[owner]) && inside(range, row[day]))
    const scoped = rows => select(rows,'date','id')
    const days = scoped([...targets.values()])
    const expected = days.reduce((sum,row) => sum + row.weekly,0) / 7
    const all = scoped(passes)
    const swims = all.filter(row => row.type === 'swim')
    const done = swims.filter(row => row.completed)
    const completed = done.filter(row => targets.has(row.id+row.date)).length
    const planned = swims.filter(row => row.planned).length
    const matched = done.filter(row => row.planned).length
    const activity = select(data.activity), responses = select(data.responses,'date','profileId')
    const ratings = responses.filter(r => r.type === 'after' && !r.competition && (!r.activityType || r.activityType === 'swim') && r.rpe >= 1 && r.rpe <= 10)
    const illness = select(data.illness), sleep = select(data.sleep)
    const painAnswers = responses.filter(r => validPain(r.pain))
    const painDays = rows => new Set(rows.map(row => row.profileId+row.date)).size
    const results = scoped(races), progress = scoped(goals), talks = select(data.talks,'meeting_date','swimmer_id')
    const offers = data.workouts ? deduplicatePlannedActivities({
      plans:data.schedule, workouts:data.workouts, from:range.start, to:shift(range.end,1), selectedGroups:scope,
    }).filter(row => row.activityType === 'swim') : []
    const measured = offers.filter(row => row.distanceMeters > 0)
    const values = {
      active:distinct(activity,'profile_id'), activityDays:activity.length, checkins:responses.length,
      respondents:distinct(responses,'profileId'), offered:offers.length,
      meters:measured.length ? measured.reduce((sum,row) => sum + Number(row.distanceMeters),0) : null,
      swims:done.length, strength:all.filter(p => p.completed && p.type === 'strength').length,
      dryland:all.filter(p => p.completed && p.type === 'dryland').length,
      days:new Set(all.filter(row => row.completed).map(row => row.id+row.date)).size,
      perSwimmer:members.size ? done.length / members.size : null,
      planned, matched, extra:done.length-matched, adherence:percentage(matched,planned),
      withTarget:distinct(days,'id'), expected, completed, attendance:percentage(completed,expected),
      absent:swims.filter(row => row.absent).length, effort:average(ratings,'rpe'), ratings:ratings.length,
      sick:illness.length ? illness.filter(row => row.status === 'sick').length : null, illnessDays:illness.length,
      pain:painAnswers.length ? painDays(painAnswers.filter(r => Object.keys(r.pain).length)) : null, painDays:painDays(painAnswers),
      sleep:sleep.length ? average(sleep,'minutes') / 60 : null, nights:sleep.length,
      starts:results.length, competitors:distinct(results,'id'), bests:results.filter(r => r.improved).length, firstTimes:results.filter(r => r.first).length,
      goals:distinct(progress,'goal'), achievers:distinct(progress,'id'), talks:talks.length, participants:distinct(talks,'swimmer_id'),
    }
    const contributors = { active:values.active, swims:distinct(done,'id'), checkins:values.respondents, attendance:values.withTarget }
    return Object.fromEntries(keys.map(key => {
      const value = values[key]
      const suppressed = board && (members.size < 5 || contributors[key] < 5)
      return [key, suppressed || value == null ? null : Math.round(value * 10) / 10]
    }))
  }
  const scope = new Set(groups.map(g => g.id))
  const totals = ranges.map(range => ({...range,values:output(scope,range)}))
  if (board) return { totals }
  const series = seriesRanges(ranges[0]).map(period => ({...period, values:output(scope,period)}))
  const byGroup = compareGroups ? groups.map(group => ({ name:group.name, values:output(new Set([group.id]), ranges[0]) })) : []
  return { totals, series, byGroup }
}
