import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

process.env.SUPABASE_URL = 'https://invitation-test.invalid'
process.env.SUPABASE_SECRET_KEY = 'test'
process.env.COACH_SESSION_SECRET = 'test-session'
process.env.RESEND_API_KEY = 'test-mail'
process.env.APP_PUBLIC_URL = 'https://simkoll.test'
const {default:handler} = await import('../api/auth.js')
const {createCoachToken,verifyCoachPassword} = await import('../server/coach-auth.js')
const {tokenHash} = await import('../server/coach-recovery.js')
const admin = '11111111-1111-4111-8111-111111111111'
const accountId = '22222222-2222-4222-8222-222222222222'
const email = 'alex@example.org'
const create = {action:'coach-invite',displayName:'Alex',email:'  Alex@Example.org  ',mode:'email',role:'coach',
  managedGroups:['junior'],navigation:{coach:{legends:true,bad:true},overview:{legends:true}}}
const activate = {action:'coach-activate-invite',acceptedTerms:true,password:'new-personal-password'}
const secret = 'generated-temporary-password'

function fixture(t) {
  const calls=[], mail=[], audit=[]
  const state={allow:true, delivery:true}
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  globalThis.fetch=async (input,options={})=>{
    const url=new URL(input), path=url.pathname.split('/').at(-1), query=url.searchParams
    const body=options.body && JSON.parse(options.body)
    calls.push({path,body,query})
    if(url.hostname==='api.resend.com'){
      mail.push(body)
      return Response.json({id:'mail'},{status:state.delivery?200:500})
    }
    if(path==='coach_mail_gate')return Response.json(state.allow)
    if(path==='coach_begin_reset')return Response.json({id:accountId,email})
    if(path==='coach_activate_invite'){
      const a=state.account
      if(a?.status!=='invited'||a.invite_mode!==body.p_mode||a.invite_hash!==body.p_digest||Date.parse(a.invite_until)<=Date.now())return Response.json(null)
      Object.assign(a,{password_hash:body.p_hash,password_salt:body.p_salt,status:'active',invite_hash:null,invite_until:null,invite_mode:null,session_version:1})
      return Response.json(a.id)
    }
    if(path==='audit_logs'){
      if(body)audit.push(body)
      else assert.equal(query.get('details->>targetAccountId'),'eq.'+accountId)
      return Response.json(audit)
    }
    if(path==='training_groups')return Response.json([{id:'junior'}])
    if(path==='app_settings')return Response.json([])
    assert.equal(path,'coach_accounts')
    if(query.has('session_version'))return Response.json(query.get('session_version')==='eq.0'?[{id:admin}]:[])
    if(options.method==='POST') {
      if(state.account)return Response.json({}, {status:409})
      state.account={...body,id:accountId}
    }
    const a=state.account
    if(!a || (query.has('invite_hash') && query.get('invite_hash')!=='eq.'+a.invite_hash) ||
      (query.get('status')==='neq.invited' && a.status==='invited') ||
      (query.get('status')==='eq.invited' && a.status!=='invited'))return Response.json([])
    if(options.method==='PATCH')Object.assign(a,body)
    if(options.method==='DELETE')delete state.account
    const fields=query.get('select')
    return Response.json([!fields||fields==='*'?a:Object.fromEntries(fields.split(',').map(key=>[key,a[key]]))])
  }
  async function request(body,role='superadmin',session_version=0) {
    const headers=role?{'x-simkoll-code':createCoachToken({id:admin,role,display_name:'Sam',session_version})}:{}
    const result={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(data){this.data=data}}
    await handler({method:'POST',headers,body},result)
    return result
  }
  const token=()=>mail.at(-1).text.match(/https:\/\/simkoll\.test\/#coach-invite=([a-f0-9]{64})/)[1]
  return {request,token,mail,audit,calls,state}
}

test('Only active superadmins manage invitations, resets and account history',async t=>{
  const {request,mail,state}=fixture(t)
  for(const action of ['coach-invite','coach-reinvite','coach-revoke-invite','coach-admin-reset','coach-account-history']){
    for(const role of ['coach','head_coach',null])assert.equal((await request({...create,accountId,action},role)).code,403)
    assert.equal((await request({...create,accountId,action},'superadmin',1)).code,401)
  }
  for(const invalid of [{role:'superadmin'},{managedGroups:['unknown']},{email:'@invalid'},{mode:'temporary',temporaryPassword:'short'},{displayName:' '}])
    assert.equal((await request({...create,...invalid})).code,400)
  state.allow=false
  assert.equal((await request(create)).code,429)
  assert.equal(mail.length,0)
  assert.equal(state.account,undefined)
})

test('Email invite is single use. Replacement cancels its predecessor and administrative shortcuts cannot activate it',async t=>{
  const {request,mail,audit,state,token}=fixture(t)
  const sent=await request(create)
  assert.equal(sent.code,200)
  const first=token()
  assert.equal(state.account.email,email)
  assert.equal(state.account.invite_hash,tokenHash(first))
  assert.equal(state.account.status,'invited')
  assert.deepEqual(state.account.managed_groups,['junior'])
  assert.equal(state.account.navigation_assignment.coach.legends,true)
  assert.equal(state.account.navigation_assignment.coach.bad,undefined)
  assert.equal(state.account.navigation_assignment.coach.reports,false)
  assert.equal((await request(create)).code,409)
  assert.equal(mail.length,1)
  assert.equal((await request({action:'coach-approve',accountId,approved:true})).code,409)
  assert.equal((await request({action:'coach-set-role',accountId,role:'superadmin',approved:true})).code,409)
  assert.equal((await request({action:'coach-admin-reset',accountId})).code,409)
  const list=await request({action:'coach-list'})
  assert.doesNotMatch(JSON.stringify(list.data),/password|invite_hash|totp/)
  assert.equal((await request({action:'coach-reinvite',accountId,mode:'email'})).code,200)
  const next=token()
  assert.notEqual(first,next)
  const use=body=>request({...activate,token:next,...body},null)
  for(const invalid of [{token:first},{acceptedTerms:false},{password:'short'},{token:'invalid'}])assert.equal((await use(invalid)).code,400)
  assert.equal((await use()).code,200)
  assert.equal((await use()).code,400)
  assert.equal((await request({action:'coach-revoke-invite',accountId})).code,409)
  assert.equal((await request({action:'coach-admin-reset',accountId})).code,200)
  assert.match(mail.at(-1).text,/#coach-reset=/)
  const history=await request({action:'coach-account-history',accountId})
  assert.ok(history.data.events.some(e=>e.type==='coach_invite_activated'))
  for(const value of [first,next,activate.password,tokenHash(first),tokenHash(next)])assert.equal(JSON.stringify([sent,audit,history.data]).includes(value),false)
})

test('Temporary password cannot issue a session. Activation requires a new password and accepted terms',async t=>{
  const {request,mail,state,audit}=fixture(t)
  const result=await request({...create,role:'head_coach',mode:'temporary',temporaryPassword:secret})
  assert.equal(result.code,200)
  assert.equal(mail.length,0)
  assert.equal(state.account.role,'head_coach')
  assert.equal(await verifyCoachPassword(secret,state.account.password_salt,state.account.password_hash),true)
  const login=password=>request({action:'coach-login',email,password},null)
  const begin=await login(secret)
  assert.deepEqual(begin.data,{activationRequired:true})
  assert.equal(begin.headers['Set-Cookie'],undefined)
  assert.equal((await login('wrong-password')).code,401)
  const use=body=>request({...activate,email,temporaryPassword:secret,...body},null)
  for(const invalid of [{temporaryPassword:'wrong-password'},{password:secret},{acceptedTerms:false}])assert.equal((await use(invalid)).code,400)
  assert.equal((await use()).code,200)
  assert.equal((await login(secret)).code,401)
  const complete=await login(activate.password)
  assert.equal(complete.code,200)
  assert.equal(complete.data.accountRole,'head_coach')
  assert.ok(state.account.last_login_at)
  assert.equal(JSON.stringify([result,audit,state.account]).includes(secret),false)
})

test('Delivery errors, expired invitations and withdrawal leave the account inaccessible',async t=>{
  const {request,token,state}=fixture(t)
  state.delivery=false
  assert.ok((await request(create)).data.warning)
  assert.ok(Date.parse(state.account.invite_until)<=Date.now())
  assert.equal((await request({...activate,token:token()},null)).code,400)
  state.delivery=true
  await request({action:'coach-reinvite',accountId,mode:'email'})
  const link=token()
  assert.equal((await request({action:'coach-revoke-invite',accountId})).code,200)
  assert.equal(state.account,undefined)
  assert.equal((await request({...activate,token:link},null)).code,400)
})

const modulePath=process.env.SIMKOLL_PGLITE_MODULE
test('SQL 197–198 preserve existing users, restrict grants, enforce expiry and consume a single activation',{skip:!modulePath},async()=>{
  const {PGlite}=await import(modulePath)
  const db=new PGlite()
  const sql=name=>readFileSync(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8')
  try{
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create table public.swim_legends_players(id int); insert into public.swim_legends_players values(1);')
    for(const name of ['056_coach_accounts','057_coach_terms_acceptance','058_coach_personal_settings','070_head_coach_role','119_coach_password_recovery'])await db.exec(sql(name))
    await db.exec("insert into coach_accounts(email,display_name,password_hash,password_salt,status) values('old@example.org','Sam','x','y','active')")
    for(let i=0;i<2;i++)await db.exec(sql('197_swim_legends_practice_sharing')+sql('198_coach_invitations'))
    const one=async query=>(await db.query(query)).rows[0]
    assert.equal((await one('select club_practice from swim_legends_players')).club_practice,false)
    assert.equal((await one('select status from coach_accounts')).status,'active')
    assert.deepEqual(await one("select has_table_privilege('anon','coach_accounts','select') as read, has_function_privilege('authenticated','coach_activate_invite(text,text,text,text,text)','execute') as exec"),{read:false,exec:false})
    await db.exec("set role service_role; insert into coach_accounts(email,display_name,password_hash,password_salt,status,invite_hash,invite_until,invite_mode) values('new@example.org','Alex','x','y','invited',repeat('a',64),now()-interval '1 hour','temporary')")
    const run=mode=>one("select coach_activate_invite(repeat('a',64),'"+mode+"',repeat('b',128),repeat('c',32),'1.0') as id")
    assert.equal((await run('temporary')).id,null)
    await assert.rejects(db.exec("update coach_accounts set status='active' where status='invited'"))
    await db.exec("update coach_accounts set invite_until=now()+interval '1 hour' where status='invited'")
    assert.equal((await run('email')).id,null)
    assert.ok((await run('temporary')).id)
    assert.equal((await run('temporary')).id,null)
    assert.deepEqual(await one("select status,session_version,invite_hash,terms_version,terms_accepted_at is not null as accepted from coach_accounts where email='new@example.org'"),
      {status:'active',session_version:1,invite_hash:null,terms_version:'1.0',accepted:true})
  }finally{await db.close()}
})
