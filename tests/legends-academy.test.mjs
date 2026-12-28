import test from 'node:test'
import assert from 'node:assert/strict'
import { academyResult, glideMeters, glidePlan, startSkills, takeoff } from '../shared/legends-academy.js'
import { trainingAction } from '../shared/legends-training.js'
import { stationFor, stationGainz } from '../shared/legends-shop.js'
import { swimRace } from '../shared/legends-km-engine.js'
import { trialScore } from '../shared/legends-trials.js'
import { runDrill } from '../src/legends-academy-play.js'
import { practiceView } from '../shared/legends-practice.js'

test('Startjakten holds the feet until release and the push does not consume any aiming time',t=>{
  let now=0,frame,scene,stage,moves
  t.mock.method(performance,'now',()=>now)
  const env={document:new EventTarget(),requestAnimationFrame:cb=>{frame=cb},cancelAnimationFrame:()=>{}}
  for(const [key,val] of Object.entries(env)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=val
  }
  const drill=runDrill({mode:'launch',id:'local',gainz:{},draw:s=>{scene=s},change:s=>{stage=s},
    gauge:{style:{setProperty(){}}},readout:{},finish:ms=>{moves=ms}})
  const tick=time=>{now=time;frame(time)}
  tick(3000)
  assert.equal(stage,'signal')
  now+=230
  drill.down()
  tick(3500)
  assert.equal(stage,'drive')
  assert.equal(scene.air,0)
  assert.ok(scene.drive>.9)
  tick(3759)
  assert.equal(stage,'drive')
  tick(3760)
  assert.equal(stage,'aim')
  tick(4760)
  drill.down()
  tick(5140)
  assert.equal(scene.time,1220)
  tick(6100)
  assert.deepEqual(moves,[230,1000])
  drill.stop()
})

test('Start clock separates tap and push, then counts flight exactly once before the 15 m swim',()=>{
  const trained={launch:12000,jump:12000,squat:12000,rope:12000,fifteen:12000}
  const start=(ms,gainz={})=>academyResult('launch',gainz,[ms,1000]).launch
  assert.equal(start(230).block,76)
  assert.equal(start(445).reaction,445)
  assert.equal(start(445).block,98)
  assert.equal(start(180,trained).block,61)
  assert.equal(start(120,trained).block,55)
  assert.equal(start(0,trained).block,55)
  assert.ok(start(230,{launch:300}).block<start(230).block)
  const run=academyResult('fifteen',{},[230,1000,2000])
  assert.equal(run.launch.block,76)
  assert.equal(run.replay.entry,1.22)
  assert.equal(run.value,Math.round((1.22+2+run.replay.swim)*100))
  assert.equal(academyResult('glide',{},[2300]).replay.entry,0)
  for(const [skill,gainz] of [[0,{}],[100,trained]]){
    const base=swimRace({stroke:'freestyle',distance:50},50,[{model:{},skills:{start:skill}}],()=>.5)
    for(const ms of [0,120,180,230,445,650]){
      const score=trialScore({base},[ms])
      assert.equal(score.reactions[0],start(ms,gainz).block)
      assert.equal(score.total-score.reactions[0],base.total-base.reactions[0])
    }
  }
})

test('Timing, entry and strength all affect the start. Good technique beats raw power.',()=>{
  const base=startSkills({})
  const fast=takeoff(base,200,1000),slow=takeoff(base,740,1000)
  assert.ok(fast.speed>slow.speed && fast.flight>slow.flight)
  for(const key of ['rope','jump','squat']){
    const trained=takeoff(startSkills({[key]:300}),200,1000)
    assert.ok(trained.speed>fast.speed && trained.flight>fast.flight)
  }
  assert.equal(fast.angle,36.5)
  assert.equal(fast.clean,true)
  assert.equal(takeoff(base,200,1200).clean,false)
  assert.equal(takeoff(startSkills({launch:400}),200,1200).clean,true)
  const trained=startSkills({squat:2000,rope:2000,jump:2000})
  assert.ok(takeoff(trained,200,0).speed<fast.speed)
  assert.ok(takeoff(trained,200,1800).speed<fast.speed)
  const race=ms=>academyResult('fifteen',{},[200,ms,2000])
  assert.ok(race(1000).value<race(400).value && race(1000).value<race(1600).value)
  assert.ok(race(1000).value>academyResult('fifteen',{fifteen:250},[200,1000,2000]).value)
})

test('Isolated glide has a fixed push. Training improves drag and timing. Waiting forever cannot win.',()=>{
  const plan=g=>glidePlan('glide',startSkills(g))
  const base=plan({})
  assert.deepEqual(plan({squat:900,launch:900}),base)
  assert.equal(glideMeters(base,0),0)
  for(const key of ['core','glide']){
    const improved=plan({[key]:300})
    assert.equal(improved.speed,base.speed)
    assert.ok(improved.window>base.window)
    assert.ok(glideMeters(improved,2200)>glideMeters(base,2200))
  }
  const attempt=hold=>academyResult('glide',{},[hold])
  const best=attempt(Math.round(base.ideal))
  assert.equal(best.hits,1)
  assert.ok(attempt(1200).value<best.value && attempt(4800).value<best.value)
  assert.ok(attempt(4800).replay.glide>best.replay.glide)
})

