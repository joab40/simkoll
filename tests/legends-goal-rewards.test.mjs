import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { goalView,settleGoals } from '../server/legends-goal-rewards.js'
import { defaultGoalRules,goalRulesError,goalGear,canWearGoals,wearGoalGear } from '../shared/legends-goal-rewards.js'
import { initial,presets,saveOutfit,validPlayerModel } from '../shared/legends-player.js'
import { careerHistory } from '../shared/legends-history.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { rewardChanges,rewardReceipt } from '../src/legends-home.js'

test('bonus rules have a fixed shape and bounded whole amounts',()=>{
  assert.ok(!goalRulesError(defaultGoalRules))
  for(const progress of [null,{},[],{xp:-1,energy:0},{xp:101,energy:0},{xp:0,energy:51},
    {xp:0.1,energy:1},{xp:'5',energy:5},{xp:0,energy:2,coins:900}]){
    assert.ok(goalRulesError({...defaultGoalRules,progress}))
  }
  assert.ok(goalRulesError({...defaultGoalRules,unlocked:true}))
})

test('all five avatars and their outfit slots require the same marks',()=>{
  for(const preset of presets){
    const base={...initial,...preset}
    let look=base
    for(const item of goalGear){
      look=wearGoalGear(look,item)
      assert.ok(validPlayerModel(look))
      assert.ok(item.on(look))
      const saved={...base,outfits:saveOutfit(look,1).outfits}
      for(const model of [look,saved]){
        assert.equal(canWearGoals(model,item.at-1),false)
        assert.equal(canWearGoals(model,item.at),true)
      }
    }
  }
})

test('first feedback per step, previous goals, reserve, XP history and a single home celebration',()=>{
  const player={training_state:{reserve:{swim:3,strength:1},round:{id:'active'},giftCoins:5},training_since:'2026-03-02',training_revision:4}
  const today='2026-06-05'
  const events=Object.keys(defaultGoalRules).map(kind=>({goal_id:'new',kind,day:today}))
  events.push({goal_id:'older',kind:'goal_complete',day:'2025-12-30'},
    {goal_id:'older',kind:'progress',day:'2025-10-13'},
    {goal_id:'notYet',kind:'progress',day:'2026-06-06'},
    {goal_id:'n/a',kind:'invalid',day:today})
  const next=settleGoals(player,[...events,...events],today)
  assert.equal(next.training_state.round.beforeGrant,4)
  assert.deepEqual(next.training_state.reserve,{shared:44})
  assert.equal(next.training_state.giftCoins,5)
  assert.equal(player.training_state.goalBonus,undefined)
  assert.equal(settleGoals(next,events,today),next)
  const data=goalView(next,{items:[{id:'new',title:'Private text'}]})
  assert.deepEqual([data.count,data.steps,data.xp,data.energy],[2,4,70,40])
  assert.equal(data.awards.length,5)
  assert.ok(data.awards.at(-1).historic)
  assert.equal(goalView(next,null).unavailable,true)
  const history=careerHistory({state:next.training_state,since:player.training_since,week:'2026-06-01',training:{}})
  assert.equal(careerProgress(history.week).xp,0)
  assert.equal(careerProgress(history.now).xp,70)
  const earlier=rewardReceipt(careerProgress(history.week),{points:0,gifts:0})
  const receipt=rewardReceipt(careerProgress(history.now),{points:40,gifts:0},data)
  assert.doesNotMatch(JSON.stringify(receipt),/Private text|older/)
  const gains=rewardChanges(receipt,earlier)
  assert.deepEqual([gains.points,gains.goalCount,gains.goalXp,gains.goalEnergy],[40,2,70,40])
  assert.equal(rewardChanges(receipt,receipt).goalSteps,0)
})

test('SQL 195 is repeatable and matches only paid coach feedback with its then-published rule',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table app_settings(setting_key text primary key, setting_value jsonb, updated_at timestamptz);
    create table swim_legends_players(nickname text);
    insert into swim_legends_players values ('Nova');
    create table development_goals(id uuid primary key default gen_random_uuid(), profile_id uuid default gen_random_uuid());
    create table goal_updates(id uuid primary key default gen_random_uuid(), goal_id uuid,author_role text,feedback_type text,points int);
    create table point_events(profile_id uuid,event_type text,source_key text,points int,created_at timestamptz);
    grant select on development_goals,goal_updates,point_events to service_role;`)
  const sql=async name=>db.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'))
  await sql('193_swim_legends_studio')
  await sql('194_swim_legends_tour')
  await sql('195_swim_legends_goal_rewards')
  await sql('195_swim_legends_goal_rewards')
  assert.deepEqual((await db.query('select goal_rewards from swim_legends_players')).rows,[{goal_rewards:{}}])
  await db.exec(`
    insert into swim_legends_studio values
      ('goals',1,true,'1','A','{"progress":{"xp":6,"energy":1}}','2027-01-03'),
      ('goals',2,false,'1','A','{"progress":{"xp":7,"energy":2}}','2027-01-04'),
      ('goals',3,true,'1','A','{"progress":{"xp":8,"energy":3}}','2027-01-07');
    insert into development_goals default values;
    insert into goal_updates(goal_id,author_role,feedback_type,points)
    select g.id,v.* from development_goals g cross join (values
      ('coach','progress',5),('coach','progress',5),('coach','strong_week',5),
      ('swimmer','milestone',10),('coach','goal_complete',20)) v;
    insert into point_events select g.profile_id,'goal_progress',u.id::text,u.points,'2027-01-05 23:30+00'
      from development_goals g join goal_updates u on g.id=u.goal_id where u.feedback_type in ('progress','milestone');
    insert into point_events select gen_random_uuid(),'goal_progress',id::text,5,'2027-01-05' from goal_updates where feedback_type='strong_week';
    insert into point_events select profile_id,'goal_complete',id::text,20,'2027-01-08' from development_goals;
    set role service_role;`)
  assert.deepEqual((await db.query('select kind,day::text,bonus from swim_legends_goal_events order by kind')).rows,[
    {kind:'goal_complete',day:'2027-01-08',bonus:null},
    {kind:'progress',day:'2027-01-06',bonus:{xp:6,energy:1}},
  ])
  await db.exec('reset role; set role authenticated')
  await assert.rejects(db.exec('select * from swim_legends_goal_events'))
  await db.exec('reset role; set role anon')
  await assert.rejects(db.exec('select * from swim_legends_goal_events'))
})
