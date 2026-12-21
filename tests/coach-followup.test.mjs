import test from 'node:test'
import assert from 'node:assert/strict'
import { followupActions, followupPeriod, swimmerFollowupRange, followupTrends, attendanceBand } from '../shared/coach-followup.js'
import { followupSheets } from '../src/followup-export.js'
import { UNASSIGNED } from '../shared/coach-group-filter.js'

process.env.SUPABASE_URL = 'https://followup.invalid'
process.env.SUPABASE_SECRET_KEY = 'test'
process.env.COACH_SESSION_SECRET = 'fixture'
const { createCoachToken } = await import('../server/coach-auth.js')
const { followupAttendance } = await import('../server/coach-followup.js')
const { default: handler } = await import('../api/weekly-report.js')
const today = '2024-03-19'
const period = followupPeriod('2024-01','2024-02',today)
const groups = [{id:'junior',name:'Junior'},{id:'youth',name:'Ungdom'}]
const profiles = [{id:'a',group:'junior',name:'Alex'},{id:'b',group:'youth',name:'Bo'}]
const goal = (id,start,end,n) => ({profile_id:id,start_date:start,end_date:end,target_sessions_per_week:n})
const rest = [{group_id:'junior',week_start:'2024-01-29'}]

test('months include leap days, cap the current month and reject invalid or oversized ranges',()=>{
  assert.equal(period.end,'2024-02-29')
  assert.equal(followupPeriod('2023-04','2024-03',today).end,today)
  for(const [a,b] of [['2023-03','2024-03'],['2024-03','2024-02'],['2023-13','2024-03'],['2024-04','2024-04'],['','']]) {
    assert.equal(followupPeriod(a,b,today),null)
  }
  assert.deepEqual([null,0,69,70,89,90,99,100,132].map(attendanceBand),['none','low','low','medium','medium','near','near','met','met'])
})

test('rest applies to one group across months, weighted targets use the latest season and corrections count once',()=>{
  const swim = (date,slot='morning_swim') => ({profileId:'a',date:'2024-'+date,slot})
  const base = swim('01-22')
  const rows = followupAttendance(profiles,period,{
    sessions:[{...base,type:'swim',source:'manual'}],
    responses:[base,swim('01-22','afternoon_swim'),swim('01-23'),swim('01-24'),swim('01-25'),swim('01-26'),
      swim('01-01'),swim('01-29'),swim('02-02'),swim('02-05'),swim('02-06')].map(e=>({...e,type:'after'})),
    attendance:[{...swim('01-26'),present:false,markedAt:'2024-01-26T17:00:00Z'}],
    targets:[goal('a','2024-02-05','2024-02-11',7),goal('a','2024-01-22','2024-02-11',4),goal('b','2024-02-01','2024-02-07',5)],
  },rest)
  assert.deepEqual(rows[0].months['2024-01'],{target:4,completed:5,percent:125,restDays:3,withoutGoal:21})
  assert.deepEqual(rows[0].months['2024-02'],{target:7,completed:2,percent:29,restDays:4,withoutGoal:18})
  assert.equal(rows[0].total.percent,64)
  assert.equal(rows[1].months['2024-01'].percent,null)
  assert.equal(rows[1].months['2024-02'].percent,0)
  assert.equal(rows[1].total.restDays,0)
  const data = {...period,today,groups,rows,canGoals:false,canTalks:false}
  assert.deepEqual(followupTrends({...data,months:[...period.months,'2024-03']}).map(x=>x.change),[-96,null])
  const sheets=followupSheets(data)
  assert.deepEqual(sheets.map(s=>s.name),['Närvaro','Trender','Pass per månad'])
  assert.deepEqual(sheets[0].rows[0].slice(2),[1.25,2/7,7/11])
  assert.deepEqual(sheets[0].rows[1].slice(2),[null,0,0])
})

test('partial weeks retain fractions and the action list ignores paused and completed goals',()=>{
  const [person] = followupAttendance(profiles,period,{targets:[goal('a','2024-02-28','2024-02-29',4)]},[])
  assert.equal(person.total.target,8/7)
  const active = {status:'active',updated:'2024-02-18'}
  person.goals=[{...active,target:'2024-03-17'},{...active,target:'2024-04-02'},{...active,target:'2024-04-03'},
    {...active,status:'paused'},{...active,status:'complete'}]
  person.talks=[{date:'2024-03-21'}]
  assert.deepEqual(followupActions({today,rows:[person]}).map(a=>a.reason),
    ['Inget nytt på 30 dagar','Måldatum passerat','Utvecklingssamtal','Mål inom 14 dagar'])
})

