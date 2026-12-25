import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { practiceView, practiceStats, recordDrill, recordSprint, validSprint, sprintStrokes, sprintKey } from '../shared/legends-practice.js'
import { trainingAction } from '../shared/legends-training.js'
import { relaySplit } from '../src/legends-relay.js'

test('All completed Academy attempts count, independently of energy and records. Retries do not count twice.',()=>{
  const week={swim:{earned:25},strength:{earned:0},dryland:{earned:0}}
  let state={},revision=0
  function send(body,now){
    const out=trainingAction({state,revision,week,points:1000},{revision,...body},now,'id'+revision)
    if(out.next){state=out.next;revision++}
    return out
  }
  function finish(mode,moves,limit=0){
    const {roundId}=send({action:'round-start',mode,limit,tier:0},1000)
    const end={action:'round-end',roundId,moves,score:1,energy:500,practice:{best:0}}
    assert.throws(()=>send(end,1100),/tiderna/)
    const {center,result}=send(end,20000)
    assert.equal(send(end,30000).next,undefined)
    assert.equal(center.practice,undefined)
    return result
  }
  const first=finish('fifteen',[235,1000,2000],25)
  const second=finish('fifteen',[625,95,3200])
  assert.equal(first.energy,25)
  assert.equal(second.energy,0)
  assert.equal(second.record,false)
  finish('launch',[0,800])
  const glide=finish('glide',[3600])
  const {reaction,block,fifteen,glide:glides}=practiceView(state)
  assert.deepEqual(block,{best:65,count:3,recent:[[20,65,'launch'],[20,116,'fifteen'],[20,77,'fifteen']]})
  assert.equal(state.practice.weekly.attempts,4)
  assert.deepEqual(reaction,{best:0,count:3,recent:[[20,0,'launch'],[20,625,'fifteen'],[20,235,'fifteen']]})
  assert.deepEqual(fifteen,{best:first.score,count:2,recent:[[20,second.score],[20,first.score]]})
  assert.deepEqual(glides,{best:glide.score,count:1,recent:[[20,glide.score]]})
  assert.deepEqual(state.bests.fifteen.replay,first.run.replay)
})

test('Legacy Academy bests survive without creating a fictitious past attempt',()=>{
  const old={practice:{series:{reaction:{recent:[[12,445,'launch']],count:1,best:445}}}}
  assert.equal(practiceView(old).block,undefined)
  old.practice=recordDrill(old,'launch',{launch:{reaction:230,block:76}},23000)
  assert.deepEqual(practiceView(old).block,{best:76,count:1,recent:[[23,76,'launch']]})
  assert.deepEqual(practiceView(old).reaction.recent,[[23,230,'launch'],[12,445,'launch']])
  const state={bests:{glide:{value:572},fifteen:{value:671},launch:{value:1000}}}
  assert.deepEqual(practiceView(state),{previousFifteen:{best:671,count:0,recent:[]},glide:{best:572,count:0,recent:[]}})
  state.practice=recordDrill(state,'glide',{value:401},23000)
  assert.deepEqual(practiceView(state).glide,{best:572,count:1,recent:[[23,401]]})
})

test('Five attempts unlock a mean and ten a nonoverlapping comparison, lower time or longer glide wins',()=>{
  const recent=[101,102,103,104,105,110,111,112,113,114,1000].map(n=>[5,n])
  assert.equal(practiceStats('reaction').latest,undefined)
  assert.equal(practiceStats('glide',{recent:recent.slice(0,1)}).delta,null)
  assert.equal(practiceStats('glide',{recent:recent.slice(0,4)}).average,null)
  assert.equal(practiceStats('glide',{recent:recent.slice(0,5)}).average,103)
  assert.equal(practiceStats('glide',{recent:recent.slice(0,9)}).change,null)
  assert.deepEqual(practiceStats('fifteen',{recent,best:92}),{
    latest:101,best:92,average:103,previous:112,change:9,delta:1,
  })
  assert.equal(practiceStats('glide',{recent}).change,-9)
  assert.equal(practiceStats('glide',{recent}).delta,-1)
  const times=[1302,1302,1302,1301,1301,1328,1328,1328,1329,1329].map(n=>[5,n])
  const stats=practiceStats('sprint',{recent:times})
  assert.equal(stats.change,26)
  assert.equal(stats.delta,0)
})

