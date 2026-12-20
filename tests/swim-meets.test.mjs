import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {parseTempusRows,nameKey} from '../src/tempus-entries.js'

process.env.SUPABASE_URL='https://swim-meet.invalid'
process.env.SUPABASE_SECRET_KEY='fixture'
process.env.COACH_SESSION_SECRET='fixture'
process.env.SIMKOLL_SWIMMER_CODE='swimmer'
process.env.OPENAI_API_KEY='fixture'
const {meetMeta,meetStarts}=await import('../server/swim-meets.js')
const {createCoachToken}=await import('../server/coach-auth.js')
const {default:handler}=await import('../api/profiles.js')
const ids=Array.from({length:6},(_,i)=>'12345678-0000-4000-8000-11111111111'+i)
const events=[1,2].map(no=>({no,label:no===1?'2×50 m':'50 m',day:'2026-12-19',session:'1',legs:no===1?2:1}))
const meet={title:'Vintercupen',source:'lef',start:'2026-12-19',end:'2026-12-20',course:'25 m',city:'Test',events}
const start=(person,team='',leg=0)=>({profileId:ids[person],team,leg,no:team?1:2,pool:'25 m',time:'00:30.00'})
const original=[start(0),start(0,'1',1),start(1,'1',2),start(2,'2',1),start(3,'2',2)]
const replace=[start(4,'1',1),start(1,'1',2)]
const convert=(starts,edit=true)=>meetStarts(starts,events,new Set(ids),edit)

test('import only keeps event fields, rejects missing legs, duplicate swimmers and non-relay edits',()=>{
  assert.deepEqual(meetMeta({...meet,license:'AA1111',names:['secret']}),meet)
  assert.throws(()=>meetMeta({...meet,end:'2026-12-18'}))
  assert.throws(()=>convert([start(4,'1',1)]))
  assert.throws(()=>convert([start(1,'1',1),start(1,'1',2)]))
  assert.throws(()=>convert([start(0)]))
  assert.throws(()=>convert([start(0,'1',1),start(1,'1',1)]))
  assert.throws(()=>meetStarts(original,events,new Set([ids[0]]),false))
  assert.equal(convert(replace)[0].seed,'')
})
test('Tempus PDF keeps relay order and individual entries without storing birth year',()=>{
  const row=(...values)=>values.map((text,i)=>({text,x:i*110})).filter(c=>c.text)
  const data=parseTempusRows([row('Test'),row('Ort, 2026-12-19'),row('Anmälda simmare'),
    row('Namn','Född','Grennr','Grennamn','Anmälningstid','Bassäng','Nivå'),
    row('A Test','2004','2','50 m frisim','00:30.00','25m'),row('Klubb Lag 1','','1','2x50m frisim'),
    row('Test, A','2004'),row('Test, B','2005')])
  assert.equal(data.swimmers.length,2)
  assert.equal(data.swimmers[0].starts.length,2)
  assert.equal(data.swimmers[1].starts[0].leg,2)
  assert.equal(data.swimmers[0].starts[1].team,'1')
  assert.equal(nameKey('Test, A'),nameKey('A Test'))
  assert.doesNotMatch(JSON.stringify(data),/2004|2005/)
})

test('179 publishes, atomically supersedes a lineup, protects other teams and rejects stale versions',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table profiles(id uuid primary key,active boolean default true,approval_status text default 'approved'); grant all on profiles to service_role;")
  for(const id of ids)await db.query('insert into profiles(id) values($1)',[id])
  for(const name of ['174_swimmer_competition_licenses','179_swim_meets']){
    const sql=await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8')
    await db.exec(sql);await db.exec(sql)
  }
  await db.exec('set role service_role')
  const save=(meta,starts,scope=ids)=>db.query('select save_swim_meet($1,$2,$3) as id',[JSON.stringify(meta),JSON.stringify(convert(starts,Boolean(meta.id))),scope])
  const id=(await save(meet,original)).rows[0].id
  const get=async()=>(await db.query('select * from swim_meet_starts order by event_no,team,leg')).rows
  const before=await get()
  await assert.rejects(save(meet,original),{code:'23505'})
  await assert.rejects(save({id,revision:1},[start(2,'1',1),start(1,'1',2)]),{code:'23505'})
  await assert.rejects(save({id,revision:1},replace,ids.slice(1)),{code:'PT403'})
  assert.deepEqual(await get(),before)
  await save({id,revision:1},replace)
  await assert.rejects(save({id,revision:1},replace),{code:'PT409'})
  const after=await get()
  assert.equal(after[0].profile_id,ids[4])
  assert.ok(after[0].changed_at)
  assert.deepEqual(after.slice(2),before.slice(2))
  const addition={...events[0],no:7}
  await db.query('select save_swim_meet($1,$2,$3)',[JSON.stringify({id,revision:2,add_events:[addition]}),JSON.stringify(convert(replace).map(s=>({...s,event_no:7}))),ids])
  assert.deepEqual((await db.query('select events from swim_meets')).rows[0].events,[...events,addition])
  assert.equal((await get()).filter(s=>s.event_no===7).length,2)
  await db.query("insert into swimmer_license_proposals(profile_id,license_code) values($1,'AB4567')",[ids[0]])
  await db.query("insert into swimmer_competition_licenses(profile_id,license_code) values($1,'AB4567')",[ids[0]])
  assert.equal((await db.query('select * from swimmer_license_proposals')).rows.length,0)
  await db.query('update profiles set active=false where id=$1',[ids[4]])
  assert.equal((await get()).length,5)
  await db.exec('set role authenticated')
  await assert.rejects(get(),{code:'42501'})
  await assert.rejects(save({id,revision:2},replace),{code:'42501'})
})

