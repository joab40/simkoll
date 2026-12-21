import { UNASSIGNED } from '../shared/coach-group-filter.js'
import { analyzeTotals } from './report-analysis.js'
import { coachFromRequest } from './coach-auth.js'
import { analyticsRows } from './analytics-rows.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { writeAuditLog } from './audit.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { reportGrants, reportPeriods, reportTypes } from '../shared/reports.js'
import { shiftActivityDay } from '../shared/activity-streak.js'
import { aggregateReport } from './report-metrics.js'

const fail = (status, message) => Object.assign(new Error(message), { status })
const forbidden = () => fail(403,'Rapporten eller urvalet är inte tilldelat ditt tränarkonto.')
const boardKeys = ['swims','active','attendance','offered','meters','checkins']

const reportSources = {
  coach_accounts:'tränarbehörigheterna', training_groups:'träningsgrupperna', profiles:'simmarna',
  personal_training_sessions:'träningspassen', session_attendance:'närvaromarkeringarna', responses:'incheckningarna',
  season_swim_goals:'simmålen', planning_week_types:'veckotyperna', development_goals:'utvecklingsmålen',
  goal_updates:'målens uppdateringar', development_talks:'utvecklingssamtalen',
}

// Retry a transient read once, at the failed page. Never return raw database details or profile IDs.
async function reportPage(query) {
  const source = reportSources[query.split('?')[0]] || 'underlaget'
  for (let attempt=0; attempt<2; attempt++) {
    let result
    try { result = await supabaseRequest(query) }
    catch {
      if (attempt) throw fail(503,'Kunde inte nå databasen för att hämta '+source+'.')
    }
    if (result?.ok) return result
    if (result && (attempt || result.status<500)) {
      // A full last page can cause the next range to start exactly at the row count.
      const offset = Number(new URLSearchParams(query.split('?')[1]).get('offset'))
      if (result.status===416 && offset>0 && result.headers?.get('content-range')==='*/'+offset) {
        return {ok:true,json:async()=>[]}
      }
      const error = await result.json().catch(()=>null)
      const code = typeof error?.code==='string' && /^(?:\d[0-9A-Z]{4}|PGRST\d{3})$/.test(error.code) ? error.code : result.status
      throw fail(503,'Kunde inte hämta '+source+' (felkod '+code+').')
    }
    await new Promise(resolve=>setTimeout(resolve,250))
  }
}

export async function readRows(query) {
  const result = await analyticsRows(query, reportPage, {maxRows:100000})
  if (result.truncated) throw fail(422,'För stort underlag. Välj färre grupper eller en kortare period.')
  return result.json()
}

// Never treat the editable managed_groups filter or client profile list as an access grant.
async function reportAccess(actor) {
  if (!actor?.sub || !['head_coach','superadmin','coach'].includes(actor.role)) throw forbidden()
  const { modules } = await loadClubSettings()
  requireModule('reports',modules.reports)
  const restricted = actor.role === 'coach'
  let access
  if (restricted) {
    const [row] = await readRows('coach_accounts?id=eq.' + encodeURIComponent(actor.sub) + '&role=eq.coach&status=eq.active&select=navigation_assignment&order=id')
    if (row?.navigation_assignment?.coach?.reports !== true) throw forbidden()
    access = reportGrants(row.navigation_assignment.reports)
  }
  const groups = (await readRows('training_groups?active=eq.true&select=id,name&order=name,id'))
    .filter(g => moduleAllowsGroup(modules.reports,g.id) && (!restricted || access.groups.includes(g.id)))
  const clubWide = !restricted && modules.reports.scope === 'all'
  if (clubWide) groups.push({id:UNASSIGNED,name:'Utan grupp'})
  const types = (restricted ? access.types : Object.keys(reportTypes))
    .filter(type => type !== 'results' || groups.some(g => moduleAllowsGroup(modules.competition,g.id)))
  return {groups, types, clubWide, individual: !restricted || access.individual, modules}
}