test('Solo marker times stay separate by stroke and pace, with guarded replay and no reaction',()=>{
  const attempt={id:randomUUID(),marker:.43,stroke:'freestyle',calm:false}
  assert.equal(validSprint(attempt),true)
  for(const partial of [{id:1},{id:'bad'},{stroke:'medley'},{calm:0},{marker:null},{marker:NaN},{marker:-.01},{marker:1.02}])
    assert.equal(validSprint({...attempt,...partial}),false)
  const state={practice:recordSprint({},attempt,'medley',11000)}
  assert.equal(recordSprint(state,attempt,'medley',12000),state.practice)
  for(const [stroke,calm] of [['breaststroke',false],['freestyle',true]]){
    state.practice=recordSprint(state,{...attempt,id:randomUUID(),stroke,calm},'medley',13000)
  }
  const results=practiceView(state)
  assert.equal(Object.keys(results).length,3)
  assert.equal(results.reaction,undefined)
  assert.equal(results.receipts,undefined)
  assert.equal(results[sprintKey('freestyle',false)].best,relaySplit(attempt.marker,'medley','freestyle',true,0))
})

test('A full set of 12 series is bounded inside training_state, including old bests and retry IDs',()=>{
  const state={}
  for(let i=0;i<30;i++){
    const now=1800000000000+i*10000
    state.practice=recordDrill(state,'fifteen',{value:1034+i,launch:{reaction:1000+i,block:153+i}},now)
    state.practice=recordDrill(state,'glide',{value:650-i},now)
    for(const stroke of sprintStrokes)for(const calm of [false,true]){
      state.practice=recordSprint(state,{id:randomUUID(),marker:.5+i*.01,stroke,calm},'freestyle',now)
    }
  }
  const view=practiceView(state)
  assert.equal(Object.keys(view).length,12)
  for(const series of Object.values(view)){
    assert.equal(series.count,30)
    assert.equal(series.recent.length,20)
    assert.equal(series.recent.at(-1)[0],1800000100)
    assert.ok(!series.recent.some(point=>point[1]===series.best))
  }
  assert.equal(view.glide.best,650)
  assert.equal(view.reaction.best,1000)
  assert.equal(state.practice.receipts.length,20)
  const jsonb=JSON.stringify(state).replaceAll(',',', ').replaceAll(':',': ')
  assert.ok(Buffer.byteLength(jsonb)<8192)
})

test('Stockholm practice weeks count attempts once, preserve the curve and exclude first results', async()=>{
  const {practiceWeek}=await import('../shared/legends-practice.js')
  const sunday=Date.parse('2027-01-03T22:59:59Z'), monday=sunday+1000
  assert.equal(practiceWeek(sunday),'2026-12-28')
  assert.equal(practiceWeek(monday),'2027-01-04')
  assert.equal(practiceWeek(Date.parse('2027-06-06T22:00:00Z')),'2027-06-07')
  const state={}
  const drill=(now,n)=>{state.practice=recordDrill(state,'fifteen',{value:800-n,launch:{reaction:250-n}},now)}
  drill(sunday,0)
  assert.deepEqual(state.practice.weekly,{week:'2026-12-28',attempts:1,bests:0})
  for(let n=1;n<25;n++)drill(monday+n*10000,n)
  assert.deepEqual(state.practice.weekly,{week:'2027-01-04',attempts:24,bests:24})
  assert.equal(state.practice.series.reaction.count,25)
  const attempt={id:randomUUID(),marker:.5,stroke:'freestyle',calm:false}
  state.practice=recordSprint(state,attempt,'freestyle',monday+360000)
  state.practice=recordSprint(state,attempt,'freestyle',monday+360000)
  assert.deepEqual(state.practice.weekly,{week:'2027-01-04',attempts:25,bests:24})
})

test('Coach trends use disjoint personal series, with a neutral 1% band and no cross-swimmer ranking',async()=>{
  const {practiceTrend,groupProgress}=await import('../shared/legends-monitor-practice.js')
  const series=n=>({recent:[n,n,n,n,n,98,99,100,101,102].map(v=>[0,v])})
  assert.equal(practiceTrend('glide',series(102)).status,'up')
  assert.equal(practiceTrend('reaction',series(102)).status,'review')
  assert.equal(practiceTrend('reaction',series(101)).status,'steady')
  assert.equal(practiceTrend('reaction',series(99)).tighter,true)
  assert.equal(practiceTrend('reaction',{recent:series(98).recent.slice(0,9)}).status,'waiting')
  assert.deepEqual(groupProgress([{attempts:4,bests:1,results:{reaction:series(90),glide:series(110)}},
    {attempts:0,bests:0,results:{}},{attempts:1,bests:0,results:{fifteen:series(101)}}]),
    {shared:3,active:2,attempts:5,bests:1,improved:1,comparable:2})
})
