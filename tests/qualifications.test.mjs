import {tempusClassData,matchQualificationClass,qualificationSync} from '../server/qualification-tempus.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {checkedMeet,compareQualification,qualificationClasses} from '../shared/qualifications.js'
import {readQualificationPage} from '../src/qualification-pdf.js'

const category='Flickor 13-14 år'
const base={category,event:'100m frisim',pool:25,time:'01:03,63'}
const draft={season:2027,title:'USM',starts:'2026-01-01',ends:'2027-06-02',standards:[
  base,{...base,pool:50,time:'01:04,61'},{...base,category:'Mix 13-15 år',event:'4x100m frisim',time:'04:05,71'}
]}
const meet=checkedMeet(draft)
const swim=(time,pool='25m',date=meet.starts)=>({source:'tempus',event:'100 m frisim',pool,result_time:time,result_date:date})
const compare=(...rows)=>compareQualification(meet,category,rows)[0]

test('all-time PB is independent of qualification even when the period has no swims',()=>{
  const pb25={...swim(6004,'25 M','2025-10-12'),event:'100m Freestyle',competition_name:'Höstsimmet'}
  const pb50=swim(6290,'långbana','2027-07-01')
  const ignored=[
    {...pb25,source:'manual',result_time:5000}, {...pb25,result_time:4800,swim_time:'DSQ'},
    {...pb25,event:'100 m bröstsim',result_time:4000}, {...pb25,result_time:3900,result_date:'2025-02-31'},
    {...pb25,event:'4×100 m frisim',result_time:3000}, {...pb25,result_time:0}
  ]
  const empty=compare(pb25,pb50,...ignored)
  assert.equal(empty.status,'missing')
  assert.equal(empty.top,undefined)
  assert.deepEqual(empty.courses.map(c=>[c.pool,c.result,c.diff,c.pb.time]),[[25,undefined,null,6004],[50,undefined,null,6290]])
  const actual=compare(pb25,pb50,swim(6600),swim(6480,'50m'),...ignored)
  assert.equal(actual.status,'near')
  assert.equal(actual.top.pool,50)
  assert.equal(actual.top.diff,19)
  assert.equal(actual.top.result.time,6480)
  assert.deepEqual(actual.courses[0].pb,{time:6004,date:'2025-10-12',meet:'Höstsimmet'})
  assert.equal(actual.courses[0].diff,237)
  assert.equal(actual.courses[1].pb.date,'2027-07-01')
  const qualified=compare(pb25,swim(6359))
  assert.equal(qualified.status,'qualified')
  assert.equal(qualified.top.diff,-4)
  assert.equal(qualified.top.pb.time,6004)
})

test('an equalled PB keeps the original date and the in-period swim remains eligible',()=>{
  const original=swim(6363,'25m','2025-12-31'), repeat=swim(6363,'25m',meet.ends)
  for (const pair of [[original,repeat],[repeat,original]]) {
    const event=compare(...pair)
    assert.equal(event.top.pb.date,original.result_date)
    assert.equal(event.top.result.date,meet.ends)
    assert.equal(event.status,'qualified')
  }
  const newBest=compare(original,swim(6250)).top
  assert.deepEqual(newBest.pb,newBest.result)
})

test('qualification uses exact course, inclusive dates and one start across both courses',()=>{
  assert.deepEqual(qualificationClasses(meet.standards),[category])
  for (const event of ['100m FR','100 m freestyle','100 meter frisim']) {
    assert.equal(compare({...swim(6363),event}).status,'qualified')
  }
  assert.equal(compare(swim(6364)).status,'near')
  assert.equal(compare(swim(6364,'50 m')).status,'qualified')
  assert.equal(compare(swim(6363)).status,'qualified')
  assert.equal(compare(swim(6461,'långbana',meet.ends)).status,'qualified')
  assert.equal(compare(swim(6800)).status,'outside')
  assert.equal(compare(swim(5600,'25m','2025-12-31'),swim(5500,'25m','2027-06-03'),swim(5312,'yards'),
    {...swim(1000),source:'manual'},{...swim(2400),event:'4×100 m frisim'},{...swim(5600),swim_time:'DSQ'}).status,'missing')
  const rows=compareQualification(meet,category,[swim(6300),swim(6200),swim(6450,'50m')])
  assert.equal(rows.length,1)
  assert.equal(rows[0].courses.length,2)
  assert.equal(rows[0].top.result.time,6200)
  assert.equal(compareQualification(meet,'Mix 13-15 år',[swim(100)]).length,0)
  assert.throws(()=>checkedMeet({...draft,starts:'2027-12-01'}))
  assert.throws(()=>checkedMeet({...draft,standards:[base,base]}))
  assert.throws(()=>checkedMeet({...draft,standards:[{...base,time:'1:63,12'}]}))
})

