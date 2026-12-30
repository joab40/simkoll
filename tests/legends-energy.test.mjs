import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { defaultEnergyRules, energyRulesError,weeklySources } from '../shared/legends-energy.js'
import { settleEnergy } from '../server/legends-energy.js'
import { developmentHistory,trainingWeeks } from '../server/legends-training.js'
import { homeBalances,roundLimits,trainingAction,trainingView } from '../shared/legends-training.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { rewardReceipt,rewardChanges } from '../src/legends-home.js'
import { demoEnergy, demoWeek, openDemoTraining } from '../src/legends-demo.js'

// Legacy published rates must still settle correctly for returning players.
const rules={...defaultEnergyRules,daily:10}
const monday='2027-01-04'
const row={week_start:monday,daily_energy:rules.daily,rules}
const player={training_state:{},training_revision:0}
const earn=(source,rows=[row],today=monday)=>settleEnergy(source,rows,today,rules)
test('100 daily is valid, credited once and banked across a full week independently of XP',()=>{
  const rules=defaultEnergyRules
  assert.equal(rules.daily,100)
  assert.equal(energyRulesError(rules),undefined)
  assert.ok(energyRulesError({...rules,daily:101}))
  const week={week_start:monday,rules,daily_energy:700}
  const paid=settleEnergy(player,[week],'2027-01-10',rules)
  assert.equal(paid.training_state.reserve.shared,750)
  assert.equal(paid.training_state.energyBonus.today,100)
  assert.equal(settleEnergy(paid,[week],'2027-01-10',rules),paid)
})

test('spending the balance at night gives exactly one new daily credit in the morning',()=>{
  const night=earn(player)
  const empty={...night,training_state:{...night.training_state,reserve:{shared:0}}}
  const today='2027-01-05'
  const morning=earn(empty,[row],today)
  const view=homeBalances(trainingView(morning.training_state,demoWeek,0,1))
  assert.equal(view.energyDay,today)
  assert.equal(view.energyToday,10)
  assert.equal(view.dailyEnergy,20)
  assert.equal(view.reserve,10)
  assert.equal(earn(morning,[row],today),morning)
})

test('raising the daily default preserves a paid five and adds ten on the next date',()=>{
  const old={...rules,daily:5}
  const paid=settleEnergy(player,[{...row,rules:old,daily_energy:old.daily}],monday,old)
  assert.equal(earn(paid),paid)
  assert.equal(paid.training_state.reserve.shared,55)
  const next=earn(paid,[row],'2027-01-05')
  assert.equal(next.training_state.reserve.shared,65)
  assert.equal(next.training_state.energyBonus.daily,15)
  assert.equal(next.training_state.energyBonus.today,10)
})

test('coach test keeps its daily receipt after viewing, spending, missing days and a zero rate',()=>{
  const memory={current:null}
  const open=(today,rate=rules.daily)=>openDemoTraining(null,memory,{...rules,daily:rate},undefined,today)
  const first=open(monday)
  assert.equal(first.state.reserve.shared,75)
  assert.equal(first.state.energyBonus.day,monday)
  assert.equal(open(monday).state,first.state)
  first.state.reserve.shared=0
  first.state.spent={shared:50}
  const balance=state=>trainingView(state,demoWeek,0,1).energy
  assert.equal(balance(open(monday).state),0)
  const morning=open('2027-01-05')
  assert.equal(balance(morning.state),10)
  assert.equal(open('2027-01-05',12).state,morning.state)
  const afterBreak=open('2027-01-11',7)
  assert.equal(balance(afterBreak.state),52)
  assert.equal(afterBreak.state.energyBonus.daily,62)
  assert.equal(afterBreak.state.energyBonus.weekly,15)
  assert.equal(afterBreak.state.energyBonus.welcome,50)
  assert.equal(open('2027-01-04').state,afterBreak.state)
  const off=open('2027-01-12',0)
  assert.equal(balance(off.state),52)
  assert.equal(off.state.energyBonus.today,0)
  assert.equal(open('2027-01-12',20).state,off.state)
  assert.equal(balance(open('2027-01-13').state),62)
})

