import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {hashToken} from '../server/profile-auth.js'
import {evaluationQuestions,evaluationForms} from '../shared/evaluation.js'

test('Simkoll evaluation with separate tickets, usage and counters',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  const sql=await readFile(new URL('../supabase/migrations/208_simkoll_evaluation.sql',import.meta.url),'utf8')
  const admin=randomUUID(),coach=randomUUID(),swimmers=Array.from({length:11},()=>randomUUID())
  const query=async (sql,args=[]) => (await db.query(sql,args)).rows
  const run=async (action,{who=admin,ver=2,id=null,data={}}={})=>{
    const token=Number.isInteger(who)
    const [row]=await query('select public.simkoll_evaluation($1,$2,$3,$4,$5,$6) as result',
      [action,token?hashToken('test'+who):null,token?null:who,ver,id,JSON.stringify(data)])
    return row.result
  }
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create table profiles(id uuid primary key,active boolean,approval_status text,is_test_profile boolean,training_group text);
      create table training_groups(id text primary key,name text,active boolean);
      insert into training_groups values ('one','Grupp 1',true),('two','Grupp 2',true),('three','Avslutad',false);
      create table profile_daily_activity(profile_id uuid,activity_date date);
      create table responses(profile_id uuid,activity_date date,day_type text,competition boolean);
      create table planned_training_sessions(profile_id uuid,planned_date date);
      create table coach_accounts(id uuid primary key,status text default 'active',role text,session_version integer default 2,linked_profile_id uuid);
      insert into coach_accounts(id,role,linked_profile_id) values ('${admin}','superadmin','${swimmers[8]}'),('${coach}','head_coach',null);`)
    for(const [i,id] of swimmers.entries()){
      await query('insert into profiles values($1,$2,$3,$4,$5)',[id,i!==6,i===7?'pending':'approved',i===9,i===10?'other':i<3?'one':'two'])
      await query("insert into responses values ($1,'2025-02-01','after',false),($1,'2025-02-01','after',true),($1,'2025-02-01','before',false)",[id])
      await query("insert into planned_training_sessions values ($1,'2025-02-01')",[id])
      await query("insert into profile_daily_activity values ($1,'2025-01-03'),($1,'2024-12-29')",[id])
    }
    await db.exec(sql)
    const initial=await run('manage')
    const codes=Array.from({length:10},(_,i)=>hashToken('test'+i))
    const data={from:'2025-01-01',to:'2025-02-28',until:initial.today,groups:['one','two'],tickets:{swimmer:codes.slice(0,6),coach:codes.slice(6)}}
    await t.test('installation starts closed, no accounts required, administrative actions protected',async()=>{
      assert.deepEqual(initial.rounds,[])
      assert.equal(initial.groups.length,2)
      assert.deepEqual(await run('status',{who:null}),{open:false})
      await assert.rejects(run('redeem',{who:0}),/ticket/)
      for(const who of [coach,0,null])for(const action of ['manage','report','comments','open','close','purge','notes'])await assert.rejects(run(action,{who,data}),/forbidden/)
      await assert.rejects(run('manage',{ver:1}),/forbidden/)
      await assert.rejects(run('open',{data:{...data,groups:['three']}}),/group/)
      await assert.rejects(run('open',{data:{...data,tickets:{}}}),/ticket/)
      await db.exec('set role anon')
      await assert.rejects(query('select * from evaluation_participants'),/denied/)
      await assert.rejects(run('open',{data}),/denied/)
      await db.exec('reset role; set role service_role')
      await assert.rejects(query('select * from evaluation_comments'),/denied/)
      await db.exec('reset role')
    })
    const {id}=await run('open',{data})
    const ballot={1:5,2:[2,4],3:[3],4:4,5:4,19:3,20:[2,3,6],21:'Ett exempel',22:'Ett förslag'}
    const submit=(who,answers=ballot)=>run('submit',{who,id,data:answers})
    await t.test('tickets are role-bound, validated, single use and counters private while open',async()=>{
      await db.exec(sql)
      await assert.rejects(run('open',{data,id}),/conflict/)
      await db.exec("update profiles set active=false")
      assert.deepEqual(await run('status',{who:null}),{open:true})
      await assert.rejects(submit(11),/forbidden/)
      const invite=(await run('redeem',{who:0})).invitation
      assert.equal(invite.id,id);assert.equal(invite.role,'swimmer')
      assert.equal((await run('redeem',{who:6})).invitation.role,'coach')
      for(const action of ['report','comments','notes','purge'])await assert.rejects(run(action,{id}),/still open/)
      for(const answers of [{},{1:1,19:5},{1:1,19:1,2:6},{1:0,19:1,2:[2]},{1:1,19:1,23:'x'.repeat(401)},
        ...[[1,2,3,4],[1,1],[10,1],[11],[]].map(values=>({...ballot,20:values}))]) await assert.rejects(submit(0,answers))
      assert.equal((await run('redeem',{who:0})).invitation.id,id)
      const attempts=await Promise.all([submit(0),submit(0)])
      assert.equal(attempts.filter(x=>x.already).length,1)
      await assert.rejects(run('redeem',{who:0}),/ticket/)
      const live=(await run('manage')).rounds[0]
      assert.deepEqual(live.swimmer,{total:6,received:1})
      assert(!JSON.stringify(live).includes('förslag'))
      assert(!('counts' in live||'usage' in live))
    })
    await t.test('closed report suppresses small samples per item, keeps separate usage snapshot and notes',async()=>{
      for(let who=1;who<5;who++)await submit(who,{...ballot,5:who===1?5:1})
      await submit(5,{1:0,3:[10],19:3})
      const options=Object.fromEntries(evaluationQuestions('coach').filter(q=>q.options).map(q=>[q.id,q.multiple?[10]:q.options.length-1]))
      await submit(6,{...options,4:2,21:'En kommentar'})
      await submit(7,{1:2,4:3,19:4,20:[1,2,3]})
      await submit(8,{1:3,4:5,19:3})
      await run('close',{id})
      assert.deepEqual(await run('status'),{open:false})
      await assert.rejects(submit(9),/closed/)
      assert.deepEqual(await query('select * from evaluation_participants'),[])
      const report=await run('report',{id})
      assert.deepEqual(report.counts.swimmer,{1:{0:1,5:5},2:{base:5,2:5,4:5},3:{base:6,3:5,10:1},4:{4:5},19:{3:6},20:{base:5,2:5,3:5,6:5}})
      assert.deepEqual(report.counts.coach,{1:{6:1,2:1,3:1},19:{3:1,4:2}})
      assert.deepEqual(report.usage,{groups:2,profiles:6,active:6,first:6,last:0,reports:6,reporters:6,planners:6})
      assert(!JSON.stringify(report).includes('förslag'))
      const {comments}=await run('comments',{id})
      assert.equal(comments.length,11)
      assert(comments.every(c=>Object.keys(c).length===3))
      assert.deepEqual((await query("select column_name from information_schema.columns where table_name='evaluation_comments'")).map(x=>x.column_name).sort(),['audience','body','id','question','round_id'])
      const notes={benefit:'En sammanfattning'}
      await run('notes',{id,data:{revision:0,notes}})
      await assert.rejects(run('notes',{id,data:{revision:0,notes}}),/conflict/)
      assert.deepEqual((await run('report',{id})).notes,notes)
      await run('purge',{id})
      assert.deepEqual((await run('comments',{id})).comments,[])
      assert.deepEqual((await run('report',{id})).counts,report.counts)
    })
    await t.test('new survey is independent and expiry closes it without an administrator',async()=>{
      await assert.rejects(run('open',{data}),/conflict/)
      const second=await run('open',{id,data})
      assert.notEqual(second.id,id)
      assert.equal((await run('redeem',{who:0})).invitation.id,second.id)
      await run('submit',{id:second.id,who:6,data:ballot})
      await query("update evaluation_rounds set opened_on=opened_on-2,until_date=until_date-1 where id=$1",[second.id])
      await assert.rejects(run('submit',{id:second.id,who:0,data:ballot}),/closed/)
      assert.deepEqual(await run('status',{who:0}),{open:false})
      assert.deepEqual((await run('report',second)).counts,{})
      assert.equal((await run('report',second)).usage,null)
      assert.deepEqual((await run('comments',second)).comments,[])
      assert.equal((await run('manage')).rounds[1].swimmer.received,6)
    })
    // Upgrade an installation with two existing paper surveys and no open round.
    const migration=await readFile(new URL('../supabase/migrations/209_simkoll_evaluation_invitations.sql',import.meta.url),'utf8')
    const third=randomUUID()
    await db.exec(`alter table profiles add column display_name text default 'Simmare';
      update profiles set active=true;
      alter table coach_accounts add column display_name text default 'Tränare';
      insert into coach_accounts(id,role) values ('${third}','coach');
      create table profile_sessions(profile_id uuid,token_hash text,expires_at timestamptz);
      insert into profile_sessions select id,id::text,now()+interval '1 day' from profiles;`)
    const delivery=async (action,{who=admin,ver=2,id=null,data={},session=null}={})=>
      (await query('select public.simkoll_evaluation_delivery($1,$2,$3,$4,$5,$6) as result',
        [action,session,session?null:who,ver,id,JSON.stringify(data)]))[0].result
    const invite=async i=>(await delivery('invitation',{session:swimmers[i]})).invitation
    const template={title:'Första testet',forms:evaluationForms()}
    const trial={...template,confirm:true,ids:[swimmers[9],swimmers[8]]}
    const targets={swimmer:swimmers.slice(0,5),coach:[admin,coach,third]}
    const campaign={...template,targets,confirm:true,usage:true,from:data.from,to:data.to,until:initial.today}
    const previous=(await run('manage')).rounds[0].id
    await db.exec(migration)
    await t.test('209 upgrade and tests stay closed, require an active superadmin and accept only test or own linked accounts',async()=>{
      assert.deepEqual((await delivery('manage')).rounds.map(r=>r.id),[previous,id])
      for(const action of ['recipients','manage','send-test','stop-test','save-template','open-selected','delete']){
        await assert.rejects(delivery(action,{who:coach}),/forbidden/)
        await assert.rejects(delivery(action,{ver:1}),/forbidden/)
      }
      await db.exec('set role anon')
      await assert.rejects(delivery('invitation',{session:swimmers[0]}),/denied/)
      await db.exec('reset role; set role service_role')
      await assert.rejects(query('select * from evaluation_recipients'),/denied/)
      await assert.rejects(query('select * from evaluation_tests'),/denied/)
      await assert.rejects(query('select * from simkoll_evaluation_people(null)'),/denied/)
      await db.exec('reset role')
      const people=(await delivery('recipients')).people
      assert.equal(people.filter(p=>p.role==='test').length,2)
      assert(!people.some(p=>p.id===swimmers[7]))
      for (const ids of [[],[swimmers[0]],[swimmers[9],swimmers[9]],[swimmers[7]]])
        await assert.rejects(delivery('send-test',{data:{...trial,ids}}),/test accounts/)
      assert.equal((await delivery('manage')).template,null)
      await delivery('send-test',{data:trial})
      const test=await invite(9)
      assert(test.test && !test.ticket && (await invite(8)).test)
      assert.deepEqual(test.questions,template.forms.swimmer)
      assert(!await invite(0))
      assert.deepEqual((await delivery('manage')).template,template)
      await query('update evaluation_tests set until_date=until_date-7')
      assert(!await invite(9))
      assert.equal((await delivery('manage')).testing,0)
      await delivery('send-test',{data:trial})
      assert.notEqual((await invite(9)).id,test.id)
      await delivery('stop-test',{data:{confirm:true,ids:trial.ids}})
      assert(!await invite(9))
      assert.equal((await delivery('manage')).rounds.length,2)
      assert.deepEqual(await run('status'),{open:false})
    })
    await t.test('app invitation, one vote per recipient, role and snapshot, copying and guarded deletion',async()=>{
      const open=(data,id=previous)=>delivery('open-selected',{data,id})
      for(const swimmer of [[],targets.swimmer.slice(1),[...targets.swimmer,swimmers[8]],[...targets.swimmer,swimmers[9]],
        [...targets.swimmer,swimmers[1]],[...targets.swimmer,swimmers[7]]])
        await assert.rejects(open({...campaign,targets:{swimmer,coach:[]}}),/empty|recipients/)
      await assert.rejects(open({...campaign,confirm:false}),/confirm/)
      await assert.rejects(open({...campaign,forms:{}}),/questions/)
      const first=await open(campaign)
      await db.exec(migration)
      await assert.rejects(open(campaign,first.id),/conflict/)
      const meta=(await delivery('manage')).rounds[0]
      assert.deepEqual(meta.forms,template.forms)
      assert.equal(meta.swimmer.total,5)
      assert(!JSON.stringify(meta).includes(swimmers[0]))
      assert.deepEqual(await delivery('status'),{open:false})
      assert.deepEqual(await delivery('invitation',{session:swimmers[6]}),{})
      assert.deepEqual(await delivery('invitation',{session:'expired'}),{})
      await query("update profile_sessions set expires_at=now()-interval '1 day' where profile_id=$1",[swimmers[3]])
      assert(!await invite(3))
      await query("update profile_sessions set expires_at=now()+interval '1 day' where profile_id=$1",[swimmers[3]])
      await query('update profiles set active=false where id=$1',[swimmers[3]])
      assert(!await invite(3))
      await query('update profiles set active=true where id=$1',[swimmers[3]])
      assert.deepEqual(await delivery('invitation',{who:admin,ver:1}),{})
      const selected=(await delivery('recipients',first)).people
      assert.equal(selected.filter(p=>p.selected).length,8)
      const enter=async (input,id=first.id)=>(await query("select public.simkoll_evaluation('submit',$1,null,null,$2,$3) as result",
        [hashToken(input.ticket),id,JSON.stringify(ballot)]))[0].result
      const firstTicket=await invite(0)
      await delivery('send-test',{data:trial})
      assert((await invite(8)).test)
      assert.equal((await invite(0)).ticket,firstTicket.ticket)
      assert.equal((await delivery('manage')).rounds[0].swimmer.received,0)
      await delivery('stop-test',{data:{confirm:true,ids:trial.ids}})
      for (let i=0;i<5;i++){
        const card=await invite(i)
        assert.equal(card.id,first.id)
        assert.equal(card.role,'swimmer')
        assert((await enter(card)).submitted)
        assert((await enter(card)).already)
        assert(!await invite(i))
      }
      for(const who of targets.coach){
        const {invitation}=await delivery('invitation',{who})
        assert.equal(invitation.role,'coach')
        assert.deepEqual(invitation.questions,template.forms.coach)
        assert((await enter(invitation)).submitted)
      }
      assert.deepEqual((await delivery('recipients',first)).people,selected)
      const removal={id:first.id,data:{seq:meta.seq,confirm:true,revision:0}}
      await assert.rejects(delivery('delete',removal),/conflict/)
      await run('close',first)
      assert.equal((await query('select invitation_key from evaluation_rounds where id=$1',[first.id]))[0].invitation_key,null)
      const report=await run('report',first)
      assert.equal(report.usage.profiles,5)
      assert.equal(report.counts.swimmer[1][5],5)
      assert.equal(report.counts.coach[1][5],3)
      const forms=evaluationForms()
      forms.swimmer[7]='Förstår jag min träning?'
      const next=await open({...campaign,forms,targets:{swimmer:targets.swimmer,coach:[]}},first.id)
      assert.deepEqual((await invite(0)).questions,forms.swimmer)
      assert(!((await delivery('invitation',{who:coach})).invitation))
      await assert.rejects(enter(firstTicket,next.id),/forbidden/)
      const copy=await delivery('manage')
      assert.equal(copy.rounds[0].swimmer.received,0)
      assert.deepEqual(copy.rounds[1].forms,template.forms)
      assert.deepEqual(await run('report',first),report)
      for (const patch of [{seq:meta.seq+1},{confirm:false},{revision:1}]){
        await assert.rejects(delivery('delete',{...removal,data:{...removal.data,...patch}}),/conflict/)
      }
      await delivery('delete',removal)
      for(const table of ['evaluation_recipients','evaluation_counts','evaluation_comments','evaluation_participants'])
        assert.deepEqual(await query('select * from '+table+' where round_id=$1',[first.id]),[])
      await assert.rejects(run('report',first),/unknown round/)
      assert.equal((await invite(0)).id,next.id)
      await query('update evaluation_rounds set opened_on=opened_on-2,until_date=until_date-1 where id=$1',[next.id])
      assert(!await invite(0))
      assert((await delivery('manage')).rounds[0].closed)
      const paper=await run('open',{id:next.id,data})
      assert.deepEqual(await delivery('invitation',{session:swimmers[0]}),{paper:true})
      assert.deepEqual(await delivery('status'),{open:true})
      await run('close',paper)
    })
    const updateApp=await readFile(new URL('../supabase/migrations/211_evaluation_module_and_session_reminders.sql',import.meta.url),'utf8')
    const fixScope=await readFile(new URL('../supabase/migrations/212_evaluation_scope_change.sql',import.meta.url),'utf8')
    await db.exec(await readFile(new URL('../supabase/migrations/034_development_talk_global.sql',import.meta.url),'utf8'))
    await db.exec(`grant select,insert,update on public.app_settings to service_role;
      create table training_reminder_deliveries(profile_id uuid,reminder_date date,reminder_kind text,primary key(profile_id,reminder_date));
      create table point_events(profile_id uuid,event_type text,source_key text);
      alter table responses add column id uuid default gen_random_uuid(), add column session_slot text,
        add column scheduled_session jsonb, add column workout_reference text, add column activity_type text, add column created_at timestamptz;
      create table daily_workouts(id uuid primary key,workout_date date,duration_minutes int);
      create table training_plans(id uuid primary key,plan_date date,activity_type text,target_groups text[],duration_minutes int,
        calendar_link jsonb,time_of_day text,source_workout_id uuid,hidden_from_weekly_planning boolean default false);`)
    await db.exec(updateApp)
    await db.exec(updateApp)
    const app=async (action,{who=admin,ver=2,id=null,data={},session=null,sign=false,owner=null}={})=>
      (await query('select public.simkoll_evaluation_app($1,$2,$3,$4,$5,$6,$7,$8) as result',
        [action,session,session?null:who,ver,id,JSON.stringify(data),sign,owner]))[0].result
    // Mirror saveClubModule's PostgREST merge, without direct access to the private evaluation tables.
    async function scope(value) {
      await db.exec('set role service_role')
      try {
        await query(`insert into public.app_settings(setting_key,setting_value,updated_at)
          values ('module_evaluation',$1,now()) on conflict (setting_key) do update
          set setting_key=excluded.setting_key,setting_value=excluded.setting_value,updated_at=excluded.updated_at`,[value])
      } finally { await db.exec('reset role') }
    }
    const card=async index=>(await app('invitation',{session:swimmers[index]})).invitation
    await t.test('212 keeps the closed archive accessible and invalidates only live tests on a real scope change',async()=>{
      const archive=await app('manage')
      await db.exec(fixScope)
      const groups={scope:'groups',groupIds:['one','two']}
      await scope(groups)
      assert.deepEqual((await app('manage')).rounds,archive.rounds)
      assert.equal(await card(0),undefined)
      await app('send-test',{data:{...trial,ids:[swimmers[0],swimmers[3]]}})
      await db.exec(fixScope)
      assert.equal((await card(0)).test,true)
      await query(`update public.evaluation_tests set until_date=(now() at time zone 'Europe/Stockholm')::date
        - case when profile_id=$1 then 1 else 0 end where profile_id in ($1,$2)`,[swimmers[3],swimmers[0]])
      await scope(groups)
      assert.equal((await card(0)).test,true)
      await scope({scope:'off',groupIds:[]})
      assert.deepEqual(await query('select profile_id from public.evaluation_tests'),[{profile_id:swimmers[3]}])
      const after=await app('manage')
      assert.deepEqual(after.rounds,archive.rounds)
      assert.deepEqual(after.tests,[])
      assert.deepEqual(await query('select profile_id from public.evaluation_tests'),[])
    })
    await t.test('211 defaults off, scoped test for 1–3 real swimmers, removal and no live collection', async()=>{
      const archive=await app('manage')
      assert.equal(archive.moduleReady,true)
      assert(archive.rounds.every(r=>r.closed))
      assert.equal(await card(0),undefined)
      await assert.rejects(app('recipients'),/disabled/)
      await assert.rejects(app('send-test',{data:trial}),/disabled/)
      await assert.rejects(app('open-selected',{data:campaign,id:archive.rounds[0].id}),/disabled/)
      await scope({scope:'groups',groupIds:['one']})
      await assert.rejects(app('send-test',{data:trial,who:coach}),/forbidden/)
      assert.equal((await app('recipients')).people.filter(p=>p.role==='swimmer').length,3)
      await assert.rejects(app('open-selected',{data:campaign,id:archive.rounds[0].id}),/group/)
      for (const ids of [[],[swimmers[3]],swimmers.slice(0,4),[swimmers[0],swimmers[0]],[admin]]) {
        await assert.rejects(app('send-test',{data:{...trial,ids}}),/test recipients/)
      }
      const ids=swimmers.slice(0,3)
      await app('send-test',{data:{...trial,ids}})
      const {tests,rounds}=await app('manage')
      assert.deepEqual(rounds,archive.rounds)
      assert.equal(tests.length,3)
      for (const i of [0,1,2]) {
        assert.equal((await card(i)).test,true)
        assert.equal((await card(i)).ticket,undefined)
      }
      assert.equal(await card(3),undefined)
      await assert.rejects(app('send-test',{data:{...trial,ids:[swimmers[0]]}}),/already running/)
      await app('stop-test',{data:{ids:tests.map(t=>t.id),confirm:true}})
      assert.equal(await card(0),undefined)
      assert.deepEqual((await app('manage')).tests,[])
      await scope({scope:'all',groupIds:[]})
      await app('send-test',{data:{...trial,ids:[swimmers[9]]}})
      assert.equal((await card(9)).test,true)
      await scope({scope:'off'})
      assert.equal(await card(9),undefined)
      assert.deepEqual((await app('manage')).tests,[])
    })
    await t.test('211 two groups, anonymous by default, verified signed comments only, no leakage to report', async()=>{
      await scope({scope:'groups',groupIds:['one','two']})
      const prior=(await app('manage')).rounds[0]
      const {id}=await app('open-selected',{data:campaign,id:prior.id})
      assert.equal(await card(5),undefined)
      await assert.rejects(scope({scope:'off'}),/close evaluation first/)
      const first=await card(0)
      const signed={id,session:hashToken(first.ticket),data:{1:1,19:2,22:'Tack!'},sign:true}
      await assert.rejects(app('submit',{...signed,owner:swimmers[1]}),/missing signature/)
      await app('submit',{...signed,owner:swimmers[0]})
      assert((await app('submit',{...signed,owner:swimmers[0]})).already)
      assert.equal(await card(0),undefined)
      for(const i of [1,2,3,4]){
        const token=hashToken((await card(i)).ticket)
        await app('submit',{id,session:token,data:{1:1,19:2,...(i===1?{22:'Anonym text'}:{})}})
      }
      await assert.rejects(app('comments',{id}),/still open/)
      await app('close',{id})
      await scope({scope:'off'})
      const {comments}=await app('comments',{id})
      assert.equal(comments.length,2)
      assert.equal(comments.find(c=>c.text==='Tack!').author,'Simmare')
      assert.deepEqual(comments.find(c=>c.text==='Anonym text'),{text:'Anonym text',role:'swimmer',question:22})
      const report=await app('report',{id})
      assert(!JSON.stringify(report).includes('Tack!'))
      assert(!JSON.stringify(report).includes('Simmare'))
      assert.equal(report.counts.swimmer[1][1],5)
      const round=(await app('manage')).rounds[0]
      await app('delete',{id,data:{seq:round.seq,revision:0,confirm:true}})
      assert.equal((await app('manage')).rounds[0].id,prior.id)
      await db.exec('set role anon')
      await assert.rejects(app('manage'),/denied/)
      await db.exec('reset role')
    })
    await t.test('211 09:00+90 and 17:00+120, separate reminders, no replay or nag after anonymous feedback',async()=>{
      const who=swimmers[0], gym=randomUUID(), pool=randomUUID(), workout=randomUUID()
      const due=async stamp=>(await query('select session_slot from simkoll_due_training_feedback($1)',[stamp])).map(row=>row.session_slot)
      const at=time=>due('2026-12-28 '+time+'+01')
      await db.exec(`insert into daily_workouts values ('${workout}','2026-12-28',100);
        insert into training_plans(id,plan_date,activity_type,target_groups,duration_minutes,calendar_link,time_of_day,source_workout_id) values
          ('${gym}','2026-12-28','strength','{one}',60,'{"mode":"linked","time":"09:00","durationMinutes":90}','morning',null),
          ('${pool}','2026-12-28','swim','{one}',120,'{"mode":"linked","time":"17:00"}','afternoon','${workout}');
        insert into responses(profile_id,activity_date,day_type,session_slot,activity_type,workout_reference,created_at) values
          ('${who}','2026-12-28','before','strength','strength','plan:${gym}','2026-12-28 07:04+01'),
          ('${who}','2026-12-28','before','afternoon_swim','swim','workout:${workout}','2026-12-28 08:04+01');`)
      assert.deepEqual(await at('10:30'),[])
      assert.deepEqual(await at('10:59'),[])
      assert.deepEqual(await at('11:00'),['strength'])
      const claim=async slot=>query("insert into training_reminder_deliveries values ($1,'2026-12-28','afterTraining',$2)",[who,slot])
      await claim('strength')
      await assert.rejects(claim('strength'),/duplicate/)
      assert.deepEqual(await at('11:05'),[])
      assert.deepEqual(await at('19:29'),[])
      assert.deepEqual(await at('19:30'),['afternoon_swim'])
      await query("insert into point_events values ($1,'training_feedback','2026-12-28:afternoon_swim')",[who])
      assert.deepEqual(await at('19:30'),[])
      await db.exec("delete from point_events;update responses set workout_reference=null where session_slot='afternoon_swim'")
      assert.deepEqual(await at('19:30'),['afternoon_swim'])
      await db.exec(`insert into training_plans select gen_random_uuid(),plan_date,activity_type,target_groups,90,calendar_link,time_of_day,null,false from training_plans where id='${pool}'`)
      assert.deepEqual(await at('19:30'),[])
      await db.exec(`delete from training_plans where activity_type='swim' and id<>'${pool}';
        insert into responses(profile_id,activity_date,day_type,session_slot) values ('${who}','2026-12-28','after','afternoon_swim');`)
      assert.deepEqual(await at('19:30'),[])
      await claim('afternoon_swim')
      await db.exec(`insert into responses(profile_id,activity_date,day_type,session_slot,activity_type,workout_reference,scheduled_session,created_at)
        values ('${who}','2026-07-14','before','afternoon_swim','swim','calendar:abc','{"time":"22:30","durationMinutes":90}','2026-07-14 21:00+02')`)
      assert.deepEqual(await due('2026-07-14 22:29Z'),[])
      assert.deepEqual(await due('2026-07-14 22:30Z'),['afternoon_swim'])
      await db.exec('set role authenticated')
      await assert.rejects(at('19:30'),/denied/)
      await db.exec('reset role')
    })
  }finally{await db.close()}
})