const grants = {followup:true,goals:true,talks:true}
const input = {from:'2024-01',to:'2024-02',groupIds:null}
function mock(t,{access=grants,scope='groups',booked=true,requests=[],override}={}) {
  const calls=[]
  t.mock.method(globalThis,'fetch',async uri=>{
    const url=new URL(uri)
    requests.push(url)
    const table=url.pathname.split('/').pop()
    calls.push(table)
    const response=override?.(table,url)
    if (response) return response
    const junior={scope:'groups',groupIds:['junior']}
    const fixtures={
      coach_accounts:[{id:'staff',navigation_assignment:{coach:access}}],
      app_settings:[{setting_key:'module_followup',setting_value:{...junior,scope}},
        {setting_key:'module_development_talks',setting_value:junior}],
      training_groups:groups,
      profiles:[...profiles.map(p=>({id:p.id,display_name:p.name,training_group:p.group})),{id:'u',display_name:'U',training_group:null}],
      season_swim_goals:[goal('a','2024-01-22','2024-02-11',4)],
      planning_week_types:rest,
      development_goals:[{id:'g',title:'Vändning',next_step:'Testa',status:'active',target_date:'2024-03-05',profile_id:'a',
        updated_at:'2024-02-20T13:00Z',description:'PRIVATE'}],
      goal_updates:[{goal_id:'g',created_at:'2024-02-27T23:45Z',content:'PRIVATE'},{goal_id:'g',created_at:'2024-02-11T13:00Z'}],
      development_talks:[...(booked?[{id:'new',swimmer_id:'a',meeting_date:'2024-03-29',enabled:true,status:'prepared',coach_notes:'PRIVATE'}]:[]),
        {id:'done',swimmer_id:'a',meeting_date:'2024-02-07',enabled:true,status:'completed',follow_up_date:'2024-04-01'}],
    }
    return Response.json(fixtures[table] || [])
  })
  return calls
}
async function run(body=input,role='coach') {
  const res={setHeader(){},status(code){this.code=code;return this},json(value){this.value=value}}
  await handler({method:'POST',body,query:{report:'followup'},headers:{'x-simkoll-code':role ? createCoachToken({id:'staff',role}):''}},res)
  return res
}
test('the coach report limits the roster, loads the latest goal update in Swedish time and prefers an actual booking',async t=>{
  mock(t)
  const {code,value}=await run()
  assert.equal(code,200)
  assert.equal(value.rows.length,1)
  assert.equal(value.rows[0].total.restDays,7)
  assert.equal(value.rows[0].goals[0].updated,'2024-02-28')
  assert.deepEqual(value.rows[0].talks,[{id:'new',date:'2024-03-29',followup:false}])
  assert.ok(!JSON.stringify(value).includes('PRIVATE'))
})
test('unassigned swimmers need club-wide scope and an existing follow-up is used if there is no new booking',async t=>{
  mock(t,{scope:'all',booked:false})
  const {value}=await run(input,'head_coach')
  assert.deepEqual(value.rows[0].talks,[{id:'done',date:'2024-04-01',followup:true}])
  const unassigned=await run({...input,groupIds:[UNASSIGNED]})
  assert.deepEqual(unassigned.value.rows.map(p=>p.id),['u'])
  assert.equal(unassigned.value.canTalks,false)
})
test('rejects disallowed groups and malformed periods before reading individual data',async t=>{
  const calls=mock(t)
  for(const groupIds of [['youth'],[UNASSIGNED],['junior','youth']]) assert.equal((await run({...input,groupIds})).code,403)
  assert.equal((await run({...input,from:'2010-01'})).code,400)
  assert.equal((await run(input,null)).code,403)
  assert.ok(!calls.includes('profiles'))
})
test('an unassigned coach cannot open follow-up',async t=>{
  mock(t,{access:{}})
  assert.equal((await run()).code,403)
})
test('disabled module is unavailable to administrators too',async t=>{
  mock(t,{scope:'off'})
  assert.equal((await run(input,'superadmin')).code,403)
})
test('attendance permission alone never fetches talks or goals',async t=>{
  const calls=mock(t,{access:{followup:true}})
  const {code,value}=await run()
  assert.equal(code,200)
  assert.equal(value.canGoals,false)
  assert.equal(value.canTalks,false)
  assert.ok(!calls.includes('development_goals')&&!calls.includes('goal_updates')&&!calls.includes('development_talks'))
})

