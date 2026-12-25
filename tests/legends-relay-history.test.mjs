import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { checkedGoals,goalMetrics,goalTime,groupResults,lineupNote,parseGoal,relayResults,relayValue,seriesKey } from '../shared/legends-relay-history.js'
import { relayExample } from '../src/legends-arena/race.js'
import { replayPair } from '../src/legends-arena/history.js'
import { relayAnalysis,clipFrame } from '../src/legends-arena/relay.js'
import { studioHistory } from '../src/legends-history-demo.js'
import { exampleKm } from '../src/legends-km-demo.js'
import { eventChoices } from '../shared/legends-km-engine.js'

const ids=['a','b','c','d']
const team={ids,name:'Lag A',color:1,crest:0}
const people=ids.map(id=>({id,group:'junior'}))
const entry={id:0,lane:4,total:4300,times:[1100,1100,1000,1100],reactions:[75,13,28,21]}
const heat={event:0,round:'direct',number:1,entries:[entry],done:true}
const meet={id:'a',meet_date:'2026-03-04',group_ids:['junior'],status:'finished',pool:25,
  events:[{distance:25,stroke:'medley',relay:true,teams:[team]}],heats:[heat]}
const board={week_start:'2026-03-02',published:true,group_id:'junior',teams:[team],event:'medley',
  swims:Object.fromEntries(ids.map(id=>[id,[{time:1340},{time:1300},{}]]))}

test('relay series track the same four keys in order across renamed teams and changing lanes',()=>{
  const [a]=relayResults([meet],[],people)
  const b={...a,lane:2,team:{...team,name:'Nytt namn',color:0}}
  const c={...a,team:{...team,ids:[...ids].reverse()}}
  const d={...a,team:{...team,ids:['a','b','c','e']}}
  assert.equal(seriesKey(a),seriesKey(b))
  assert.equal(lineupNote(a,b),'')
  assert.match(lineupNote(a,c),/sträckordning/)
  assert.match(lineupNote(a,d),/laguppställning/)
  assert.equal(groupResults([a,b,c,d,{...a,pool:50},{...a,stroke:'freestyle'},{...a,distance:50}]).length,6)
  assert.deepEqual(a.changes,[13,28,21])
  assert.equal(relayValue(a,'exchange'),62)
  assert.equal(relayValue(a,'spread'),15)
  assert.equal(relayValue(a,'total'),4300)
})

test('only completed heats, consenting rosters and consistent splits supply KM comparisons',()=>{
  const broken=[{...entry,dns:true},{...entry,total:2},{...entry,reactions:[]},{...entry,times:null}]
  const invalid=broken.map(row=>({...meet,heats:[{...heat,entries:[row]}]}))
  const racing={...meet,status:'racing',heats:[heat,{...heat,done:false}]}
  const results=relayResults([...invalid,{...meet,status:'draft'},racing],[],people)
  assert.deepEqual(results.map(r=>r.key),['a:0:4'])
  assert.deepEqual(relayResults([meet],[board],people.slice(1)),[])
  assert.deepEqual(relayResults([meet],[board],people.map(p=>({...p,group:'other'}))),[])
})

test('weekly games take best completed attempts and never infer exchange times or merge with KM or simulations',()=>{
  const results=relayResults([meet],[board,{...board,simulated:true,week_start:'2026-03-09'},
    {...board,published:false},{...board,swims:{...board.swims,a:[{}]}}],people)
  assert.deepEqual(results.map(r=>r.kind),['week','km','sim'])
  assert.equal(groupResults(results).length,3)
  assert.equal(results[0].total,5200)
  assert.equal(relayValue(results[0],1),1300)
  assert.equal(relayValue(results[0],'exchange'),null)
  assert.deepEqual(goalMetrics(results[0]),['total'])
  assert.throws(()=>checkedGoals(results[0],{exchange:55}),{status:400})
})

test('shared goals use integer hundredths, Swedish or decimal input and allow clearing a goal',()=>{
  const [r]=relayResults([meet],[],people)
  for(const s of ['1:60','-1','1,234','12:','3x','.',''])assert.equal(parseGoal(s),null)
  for(const [s,n] of [['1:04,02',6402],['0.5',50],['0,03',3],['70',7000]]){
    assert.equal(parseGoal(s),n)
    assert.equal(parseGoal(goalTime(n,'total')),n)
  }
  for(const t of [{},{total:6450,exchange:60,spread:0}])assert.deepEqual(checkedGoals(r,t),t)
  for(const t of [[],null,{level:1},{exchange:0},{total:1.2},{spread:101},{total:null},{total:600000}]){
    assert.throws(()=>checkedGoals(r,t),{status:400})
  }
})