test('PDF accounts for hidden text, missing rows, split headers and merged time runs',()=>{
  const text=(str,x,y,width=10)=>({str,transform:[1,0,0,1,x-width/2,y],width})
  const items=[text('Kvaltider USM 2027-2028',130,240),text('Flickor',200,220),text('13-14 år',125,190),
    text('25m',100,175),text('50m',150,175),text('50m frisim',20,160),text('100m frisim',20,145),
    text('01:03,63 01:04,61',125,145,90),text('00:25,44',100,160)]
  const {standards}=readQualificationPage(items,(_,y)=>y===145)
  assert.deepEqual(standards,draft.standards.slice(0,2).map(s=>({...s,event:'100 m frisim'})))
  assert.throws(()=>readQualificationPage(items.filter(i=>i.str!=='50m'),()=>true))
})

test('Tempus uses the meet year and an unambiguous individual division',()=>{
  const data = {id:'a',tempus_id:'12'}
  const source = {swimmer_id:12,birth_year:'2013',class_name:'Kvinna'}
  const girl = tempusClassData(data,source)
  assert.equal(matchQualificationClass(meet,girl),category)
  const older = 'Flickor 15–16 år'
  const boys = 'Pojkar 13-14 år'
  const next = {...meet,standards:[...meet.standards,{...base,category:older},{...base,category:boys},
    {...base,category:'Flickor 13-16 år',event:'4×100 m frisim'}]}
  assert.equal(matchQualificationClass(next,girl),category)
  assert.equal(matchQualificationClass({...next,season:2028},girl),older)
  assert.equal(matchQualificationClass(next,tempusClassData(data,{...source,class_name:'Man'})),boys)
  assert.equal(matchQualificationClass({...next,season:2030},girl),null)
  assert.equal(matchQualificationClass({...meet,standards:[...meet.standards,{...base,category:'Flickor 14-15 år'}]},girl),null)
  for(const invalid of [{swimmer_id:13},{class_name:'Mix'},{birth_year:null},{birth_year:2100}]) {
    assert.equal(tempusClassData(data,{...source,...invalid}),null)
  }
})

test('Tempus sync limits data to enabled groups, clears missing data and skips tests',async()=>{
  const sync=qualificationSync({scope:'groups',groupIds:['junior']})
  const profile={id:'a',tempus_id:'15',training_group:'junior'}
  const swimmer={id:15,class_name:'Man',birth_year:'2011',license:'unused'}
  sync.add(profile,swimmer)
  sync.add({...profile,id:'b'}, {})
  sync.add({...profile,id:'c',training_group:'other'},swimmer)
  sync.add({...profile,id:'d',is_test_profile:true},swimmer)
  const requests=[],failures=[]
  await sync.save(async(url,opts)=>{requests.push([url,opts]);return {ok:true}},failures)
  assert.deepEqual(failures,[])
  assert.equal(requests.length,2)
  assert.deepEqual(requests[0],['qualification_tempus?profile_id=in.(b)',{method:'DELETE'}])
  assert.deepEqual(JSON.parse(requests[1][1].body),[{profile_id:'a',tempus_id:'15',division:'M',birth_year:2011}])
})

