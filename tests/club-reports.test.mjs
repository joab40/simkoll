import test from 'node:test'
import assert from 'node:assert/strict'
import { reportDates, reportPeriods, reportTypes } from '../shared/reports.js'
import { assignedNavigation } from '../shared/coach-navigation.js'
import { aggregateReport } from '../server/report-metrics.js'

process.env.SUPABASE_URL = 'https://reports.invalid'
process.env.SUPABASE_SECRET_KEY = 'test'
process.env.COACH_SESSION_SECRET = 'fixture'
process.env.OPENAI_API_KEY = 'local-test'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/weekly-report.js')
const day = '2026-03-30'
const ranges = [{start:day,end:'2026-03-31'}]
const groups = [{id:'junior',name:'Junior'},{id:'youth',name:'Youth'}]
const profiles = [{id:'a',group:'junior'},{id:'b',group:'youth'}]
const measure = (type,data,board=false) => aggregateReport({keys:reportTypes[type].slice(2),profiles,groups,ranges,data,board,compareGroups:type==='groups'})

test('calendar periods use inclusive days across leap years, DST and invalid inputs',()=>{
  assert.deepEqual(reportDates('term','2026-07-14'),{start:'2026-07-01',end:'2026-12-31'})
  assert.deepEqual(reportDates('month','2024-02-02'),{start:'2024-02-01',end:'2024-02-29'})
  assert.equal(reportPeriods({start:'2025-02-29',end:day}),null)
  assert.equal(reportPeriods({start:'2024-01-01',end:'2025-01-01'}),null)
  assert.deepEqual(reportPeriods({...ranges[0],compare:'previous'})[1],{start:'2026-03-28',end:'2026-03-29'})
  assert.equal(reportPeriods({start:'2024-02-29',end:'2024-03-01',compare:'year'})[1].start,'2023-02-28')
})

test('weekly evidence, overrides and partial targets agree with registered training',()=>{
  const base = {profileId:'a',date:day,slot:'morning_swim'}
  const other = {...base,slot:'afternoon_swim'}
  const b = {...base,profileId:'b'}
  const data = {
    responses:[{...base,type:'after',createdAt:day+'T05:30Z'},{...other,type:'before'},{...b,type:'after'}],
    sessions:[{...base,type:'swim',source:'checkin'},{...b,type:'swim',source:'manual'}],
    plans:[base,other], attendance:[{...other,present:false,markedAt:day+'T16:30Z'}],
    targets:[{profile_id:'a',start_date:day,end_date:'2026-04-04',target_sessions_per_week:7}],
  }
  assert.deepEqual(measure('attendance',data).totals[0].values,{attendance:50,expected:2,completed:1,absent:1,swims:2,withTarget:1})
  const plan = measure('planning',data).totals[0].values
  assert.deepEqual([plan.planned,plan.matched,plan.extra,plan.adherence],[2,1,1,50])
  data.attendance.push({...base,markedAt:day+'T07:00Z',present:false})
  assert.equal(measure('attendance',data).totals[0].values.attendance,0)
  assert.equal(measure('attendance',{}).totals[0].values.attendance,null)
})

test('a shared workout and its linked plan count once across groups',()=>{
  const data = {
    schedule:[{id:'p',source_workout_id:'w',activity_type:'swim',plan_date:day,distance_meters:1700,target_groups:['junior','youth']}],
    workouts:[{id:'w',workout_date:day,distance_meters:1700,target_groups:['junior','youth']},{id:'x',workout_date:day,distance_meters:800,target_groups:['other']}],
  }
  const report = measure('groups',data)
  assert.equal(report.totals[0].values.offered,1)
  assert.equal(report.totals[0].values.meters,1700)
  assert.deepEqual(report.byGroup.map(g=>g.values.meters),[1700,1700])
})

test('health days deduplicate before and after answers, exclude outsiders, preserve missing data',()=>{
  const response = {profileId:'a',date:day,pain:{'front-left-shoulder':4}}
  const report = measure('health',{responses:[response,response,{...response,profileId:'other'}],
    illness:[{profile_id:'a',activity_date:day,status:'none'}],sleep:[{profile_id:'b',activity_date:day,minutes:480}]})
  assert.deepEqual(report.totals[0].values,{sick:0,pain:1,painDays:1,sleep:8,nights:1,illnessDays:1})
  assert.equal(report.series[1].values.sick,null)
  assert.equal(report.series[1].values.pain,null)
  assert.ok(!JSON.stringify(report).includes('shoulder'))
})

test('personal bests use prior results and separate first swims, pools and ties',()=>{
  const race = {profile_id:'a',event:'50 fritt',pool:'25',result_date:day,result_time:3000}
  const data = {results:[{...race,result_date:'2025-10-12',result_time:3200},race,{...race,pool:'50'},{...race,result_date:'2026-03-31'}]}
  assert.deepEqual(measure('results',data).totals[0].values,{starts:3,bests:1,firstTimes:1,competitors:1})
})