test('studio replays sync all three touches in all ten relay formats and keep the original clocks and outfits',async()=>{
  for(const pool of [25,50])for(const event of eventChoices(pool).filter(e=>e.relay)){
    const race=relayExample(event.stroke,event.distance,pool)
    const {request}=studioHistory(race)
    const {results}=request({action:'km-history'})
    assert.equal(results.length,12)
    for(const rows of groupResults(results)){
      const after=rows.at(-1),before=rows[0]
      assert.equal(after.stroke,event.stroke)
      assert.equal(after.distance,event.distance)
      const views=await replayPair(request,before,after)
      assert.notEqual(views[0].key,views[1].key)
      for(const [i,{team,race:replay}] of views.entries()){
        const row=i?after:before
        assert.equal(replay.pool,pool)
        assert.equal(team.lane,row.lane)
        assert.equal(team.total,row.total)
        const analysis=relayAnalysis(team)
        assert.equal(analysis.total,relayValue(row,'exchange'))
        assert.equal(analysis.spread,relayValue(row,'spread'))
        let clock=0
        for(const [k,change] of analysis.changes.entries()){
          clock+=row.splits[k]
          assert.equal(clipFrame(change,0).stamp,clock)
          assert.equal(clipFrame(change,row.changes[k]).stamp,change.release)
        }
      }
      const original=race.swimmers.find(s=>s.lane===after.lane)
      assert.deepEqual(views[1].team.times,original.times)
      assert.deepEqual(views[1].team.legs.map(l=>l.model.cap),original.legs.map(l=>l.model.cap))
    }
  }
})

test('replays reject changed or hidden members, never call the simulator, and load a shared meet once',async()=>{
  const request=exampleKm()
  const {results}=request({action:'km-history'})
  const rows=groupResults(results)[0]
  const [a,b]=rows
  const get=id=>request({action:'km-get',id})
  await assert.rejects(replayPair(request,a,a))
  await assert.rejects(replayPair(request,a,{...b,pool:50}))
  await assert.rejects(replayPair(({id})=>({...get(id),people:[]}),a,b))
  await assert.rejects(replayPair(request,a,{...b,changes:[50,51,52]}))
  const snap=structuredClone(get(a.meetId))
  snap.meet.heats.push(snap.meet.heats[a.heat])
  let reads=0
  await replayPair(body=>{
    assert.equal(body.action,'km-get')
    reads++
    return snap
  },a,{...a,heat:1,key:'final'})
  assert.equal(reads,1)
  request({action:'km-goal',resultKey:a.key,revision:0,targets:{exchange:72}})
  assert.equal(request({action:'km-history'}).goals[seriesKey(a)].targets.exchange,72)
  assert.deepEqual(exampleKm()({action:'km-history'}).goals,{})
})

test('SQL 190 and 201 preserve relay goals, service access and uniqueness per group, lineup and event',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  const sql=await readFile(new URL('../supabase/migrations/190_swim_legends_relay_goals.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec(sql)
  const extend=await readFile(new URL('../supabase/migrations/201_swim_legends_relay_200.sql',import.meta.url),'utf8')
  await db.exec("insert into swim_legends_relay_goals(group_ids,members,discipline,revision) values ('{demo}',array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()],'km-25-100-medley',7)")
  await db.exec(extend)
  await db.exec(extend)
  assert.equal((await db.query('select revision from swim_legends_relay_goals')).rows[0].revision,7)
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    await assert.rejects(db.exec('select * from swim_legends_relay_goals'),/permission denied/)
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const members=[1,2,3,4].map(i=>'20000000-0000-4000-8000-00000000000'+i)
  const save=(discipline,group=members)=>db.query("insert into swim_legends_relay_goals(group_ids,members,discipline) values ('{junior}',$1,$2) returning *",[group,discipline])
  for(const pool of [25,50])for(const event of eventChoices(pool).filter(e=>e.relay)){
    const key=['km',pool,event.distance,event.stroke].join('-')
    assert.equal((await save(key)).rows[0].revision,1)
  }
  await save('week-25-25-medley')
  await save('sim-25-25-medley')
  await assert.rejects(save('week-25-25-medley'),/duplicate key/)
  await save('week-25-25-medley',[...members].reverse())
  await assert.rejects(save('km-50-25-medley'),/check constraint/)
  await assert.rejects(save('km-25-200-medley'),/check constraint/)
  await assert.rejects(save('week-25-200-freestyle'),/check constraint/)
  await assert.rejects(save('week-25-25-medley',members.slice(0,3)),/check constraint/)
})
