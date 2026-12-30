import { defaultGym } from '../shared/legends-gym.js'
import { defaultLevels } from '../shared/legends-levels.js'
import { defaultSpecial } from '../shared/legends-special.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { availability, defaultShop, product, selection, shopError, stations } from '../shared/legends-shop.js'
import { trainingAction } from '../shared/legends-training.js'
import { defaultTechniques, groupsFor, validTechniques } from '../shared/legends-technique.js'
import { techniqueSwimmer, motion, raceFromHeat, relayExample } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { trialHeat } from '../src/legends-arena/trial.js'
import { attachTrialTechniques, finishTrial, competitionBook } from '../shared/legends-trials.js'
import { turnPose } from '../src/legends-graphics/turn.js'
import { defaultGoalRules } from '../shared/legends-goal-rewards.js'
import { defaultTour } from '../shared/legends-tour-season.js'
import { demoWeek } from '../src/legends-demo.js'

process.env.SUPABASE_URL='https://studio.invalid'
process.env.SUPABASE_SECRET_KEY='test'
process.env.COACH_SESSION_SECRET='legends'
const { createCoachToken }=await import('../server/coach-auth.js')
const { swimLegends }=await import('../server/swim-legends.js')
const { replaySettings }=await import('../server/legends-studio.js')

test('each area has its own order, fixed base equipment and strictly increasing upgrade values',()=>{
  assert.equal(shopError(defaultShop),'')
  assert.equal(shopError({...defaultShop,featured:{swim:'swim-1',cap:'cap-2'}}),'')
  assert.ok(shopError({...defaultShop,featured:{swim:'cap-1'}}))
  assert.ok(shopError({...defaultShop,featured:{swim:'swim-10'}}))
  const shop={value:structuredClone(defaultShop)}
  const {items,order}=shop.value
  ;[order[2],order[0]]=[order[0],order[2]]
  assert.equal(selection(stations[0],shop)[0].key,'fins')
  assert.equal(selection(stations[1],shop)[0].key,'strength')
  for(const key of ['cost','level']){
    for(const n of [0,-5,1.2,null,10000,'1']){
      const bad=structuredClone(defaultShop)
      bad.items['fins-1'][key]=n
      assert.ok(shopError(bad))
    }
  }
  items['fins-1'].cost=items['fins-2'].cost
  assert.ok(shopError(shop.value))
  assert.ok(shopError({...defaultShop,order:order.slice(1)}))
  assert.ok(shopError({...defaultShop,items:{...items,'swim-0':{level:1,cost:5}}}))
})

test('the published catalog gates purchases, rejects stale quotes and credits the best owned item even after repricing',()=>{
  const shop={value:structuredClone(defaultShop),revision:7}
  Object.assign(shop.value.items,{'swim-1':{level:2,cost:85},'swim-2':{level:3,cost:240}})
  const setup={week:demoWeek,revision:0,points:1000,shop,state:{gainz:{turn:99}}}
  const buy={action:'gear',revision:0,shopRevision:7,quotedPrice:85,product:'swim-1'}
  const run=body=>trainingAction(setup,body)
  assert.throws(()=>run({...buy,level:45,shop:defaultShop}),/nivå 2/)
  setup.state.gainz.turn++
  assert.throws(()=>run({...buy,quotedPrice:75}),{status:409})
  assert.throws(()=>run({...buy,shopRevision:6}),{status:409})
  const {next,center}=run(buy)
  assert.equal(center.coins,915)
  assert.equal(next.shop,undefined)
  assert.equal(availability(center,product('swim-2')).price,155)
  shop.value.items['swim-1']={level:3,cost:100}
  setup.state={...next,kits:{swim:0}}
  assert.equal(run({...buy,action:'equip'}).next.kits.swim,1)
  setup.state.gainz.turn=200
  assert.equal(run({...buy,product:'swim-2',quotedPrice:140}).center.coins,775)
})