export async function roster(groups, names, profileId) {
  const ids = new Set(groups.map(g => g.id))
  const fields = names ? 'id,training_group,display_name' : 'id,training_group'
  const one = profileId ? '&id=eq.' + encodeURIComponent(profileId) : ''
  const rows = await readRows('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&select='+fields+one+'&order=id')
  return rows.map(p => ({id:p.id,group:trainingGroupId(p.training_group) || UNASSIGNED,...(names ? {name:p.display_name} : {})}))
    .filter(p => ids.has(p.group) && (!profileId || p.id === profileId))
}

export async function profileRows(profiles, query, owner = 'profile_id') {
  const rows = []
  // Keep the full URL below 2 KB even with UUIDs, filters and pagination.
  const batchSize = 40
  for (let i=0; i<profiles.length; i+=batchSize) {
    const ids = profiles.slice(i,i+batchSize).map(p => encodeURIComponent(p.id))
    rows.push(...await readRows(query+'&'+owner+'=in.('+ids.join(',')+')'))
  }
  return rows
}

export async function loadData(profiles, ranges, keys) {
  const start = ranges.map(p => p.start).sort()[0]
  const end = ranges.map(p => p.end).sort().at(-1)
  const within = field => '&'+field+'=gte.'+start+'&'+field+'=lte.'+end
  const requests = {}
  const need = (...names) => names.some(key => keys.includes(key))
  const training = need('swims','planned','perSwimmer')
  // Only select the required columns for the current report. Bound URL size for large clubs.
  function read(name, query, owner = 'profile_id') {
    requests[name] = () => owner ? profileRows(profiles,query,owner) : readRows(query)
  }
  if (training) {
    if (need('planned')) read('plans','planned_training_sessions?select=profile_id,planned_date,session_slot'+within('planned_date')+'&order=planned_date,id')
    read('sessions','personal_training_sessions?select=profile_id,session_date,session_slot,activity_type,source,completed_at'+within('session_date')+'&order=session_date,id')
    read('attendance','session_attendance?select=profile_id,attendance_date,session_slot,present,marked_at'+within('attendance_date')+'&order=attendance_date,id')
  }
  if (training || need('checkins','pain')) {
    const columns = 'profile_id,activity_date' + (training ? ',created_at,day_type,activity_type,session_slot,competition,training_registered' : '')
      + (need('pain') ? ',pain' : '') + (need('effort') ? ',rpe' : '')
    read('responses','responses?select='+columns+within('activity_date')+'&order=activity_date,id')
  }
  if (need('attendance')) read('targets','season_swim_goals?select=profile_id,start_date,end_date,target_sessions_per_week&start_date=lte.'+end+'&end_date=gte.'+start+'&order=start_date.desc,created_at.desc,id')
  if (need('active')) read('activity','profile_daily_activity?select=profile_id,activity_date'+within('activity_date')+'&order=activity_date,profile_id')
  if (need('offered')) {
    read('schedule','training_plans?select=id,plan_date,activity_type,title,time_of_day,target_groups,source_workout_id,calendar_link,distance_meters,duration_minutes,focus&hidden_from_weekly_planning=not.is.true'+within('plan_date')+'&order=plan_date,id',null)
    read('workouts','daily_workouts?select=id,workout_date,title,time_of_day,target_groups,distance_meters,duration_minutes,focus'+within('workout_date')+'&order=workout_date,id',null)
  }
  if (need('sick')) {
    read('illness','profile_daily_illness?select=profile_id,activity_date,status&skipped=eq.false'+within('activity_date')+'&order=activity_date,profile_id')
    read('sleep','profile_daily_sleep?select=profile_id,activity_date,minutes&skipped=eq.false'+within('activity_date')+'&order=activity_date,profile_id')
  }
  if (need('starts')) read('results','competition_results?select=profile_id,event,pool,result_time,result_date&source=eq.tempus&result_time=gt.0&result_date=lte.'+end+'&order=result_date,result_time,id')
  if (need('talks')) read('talks','development_talks?select=swimmer_id,meeting_date&status=eq.completed'+within('meeting_date')+'&order=meeting_date,id','swimmer_id')
  if (need('goals')) read('goals','goal_updates?select=goal_id,created_at,development_goals!inner(profile_id)&feedback_type=eq.goal_complete&author_role=eq.coach&created_at=gte.'+shiftActivityDay(start,-1)+'&created_at=lt.'+shiftActivityDay(end,1)+'&order=created_at,id','development_goals.profile_id')
  const rows = Object.fromEntries(await Promise.all(Object.entries(requests).map(async ([key,run]) => [key,await run()])))
  return {
    ...rows,
    plans:rows.plans?.map(r => ({profileId:r.profile_id,date:r.planned_date,slot:r.session_slot})),
    sessions:rows.sessions?.map(r => ({profileId:r.profile_id,date:r.session_date,slot:r.session_slot,type:r.activity_type,source:r.source,completedAt:r.completed_at})),
    attendance:rows.attendance?.map(r => ({profileId:r.profile_id,date:r.attendance_date,slot:r.session_slot,present:r.present,markedAt:r.marked_at})),
    responses:rows.responses?.map(r => ({profileId:r.profile_id,date:r.activity_date,slot:r.session_slot,type:r.day_type,activityType:r.activity_type,competition:r.competition,createdAt:r.created_at,registerTraining:r.training_registered,rpe:r.rpe,pain:r.pain})),
  }
}

