import { coachFromRequest } from './coach-auth.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { readRows, roster, profileRows, loadData } from './club-reports.js'
import { passRows, targetDays } from './report-metrics.js'
import { writeAuditLog } from './audit.js'
import { sendJson } from './supabase.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { UNASSIGNED } from '../shared/coach-group-filter.js'
import { coachWeekMonday, coachWeekAddDays } from '../shared/coach-week.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { followupPeriod } from '../shared/coach-followup.js'

function emptyMonth() {
  return {completed:0, units:0, restDays:0, withoutGoal:0}
}

// Keep sevenths of a swim until the final division, also when the target changes mid-month.
function summary({completed,units,restDays,withoutGoal}) {
  return {completed, target:units/7, restDays, withoutGoal, percent:units ? Math.round(completed*700/units) : null}
}

export function followupAttendance(profiles,period,data,holidays) {
  const targets = targetDays(data.targets,[period])
  const counts = new Map()
  for (const pass of passRows(profiles,data,[period])) {
    if (pass.type !== 'swim' || !pass.completed) continue
    const key = pass.id+pass.date
    counts.set(key,(counts.get(key) || 0)+1)
  }
  const rest = new Set(holidays.map(h=>h.group_id+':'+h.week_start))
  const days = []
  for(let day=period.start;day<=period.end;day=coachWeekAddDays(day,1)) {
    days.push({day,month:day.slice(0,7),monday:coachWeekMonday(day)})
  }
  return profiles.map(profile=>{
    const months = Object.fromEntries(period.months.map(month=>[month,emptyMonth()]))
    const total = emptyMonth()
    for (const {day,month,monday} of days) {
      const item = months[month]
      if (rest.has(profile.group+':'+monday)) { item.restDays++; continue }
      const key = profile.id+day
      const target = targets.get(key)
      if (!target) { item.withoutGoal++; continue }
      item.units+=target.weekly
      item.completed+=counts.get(key) || 0
    }
    for (const [month,counts] of Object.entries(months)) {
      for (const key of Object.keys(total)) total[key]+=counts[key]
      months[month]=summary(counts)
    }
    return {...profile,months,total:summary(total),goals:[],talks:[]}
  })
}

async function currentGoals(profiles) {
  // The latest entry may be newer than the goal itself. No message text or media is needed.
  const goals = await profileRows(profiles,'development_goals?select=id,profile_id,title,next_step,status,target_date,updated_at&archived_at=is.null&order=target_date.asc.nullslast,id')
  // As in the goals API, avoid depending on an embedded PostgREST relationship.
  const updates = await profileRows(goals,'goal_updates?select=goal_id,created_at&order=created_at.desc,id','goal_id')
  const latest = new Map()
  for (const update of updates) {
    if (!latest.has(update.goal_id)) latest.set(update.goal_id,update.created_at)
  }
  return goals.map(goal=>({...goal,lastUpdate:latest.get(goal.id)}))
}

async function currentTalks(profiles) {
  return profileRows(profiles,'development_talks?select=id,swimmer_id,meeting_date,follow_up_date,status,enabled&order=meeting_date.desc,created_at.desc,id','swimmer_id')
}

function addProgress(rows, goals, talks) {
  const people = new Map(rows.map(person=>[person.id,person]))
  for(const g of goals) {
    const updated = Math.max(Date.parse(g.updated_at),Date.parse(g.lastUpdate) || 0)
    people.get(g.profile_id)?.goals.push({id:g.id,title:g.title,step:g.next_step,status:g.status,
      target:g.target_date,updated:stockholmActivityDay(new Date(updated))})
  }
  // An actual booking supersedes the follow-up suggested during the previous conversation.
  const latest = new Map()
  for (const t of talks) {
    const person = people.get(t.swimmer_id)
    if (!person) continue
    if (!latest.has(person)) latest.set(person,t)
    if (t.enabled && t.status !== 'completed') person.talks.push({id:t.id,date:t.meeting_date,followup:false})
  }
  for(const [person,t] of latest) {
    if (!person.talks.length && t.enabled && t.status==='completed' && t.follow_up_date) {
      person.talks.push({id:t.id,date:t.follow_up_date,followup:true})
    }
  }
}

