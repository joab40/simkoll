import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {hashToken} from '../server/profile-auth.js'
import {evaluationQuestions} from '../shared/evaluation.js'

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
  }finally{await db.close()}
})