export async function clubReport(request,response) {
  try {
    const actor = coachFromRequest(request)
    const {groups:allowed,types,individual,modules,clubWide} = await reportAccess(actor)
    const canUse = (key,groups) => groups.every(g => moduleAllowsGroup(modules[key],g.id))
    if (request.method === 'GET') {
      const people = individual && types.length ? await roster(allowed,true) : []
      const visible = allowed.filter(g => g.id!==UNASSIGNED || people.some(p=>p.group===UNASSIGNED))
      return sendJson(response,200,{groups:visible,clubWide,types,people,competitionGroups:allowed.filter(g => canUse('competition',[g])).map(g => g.id)})
    }
    if (request.method !== 'POST') return sendJson(response,405,{error:'Ogiltig metod.'})
    const {type,groupIds,profileId,board = false,question} = request.body || {}
    const ranges = reportPeriods(request.body || {})
    if (!ranges || !Array.isArray(groupIds) || !groupIds.length || typeof board !== 'boolean') throw fail(400,'Välj grupp och en giltig period på högst 366 dagar.')
    const groups = allowed.filter(g => groupIds.includes(g.id))
    if (!types.includes(type) || groups.length !== groupIds.length || (type === 'results' && !canUse('competition',groups))) throw forbidden()
    if (board && (profileId || type !== 'overview')) throw forbidden()
    if (profileId && (!individual || type === 'groups')) throw forbidden()
    if (type === 'groups' && groups.length < 2) throw fail(400,'Välj minst två grupper att jämföra.')
    const profiles = (await roster(groups,false)).filter(p => !profileId || p.id === profileId)
    if (!profiles.length) throw fail(422,'Urvalet saknar aktiva, godkända simmare.')
    if (board && profiles.length < 5) throw fail(422,'Styrelseversionen kräver minst fem simmare i urvalet.')
    if (question !== undefined && (typeof question !== 'string' || !question.trim() || question.length>400 ||
        profileId || board || type==='health' || profiles.length < 5)) throw forbidden()
    const keys = board ? boardKeys : reportTypes[type].slice(2).filter(key => {
      if (['starts','bests'].includes(key)) return types.includes('results') && canUse('competition',groups)
      if (key === 'talks') return types.includes('progress') && canUse('talks',groups)
      if (key === 'goals') return types.includes('progress')
      return true
    })
    const data = await loadData(profiles,ranges,keys)
    const report = aggregateReport({profiles,groups,data,ranges,keys,board,compareGroups:type === 'groups'})
    await writeAuditLog(request,{eventType:'coach_report',role:'coach',details:{coachAccountId:actor.sub,type,board,individual:Boolean(profileId)}})
    if (question !== undefined) return sendJson(response,200,await analyzeTotals(request,question,report.totals))
    return sendJson(response,200,{...report,type,board,keys,count:profiles.length})
  } catch (error) {
    return sendJson(response,error.status || 503,{error:error.status ? error.message : 'Rapporten kunde inte skapas. Försök igen.'})
  }
}