test('old undated coach tests receive today once and preserve the original awards',()=>{
  const old={week:'test',reserve:{shared:2},energyBonus:{welcome:20,daily:3,today:3,weekly:4,awards:{diary:4},week:'test'}}
  const migrated=demoEnergy(old,rules,undefined,0,monday)
  assert.equal(migrated.reserve.shared,12)
  assert.deepEqual(migrated.energyBonus,{...old.energyBonus,day:monday,today:10,daily:13})
  assert.equal(demoEnergy(migrated,rules,undefined,0,monday),migrated)
})

test('real Swedish calendar days advance in coach tests across midnight and both clock changes',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-03-27T22:59:59Z')})
  const night=demoEnergy({},rules)
  assert.equal(night.energyBonus.day,'2027-03-27')
  t.mock.timers.tick(1000)
  const morning=demoEnergy(night,rules)
  assert.equal(morning.energyBonus.day,'2027-03-28')
  assert.equal(morning.reserve.shared,night.reserve.shared+rules.daily)
  t.mock.timers.tick(23*3600000)
  assert.equal(demoEnergy(morning,rules).reserve.shared,morning.reserve.shared+rules.daily)
  t.mock.timers.setTime(Date.parse('2027-10-30T22:00:00Z'))
  const fall=demoEnergy({},rules)
  t.mock.timers.tick(24*3600000)
  assert.equal(demoEnergy(fall,rules),fall)
  t.mock.timers.tick(3600000)
  assert.equal(demoEnergy(fall,rules).reserve.shared,fall.reserve.shared+rules.daily)
})

test('bounded whole amounts, zero disables a source and the player cannot re-earn it',()=>{
  assert.equal(energyRulesError(rules),undefined)
  for(const invalid of [null,{},[],{...rules,quiz:26},{...rules,diary:-1},{...rules,daily:1.5},
    {...rules,recovery:'0'},{...rules,welcome:101},{...rules,cost:5}]){
    assert.ok(energyRulesError(invalid))
  }
  const muted=Object.fromEntries(Object.keys(rules).map(id=>[id,0]))
  const off=settleEnergy(player,[{...row,rules:muted,daily_energy:0,quiz:true}],monday,muted)
  assert.equal(off.training_state.reserve.shared,0)
  assert.equal(earn(off,[{...row,quiz:true}]),off)
  assert.equal(earn(off,[{...row,quiz:true,diary:true}]).training_state.reserve.shared,5)
})

test('no Simkoll goals or workouts needed to start a career, gain XP and keep the rest',()=>{
  const {training_state:state}=earn(player)
  const input={today:monday,since:monday,swim:[],cross:[],rests:[],sessions:[],state}
  const data={...trainingWeeks(input),revision:1,points:0}
  const view=trainingView(data.state,data.week,0,1)
  assert.equal(view.energy,60)
  assert.equal(view.earned,0)
  const now=careerProgress(developmentHistory(input).now)
  assert.equal(now.xp,0)
  const receipt=rewardReceipt(now,homeBalances(view))
  const changes=rewardChanges(receipt,{points:0,gifts:0,training:0,xp:0})
  assert.deepEqual([changes.welcomeEnergy,changes.dailyEnergy,changes.weeklyEnergy],[50,10,0])
  assert.equal(rewardChanges(receipt,receipt).dailyEnergy,0)
  assert.deepEqual(roundLimits(view.energy),[0,5,25,100])
  assert.deepEqual(roundLimits(5),[0,100])
  const small=trainingAction(data,{action:'round-start',revision:1,mode:'rope',tier:0,limit:5},0,'small')
  const used=trainingAction({...data,revision:2,state:small.next},{action:'round-end',revision:2,roundId:'small',moves:Array(10).fill(1094)},30000)
  assert.equal(used.center.energy,55)
  assert.equal(careerProgress(developmentHistory({...input,state:used.next}).now).xp,3)
  const {next}=trainingAction(data,{action:'round-start',revision:1,mode:'rope',tier:0,limit:25},0,'play')
  const finish=trainingAction({...data,revision:2,state:next},{action:'round-end',revision:2,roundId:'play',moves:Array(10).fill(1094)},30000)
  assert.equal(finish.center.energy,35)
  assert.equal(finish.center.gainz.rope,25)
  assert.equal(careerProgress(developmentHistory({...input,state:finish.next}).now).xp,15)
  assert.equal(earn({training_state:finish.next}).training_state,finish.next)
})

