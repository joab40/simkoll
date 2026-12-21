import test from 'node:test'
import assert from 'node:assert/strict'
import { academyResult, glideMeters, glidePlan, startSkills, takeoff } from '../shared/legends-academy.js'
import { trainingAction } from '../shared/legends-training.js'
import { stationFor, stationGainz } from '../shared/legends-shop.js'

test('Timing, entry and strength all affect the start. Good technique beats raw power.',()=>{
  const base=startSkills({})
  const fast=takeoff(base,200,1000),slow=takeoff(base,740,1000)
  assert.ok(fast.speed>slow.speed && fast.flight>slow.flight)
  for(const key of ['rope','jump','squat']){
    const trained=takeoff(startSkills({[key]:300}),200,1000)
    assert.ok(trained.speed>fast.speed && trained.flight>fast.flight)
  }
  assert.equal(fast.angle,28)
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
  const week={swim:{earned:energy},strength:{earned:55},dryland:{earned:45}}
  function send(body,now=0){
    const out=trainingAction({state,revision,week,points:1000},{revision,...body},now,'id'+revision)
    if(out.next){state=out.next;revision++}
    return out
  }
  const begin=(mode,limit=25,tier=0)=>send({action:'round-start',mode,limit,tier}).roundId
  const end=(roundId,moves,now=20000)=>send({action:'round-end',roundId,moves,score:1,energy:500,bonus:600,gainz:{rope:8000}},now)
  return {begin,end,read:()=>send({action:'center'}).center}
}

test('Swimming energy and owned goggles apply to Gainz once. Records use the pre-award avatar.',()=>{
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
  assert.equal(center.areas.swim.energy,35)
  assert.equal(center.areas.strength.energy,55)
  assert.equal(center.areas.dryland.energy,45)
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
  assert.equal(full.end(full.begin('glide',0),[2000]).center.areas.swim.energy,50)
})