test('SQL 180 and 181 are repeatable, denies client roles and cascades removal',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table profiles(id uuid primary key default gen_random_uuid(),tempus_id text); insert into profiles default values; grant select on profiles to service_role;")
  const migration=await readFile(new URL('../supabase/migrations/180_qualifications.sql',import.meta.url),'utf8')
  await db.exec(migration)
  await db.exec(migration)
  const update=await readFile(new URL('../supabase/migrations/181_qualification_tempus.sql',import.meta.url),'utf8')
  await db.exec(update)
  await db.exec(update)
  await db.exec("set role service_role; insert into qualification_meets(title,season,starts,ends,standards) values('Test',2027,'2026-01-01','2027-05-01','[{}]'); insert into qualification_classes(meet_id,profile_id,category) select m.id,p.id,'A' from qualification_meets m, profiles p")
  assert.equal((await db.query('select visible from qualification_classes')).rows[0].visible,false)
  await db.exec("insert into qualification_tempus select id,'10',2013,'F' from profiles; update qualification_classes set visible=true")
  await db.exec("reset role; update profiles set tempus_id='11'")
  assert.equal((await db.query('select visible from qualification_classes')).rows[0].visible,false)
  assert.equal((await db.query('select * from qualification_tempus')).rows.length,0)
  await db.exec('update qualification_classes set category=null')
  await assert.rejects(db.query('update qualification_classes set visible=true'),{code:'23514'})
  await db.exec('set role authenticated')
  await assert.rejects(db.query('select * from qualification_tempus'),{code:'42501'})
  await assert.rejects(db.query('select * from qualification_classes'),{code:'42501'})
  await db.exec('set role service_role; delete from qualification_meets')
  assert.equal((await db.query('select * from qualification_classes')).rows.length,0)
})

