import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
process.env.SUPABASE_URL='https://legends.invalid'
process.env.SUPABASE_SECRET_KEY='fixture'
process.env.COACH_SESSION_SECRET='legends'
process.env.SIMKOLL_SWIMMER_CODE='swim'
const { createCoachToken }=await import('../server/coach-auth.js')
const { default:handler }=await import('../api/points.js')

test('Swim Legends requires module, coach grant, publication and matching group. The voter is always the session profile',async t=>{
  const actor='12345678-0000-4000-8000-111111111111'
  const coach=createCoachToken({id:actor,role:'coach'})
  const lead=createCoachToken({id:actor,role:'head_coach'})
  let enabled=false, grant=false, group='junior', vote, testProfile=false
  const first='10000000-0000-4000-8000-111111111111', second='20000000-0000-4000-8000-111111111111'
  let betaProfileIds, sessionId='me'
  let suggestion=null, migrated=false, betaGroupId=null, active=['junior','orange']
  const invites=new Map()
  const row={description:'',group_ids:[],revision:1,published:false,images:[]}
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    const body=options.body && JSON.parse(options.body)
    if(table==='app_settings'){
      if(body?.setting_key?.startsWith('swim_legends_invite_')){
        assert.equal(options.headers.Prefer,'resolution=ignore-duplicates,return=representation')
        if(invites.has(body.setting_key))return Response.json([])
        invites.set(body.setting_key,body)
        return Response.json([body])
      }
      const key=url.searchParams.get('setting_key')
      if(key?.startsWith('eq.swim_legends_invite_'))return Response.json([invites.get(key.slice(3))].filter(Boolean))
      if(key?.startsWith('in.(swim_legends_invite_'))return Response.json(key.slice(4,-1).split(',').map(k=>invites.get(k)).filter(Boolean))
      if(key?.startsWith('like.swim_legends_invite_'))return Response.json([...invites.values()].filter(i=>i.setting_key.startsWith(key.slice(5,-1))))
      if(body){
        assert.equal(body.setting_key,'swim_legends_beta')
        betaGroupId=body.setting_value.groupId
        betaProfileIds=body.setting_value.profileIds
        return new Response(null,{status:204})
      }
      assert.match(url.searchParams.get('setting_key'),/swim_legends_beta/)
      return Response.json(enabled?[
        {setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior','orange']}},
        {setting_key:'swim_legends_beta',setting_value:{groupId:betaGroupId,profileIds:betaProfileIds}},
      ]:[])
    }
    if(table==='coach_accounts')return Response.json([{id:actor,navigation_assignment:{coach:{legends:grant}}}])
    if(table==='profile_sessions')return Response.json([{profile_id:sessionId}])
    if(table==='profiles' && url.searchParams.get('id').startsWith('in.')){
      for (const [key,value] of Object.entries({active:'eq.true',approval_status:'eq.approved',is_test_profile:'eq.false',terms_accepted_at:'not.is.null'}))
        assert.equal(url.searchParams.get(key),value)
      return Response.json([{id:first,training_group:'junior'},{id:second,training_group:'orange'},{id:actor,training_group:'outside'}])
    }
    if(table==='profiles')return Response.json([{id:sessionId,training_group:group,is_test_profile:testProfile,terms_accepted_at:'2026-01-01'}])
    if(table==='training_groups'){
      assert.equal(url.searchParams.get('active'),'eq.true')
      return Response.json(active.map(id=>({id})))
    }
    if(table==='swim_legends_preview'){
      if(body){
        if(url.searchParams.get('revision')!=='eq.'+row.revision)return Response.json([])
        Object.assign(row,body)
      }
      return Response.json([{...row,image_count:row.images.length}])
    }
    if(table==='swim_legends_results')return Response.json(vote?[{choice:vote.p_choice,votes:1}]:[])
    if(table==='swim_legends_votes'){
      const select=url.searchParams.get('select')
      if(!migrated && select.includes('suggestion'))return Response.json({code:'42703'},{status:400})
      if(select==='suggestion'){
        assert.equal(url.searchParams.get('suggestion'),'not.is.null')
        return Response.json(suggestion?[{suggestion}]:[])
      }
      assert.equal(url.searchParams.get('profile_id'),'eq.'+sessionId)
      return Response.json(vote?.p_profile_id===sessionId?[{choice:vote.p_choice,suggestion,updated_at:vote.updated_at}]:[])
    }
    if(table==='suggest_swim_legends'){
      assert.equal(body.p_profile_id,'me')
      if(!vote)return Response.json(false)
      suggestion=body.p_suggestion
      return Response.json(true)
    }
    if(table==='vote_swim_legends'){vote=body;return Response.json(true)}
    throw new Error(table)
  })
  async function call(code,body,extra={}){
    const res={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
    await handler({method:body?'POST':'GET',headers:{cookie:'simkoll_session=test','x-simkoll-code':code},query:{legends:'true',...extra},body},res)
    return res
  }
  assert.equal((await call(lead)).code,403)
  enabled=true
  assert.equal((await call(coach)).code,403)
  grant=true
  assert.equal((await call(coach)).data.published,false)
  const publish={action:'publish',description:'En egen simmare',groupIds:['junior'],images:[],revision:1}
  const submit={action:'vote',revision:2,choice:'yes',profileId:'other'}
  assert.equal((await call('swim')).data.preview,null)
  assert.equal((await call('swim',submit)).code,409)
  assert.equal((await call(lead,{...publish,groupIds:['outside']})).code,400)
  assert.equal((await call(lead,{...publish,images:['javascript:invalid']})).code,400)
  assert.equal((await call(lead,publish)).data.published,true)
  assert.equal((await call(lead,publish)).code,409)
  const announce={action:'announce',revision:2,push:false}
  assert.equal((await call('swim')).data.preview.inviteAt,undefined)
  const personal={...announce,action:'announce-one',profileId:second}
  for(const profileId of [undefined,null,'',123,[first,second],actor]){
    assert.equal((await call(coach,{...personal,profileId})).code,400)
  }
  assert.equal((await call(coach,{...announce,profileId:second})).code,400)
  assert.equal((await call(coach,{...personal,revision:1})).code,409)
  grant=false
  assert.equal((await call(coach,personal)).code,403)
  grant=true
  active=['junior']
  assert.equal((await call(coach,personal)).code,400)
  active.push('orange')
  assert.equal(invites.size,0)
  const direct=await call(coach,personal)
  assert.equal(direct.code,200)
  assert.equal((await call(lead,personal)).code,409)
  const status=(await call(lead)).data
  assert.deepEqual(status.groupIds,['junior'])
  assert.equal(status.invite,null)
  assert.deepEqual(status.individualInvites,[{profileId:second,...direct.data.invite}])
  assert.equal((await call('swim')).data.preview.inviteAt,undefined)
  group='orange'
  assert.equal((await call('swim',undefined,{profileId:second})).data.preview,null)
  sessionId=second
  const received=(await call('swim')).data
  assert.equal(received.preview.inviteAt,direct.data.invite.at)
  assert.equal(received.preview.personalInvite,true)
  assert.equal(received.beta,false)
  assert.ok(!JSON.stringify(received).includes(second))
  assert.deepEqual((await call('swim',undefined,{images:'2'})).data,{images:[]})
  vote={p_profile_id:second,p_choice:'maybe',updated_at:'2020-01-01T00:00:00Z'}
  assert.equal((await call('swim')).data.preview.personalInvite,true)
  assert.equal((await call('swim',submit)).code,200)
  assert.equal(vote.p_profile_id,second)
  vote.updated_at=new Date(Date.parse(direct.data.invite.at)+1000).toISOString()
  assert.equal((await call('swim')).data.preview.inviteAt,undefined)
  assert.equal((await call('swim')).data.preview.choice,'yes')
  vote=undefined
  sessionId='me';group='junior'
  assert.equal((await call('swim',announce)).code,400)
  assert.equal((await call(coach,{...announce,push:'true'})).code,400)
  assert.equal((await call(lead,{...announce,revision:1})).code,409)
  grant=false
  assert.equal((await call(coach,announce)).code,403)
  grant=true
  const result=await call(coach,announce)
  assert.equal(result.code,200)
  assert.equal(result.data.invite.push,false)
  assert.ok(Date.parse(result.data.invite.at))
  assert.equal((await call(lead,announce)).code,409)
  assert.deepEqual((await call(lead)).data.invite,result.data.invite)
  assert.equal((await call('swim')).data.preview.inviteAt,result.data.invite.at)
  // A group announcement must leave individual delivery available.
  assert.equal((await call(lead,{...personal,profileId:first})).code,200)
  sessionId=first
  assert.equal((await call('swim')).data.preview.personalInvite,true)
  assert.equal((await call(lead)).data.individualInvites.length,2)
  sessionId='me'
  assert.equal((await call('swim')).data.preview.personalInvite,undefined)
  group='orange'
  assert.equal((await call('swim')).data.preview,null)
  assert.equal((await call('swim',undefined,{images:'2'})).data.preview,null)
  assert.equal((await call('swim',submit)).code,409)
  group='outside'
  assert.equal((await call('swim')).code,403)
  group='junior'
  testProfile=true
  assert.equal((await call('swim',submit)).code,403)
  testProfile=false
  assert.equal((await call('swim',{...submit,choice:'oops'})).code,400)
  assert.equal(vote,undefined)
  assert.equal((await call(lead)).data.suggestions,null)
  assert.equal((await call('swim')).data.preview.suggestion,null)
  migrated=true
  const idea={action:'suggest',revision:2,suggestion:'  Lagkapp!  ',profileId:'someone-else'}
  assert.equal((await call('swim',idea)).code,409)
  assert.equal((await call('swim',submit)).code,200)
  assert.equal((await call('swim',{...idea,suggestion:'x'.repeat(301)})).code,400)
  assert.equal((await call('swim',{...idea,suggestion:42})).code,400)
  assert.equal((await call('swim',{...idea,revision:1})).code,409)
  group='orange'
  assert.equal((await call('swim',idea)).code,409)
  group='junior'
  assert.deepEqual((await call('swim',idea)).data,{suggestion:'Lagkapp!'})
  grant=false
  assert.equal((await call(coach)).code,403)
  assert.deepEqual((await call(lead)).data.suggestions,['Lagkapp!'])
  assert.equal(vote.p_profile_id,'me')
  assert.equal((await call('swim',{...submit,choice:'maybe'})).code,200)
  const current=(await call('swim')).data.preview
  assert.deepEqual(current,{suggestion:'Lagkapp!',total:1,revision:2,description:publish.description,choice:'maybe',imageCount:0})
  assert.deepEqual((await call(lead)).data.results,{maybe:1})
  await call('swim',{...idea,suggestion:'Utrustning'})
  assert.deepEqual((await call(lead)).data.suggestions,['Utrustning'])
  await call('swim',{...idea,suggestion:'  '})
  assert.deepEqual((await call(lead)).data.suggestions,[])
  assert.deepEqual((await call(lead)).data.results,{maybe:1})
  const beta=groupId=>({action:'beta',groupId})
  const open=()=>call('swim',undefined,{studio:'true',groupId:'junior'})
  assert.equal((await open()).code,403)
  assert.equal((await call(coach,beta('junior'))).code,403)
  for(const id of ['outside','','ALL',[],undefined])assert.equal((await call(lead,beta(id))).code,400)
  assert.equal((await call('swim',beta('junior'))).code,409)
  assert.equal(betaGroupId,null)
  active=['junior']
  assert.equal((await call(lead,beta('orange'))).code,400)
  grant=true
  assert.deepEqual((await call(coach,beta('junior'))).data,{betaGroupId:'junior',betaProfileIds:[]})
  assert.equal((await call(lead)).data.betaGroupId,'junior')
  const both=(await call('swim')).data
  assert.equal(both.beta,true)
  assert.deepEqual(both.preview,{...current,suggestion:''})
  assert.equal((await call(lead,{action:'hide',revision:2})).data.published,false)
  assert.equal((await call(lead,{...personal,profileId:first,revision:3})).code,409)
  assert.equal((await call(coach,{...announce,revision:3})).code,409)
  assert.deepEqual((await call('swim')).data,{preview:null,beta:true})
  assert.deepEqual((await open()).data,{beta:true})
  assert.equal((await call('swim',submit)).code,409)
  assert.equal((await call('swim',undefined,{images:'3'})).data.images,undefined)
  active=['orange']
  assert.equal((await open()).code,403)
  active.push('junior')
  assert.equal((await call(lead,beta('orange'))).code,200)
  assert.deepEqual((await call('swim')).data,{preview:null,beta:false})
  assert.equal((await open()).code,403)
  group='orange'
  assert.equal((await open()).code,200)
  testProfile=true
  assert.equal((await open()).code,403)
  testProfile=false
  const individual=profileIds=>({...beta(null),profileIds})
  for(const ids of [[],[first,'bad'],null,first,[first,actor]]) assert.equal((await call(lead,individual(ids))).code,400)
  assert.equal((await call(lead,{...individual([first]),groupId:'orange'})).code,400)
  active=['junior']
  assert.equal((await call(lead,individual([first,second]))).code,400)
  active=['junior','orange','outside']
  assert.equal((await call(lead,individual([actor]))).code,400)
  assert.equal((await call(lead,individual([first,second,first]))).code,200)
  assert.deepEqual((await call(coach)).data.betaProfileIds,[first,second])
  assert.equal((await call('swim',undefined,{studio:'true',profileId:first})).code,403)
  for(const id of [first,second]){
    sessionId=id
    group=id===first?'junior':'orange'
    assert.deepEqual((await call('swim')).data,{preview:null,beta:true})
    assert.deepEqual((await open()).data,{beta:true})
  }
  group='outside'
  assert.equal((await open()).code,403)
  group='orange'
  assert.equal((await call(lead,individual([first]))).code,200)
  assert.equal((await open()).code,403)
  sessionId=first
  assert.equal((await open()).code,200)
  assert.equal((await call(lead,beta(null))).code,200)
  assert.equal((await open()).code,403)
  assert.equal((await call('swim')).data.preview,null)
})