test('all four profiles stay bounded and change the visuals without changing lane position or the result',()=>{
  assert.equal(validTechniques(defaultTechniques),true)
  assert.ok(!validTechniques({...defaultTechniques,freestyle:{...defaultTechniques.freestyle,side:0}}))
  assert.ok(!validTechniques({...defaultTechniques,breaststroke:{...defaultTechniques.breaststroke,bonus:100}}))
  assert.ok(!validTechniques({...defaultTechniques,butterfly:{...defaultTechniques.butterfly,wave:96}}))
  for(const stroke of Object.keys(defaultTechniques)){
    for(const limit of [3,4]){
      const profile=Object.fromEntries(groupsFor(stroke).flatMap(g=>g.slice(1)).map(row=>[row[0],row[limit]]))
      const techniques={...defaultTechniques,[stroke]:profile}
      assert.equal(validTechniques(techniques),true)
      for(let avatar=0;avatar<5;avatar++){
        const swimmer=techniqueSwimmer(avatar,stroke)
        const p={...swimmer,techniques}
        assert.notDeepEqual(skeleton(p,6).limbs,skeleton(swimmer,6).limbs)
        for(const t of [0,1.2,2,4,6,9,swimmer.split-.34,swimmer.split,swimmer.split+.58,swimmer.finish]){
          const {limbs,m}=skeleton(p,t)
          assert.equal(m.x,motion(swimmer,t).x)
          for(const {arm,leg} of limbs){
            assert.ok(Math.abs(arm.shoulder.distanceTo(arm.elbow)-.322)<1e-5)
            assert.ok(Math.abs(leg.knee.distanceTo(leg.ankle)-.44)<1e-5)
            assert.ok(Number.isFinite(arm.tip.x+leg.foot.z))
          }
        }
      }
    }
  }
  assert.notEqual(turnPose(.926,{tuck:20}).knee,turnPose(.926).knee)
  assert.equal(turnPose(1,{tuck:20}).ankle,turnPose(1).ankle)
  assert.equal(relayExample('medley',50,25).swimmers.length,2)
})