export async function coachFollowup(request,response) {
  const send = (status,data) => sendJson(response,status,data)
  const denied = () => send(403,{error:'Du har inte tillgång till uppföljning för det här urvalet.'})
  try {
    if (request.method !== 'POST') return send(405,{error:'Ogiltig metod.'})
    const actor = coachFromRequest(request)
    if (!actor?.sub || !['head_coach','superadmin','coach'].includes(actor.role) || request.body?.action) return denied()
    const {from,to,groupIds,profileId} = request.body || {}
    const single = profileId !== undefined
    if (single && (typeof profileId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(profileId))) {
      return send(400,{error:'Välj en giltig simmare.'})
    }
    const today = stockholmActivityDay()
    const period = followupPeriod(from,to,today)
    if (!period || (groupIds !== null && (!Array.isArray(groupIds) || !groupIds.length))) {
      return send(400,{error:'Välj grupp och en period på högst tolv månader fram till idag.'})
    }
    const {modules} = await loadClubSettings()
    requireModule('followup',modules.followup)
    const restricted = actor.role === 'coach'
    const grants = restricted ? (await readRows('coach_accounts?id=eq.'+encodeURIComponent(actor.sub)+'&role=eq.coach&status=eq.active&select=navigation_assignment&order=id'))[0]?.navigation_assignment?.coach : null
    if (restricted && grants?.followup !== true) return denied()
    const allowed = (await readRows('training_groups?active=eq.true&select=id,name&order=name,id'))
      .filter(g=>moduleAllowsGroup(modules.followup,g.id))
    if (modules.followup.scope==='all') allowed.push({id:UNASSIGNED,name:'Utan grupp'})
    const groups = groupIds === null ? allowed : allowed.filter(g=>groupIds.includes(g.id))
    if (groupIds && groupIds.length!==groups.length) return denied()
    const profiles = groups.length ? await roster(groups,true,profileId) : []
    if (single && !profiles.length) return denied()
    const canGoals = !single && (!restricted || grants.goals === true) && request.body.goals !== false
    const talkProfiles = !single && (!restricted || grants.talks === true) && request.body.talks !== false
      ? profiles.filter(p=>moduleAllowsGroup(modules.talks,p.group)) : []
    const result = {...period,today,groups:groups.filter(g=>profiles.some(p=>p.group===g.id)),canGoals,canTalks:talkProfiles.length>0,rows:[]}
    if (!profiles.length) return send(200,result)
    // Optional panels are independent of attendance. Never calculate percentages
    // with an incomplete set of sessions, targets, attendance or rest weeks.
    const warnings = []
    function optional(request,flag,label) {
      return request.catch(error=>{
        result[flag]=false
        warnings.push(error.status===503 ? error.message : label+' kunde inte hämtas.')
        return []
      })
    }
    const [data,rest,goals,talks] = await Promise.all([
      loadData(profiles,[period],['swims','attendance']),
      readRows('planning_week_types?select=week_start,group_id&week_type=eq.rest&week_start=gte.'+coachWeekMonday(period.start)+'&week_start=lte.'+period.end
        +(single ? '&group_id=eq.'+encodeURIComponent(profiles[0].group) : '')+'&order=week_start,group_id'),
      canGoals ? optional(currentGoals(profiles),'canGoals','Utvecklingsmål') : [],
      talkProfiles.length ? optional(currentTalks(talkProfiles),'canTalks','Utvecklingssamtal') : [],
    ])
    if (warnings.length) result.warnings=warnings
    result.rows=followupAttendance(profiles,period,data,rest)
    addProgress(result.rows,goals,talks)
    result.rows.sort((a,b)=>a.name.localeCompare(b.name,'sv'))
    await writeAuditLog(request,{eventType:'coach_report',role:'coach',details:{coachAccountId:actor.sub,type:'followup',individual:true}})
    return send(200,result)
  } catch(error) {
    return send(error.status || 503,{error:error.status ? error.message : 'Uppföljningen kunde inte hämtas. Försök igen.'})
  }
}