function game(state={},energy=50){
  let revision=0
  const week={swim:{earned:energy},strength:{earned:0},dryland:{earned:0}}
  function send(body,now=0){
    const out=trainingAction({state,revision,week,points:1000},{revision,...body},now,'id'+revision)
    if(out.next){state=out.next;revision++}
    return out
  }
  const begin=(mode,limit=25,tier=0)=>send({action:'round-start',mode,limit,tier}).roundId
  const end=(roundId,moves,now=20000)=>send({action:'round-end',roundId,moves,score:1,energy:500,bonus:600,gainz:{rope:8000}},now)
  return {begin,end,read:()=>send({action:'center'}).center}
}

test('the 2D start keeps the server angle and zone from round start across a studio publication',()=>{
  const week={swim:{earned:50},strength:{earned:0},dryland:{earned:0}}
  const config={week,points:1000,technique:{freestyle:{blockEntry:39.5,blockWindow:1}}}
  const start=trainingAction({...config,state:{},revision:0},{action:'round-start',mode:'launch',tier:0,revision:0,limit:0},0,'start')
  assert.deepEqual(start.center.startEntry,{target:39.5,zone:1})
  const {result}=trainingAction({...config,state:start.next,revision:1,technique:undefined},
    {action:'round-end',roundId:'start',revision:1,moves:[230,1150],entry:{target:12,zone:10}},12000)
  assert.equal(result.run.launch.angle,41)
  assert.equal(result.run.launch.clean,false)
  assert.equal(result.run.replay.angle,41)
})

test('An earlier 15 m ghost stays in its own history when starting the new clock',()=>{
  const best={value:641,replay:{entry:.65}}
  const state={bests:{fifteen:best},practice:{series:{fifteen:{best:641,recent:[[5,641]],count:1}}}}
  const player=game(state,0)
  assert.equal(player.read().bests.fifteen,undefined)
  const {next,result}=player.end(player.begin('fifteen'),[230,1000,2000])
  assert.equal(result.previous,undefined)
  assert.equal(result.record,true)
  assert.equal(next.practice.weekly.bests,0)
  assert.deepEqual(next.bests.previousFifteen,best)
  assert.deepEqual(practiceView(next).previousFifteen,state.practice.series.fifteen)
  assert.equal(practiceView(next).fifteen.count,1)
  assert.equal(practiceView(next).fifteen.best,result.score)
  assert.equal(player.end(player.begin('fifteen'),[350,1000,2000]).result.previous,result.score)
})

test('Shared energy and owned goggles apply to Gainz once. Records use the pre-award avatar.',()=>{
  const player=game({owned:['swim-1'],reserve:{swim:10},gainz:{turn:20}})
  assert.throws(()=>player.begin('fifteen',25,2),/äger/)
  const id=player.begin('fifteen',25,1)
  assert.throws(()=>player.end(id,[235,1000,2000],100),/tiderna/)
  for(const moves of [[],[true,1000,2000],[2.5,500,500],[3000,0,100],[200,1801,2000],[200,500,-1],[200,500,0],[200,500,4801]]){
    assert.throws(()=>player.end(id,moves),/tiderna/)
  }
  const moves=[210,1000,2050]
  const {center,result}=player.end(id,moves)
  assert.equal(result.energy,25)
  assert.equal(result.bonus,3)
  assert.equal(result.hits,3)
  assert.deepEqual(result.run,academyResult('fifteen',{},moves))
  assert.deepEqual(center.gainz,{turn:20,fifteen:28})
  assert.equal(center.energy,35)
  assert.equal(center.reserve,0)
  assert.equal(center.earned,50)
  assert.equal(stationGainz(center,stationFor('fifteen')),48)
  assert.deepEqual(player.end(id,moves).result,result)
  assert.deepEqual(player.read(),center)
})

test('Free play, abandoned attempts, retries and different record directions are independent',()=>{
  const player=game({},0)
  const old=player.begin('glide')
  const launch=player.begin('launch')
  assert.throws(()=>player.end(old,[2000]),{status:409})
  const first=player.end(launch,[530,650])
  assert.equal(first.result.energy,0)
  assert.equal(first.result.record,true)
  for(const [mode,slow,fast] of [
    ['launch',[530,650],[200,1000]],['glide',[800],[2030]],['fifteen',[625,500,650],[200,1000,2050]],
  ]){
    player.end(player.begin(mode),slow)
    const top=player.end(player.begin(mode),fast)
    assert.equal(top.result.record,true)
    const retry=player.end(player.begin(mode),slow)
    assert.equal(retry.result.record,false)
    assert.equal(retry.result.bonus,0)
    assert.equal(retry.center.gainz[mode],0)
    assert.deepEqual(retry.center.bests[mode].replay,top.result.run.replay)
    assert.equal(retry.center.bests[mode].value,top.result.score)
  }
  assert.equal(Object.keys(player.read().bests).length,3)
  const full=game()
  assert.equal(full.end(full.begin('glide',0),[2000]).center.energy,50)
})