test('only assigned coaches draft, publication requires a lead, conflicts preserve newer versions',async t=>{
  let granted=false
  const rows=[]
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource),filter=url.searchParams
    const table=url.pathname.split('/').at(-1)
    if(table==='app_settings')return Response.json([{setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior']}}])
    if(table==='coach_accounts')return Response.json([{navigation_assignment:{coach:{legends:granted}}}])
    assert.equal(table,'swim_legends_studio')
    if(options.method==='POST'){
      const data=JSON.parse(options.body)
      if(rows.some(r=>r.kind===data.kind&&r.revision===data.revision))return new Response(null,{status:409})
      rows.unshift(data)
      return Response.json([data])
    }
    return Response.json(rows.filter(r=>filter.get('kind')==='eq.'+r.kind&&(!filter.has('published')||r.published))
      .slice(0,Number(filter.get('limit'))))
  })
  function call(role,body){
    const token=createCoachToken({id:'trainer',role,display_name:'Test'})
    return swimLegends({method:'POST',headers:{'x-simkoll-code':token},query:{},body:{kind:'shop',...body}},'coach')
  }
  const action={action:'studio-save',revision:0,value:defaultShop}
  await assert.rejects(call('coach',action),{status:403})
  granted=true
  await assert.rejects(call('coach',{...action,value:{}}),{status:400})
  const saved=await call('coach',action)
  assert.equal(saved.liveRevision,0)
  assert.equal(saved.canPublish,false)
  const publish={...action,action:'studio-publish',revision:1}
  await assert.rejects(call('coach',publish),{status:403})
  const results=await Promise.allSettled([call('head_coach',publish),call('head_coach',publish)])
  assert.equal(results.filter(r=>r.value?.liveRevision===2).length,1)
  assert.equal(results.filter(r=>r.reason?.status===409).length,1)
  const value=structuredClone(defaultShop)
  value.items['swim-1'].cost=90
  value.featured.swim='swim-3'
  const draft=await call('coach',{...action,value,revision:2})
  assert.equal(draft.draft.items['swim-1'].cost,90)
  assert.equal(draft.draft.featured.swim,'swim-3')
  assert.deepEqual(draft.live.featured,{})
  assert.equal(draft.live.items['swim-1'].cost,75)
  assert.equal(draft.history.length,1)
  await assert.rejects(call('head_coach',{...publish,kind:'technique',revision:0}),{status:400})
  assert.equal((await call('head_coach',{...publish,kind:'technique',revision:0,value:defaultTechniques})).liveRevision,1)

  // Simulate an existing 1.0 publication. Opening history fills in the
  // new controls but must leave the stored revision and race replays alone.
  const old=rows[0].payload
  old.breaststroke.pause=120
  for(const settings of Object.values(old)){
    settings.dive=2
    for(const key of ['cadence','kickDelay','hipRoll','flyEvery','abdomenWave','blockEntry','blockWindow','backEntry','backArm','backWindow'])delete settings[key]
  }
  const vintage=structuredClone(old)
  const {draft:restored,live,history}=await call('coach',{kind:'technique',action:'studio-open'})
  assert.equal(validTechniques(restored),true)
  assert.equal(restored.breaststroke.pause,120)
  assert.equal(restored.butterfly.flyEvery,2)
  assert.equal(restored.backstroke.hipRoll,100)
  assert.equal(restored.backstroke.backEntry,32.5)
  assert.equal(restored.backstroke.backArm,50)
  assert.equal(restored.freestyle.blockEntry,36.5)
  assert.ok(!('dive' in restored.freestyle))
  assert.deepEqual(restored,history[0].payload)
  assert.deepEqual(restored,live)
  assert.deepEqual(old,vintage)
  const tour={action:'studio-publish',kind:'tour',value:defaultTour,revision:0}
  await assert.rejects(call('coach',tour),{status:403})
  await assert.rejects(call('head_coach',{...tour,value:{...defaultTour,weeklyCoins:999}}),{status:400})
  assert.equal((await call('coach',{...tour,action:'studio-save'})).liveRevision,0)
  assert.deepEqual((await call('head_coach',{...tour,revision:1})).live,defaultTour)
  await assert.rejects(call('coach',{...action,kind:'technique',revision:1,value:old}),{status:400})
  restored.butterfly.flyEvery=3
  restored.backstroke.backEntry=35
  restored.freestyle.blockEntry=38.5
  const next=await call('coach',{...action,kind:'technique',revision:1,value:restored})
  assert.equal(next.draft.butterfly.flyEvery,3)
  assert.equal(next.live.butterfly.flyEvery,2)
  assert.equal(next.draft.freestyle.blockEntry,38.5)
  assert.equal(next.draft.backstroke.backEntry,35)
  assert.equal(next.live.backstroke.backEntry,32.5)
  const gym={action:'studio-publish',kind:'gym',revision:0,value:{...defaultGym,bench:{step:1.25,gainz:125,window:85}}}
  await assert.rejects(call('coach',gym),{status:403})
  await assert.rejects(call('head_coach',{...gym,value:{...gym.value,squat:{step:0,gainz:2,window:0}}}),{status:400})
  assert.deepEqual((await call('coach',{...gym,action:'studio-save'})).live,defaultGym)
  assert.deepEqual((await call('head_coach',{...gym,revision:1})).live,gym.value)
  const levels={action:'studio-publish',kind:'levels',revision:0,value:{...defaultLevels,repeat:{xp:400,coins:3,energy:4}}}
  await assert.rejects(call('coach',levels),{status:403})
  await assert.rejects(call('head_coach',{...levels,value:{...levels.value,steps:levels.value.steps.toReversed()}}),{status:400})
  assert.deepEqual((await call('coach',{...levels,action:'studio-save'})).live,defaultLevels)
  assert.deepEqual((await call('head_coach',{...levels,revision:1})).live,levels.value)
  const special={action:'studio-publish',kind:'special',value:{...defaultSpecial,favorite:{bonus:35,changes:2},trial:{energy:9,gainz:7},
    curve:{...defaultSpecial.curve,pace:90,breaststroke:115}},revision:0}
  await assert.rejects(call('coach',special),{status:403})
  await assert.rejects(call('head_coach',{...special,value:{...special.value,start:{energy:0,gainz:8}}}),{status:400})
  await assert.rejects(call('head_coach',{...special,value:{...special.value,favorite:{bonus:10,changes:-1}}}),{status:400})
  await assert.rejects(call('head_coach',{...special,value:{...special.value,curve:{...defaultSpecial.curve,freestyle:126}}}),{status:400})
  assert.deepEqual((await call('coach',{...special,action:'studio-save'})).live,defaultSpecial)
  assert.deepEqual((await call('head_coach',{...special,revision:1})).live,special.value)
  const energy={action:'studio-publish',kind:'energy',value:{...defaultEnergyRules,daily:7,quiz:0},revision:0}
  await assert.rejects(call('coach',energy),{status:403})
  await assert.rejects(call('head_coach',{...energy,value:{...energy.value,daily:101}}),{status:400})
  assert.deepEqual((await call('coach',{...energy,action:'studio-save'})).live,defaultEnergyRules)
  assert.deepEqual((await call('head_coach',{...energy,revision:1})).live,energy.value)
  const goals={action:'studio-publish',kind:'goals',value:defaultGoalRules,revision:0}
  await assert.rejects(call('coach',goals),{status:403})
  await assert.rejects(call('head_coach',{...goals,value:{...defaultGoalRules,coins:99}}),{status:400})
  const custom={...defaultGoalRules,progress:{xp:10,energy:5}}
  assert.deepEqual((await call('coach',{...goals,action:'studio-save',value:custom})).live,defaultGoalRules)
  assert.deepEqual((await call('head_coach',{...goals,revision:1,value:custom})).live,custom)
  const records={action:'studio-publish',kind:'records',revision:0,value:{
    '50-100-freestyle|Dam|KJR':{time:'1:02,31',holder:'',date:'2025-01-02',meet:'KM',splits:'29,82'},
  }}
  await assert.rejects(call('coach',records),{status:403})
  await assert.rejects(call('head_coach',{...records,value:{'50-100-medley|Dam|KR':null}}),{status:400})
  assert.deepEqual((await call('coach',{...records,action:'studio-save'})).live,{})
  await assert.rejects(call('head_coach',records),{status:409})
  assert.deepEqual((await call('superadmin',{...records,revision:1})).live,records.value)
  assert.deepEqual((await call('coach',{kind:'records',action:'studio-open'})).history[0].payload,records.value)
})