process.env.SUPABASE_URL='https://qualifications.invalid'
process.env.SUPABASE_SECRET_KEY='fixture'
process.env.COACH_SESSION_SECRET='fixture'
process.env.SIMKOLL_SWIMMER_CODE='swimmer'
const {createCoachToken}=await import('../server/coach-auth.js')
const {default:handler}=await import('../api/profiles.js')
test('coach grant, module scope, personal opt-in and class reset are checked by the API',async t=>{
  const [user,other,id,actor]=Array.from({length:4},(_,i)=>'12345678-0000-4000-8000-11111111111'+i)
  const coach=createCoachToken({id:actor,role:'coach'})
  const lead=createCoachToken({id:actor,role:'head_coach'})
  let enabled=false,grant=false,link,year=2013,group='junior',batch,historyReads=0
  t.mock.method(globalThis,'fetch',async(resource,opts={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    const body=opts.body && JSON.parse(opts.body)
    const reply=Response.json
    if(table==='app_settings' && url.searchParams.get('setting_key')==='eq.tempus_sync') return reply([{setting_value:{batch}}])
    if(table==='app_settings') return reply(enabled?[{setting_key:'module_qualifications',setting_value:{scope:'groups',groupIds:['junior']}}]:[])
    if(table==='coach_accounts')return reply([{id:actor,navigation_assignment:{coach:{qualifications:grant}}}])
    if(table==='profile_sessions')return reply([{profile_id:user}])
    if(table==='profiles')return reply([{id:user,tempus_id:'10',training_group:group,terms_accepted_at:'2026-01-01'},{id:other,training_group:'senior'}])
    if(table==='qualification_meets')return reply([{id,...meet}])
    if(table==='qualification_tempus'){
      assert.equal(url.searchParams.get('profile_id'),'in.('+user+')')
      return reply([{profile_id:user,tempus_id:'10',birth_year:year,division:'F'}])
    }
    if(table==='qualification_classes'){
      if(opts.method==='DELETE') link=null
      if(opts.method==='POST') link=body
      if(opts.method==='PATCH') link={...link,...body}
      if(url.searchParams.has('visible'))assert.equal(url.searchParams.get('profile_id'),'eq.'+user)
      return reply(link?[{...link,meet:{id,...meet}}]:[])
    }
    if(table==='competition_results'){
      assert.equal(url.searchParams.get('profile_id'),'in.('+user+')')
      assert.equal(url.searchParams.get('source'),'eq.tempus')
      assert.equal(url.searchParams.has('result_date'),false)
      historyReads++
      if(url.searchParams.get('offset')==='0')return reply(Array.from({length:500},()=>({...swim(6359),profile_id:user})))
      return reply([{...swim(6004,'25m','2025-10-12'),profile_id:user},{...swim(4000),profile_id:other}])
    }
    if(table==='audit_logs')return reply([])
    throw new Error(table)
  })
  async function call(code,action,fields={}){
    const res={setHeader(){},status(s){this.code=s;return this},json(obj){this.data=obj}}
    await handler({method:action?'POST':'GET',headers:{cookie:'simkoll_session=test','x-simkoll-code':code},
      query:{qualifications:'true',...(!action ? fields : {}),...(code==='swimmer'?{profileId:other}:{})},
      body:action?{action:'qualification-'+action,meetId:id,profileId:user,category,...fields}:undefined},res)
    return res
  }
  assert.equal((await call(lead)).code,403)
  enabled=true
  assert.equal((await call(coach)).code,403)
  grant=true
  assert.equal((await call(coach,'create',{meet:draft,reviewed:true})).code,403)
  assert.equal((await call(lead,'create',{meet:draft,reviewed:true})).code,200)
  assert.equal((await call(coach,'class',{profileId:other})).code,403)
  assert.equal((await call(coach,'class',{category:'Mix 13-15 år'})).code,400)
  const auto=(await call(coach)).data
  assert.equal(auto.links[0].automatic,true)
  assert.equal(auto.links[0].visible,false)
  assert.equal(auto.links[0].category,category)
  assert.equal(auto.links[0].events[0].status,'qualified')
  assert.equal(auto.links[0].events[0].top.pb.time,6004)
  assert.equal(auto.links[0].events[0].top.result.time,6359)
  assert.equal(auto.historyStatus,'unverified')
  batch={complete:false,profileCount:1,scope:'all'}
  assert.equal((await call(coach)).data.historyStatus,'partial')
  batch={complete:true,profileCount:1,scope:'groups',groupIds:['senior']}
  assert.equal((await call(coach)).data.historyStatus,'unverified')
  batch.groupIds=['junior']
  assert.equal((await call(coach)).data.historyStatus,'checked')
  assert.doesNotMatch(JSON.stringify(auto),/birth_year|division|tempus_id/)
  const periods=(await call(coach,null,{profileId:user,periods:'true'})).data
  assert.equal(periods.meets[0].category,category)
  assert.deepEqual(periods.meets[0].standards,meet.standards.filter(s=>s.category===category))
  assert.doesNotMatch(JSON.stringify(periods),/birth_year|division|tempus_id/)
  assert.equal((await call(coach,null,{profileId:other,periods:'true'})).code,403)
  const before=historyReads
  assert.deepEqual((await call('swimmer')).data.meets,[])
  assert.equal(historyReads,before)
  year=2010
  assert.equal((await call(coach,'visibility',{automatic:true,visible:true})).code,409)
  year=2013
  assert.equal((await call(coach,'visibility',{automatic:true,visible:true})).code,200)
  assert.equal((await call('swimmer')).data.meets.length,1)
  assert.equal((await call(coach,'class',{category:null})).code,200)
  assert.equal((await call(coach)).data.links[0].category,null)
  assert.equal((await call(coach,'class',{category:''})).code,200)
  assert.equal((await call(coach)).data.links[0].automatic,true)
  assert.equal((await call(coach,'class')).code,200)
  year=2010
  assert.equal((await call(coach)).data.links[0].category,category)
  assert.deepEqual((await call('swimmer')).data.meets,[])
  assert.equal((await call('swimmer','visibility',{visible:true})).code,403)
  assert.equal((await call(coach,'visibility',{visible:true})).code,200)
  const data=(await call('swimmer')).data
  assert.equal(data.meets[0].events[0].top.result.time,6359)
  assert.equal(data.meets[0].events[0].top.pb.time,6004)
  assert.doesNotMatch(JSON.stringify(data),/profile_id|Mix/)
  group='senior'
  assert.equal((await call('swimmer')).code,403)
  group='junior'
  await call(coach,'class')
  assert.deepEqual((await call('swimmer')).data.meets,[])
})