test('swimmer card ranges cover the current month and adjacent full twelve month periods',()=>{
  assert.deepEqual(swimmerFollowupRange('2024-01-31'),{from:'2023-02',to:'2024-01'})
  assert.deepEqual(swimmerFollowupRange('2024-01-31',1),{from:'2022-02',to:'2023-01'})
  assert.deepEqual(swimmerFollowupRange('2024-02-29',24),{from:'2000-01',to:'2000-02'})
  const {from,to}=swimmerFollowupRange(today)
  assert.equal(followupPeriod(from,to,today).months.length,12)
  assert.equal(followupPeriod(from,to,today).end,today)
})
test('swimmer card queries only that profile and returns the same monthly attendance without other goal or talk data',async t=>{
  const requests=[]
  const calls=mock(t,{scope:'all',requests})
  const {code,value}=await run({...input,groupIds:['junior'],profileId:'a'})
  assert.equal(code,200)
  assert.deepEqual(value.rows.map(p=>p.id),['a'])
  assert.equal(value.canGoals||value.canTalks,false)
  assert.ok(!calls.includes('development_goals')&&!calls.includes('goal_updates')&&!calls.includes('development_talks'))
  const query=table=>requests.find(url=>url.pathname.endsWith('/'+table)).searchParams
  assert.equal(query('profiles').get('id'),'eq.a')
  assert.equal(query('season_swim_goals').get('profile_id'),'in.(a)')
  assert.equal(query('planning_week_types').get('group_id'),'eq.junior')
  const groupReport=await run(input)
  const row=groupReport.value.rows.find(p=>p.id==='a')
  assert.deepEqual(value.rows[0].months,row.months)
  assert.deepEqual(value.rows[0].total,row.total)
  const unassigned=await run({...input,groupIds:[UNASSIGNED],profileId:'u'})
  assert.deepEqual(unassigned.value.rows.map(p=>p.id),['u'])
})
test('invalid or out-of-scope profile selection cannot fall back to a group report',async t=>{
  const calls=mock(t)
  for(const profileId of [null,'','a,b',['a']]) assert.equal((await run({...input,profileId})).code,400)
  for(const profileId of ['u','b','missing']) assert.equal((await run({...input,profileId})).code,403)
  assert.ok(!calls.includes('season_swim_goals'))
})

test('October–November report works without an embedded relationship and queries only goal IDs and dates',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-21T12:00Z')})
  const requests=[]
  mock(t,{requests,override:(table,url)=>url.searchParams.get('select')?.includes('goal_updates(')
    ? Response.json({code:'PGRST200'},{status:400}) : null})
  const {code,value}=await run({from:'2026-10',to:'2026-11',groupIds:['junior']},'superadmin')
  assert.equal(code,200)
  assert.deepEqual(value.months,['2026-10','2026-11'])
  assert.equal(value.rows[0].goals[0].updated,'2024-02-28')
  const updates=requests.find(url=>url.pathname.endsWith('/goal_updates')).searchParams
  assert.equal(updates.get('goal_id'),'in.(g)')
  assert.equal(updates.get('select'),'goal_id,created_at')
})
for (const missing of ['development_goals','goal_updates','development_talks']) {
  test('unavailable '+missing+' leaves attendance and other permitted panels usable',async t=>{
    mock(t,{override:table=>table===missing ? Response.json({code:'42703',message:'PRIVATE',details:'PRIVATE'},{status:400}):null})
    const {code,value}=await run()
    assert.equal(code,200)
    assert.equal(value.rows[0].total.restDays,7)
    assert.equal(value.canGoals,missing==='development_talks')
    assert.equal(value.canTalks,!value.canGoals)
    assert.equal(value.rows[0].goals.length,Number(value.canGoals))
    assert.equal(value.rows[0].talks.length,Number(value.canTalks))
    assert.match(value.warnings[0],/42703/)
    assert.doesNotMatch(JSON.stringify(value),/PRIVATE/)
  })
}
test('incomplete attendance fails closed with a safe, specific error for the affected data source',async t=>{
  mock(t,{override:table=>table==='planning_week_types' ? Response.json({message:'PRIVATE',code:'42P01'},{status:404}) : null})
  const {code,value}=await run({...input,profileId:'a'})
  assert.equal(code,503)
  assert.match(value.error,/veckotyperna.*42P01/)
  assert.doesNotMatch(value.error,/PRIVATE/)
  assert.equal(value.rows,undefined)
})
test('followup retries a transient database failure and retains the last full page',async t=>{
  let attempt=0
  const calls=mock(t,{override:(table,url)=>{
    if(table!=='responses') return
    if(!attempt++) return Response.json({},{status:502})
    if(url.searchParams.get('offset')==='500') return new Response(null,{status:416,headers:{'Content-Range':'*/500'}})
    return Response.json(Array.from({length:500},()=>({profile_id:'a',activity_date:'2024-01-23',session_slot:'afternoon_swim',day_type:'after',activity_type:'swim',training_registered:true,created_at:'2024-01-23T12:00Z'})))
  }})
  const {code,value}=await run()
  assert.equal(code,200)
  assert.equal(calls.filter(item=>item==='responses').length,3)
  assert.equal(value.rows[0].total.completed,1)
})