test('KM, trials and ghosts replay their own published techniques, never a draft or a client revision',async t=>{
  const event={distance:50,stroke:'freestyle',relay:false}
  const base={times:[1500,1700],total:3200,reactions:[70]}
  const meet={meet_date:'2027-01-03',pool:25,status:'finished',events:[event],
    heats:[{event:0,done:true,techniqueRevision:3,entries:[{id:'p',...base}]}]}
  const [book]=Object.values(competitionBook([meet],'p'))
  assert.equal(book.best.techniqueRevision,3)
  const active={base,techniqueRevision:8,ghost:book.best,started:0,id:'a',key:'test'}
  const state=finishTrial({active},{id:'a',techniqueRevision:99,moves:[null,null]},50000,'2027-01-04')
  assert.equal(state.last.result.techniqueRevision,8)
  const archived=structuredClone(defaultTechniques)
  archived.freestyle.head=55
  let calls=0
  t.mock.method(globalThis,'fetch',async url=>{
    calls++
    const query=new URL(url).searchParams
    assert.equal(query.get('revision'),'in.(3)')
    assert.equal(query.get('published'),'eq.true')
    assert.equal(query.get('kind'),'eq.technique')
    return Response.json([{revision:3,payload:archived}])
  })
  const data=await replaySettings({meet,result:state.last.result,tests:state.tests},{technique:{revision:8,value:defaultTechniques}})
  assert.equal(data.result.techniques,undefined)
  assert.deepEqual(Object.keys(data.techniqueVersions),['3','8'])
  const {result,tests}=attachTrialTechniques(JSON.parse(JSON.stringify(data)))
  assert.equal(tests.test.best.techniques,result.techniques)
  assert.equal(tests.test.best.ghost.techniques,result.ghost.techniques)
  assert.equal(calls,1)
  const person=techniqueSwimmer(1,'freestyle')
  const race=raceFromHeat(trialHeat(event,25,person,result,result.ghost))
  assert.deepEqual(race.swimmers.map(p=>motion(p,3).settings.head),[74,55])
  assert.equal(meet.heats[0].techniques.freestyle.head,55)
  const old=await replaySettings({result:base},{technique:{revision:3,value:archived}})
  assert.equal(old.result.techniques,undefined)
})