function mock(t,{grant={groups:['junior'],types:['overview']},scope='all',size=6,ai=false}={}) {
  const calls = [], prompts = []
  t.mock.method(globalThis,'fetch',async (uri,options) => {
    const url = new URL(uri)
    if (url.hostname==='api.openai.com') {
      prompts.push(JSON.parse(options.body))
      return Response.json({output:[{content:[{type:'output_text',text:'Följ upp närvaron.'}]}]})
    }
    const table = url.pathname.split('/').pop()
    calls.push(table)
    const nav = assignedNavigation({coach:{reports:true},reports:grant})
    if (table==='coach_accounts') return Response.json([{id:'staff',navigation_assignment:nav,managed_groups:['youth']}])
    if (table==='app_settings') return Response.json([
      {setting_key:'webapp',setting_value:{aiEnabled:ai}},
      {setting_key:'module_reports',setting_value:{scope,groupIds:['junior']}},
      {setting_key:'module_competition_results',setting_value:{scope:'off'}},
    ])
    if (table==='training_groups') return Response.json(groups)
    if (table==='profiles') return Response.json([...Array.from({length:size},(_,i)=>({id:'person-'+i,training_group:'junior',display_name:'Testnamn '+i})), {id:'x',training_group:'youth',display_name:'Utanför'}])
    if (table==='profile_daily_activity') return Response.json([{profile_id:'person-0',activity_date:day}])
    return Response.json([])
  })
  return {calls,prompts}
}
const input = {...ranges[0],type:'overview',groupIds:['junior']}
async function run(body,role='coach') {
  const res = {setHeader(){},status(code){this.code=code;return this},json(value){this.value=value}}
  await handler({method:body?'POST':'GET',body,query:{report:'club'},headers:{'x-simkoll-code':role ? createCoachToken({id:'staff',role}):''}},res)
  return res
}

test('reports reject shared login, other groups, ungranted report types and individual overrides',async t=>{
  const {calls} = mock(t)
  assert.equal((await run(input,null)).code,403)
  const options = (await run()).value
  assert.deepEqual(options.groups,[groups[0]])
  assert.deepEqual(options.people,[])
  for(const body of [{groupIds:['youth']},{profileId:'person-0'},{type:'health'},{groupIds:['junior','youth']}]) {
    assert.equal((await run({...input,...body})).code,403)
  }
  assert.ok(!calls.includes('responses'))
  const result = await run(input)
  assert.equal(result.code,200)
  assert.equal(result.value.count,6)
  assert.ok(!result.value.keys.includes('goals'))
  assert.ok(!calls.includes('competition_results'))
  assert.ok(!calls.includes('profile_daily_illness'))
  assert.ok(!JSON.stringify(result.value).includes('person-'))
})

test('club module restricts even elevated accounts',async t=>{
  mock(t,{scope:'groups'})
  assert.equal((await run({...input,groupIds:['youth']},'head_coach')).code,403)
  assert.equal((await run({...input,type:'results'},'superadmin')).code,403)
  assert.equal((await run({...input,profileId:'x'},'superadmin')).code,422)
  assert.equal((await run({...input,profileId:'person-0'},'superadmin')).value.count,1)
})
test('disabled reports are inaccessible to all roles',async t=>{
  mock(t,{scope:'off'})
  for (const role of ['coach','head_coach','superadmin']) assert.equal((await run(input,role)).code,403)
})
test('board report blocks small groups',async t=>{
  mock(t,{size:4})
  assert.equal((await run({...input,board:true})).code,422)
})
test('board report withholds small samples and excludes all detailed breakdowns',async t=>{
  mock(t)
  const {value} = await run({...input,board:true})
  assert.equal(value.series,undefined)
  assert.equal(value.byGroup,undefined)
  assert.equal(value.totals[0].values.active,null)
  assert.equal(value.totals[0].values.offered,0)
  assert.equal((await run({...input,board:true,profileId:'person-0'},'superadmin')).code,403)
})
test('assistant receives only totals and question, never health reports, identities or per-person details',async t=>{
  const {prompts} = mock(t,{ai:true})
  const question = 'Vad kan vi följa upp?'
  const result = await run({...input,question})
  assert.match(result.value.answer,/närvaron/)
  assert.equal((await run({...input,question,type:'health'},'superadmin')).code,403)
  assert.equal((await run({...input,question,profileId:'person-0'},'superadmin')).code,403)
  assert.equal(prompts.length,1)
  assert.doesNotMatch(prompts[0].input,/Testnamn|person-|junior|series/)
})
test('individual selection and health access are independent, and AI can be disabled',async t=>{
  const {prompts} = mock(t,{grant:{groups:['junior'],types:['health','overview'],individual:true}})
  assert.equal((await run()).value.people.length,6)
  assert.equal((await run({...input,type:'health',profileId:'person-0'})).code,200)
  assert.equal((await run({...input,type:'health',profileId:'x'})).code,422)
  assert.equal((await run({...input,question:'Sammanfatta'})).code,503)
  assert.equal(prompts.length,0)
})
test('completed goals use Swedish dates and count each goal once, regardless of repeated feedback',()=>{
  const record={goal_id:'goal',development_goals:{profile_id:'a'},created_at:'2026-03-29T22:30:00Z'}
  const values = measure('progress',{goals:[record,record,{...record,goal_id:'later',created_at:'2026-03-31T22:30:00Z'}]}).totals[0].values
  assert.equal(values.goals,1)
  assert.equal(values.achievers,1)
})
