import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { initial, options, presets, validPlayerModel, nicknameForPlayer } from '../shared/legends-player.js'

const a = '10000000-0000-4000-8000-111111111111'
const b = '20000000-0000-4000-8000-111111111111'
const create = { action:'save-avatar', nickname:' Nami ', model:{...initial,...presets[2], style:3, cap:12}, revision:0 }

test('Only known drawable swimmer choices and short nicknames can be saved', () => {
  for (const preset of presets) assert.ok(validPlayerModel({...initial,...preset}))
  for (const key of Object.keys(initial)) {
    assert.ok(validPlayerModel({...initial,[key]:options[key].length - 1}))
    for (const value of [-1,options[key].length,0.5,'1',undefined,null]) {
      assert.equal(validPlayerModel({...initial,[key]:value}),false)
    }
  }
  assert.equal(validPlayerModel({...initial,credits:300}),false)
  assert.equal(validPlayerModel({avatar:1}),false)
  assert.equal(nicknameForPlayer('  Åska-7 '),'Åska-7')
  for (const value of [null, 8, '', '   ', '<img>', 'a'.repeat(17), 'Nami\nHej']) assert.equal(nicknameForPlayer(value),null)
})

test('Swimmer API isolates accounts, checks invitations on every write and protects newer saves',async t=>{
  process.env.SUPABASE_URL='https://player.invalid'
  process.env.SUPABASE_SECRET_KEY='player-fixture'
  process.env.COACH_SESSION_SECRET='legends'
  process.env.SIMKOLL_SWIMMER_CODE='swim'
  const {default:handler}=await import('../api/points.js')
  const {createCoachToken}=await import('../server/coach-auth.js')
  const coach=createCoachToken({id:a,role:'head_coach'})
  let enabled=true,active=true,invites=[a,b],betaGroup=null,unavailable=false,accesses=0
  let profile=a,testProfile=false,terms=true
  const rows=new Map()
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    if(table==='app_settings')return Response.json(enabled?[
      {setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior']}},
      {setting_key:'swim_legends_beta',setting_value:{groupId:betaGroup,profileIds:invites}},
    ]:[])
    if(table==='coach_accounts')return Response.json([{id:a,role:'head_coach'}])
    if(table==='profile_sessions')return Response.json([{profile_id:profile}])
    if(table==='profiles')return Response.json([{id:profile,training_group:'junior',is_test_profile:testProfile,terms_accepted_at:terms?'2026-01-01':null}])
    if(table==='training_groups')return Response.json(active?[{id:'junior'}]:[])
    assert.equal(table,'swim_legends_players')
    accesses++
    if(unavailable)return Response.json({code:'42P01'},{status:404})
    const data=options.body && JSON.parse(options.body)
    const current=rows.get(profile)
    if(options.method==='POST') {
      assert.equal(data.profile_id,profile)
      if(current)return Response.json({code:'23505'},{status:409})
      rows.set(profile,{...data,first_start:false,first_relay:false})
    } else {
      assert.equal(url.searchParams.get('profile_id'),'eq.'+profile)
      if(options.method==='PATCH') {
        if(!current || (data.model && url.searchParams.get('revision')!=='eq.'+current.revision))return Response.json([])
        rows.set(profile,{...current,...data})
      }
    }
    return Response.json(rows.has(profile)?[rows.get(profile)]:[])
  })
  async function call(body,player=profile,code='swim',cookie='simkoll_session=test'){
    const result={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
    await handler({method:body?'POST':'GET',headers:{cookie,'x-simkoll-code':code},query:{legends:'true',player},body},result)
    return result
  }
  assert.equal((await call(create,a,coach)).code,403)
  assert.equal((await call(create,a,'swim','')).code,403)
  assert.equal((await call(create,b)).code,403)
  assert.equal((await call(undefined,b)).code,403)
  terms=false
  assert.equal((await call(create)).code,403)
  terms=true
  testProfile=true
  assert.equal((await call(create)).code,403)
  testProfile=false
  for(const payload of [{revision:-1},{nickname:' '},{model:{...initial,cap:99}},{model:{...initial,xp:100}},{action:'finish',event:'coins'}]) {
    assert.equal((await call({...create,...payload})).code,400)
  }
  assert.equal(accesses,0)
  assert.deepEqual((await call()).data,{player:null})
  const saved=(await call({...create,profileId:b,first_start:true})).data.player
  assert.deepEqual(saved,{nickname:'Nami',model:create.model,revision:1,firstStart:false,firstRelay:false})
  assert.deepEqual((await call()).data.player,saved)
  assert.equal((await call(create)).code,409)
  profile=b
  assert.deepEqual((await call()).data,{player:null})
  assert.equal((await call(create,a)).code,403)
  profile=a
  for(const event of ['start','start','relay']) assert.equal((await call({action:'finish',event})).code,200)
  const update={...create,revision:1,nickname:'Mira'}
  assert.equal((await call(update)).code,200)
  assert.equal((await call(update)).code,409)
  const expected={...saved,firstStart:true,firstRelay:true,nickname:'Mira',revision:2}
  assert.deepEqual((await call()).data.player,expected)
  const before=accesses
  invites=[]
  assert.equal((await call()).code,403)
  assert.equal((await call(update)).code,403)
  assert.equal((await call({action:'finish',event:'relay'})).code,403)
  betaGroup='junior'
  active=false
  assert.equal((await call(update)).code,403)
  active=true
  enabled=false
  assert.equal((await call()).code,403)
  assert.equal(accesses,before)
  enabled=true
  unavailable=true
  assert.equal((await call()).code,503)
  unavailable=false
  assert.deepEqual((await call()).data.player,expected)
})

test('SQL 186 protects avatars, enforces one per profile and cascades deletions', {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table profiles(id uuid primary key);")
  await db.query('insert into profiles values ($1)',[a])
  const sql=await readFile(new URL('../supabase/migrations/186_swim_legends_players.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec(sql)
  await db.exec('set role service_role')
  const insert=(id,name)=>db.query('insert into swim_legends_players(profile_id,nickname,model) values ($1,$2,$3)',[id,name,JSON.stringify(initial)])
  await assert.rejects(insert(a,' '),/check constraint/)
  await assert.rejects(insert(b,'Nami'),/foreign key/)
  await insert(a,'Nami')
  await assert.rejects(insert(a,'Nami'),/duplicate key/)
  const update=()=>db.query('update swim_legends_players set revision=2 where profile_id=$1 and revision=1 returning first_start',[a])
  assert.deepEqual((await update()).rows,[{first_start:false}])
  assert.deepEqual((await update()).rows,[])
  for(const role of ['anon','authenticated']){
    await db.exec('reset role; set role '+role)
    await assert.rejects(db.exec('select * from swim_legends_players'),/permission denied/)
    await assert.rejects(update(),/permission denied/)
  }
  await db.exec('reset role; delete from profiles')
  assert.deepEqual((await db.query('select * from swim_legends_players')).rows,[])
})
