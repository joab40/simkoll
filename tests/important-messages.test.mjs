import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const uuid = n => '11111111-1111-4111-8111-' + String(n).padStart(12,'0')
const [a,b,c,dm,post,album] = [1,2,3,4,5,6].map(uuid)

for (const baseline of ['176', 'partial 177', '177']) test(`SQL 178 after ${baseline} preserves data, captures recipients and checks current access`, {skip:!process.env.SIMKOLL_PGLITE_MODULE}, async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  const sql=name=>readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8')
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table profiles(id uuid primary key,active boolean default true,approval_status text default 'approved',
      training_group text, display_name text, emoji text, is_test_profile boolean default false);
    create table app_settings(setting_key text,setting_value jsonb);
    insert into app_settings values ('webapp','{"openChat":{"enabled":true}}');
    create table open_chat_messages(id uuid primary key,sender_role text,sender_profile_id uuid,visibility text,target_groups text[],content text,image_count smallint default 0,
      deleted_at timestamptz, created_at timestamptz default now());`)
  for (const migration of ['016_private_messages','101_private_chat_replies','175_coach_info_albums','176_private_message_albums']) await db.exec(await sql(migration))
  await db.exec(`insert into open_chat_messages(id,sender_role,visibility,content) values ('${uuid(20)}','coach','group','Äldre meddelande')`)
  if (baseline === 'partial 177') {
    await db.exec('alter table open_chat_messages add column important boolean not null default false')
  }
  if (baseline === '177') {
    await db.exec(await sql('177_important_messages'))
    await db.exec(await sql('177_important_messages'))
    await db.exec(`insert into profiles(id,training_group,display_name) values ('${uuid(21)}','red','Test');
      insert into open_chat_messages(id,sender_role,visibility,content,important) values ('${uuid(22)}','coach','group','Tidigare krav',true);
      select confirm_important_message('${uuid(21)}','group','${uuid(22)}');`)
  }
  await db.exec(await sql('178_optional_message_confirmation'))
  const one=async (q,params=[]) => (await db.query(q,params)).rows[0]
  assert.deepEqual(await one('select content, important, requires_confirmation from open_chat_messages where id=$1',[uuid(20)]),
    {content:'Äldre meddelande',important:false,requires_confirmation:false})
  for (const name of ['publish_coach_info_album','publish_private_message_album']) {
    assert.equal((await one("select count(*)::int as n from pg_proc where pronamespace='public'::regnamespace and proname=$1",[name])).n,1)
  }
  if (baseline === '177') {
    assert.deepEqual(await one(`select requires_confirmation, confirmed_at is not null as confirmed
      from open_chat_messages join message_confirmations on group_id=id where id=$1`,[uuid(22)]),
      {requires_confirmation:true,confirmed:true})
    await db.exec(`update profiles set active=false where id='${uuid(21)}'`)
  }
  const inbox=async id=>(await one('select important_message_inbox($1) as data',[id])).data
  const confirm=async (id,kind,msg)=>(await one('select confirm_important_message($1,$2,$3) as ok',[id,kind,msg])).ok
  const details=(kind,id,groups=null)=>one('select * from important_message_details($1,$2,$3)',[kind,id,groups])
  await db.exec(`grant all on profiles,app_settings,open_chat_messages,private_messages to service_role;
    set role authenticated`)
  await assert.rejects(inbox(a),{code:'42501'})
  await assert.rejects(details('group',post),{code:'42501'})
  await assert.rejects(confirm(b,'private',dm),{code:'42501'})
  await db.exec(`set role service_role;
    insert into profiles(id,training_group,display_name) values ('${a}','black','Ada'), ('${b}','orange','Bo'), ('${c}','black','Charlie');
    insert into open_chat_messages(id,sender_role,visibility,target_groups,content,important,requires_confirmation)
      values ('${post}','coach','group',array['black'],'Samling',true,true), ('${uuid(10)}','coach','group',null,'Normal',false,false),
      ('${uuid(11)}','coach','group',null,'Viktigt',true,false);
    insert into coach_info_uploads(id,owner_key,image_count,uploaded) values ('${dm}','private:coach',1,1);
    select * from publish_private_message_album('${dm}','private:coach',1,'Privat','${b}',null,true,true);`)
  await db.exec(`insert into coach_info_uploads(id,owner_key,image_count,uploaded) values ('${uuid(12)}','private:coach',1,1);
    select * from publish_private_message_album('${uuid(12)}','private:coach',1,'Privat','${b}',null,true);
    reset role;`)
  await db.exec(await sql('178_optional_message_confirmation'))
  await db.exec('set role service_role')
  assert.equal(await confirm(a,'group',uuid(11)),false)
  assert.equal(await details('private',uuid(12)),undefined)
  await assert.rejects(db.exec(`insert into open_chat_messages(id,sender_role,visibility,requires_confirmation)
    values ('${uuid(13)}','coach','group',true)`),{code:'23514'})
  assert.deepEqual((await inbox(a)).pending.map(r=>r.id),[post])
  const privateList=(await inbox(b)).pending
  assert.deepEqual(privateList.map(r=>r.id),[dm])
  assert.equal(privateList[0].thread.id,b)
  assert.equal(await confirm(a,'private',dm),false)
  assert.equal(await confirm(b,'group',post),false)
  assert.equal(await confirm(a,'group',uuid(10)),false)
  assert.equal((await details('group',post)).recipient_count,2)
  assert.equal(await confirm(a,'group',post),true)
  assert.equal(await confirm(a,'group',post),true)
  assert.deepEqual(await inbox(a),{confirmed:['group:'+post],pending:[]})
  assert.deepEqual((await details('group',post)).missing.map(p=>p.id),[c])
  assert.equal(await details('group',null,['orange']),undefined)
  await db.exec(`update profiles set training_group='black' where id='${b}';
    update profiles set training_group='orange' where id='${c}';`)
  assert.equal(await confirm(b,'group',post),false)
  assert.equal(await confirm(c,'group',post),false)
  assert.equal((await details('group',post)).recipient_count,1)
  await db.exec(`insert into coach_info_uploads(id,owner_key,image_count,uploaded) values ('${album}','coach',24,24);
    select * from publish_coach_info_album('${album}','coach',24,'Album',null,true,true);`)
  assert.equal((await details('group',null,['orange'])).message_id,album)
  assert.equal((await inbox(a)).pending[0].imageCount,24)
  await db.exec(`update open_chat_messages set deleted_at=now() where id='${album}'`)
  assert.equal(await confirm(c,'group',album),false)
  await db.exec("update app_settings set setting_value='{}'")
  assert.deepEqual((await inbox(a)).confirmed,[])
  assert.equal(await confirm(b,'private',dm),true)
  assert.equal((await details('private',dm)).confirmed_count,1)
  await db.exec('delete from private_messages')
  assert.deepEqual(await inbox(b),{pending:[],confirmed:[]})
})

import { coachRequest, coachHelp, confirmationAnswer } from '../src/coach-briefing.js'
import { assistantChatFaq } from '../server/assistant-chat.js'
import { featureFaqFor } from '../shared/feature-faq.js'

test('coach assistant separates help from current confirmation data, and FAQ explains explicit acknowledgement',()=>{
  assert.equal(coachRequest('Vad gör Viktig notis?'),'importantHelp')
  assert.equal(coachRequest('Hur ser jag vilka som har bekräftat meddelandet?'),'importantHelp')
  const help=coachHelp('importantHelp',false)
  assert.equal(coachRequest('Hur fungerar Kräv bekräftelse?'),'importantHelp')
  assert.match(help.text,/Kräv bekräftelse/)
  assert.match(help.text,/Visa bekräftelser/)
  assert.equal(coachRequest('Vilka?',help),'confirmations')
  assert.equal(coachRequest('Vilka har ännu inte bekräftat det senaste viktiga meddelandet?'),'confirmations')
  assert.equal(coachRequest('Vilka har inte bekräftat?'),'confirmations')
  assert.notEqual(coachRequest('Vilka har bekräftat tävlingsanmälan?'),'confirmations')
  assert.notEqual(coachRequest('Vilka har bekräftat mitt privata meddelande?'),'confirmations')
  const answer=confirmationAnswer({confirmedCount:1,recipientCount:2,sentAt:'2026-01-10T10:00:00Z',missing:[{displayName:'Ada'}]})
  assert.match(answer.text,/1 av 2.*\nVäntar på Ada/)
  assert.match(assistantChatFaq('coach','Hur fungerar Viktig notis?'),/Visa bekräftelser/)
  const entry=featureFaqFor('swimmer').find(row=>row.id==='important-messages')
  assert.match(entry.answer.join(' '),/Jag har läst och förstått/)
  assert.doesNotMatch(entry.answer.join(' '),/Visa bekräftelser/)
})

test('only coaches can read missing names, the signed-in swimmer can only acknowledge for themself',async t=>{
  process.env.SUPABASE_URL='https://test.invalid'
  process.env.SUPABASE_SECRET_KEY='demo'
  const { handleMessageConfirmations }=await import('../server/message-confirmations.js')
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const table=new URL(url).pathname.split('/').pop()
    if(table==='profile_sessions') return Response.json([{profile_id:a}])
    if(table==='profiles') return Response.json([{id:a}])
    const body=JSON.parse(options.body)
    calls.push({table,body})
    if(table==='confirm_important_message')return Response.json(body.p_id===post)
    if(table==='important_message_inbox')return Response.json({pending:[],confirmed:[]})
    if(table==='important_message_details')return Response.json([{recipient_count:2,confirmed_count:1,missing:[{id:c,displayName:'Charlie',secret:123}]}])
    throw new Error(table)
  })
  async function call(role,query,body) {
    const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data}}
    await handleMessageConfirmations({method:body?'POST':'GET',headers:{cookie:'simkoll_session=test'},query,body},res,role)
    return res
  }
  const query={confirmationDetails:post,kind:'group'}
  const body={action:'confirm-important-message',messageId:post,kind:'group',profileId:b}
  assert.equal((await call('swimmer',query)).code,403)
  assert.equal((await call('coach',{},body)).code,403)
  assert.equal((await call('coach',{importantMessages:'true'})).code,403)
  assert.equal((await call('swimmer',{}, {...body,kind:'bad'})).code,400)
  assert.equal(calls.length,0)
  assert.equal((await call('swimmer',{},body)).code,200)
  assert.deepEqual(calls.at(-1).body,{p_profile:a,p_kind:'group',p_id:post})
  assert.equal((await call('swimmer',{}, {...body,messageId:dm})).code,404)
  assert.equal((await call('swimmer',{importantMessages:'true',profileId:b})).code,200)
  assert.deepEqual(calls.at(-1).body,{p_profile:a})
  const details=await call('coach',query)
  assert.equal(details.data.missing[0].displayName,'Charlie')
  assert(!JSON.stringify(details.data).includes('secret'))
  const latest={...query,confirmationDetails:'latest',groups:'black,junior'}
  assert.equal((await call('coach',latest)).code,200)
  assert.deepEqual(calls.at(-1).body,{p_kind:'group',p_id:null,p_groups:['black','junior']})
  assert.equal((await call('coach',{...latest,kind:'private'})).code,400)
  assert.equal((await call('coach',{...latest,groups:''})).code,400)
})