test('API scopes starts to the session, respects module and assignment, and only matches verified licences',async t=>{
  let scope='groups',assigned=false,readAI=false,proposal
  const head=createCoachToken({id:ids[5],role:'head_coach'})
  const coach=createCoachToken({id:ids[5],role:'coach'})
  const jpeg=Buffer.from([255,216,255,192,0,11,8,0,10,0,12,1,1,17,0,255,218,0,8,1,1,0,0,63,0,...Array(100).fill(1),255,217])
  const image='data:image/jpeg;base64,'+jpeg.toString('base64')
  const teams=[{no:1,team:'1',label:'2×50 m',names:['A Test','B Test'],warning:''}]
  const calls=[]
  t.mock.method(globalThis,'fetch',async(resource,options)=>{
    const u=new URL(resource)
    const table=u.pathname.split('/').at(-1)
    calls.push(u.search)
    const body=options.body && JSON.parse(options.body)
    if(u.hostname==='api.openai.com'){
      assert.equal(body.store,false)
      assert.equal(body.input[1].content[0].image_url,image)
      assert.doesNotMatch(options.body,/OtherName|AB1234/)
      readAI=true
      return Response.json({output_text:JSON.stringify({teams})})
    }
    if(table==='app_settings')return Response.json([{setting_key:'module_meets',setting_value:{scope,groupIds:['junior']}}])
    if(table==='coach_accounts')return Response.json([{id:ids[5],navigation_assignment:{coach:{meets:assigned}}}])
    if(table==='profile_sessions')return Response.json([{profile_id:ids[0]}])
    if(table==='profiles')return Response.json([{id:ids[0],display_name:'OtherName',training_group:'junior',ai_analysis_status:'approved'},{id:ids[1],training_group:'other'},{id:ids[2],training_group:'junior'}])
    if(table==='swim_meet_starts')return Response.json([{meet:{...meet,id:ids[4]},no:2,leg:0,team:''}])
    if(table==='swimmer_license_proposals'){proposal=body;return Response.json([{profile_id:ids[2],license_code:'GH0987'}])}
    if(table==='swimmer_competition_licenses')return Response.json([{profile_id:ids[0],license_code:'AB1234',verified_at:'2026-01-01'},{profile_id:ids[1],license_code:'CD2345',verified_at:'2026-01-01'},{profile_id:ids[2],license_code:'EF0123',verified_at:null},{profile_id:ids[3],license_code:'KL1234',verified_at:'2026-01-01'}])
    if(table==='ai_usage_logs')return Response.json([])
    throw new Error(table)
  })
  async function call(code,action,data={}){
    const res={setHeader(){},status(s){this.code=s;return this},json(obj){this.data=obj}}
    await handler({method:action?'POST':'GET',headers:{cookie:'simkoll_session=test','x-simkoll-code':code},
      query:{swimMeets:'true',profileId:ids[1],meetWindow:data.meetWindow},body:action?{...data,action:'swim-meet-'+action}:undefined},res)
    return res
  }
  const personal=await call('swimmer')
  assert.equal(personal.code,200)
  assert.deepEqual(personal.data.meets[0].events,[events[1]])
  assert.ok(calls.at(-1).includes('profile_id=eq.'+ids[0]))
  assert.doesNotMatch(JSON.stringify(personal.data),/profile_id|OtherName/)
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
  for(const [meetWindow,op] of [['current','gte'],['past','lt']]){
    const before=calls.length
    assert.equal((await call('swimmer',null,{meetWindow})).code,200)
    const query=new URLSearchParams(calls.slice(before).find(q=>q.includes('meet.end_date=')))
    assert.equal(query.get('profile_id'),'eq.'+ids[0])
    assert.equal(query.get('meet.end_date'),op+'.'+today)
    assert.match(query.get('select'),/meet:swim_meets!inner/)
  }
  assert.equal((await call('swimmer','propose',{license:'ab1234',profileId:ids[3]})).code,200)
  assert.deepEqual(proposal,{profile_id:ids[0],license_code:'AB1234'})
  assert.equal((await call('swimmer','update')).code,403)
  assert.equal((await call(coach)).code,403)
  assigned=true
  assert.equal((await call(coach,'match')).code,403)
  const match=await call(head,'match',{licenses:[' ab1234 ','CD2345','ef0123','GH0987','KL1234','ZZ9999','']})
  assert.deepEqual(match.data.ids,[ids[0],'','','','','',''])
  assert.deepEqual(match.data.issues.map(m=>m?.reason),[undefined,'group','unverified','pending','inactive','missing','invalid'])
  assert.equal(match.data.issues[2].reviewId,ids[2])
  assert.ok(!JSON.stringify(match.data).includes(ids[1]))
  assert.doesNotMatch(JSON.stringify(match.data),/AB1234|EF0123|GH0987/)
  scope='all'
  assert.deepEqual((await call(head,'match',{licenses:['AB1234','CD2345']})).data.ids,ids.slice(0,2))
  assert.equal((await call(coach,'read',{image})).code,403)
  assert.equal(readAI,false)
  assert.deepEqual((await call(coach,'read',{image,confirmed:true})).data,{teams})
  assert.equal(readAI,true)
  scope='off'
  assert.equal((await call(head)).code,403)
  assert.equal((await call('swimmer')).code,403)
})
