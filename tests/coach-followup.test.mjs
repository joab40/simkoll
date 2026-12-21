import test from 'node:test'
import assert from 'node:assert/strict'
import { followupActions, followupPeriod, followupTrends, attendanceBand } from '../shared/coach-followup.js'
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
function mock(t,{access=grants,scope='groups',booked=true}={}) {
  const calls=[]
  t.mock.method(globalThis,'fetch',async uri=>{
    const url=new URL(uri)
    const table=url.pathname.split('/').pop()
    calls.push(table)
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
        updated_at:'2024-02-20T13:00Z',description:'PRIVATE',goal_updates:[{created_at:'2024-02-27T23:45Z',content:'PRIVATE'}]}],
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
  assert.ok(!calls.includes('development_goals')&&!calls.includes('development_talks'))
})