test('SQL 193 is repeatable and publishes only the game values atomically',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table app_settings(setting_key text primary key, setting_value jsonb, updated_at timestamptz);`)
  const sql=await readFile(new URL('../supabase/migrations/193_swim_legends_studio.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec("set role service_role; insert into swim_legends_studio values ('shop',1,false,'1','A','{}')")
  await db.exec("reset role")
  assert.equal((await db.query('select * from app_settings')).rows.length,0)
  await db.exec("set role service_role; insert into swim_legends_studio values ('shop',2,true,'1','A','{}')")
  await assert.rejects(db.exec("insert into swim_legends_studio values ('shop',2,true,'2','B','{}')"))
  await assert.rejects(db.exec("delete from swim_legends_studio"))
  await db.exec('reset role')
  await db.exec(sql)
  assert.deepEqual((await db.query('select setting_value from app_settings')).rows,[{setting_value:{revision:2,value:{}}}])
  const tourSql=await readFile(new URL('../supabase/migrations/194_swim_legends_tour.sql',import.meta.url),'utf8')
  await db.exec('create table swim_legends_players (nickname text); insert into swim_legends_players values (\'David\')')
  await db.exec(tourSql)
  await db.exec(tourSql)
  assert.deepEqual((await db.query('select * from swim_legends_players')).rows,[{nickname:'David',club_activity:null,club_live:false,club_test_pb:false}])
  const duels=await readFile(new URL('../supabase/migrations/202_swim_legends_duels.sql',import.meta.url),'utf8')
  await db.exec(duels)
  await db.exec("insert into swim_legends_players(nickname) values ('Lia')")
  assert.deepEqual((await db.query('select club_duels from swim_legends_players')).rows,[{club_duels:false},{club_duels:false}])
  await db.exec("update swim_legends_players set club_duels=true where nickname='Lia'")
  await db.exec(duels)
  assert.deepEqual((await db.query('select nickname from swim_legends_players where club_duels')).rows,[{nickname:'Lia'}])
  await db.exec("set role service_role; insert into swim_legends_studio values ('tour',1,true,'1','A','{}'); reset role")
  assert.equal((await db.query("select * from app_settings where setting_key='swim_legends_tour'")).rows.length,1)
  await assert.rejects(db.exec("insert into swim_legends_studio values ('unknown',1,true,'1','A','{}')"))
  const recordsSql=await readFile(new URL('../supabase/migrations/199_swim_legends_record_book.sql',import.meta.url),'utf8')
  await db.exec(recordsSql)
  await db.exec(recordsSql)
  await db.exec("set role service_role; insert into swim_legends_studio values ('records',1,false,'1','A','{}'); reset role")
  const current="select setting_value->>'revision' as rev from app_settings where setting_key='swim_legends_records'"
  assert.deepEqual((await db.query(current)).rows,[])
  await db.exec('set role service_role')
  const insert=kind=>db.query("insert into swim_legends_studio values ($1,3,true,'1','A',jsonb_build_object('list',repeat('x',20000)))",[kind])
  await assert.rejects(insert('shop'))
  await insert('records')
  await assert.rejects(db.exec("update swim_legends_studio set payload='{}' where kind='records'"))
  await db.exec('reset role')
  assert.deepEqual((await db.query(current)).rows,[{rev:'3'}])
  const sql200=await readFile(new URL('../supabase/migrations/200_swim_legends_special_training.sql',import.meta.url),'utf8')
  await db.exec(sql200)
  await db.exec(sql200)
  const published="select setting_value from app_settings where setting_key='swim_legends_special'"
  await db.exec("set role service_role; insert into swim_legends_studio values ('special',1,false,'1','A','{}'); reset role")
  assert.deepEqual((await db.query(published)).rows,[])
  await db.exec("set role service_role")
  await db.query("insert into swim_legends_studio values ('special',2,true,'1','A',$1)",[JSON.stringify(defaultSpecial)])
  await assert.rejects(insert('special'))
  await db.exec('reset role')
  assert.deepEqual((await db.query(published)).rows,[{setting_value:{revision:2,value:defaultSpecial}}])
  const sql204=await readFile(new URL('../supabase/migrations/204_swim_legends_levels.sql',import.meta.url),'utf8')
  await db.exec(sql204)
  await db.exec(sql204)
  await db.exec("set role service_role; insert into swim_legends_studio values ('levels',1,false,'1','A','{}'); reset role")
  const levels="select setting_value from app_settings where setting_key='swim_legends_levels'"
  assert.deepEqual((await db.query(levels)).rows,[])
  await db.query("insert into swim_legends_studio values ('levels',2,true,'1','A',$1)",[JSON.stringify(defaultLevels)])
  assert.deepEqual((await db.query(levels)).rows,[{setting_value:{revision:2,value:defaultLevels}}])
  const sql187=await readFile(new URL('../supabase/migrations/187_swim_legends_training.sql',import.meta.url),'utf8')
  const sql205=await readFile(new URL('../supabase/migrations/205_swim_legends_gym.sql',import.meta.url),'utf8')
  await db.exec(sql187)
  await db.exec(sql205)
  await db.exec(sql205)
  const gym="select setting_value from app_settings where setting_key='swim_legends_gym'"
  await db.exec("set role service_role; insert into swim_legends_studio values ('gym',1,false,'1','A','{}'); reset role")
  assert.deepEqual((await db.query(gym)).rows,[])
  await db.query("insert into swim_legends_studio values ('gym',2,true,'1','A',$1)",[JSON.stringify(defaultGym)])
  assert.deepEqual((await db.query(gym)).rows,[{setting_value:{revision:2,value:defaultGym}}])
  await db.exec("update swim_legends_players set training_state=jsonb_build_object('history',repeat('x',35000))")
  await assert.rejects(db.exec("update swim_legends_players set training_state=jsonb_build_object('history',repeat('x',50000))"))
  await assert.rejects(db.exec("update swim_legends_players set training_state='[]'"))
  assert.deepEqual((await db.query(current)).rows,[{rev:'3'}])
  const sql214=await readFile(new URL('../supabase/migrations/214_swim_legends_dialogue.sql',import.meta.url),'utf8')
  await db.exec(sql214)
  await db.exec(sql214)
  const dialogue="select setting_value from app_settings where setting_key='swim_legends_dialogue'"
  await db.exec("set role service_role; insert into swim_legends_studio values ('dialogue',1,false,'1','A','{}'); reset role")
  assert.deepEqual((await db.query(dialogue)).rows,[])
  const value={enabled:false,lines:{}}
  await db.exec('set role service_role')
  await db.query("insert into swim_legends_studio values ('dialogue',2,true,'1','A',$1)",[JSON.stringify(value)])
  await assert.rejects(insert('dialogue'))
  await db.exec('reset role')
  assert.deepEqual((await db.query(dialogue)).rows,[{setting_value:{revision:2,value}}])
  await db.exec('reset role; set role authenticated')
  await assert.rejects(db.exec('select * from swim_legends_studio'))
})