test('SQL 183 and 184 protect the vote and optional suggestion, including during edits', {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table profiles(id uuid primary key default gen_random_uuid()); insert into profiles default values;")
  const sql=await readFile(new URL('../supabase/migrations/183_swim_legends.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec(sql)
  const migration=await readFile(new URL('../supabase/migrations/184_swim_legends_suggestions.sql',import.meta.url),'utf8')
  await db.exec(migration)
  await db.exec(migration)
  const id=(await db.query('select id from profiles')).rows[0].id
  const cast=async choice=>(await db.query('select vote_swim_legends($1,1,$2) as ok',[id,choice])).rows[0].ok
  const suggest=async text=>(await db.query('select suggest_swim_legends($1,1,$2) as ok',[id,text])).rows[0].ok
  const read=async ()=>(await db.query('select suggestion from swim_legends_votes')).rows[0]?.suggestion
  await db.exec('set role service_role')
  assert.equal(await cast('yes'),false)
  await db.exec('update swim_legends_preview set published=true')
  assert.equal(await suggest('No vote'),false)
  assert.equal(await cast('yes'),true)
  assert.equal(await suggest('Test'),true)
  await assert.rejects(suggest('x'.repeat(301)),/check constraint/)
  assert.equal(await cast('no'),true)
  assert.equal(await read(),'Test')
  assert.equal(await suggest(null),true)
  assert.equal(await read(),null)
  assert.equal(await suggest('Ny idé'),true)
  await db.exec('update swim_legends_preview set published=false')
  assert.equal(await suggest('Hidden'),false)
  assert.deepEqual((await db.query('select choice,votes::int from swim_legends_results')).rows,[{choice:'no',votes:1}])
  await db.exec('update swim_legends_preview set revision=2,published=true')
  assert.equal(await suggest('Stale'),false)
  assert.equal(await read(),'Ny idé')
  assert.equal(await cast('yes'),false)
  await db.exec('set role authenticated')
  await assert.rejects(db.exec('select * from swim_legends_votes'),/permission denied/)
  await assert.rejects(suggest('Unauthorized'),/permission denied/)
  await assert.rejects(cast('yes'),/permission denied/)
  await db.exec('reset role; delete from profiles')
  assert.deepEqual((await db.query('select * from swim_legends_results')).rows,[])
})

test('Legends overlaps independent preview reads and waits for active membership before checking duels',async t=>{
  const {swimLegends}=await import('../server/swim-legends.js')
  const id='10000000-0000-4000-8000-111111111111'
  const rows={
    profile_sessions:[{profile_id:id}],
    profiles:[{id,training_group:'junior',terms_accepted_at:'2026-01-01'}],
    training_groups:[{id:'junior'}],
    app_settings:[
      {setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior']}},
      {setting_key:'swim_legends_beta',setting_value:{groupId:'junior'}},
    ],
    swim_legends_preview:[{group_ids:[],revision:1,published:true,description:'Test'}],
  }
  const events=[]
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input),table=url.pathname.split('/').at(-1)
    const name=table==='app_settings'&&!url.searchParams.get('setting_key').includes('module_')?'invite':table
    events.push(name)
    await new Promise(resolve=>setImmediate(resolve))
    events.push(name+' done')
    return Response.json(rows[name]||[])
  })
  const preview=()=>swimLegends({method:'GET',headers:{cookie:'simkoll_session=test'},query:{duels:'1'}},'swimmer')
  assert.equal((await preview()).beta,true)
  const before=(a,b)=>assert.ok(events.includes(a)&&events.indexOf(a)<events.indexOf(b),events.join(', '))
  before('profile_sessions','app_settings done')
  before('swim_legends_preview','training_groups done')
  before('training_groups done','swim_legends_players')
  before('swim_legends_players','invite done')
  events.length=0
  rows.training_groups=[]
  assert.equal((await preview()).beta,false)
  assert.ok(!events.includes('swim_legends_players'))
})