test('a late opening catches up missed days and weeks without duplicating bonus, refund or session credit',()=>{
  const original={training_revision:7,training_state:{reserve:{swim:4,dryland:3},round:{id:'active'},giftEnergy:7}}
  const outage=earn(original,null)
  assert.equal(outage.training_state.reserve.shared,57)
  assert.equal(outage.training_state.energyBonus.day,undefined)
  const one=earn(outage,[{...row,planning:true}])
  assert.equal(one.training_state.reserve.shared,77)
  const all=Object.fromEntries(weeklySources.map(id=>[id,true]))
  const rows=[{...row,...all,daily_energy:60},{...row,week_start:'2027-01-11',recovery:true,daily_energy:70},
    {...row,week_start:'2027-01-18',quiz:true,daily_energy:20}]
  const two=earn(one,rows,'2027-01-19')
  assert.equal(two.training_state.round.beforeGrant,7)
  assert.equal(two.training_state.giftEnergy,7)
  assert.equal(two.training_state.reserve.shared,7+50+160+40)
  assert.deepEqual(two.training_state.energyBonus.awards,{quiz:5})
  assert.equal(earn(two,rows,'2027-01-19'),two)
})

test('SQL 196 uses Stockholm days, scoped activity flags and published daily rates, with no private data',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  const me='10000000-0000-4000-8000-111111111111'
  const other='20000000-0000-4000-8000-111111111111'
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table app_settings(setting_key text primary key, setting_value jsonb, updated_at timestamptz);
    create table swim_legends_players(nickname text);
    insert into swim_legends_players values ('Nova');
    create table point_events(profile_id uuid,event_type text,source_key text);
    create table planned_training_sessions(profile_id uuid,week_start date,planned_date date,personal_details jsonb);
    create table responses(profile_id uuid,day_type text,activity_date date);
    create table training_diary_reflections(profile_id uuid,activity_date date,what_worked text,next_time text);
    create table club_quizzes(id integer,questions jsonb);
    create table club_quiz_answers(profile_id uuid,submitted_at timestamptz,quiz_id integer);
    create table planning_week_types(group_id text,week_start date,week_type text);
    grant select on all tables in schema public to service_role;`)
  const sql=async name=>db.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'))
  await sql('193_swim_legends_studio')
  await sql('196_swim_legends_energy')
  await sql('196_swim_legends_energy')
  assert.ok((await db.query("select energy_since = (now() at time zone 'Europe/Stockholm')::date as valid from swim_legends_players")).rows[0].valid)
  await db.exec(`insert into swim_legends_studio values
    ('energy',1,false,'1','A','{"daily":20}','2027-01-04'),
    ('energy',2,true,'1','A','${JSON.stringify({...rules,daily:8})}','2027-01-05 23:00:00+00'),
    ('energy',3,true,'1','A','${JSON.stringify({...rules,daily:10})}','2027-01-10 23:00:00+00');
    insert into responses values ('${other}','after','2027-01-04'),(null,'rest','2027-01-04'),('${me}','sick','2027-01-04'),('${me}','after','2027-01-06');
    insert into training_diary_reflections values ('${me}','2027-01-04',' ',' '),('${other}','2027-01-04','private','');
    insert into planning_week_types values ('other','2027-01-04','rest'),('junior','2027-01-11','recovery');
    insert into club_quizzes values (1,'[{"kind":"poll"}]'),(2,'[{"kind":"team"}]');
    insert into club_quiz_answers values ('${me}','2027-01-04 10:00:00+00',1),('${me}','2027-01-10 23:00:00+00',2);
    insert into planned_training_sessions values ('${me}','2027-01-04','2027-01-04',null),('${me}','2027-01-04','2027-01-04',null),
      ('${me}','2027-01-04','2027-01-06','{"wasPlanned":false}'),('${me}','2027-01-04','2027-01-09',null);`)
  const lookup=async(today,from=monday,daily=from)=>(await db.query('select to_jsonb(w) as data from swim_legends_energy_weeks($1,$2,$3,$4,$5,$6) w',
    [me,'junior',from,daily,today,rules])).rows.map(r=>r.data)
  await db.exec('set role authenticated')
  await assert.rejects(lookup(monday),/permission denied/)
  await db.exec('set role service_role')
  assert.deepEqual(await lookup(monday),[{...row,planning:false,diary:false,reflection:false,quiz:false,recovery:false}])
  await db.exec(`reset role;
    insert into planned_training_sessions values ('${me}','2027-01-04','2027-01-07',null);
    insert into training_diary_reflections values ('${me}','2027-01-05','','private');
    insert into responses values ('${me}','rest','2027-01-07');
    insert into point_events values ('${me}','planning_weekly_goal','planning:${me}:2027-01-11');`)
  const [first,second]=await lookup('2027-01-11',monday,'2027-01-05')
  assert.deepEqual(first,{week_start:monday,daily_energy:50,rules:{...rules,daily:8},
    planning:true,diary:true,reflection:true,quiz:false,recovery:true})
  assert.deepEqual(second,{week_start:'2027-01-11',daily_energy:10,rules:{...rules,daily:10},
    planning:true,diary:false,reflection:false,quiz:true,recovery:true})
  assert.equal((await lookup('2027-01-11','2027-01-11','2027-01-12'))[0].daily_energy,0)
  assert.equal((await lookup('2027-03-28','2027-03-22'))[0].daily_energy,70)
  assert.equal((await lookup('2027-10-31','2027-10-25'))[0].daily_energy,70)
})

test('SQL 219 publishes 100 once, preserves old days and keeps draft fields private',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table app_settings(setting_key text primary key, setting_value jsonb, updated_at timestamptz);`)
  const run=async name=>db.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'))
  await run('193_swim_legends_studio')
  await db.exec('alter table swim_legends_studio drop constraint swim_legends_studio_kind_check')
  const migrate=()=>run('219_swim_legends_daily_energy')
  const live=async()=> (await db.query("select setting_value as setting from app_settings where setting_key='swim_legends_energy'")).rows[0].setting
  await migrate()
  assert.deepEqual(await live(),{revision:1,value:defaultEnergyRules})
  await db.exec('truncate swim_legends_studio,app_settings')
  const prior={...rules,daily:7,quiz:13}
  const draft={...prior,quiz:20}
  await db.query("insert into swim_legends_studio values ('energy',1,true,'1','A',$1,now()-interval '10 days'),('energy',2,false,'1','A',$2,now())",[JSON.stringify(prior),JSON.stringify(draft)])
  await migrate()
  await migrate()
  assert.deepEqual(await live(),{revision:3,value:{...prior,daily:100}})
  const saved=(await db.query("select published,payload from swim_legends_studio order by revision")).rows
  assert.deepEqual(saved,[{published:true,payload:prior},{published:false,payload:draft},
    {published:true,payload:{...prior,daily:100}},{published:false,payload:{...draft,daily:100}}])
})
