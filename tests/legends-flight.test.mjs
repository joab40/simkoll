import test from 'node:test'
import assert from 'node:assert/strict'
import { backCue,backFlightFields,backProgress,startLevel,progressStartLevel,flightFields,sweepCue,sweepProgress } from '../shared/legends-entry.js'
import { defaultTechniques,techniqueDefaults,validTechniques } from '../shared/legends-technique.js'
import { initial } from '../shared/legends-player.js'
import { recordSprint,practiceView,savedStarts,validSprint } from '../shared/legends-practice.js'
import { swimRace,raceSkills } from '../shared/legends-km-engine.js'
import { beginTrial,competitionBook,finishTrial,trialKey } from '../shared/legends-trials.js'
import { logSwim } from '../shared/legends-tour-season.js'
import { clock } from '../server/legends-duels.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { blockContacts,skeleton } from '../src/legends-arena/skeleton.js'
import { raceFromHeat,techniqueSwimmer } from '../src/legends-arena/race.js'
import { trialRace,trialReplayHeat } from '../src/legends-arena/trial.js'

const event={stroke:'freestyle',distance:50,pool:25}
const athlete={nickname:'Test',model:initial}
const trained=careerProgress({played:{launch:6300,jump:2200,glide:1800}})
const level=progressStartLevel(trained)
const pose=(p,seconds)=>skeleton(p,p.reaction+seconds)
const legs=(p,seconds)=>pose(p,seconds).limbs.map(({leg})=>leg)
function toes(p,seconds){
  const {limbs,lower,center,scale}=pose(p,seconds)
  return limbs.map(({leg})=>leg.ankle.clone().addScaledVector(leg.foot,.19)
    .applyQuaternion(lower).multiplyScalar(scale).add(center))
}

test('career, trial and KM use the same start level without changing the race clock',()=>{
  assert.equal(progressStartLevel(careerProgress()),0)
  assert.equal(startLevel({start:100}),65)
  assert.equal(startLevel({power:100}),20)
  assert.equal(startLevel({technique:100}),15)
  assert.ok(level>0&&level<100)
  const skills=raceSkills(trained)
  const row=swimRace(event,25,[{...athlete,skills}],()=>.5)
  const attempt=beginTrial(event,initial,trained,{},'test',0)
  assert.equal(row.startLevel,level)
  assert.equal(attempt.base.startLevel,level)
  const live=trialRace(attempt,athlete)
  assert.equal(live.me.startLevel,level)
  live.press(.22)
  assert.equal(live.me.startLevel,level)
  const {last,tests}=finishTrial({active:attempt},{id:'test',moves:[220,0],startLevel:100},50000,'2026-01-15')
  const score=last.result
  assert.equal(score.startLevel,level)
  const replay=raceFromHeat(trialReplayHeat(event,25,athlete,score))
  assert.equal(replay.winner.startLevel,level)
  assert.deepEqual(replay.winner.times,score.times)
  const next=beginTrial(event,initial,careerProgress(),{tests},'new',0)
  assert.equal(next.ghost.startLevel,level)
  assert.equal(next.base.startLevel,0)
  assert.equal(clock(score,2).startLevel,level)
  assert.equal(logSwim({...score,award:{coins:0}}).startLevel,level)
  const meet={status:'finished',pool:25,events:[event],meet_date:'2026-01-18',
    heats:[{event:0,done:true,entries:[{...row,id:'one'}]}]}
  assert.equal(competitionBook([meet],'one')[trialKey(25,event)].best.startLevel,level)
  const {startLevel:ignored,...old}=score
  const archived=raceFromHeat(trialReplayHeat(event,25,athlete,old)).winner
  assert.deepEqual(legs(archived,.124),legs({...replay.winner,startLevel:0},.124))
  assert.equal(replay.winner.finish,archived.finish)
  assert.equal(archived.reaction,replay.winner.reaction)
})

test('the rear foot leads progressively after release and both legs rejoin before any allowed hand entry',()=>{
  for(const stroke of ['freestyle','butterfly','breaststroke'])for(const size of [.93,1.16]){
    const basic={...techniqueSwimmer(4,stroke),size,startLevel:0}
    let height=-Infinity
    for(const startLevel of [0,25,50,75,90,100]){
      const p={...basic,startLevel}
      const [front,rear]=toes(p,.124)
      assert.ok(rear.y>height)
      height=rear.y
      assert.ok(front.y>.74)
      assert.deepEqual(legs(p,-.11),legs(basic,-.11))
      assert.deepEqual(legs(p,0)[0],legs(basic,0)[0])
      assert.deepEqual(legs(p,.51),legs(basic,.51))
      const drill={...p,drill:{angle:36.5}}
      for(const t of [0,.124,.302,.42])assert.deepEqual(legs(drill,t),legs(p,t))
    }
    for(const angle of [21,36.5,52]){
      const p={...basic,drill:{angle},technique:{legGather:0,legSweep:27},startLevel:100}
      const entry=blockContacts(p)
      assert.deepEqual(entry,blockContacts({...p,startLevel:0}))
      assert.deepEqual(legs(p,entry.hands.since),legs(basic,entry.hands.since))
      assert.deepEqual(legs(p,1.5),legs({...p,startLevel:0},1.5))
    }
  }
})

test('the sweep preserves joints and clears the block at maximum lift and early gathering',()=>{
  const p={...techniqueSwimmer(1,'freestyle'),startLevel:100,technique:{legSweep:27,legGather:65}}
  let prev
  for(let ms=-110;ms<=505;ms+=3){
    const t=ms/1000
    const feet=toes(p,t)
    if(t>=0)assert.ok(feet[0].y>.74)
    for(const [i,leg] of legs(p,t).entries()){
      if(prev)assert.ok(feet[i].distanceTo(prev[i])<.055)
      assert.ok(Math.abs(leg.knee.distanceTo(leg.hip)-.456)<.00001)
      assert.ok(Math.abs(leg.knee.distanceTo(leg.ankle)-.44)<.00001)
    }
    prev=feet
  }
  assert.ok(toes(p,.302)[1].y<toes({...p,technique:{legSweep:27,legGather:0}},.302)[1].y)
  assert.deepEqual(legs({...p,technique:{legSweep:0}},.124),legs({...p,startLevel:0},.124))
  assert.deepEqual(legs({...p,startLevel:50,technique:{sweepPeak:50}},.124),legs({...p,technique:{}},.124))
})

test('backstroke and relay exchanges do not get a block sweep, including a medley relay',()=>{
  const team=Array(4).fill({...athlete,skills:raceSkills(trained)})
  for(const stroke of ['freestyle','medley']){
    const relay={stroke,relay:true,distance:50,teams:[{name:'Lag'}]}
    const score=swimRace(relay,25,team,()=>.5)
    const lane={...score,lane:4,id:0,swimmers:team.flatMap(a=>[a,a])}
    const {winner}=raceFromHeat({lanes:[lane],event:relay,pool:25,laneCount:8})
    assert.equal(winner.legs[0].startLevel,level)
    for(const [i,p] of winner.legs.entries()){
      if(!i&&stroke==='freestyle')assert.ok(pose(p,.124).m.sweep>0)
      else if(!i){
        const {m}=pose(p,.124)
        assert.ok(m.backLevel>0)
        assert.equal(m.sweep,0)
      }else{
        assert.equal(pose(p,.124).m.backLevel,null)
        assert.deepEqual(legs({...p,startLevel:100},.124),legs({...p,startLevel:0},.124))
      }
    }
  }
})

test('only the first completed 3D block start is kept privately, even after the history rolls over',()=>{
  const attempt={id:crypto.randomUUID(),clock:2,calm:false,marker:.5,stroke:'freestyle'}
  const swimmer={model:initial,progress:trained}
  const state={}
  for(const angle of [0,20.5,27.23,52.5,'32',NaN])assert.equal(validSprint({...attempt,angle}),false)
  assert.equal(validSprint({...attempt,stroke:'backstroke',angle:46.5}),false)
  for(const stroke of ['backstroke','freestyle']){
    state.practice=recordSprint(state,{...attempt,id:crypto.randomUUID(),stroke},'freestyle',100,swimmer)
    assert.equal(state.practice.firstBlockStart,undefined)
  }
  const first={...attempt,angle:34.5,startLevel:100}
  state.practice=recordSprint(state,first,'freestyle',1234,swimmer)
  assert.equal(recordSprint(state,first,'freestyle',4567,swimmer),state.practice)
  for(let i=0;i<24;i++)state.practice=recordSprint(state,{...attempt,id:crypto.randomUUID(),angle:37},
    'freestyle',5000+i,{...swimmer,progress:careerProgress()})
  assert.deepEqual(state.practice.firstBlockStart,{angle:34.5,startLevel:level,at:1234,stroke:'freestyle'})
  assert.equal(practiceView(state).firstBlockStart,undefined)
})

test('older studio profiles receive defaults on read and new controls have bounded steps',()=>{
  assert.equal(new Set([25,50,75,90,100].map(level=>sweepCue(level))).size,5)
  assert.equal(sweepProgress(40,{sweepPeak:80}),.5)
  assert.equal(sweepCue(60,{sweepPeak:60}),sweepCue(100))
  assert.match(sweepCue(100,{legSweep:0}),/avstängt/)
  const old=structuredClone(defaultTechniques)
  for(const [id] of flightFields)delete old.freestyle[id]
  assert.deepEqual(techniqueDefaults(old),defaultTechniques)
  assert.ok(!validTechniques(old))
  for(const [id,,initial,min,max,step] of flightFields){
    assert.equal(defaultTechniques.backstroke[id],undefined)
    for(const value of [min-step,initial+step/2,max+step,NaN]){
      const bad=structuredClone(defaultTechniques)
      bad.butterfly[id]=value
      assert.ok(!validTechniques(bad))
    }
  }
})

test('back starts lift the hips earlier and gather the feet at the hand entry, with the same angles in drills and races',()=>{
  const base=techniqueSwimmer(4,'backstroke')
  for(const size of [.93,1,1.16]){
    let previous
    for(const startLevel of [0,25,50,75,100]){
      const p={...base,size,startLevel}
      const drill={...p,drill:{angle:32.5}}
      const {hands,feet}=blockContacts(p)
      const spread=Math.abs(hands.x-feet.x)
      assert.ok(hands.since<feet.since)
      for(const t of [0,.16,.3,hands.since,feet.since])assert.deepEqual(pose(drill,t),pose(p,t))
      const {m}=pose(p,hands.since)
      assert.equal(m.backLevel,startLevel/100)
      assert.ok(Math.abs(m.pitch*180/Math.PI+32.5)<.01)
      if(previous){
        assert.ok(pose(p,0).center.y>pose(previous,0).center.y)
        assert.ok(pose(p,.16).center.y>pose(previous,.16).center.y)
        assert.ok(toes(p,.30)[0].y<toes(previous,.30)[0].y)
        const earlier=blockContacts(previous)
        assert.deepEqual(hands,earlier.hands)
        assert.ok(spread<Math.abs(earlier.hands.x-earlier.feet.x))
        assert.deepEqual(pose(p,2),pose(previous,2))
      }
      if(startLevel===100)assert.ok(spread<.1)
      previous=p
    }
  }
})

test('wall contact and joint lengths hold, and the feet clear the water only once, even at shallow entry',()=>{
  const base=techniqueSwimmer(4,'backstroke')
  for(const [angle,technique] of [
    [19,{backEntry:27,backArm:45,backLift:0,backArch:18,backFollow:28}],
    [32.5,{}],
    [46,{backEntry:38,backArm:55,backLift:13,backArch:18,backFollow:28}],
  ])for(const size of [.93,1.16])for(const startLevel of [0,100]){
    const p={...base,size,technique,startLevel,drill:{angle}}
    const {hands,feet}=blockContacts(p)
    assert.ok(Math.abs(pose(p,hands.since).m.pitch*180/Math.PI+angle)<.01)
    let prev,clear=false
    for(let ms=-240;ms<=1450;ms+=3){
      const t=ms/1000
      const {limbs:[{leg}],lower,center}=pose(p,t)
      const ankle=leg.ankle.clone().applyQuaternion(lower).multiplyScalar(size).add(center)
      const toe=ankle.clone().addScaledVector(leg.foot.clone().applyQuaternion(lower),.19*size)
      assert.ok(Math.abs(leg.knee.distanceTo(leg.hip)-.456)<.00001)
      assert.ok(Math.abs(leg.knee.distanceTo(leg.ankle)-.44)<.00001)
      if(t<=0)assert.ok(Math.abs(ankle.x/size-.053)<.0001)
      if(prev)assert.ok(toe.distanceTo(prev)<.055)
      if(toe.y>0)clear=true
      if(clear&&t<feet.since-.002)assert.ok(toe.y>=0)
      if(t>feet.since+.002)assert.ok(toe.y<0)
      prev=toe
    }
    assert.ok(clear)
  }
})

test('backstroke trial, saved race and PB ghost retain their own level without changing old replays',()=>{
  const back={...event,stroke:'backstroke'}
  const attempt=beginTrial(back,initial,trained,{},'test',0)
  assert.equal(trialRace(attempt,athlete).me.startLevel,level)
  const {last,tests}=finishTrial({active:attempt},{id:'test',moves:[220,0],startLevel:100},50000,'2026-01-15')
  const score=last.result
  assert.equal(score.startLevel,level)
  const next=beginTrial(back,initial,careerProgress(),{tests},'new',0)
  assert.equal(next.ghost.startLevel,level)
  assert.equal(next.base.startLevel,0)
  const replay=row=>raceFromHeat(trialReplayHeat(back,25,athlete,row)).winner
  const p=replay(score),old=replay({...score,startLevel:undefined})
  assert.equal(pose(p,.16).m.backLevel,level/100)
  assert.equal(pose(old,.16).m.backLevel,null)
  assert.equal(pose({...p,legacyMotion:true},.16).m.backLevel,null)
  assert.equal(pose(p,p.marks[0]-p.reaction+.16).m.backLevel,null)
  assert.equal(p.finish,old.finish)
  assert.equal(p.reaction,old.reaction)
  assert.deepEqual(p.times,old.times)
})

test('private first back and block starts survive each other and history rollover in either order',()=>{
  const attempt={id:crypto.randomUUID(),clock:2,calm:false,marker:.5,stroke:'backstroke',startLevel:100}
  for(const angle of [19,32.5,46])assert.ok(validSprint({...attempt,angle}))
  for(const angle of [18.5,46.5,32.2,NaN,'32'])assert.ok(!validSprint({...attempt,angle}))
  assert.ok(!validSprint({...attempt,clock:undefined,angle:32}))
  for(const backFirst of [true,false]){
    const state={}
    const record=(stroke,angle,at,progress=trained)=>{
      const run={...attempt,stroke,angle,id:crypto.randomUUID()}
      state.practice=recordSprint(state,run,'freestyle',at,{model:initial,progress})
    }
    record('backstroke',undefined,100)
    assert.deepEqual(savedStarts(state.practice),{})
    if(backFirst)record('backstroke',31.5,200)
    record('breaststroke',35,300)
    if(!backFirst)record('backstroke',31.5,400)
    for(let i=0;i<24;i++)record('backstroke',38,500+i,careerProgress())
    assert.deepEqual(savedStarts(state.practice),{
      firstBackStart:{angle:31.5,startLevel:level,at:backFirst?200:400,stroke:'backstroke'},
      firstBlockStart:{angle:35,startLevel:level,at:300,stroke:'breaststroke'},
    })
    assert.deepEqual(savedStarts(practiceView(state)),{})
  }
})

test('backstroke controls are bounded and independent, and older studio profiles get defaults',()=>{
  const old=structuredClone(defaultTechniques)
  for(const [id,,initial,min,max,step] of backFlightFields){
    delete old.backstroke[id]
    assert.equal(defaultTechniques.freestyle[id],undefined)
    for(const value of [min-step,initial+step/2,max+step,NaN]){
      const bad=structuredClone(defaultTechniques)
      bad.backstroke[id]=value
      assert.ok(!validTechniques(bad))
    }
  }
  assert.deepEqual(techniqueDefaults(old),defaultTechniques)
  assert.ok(!validTechniques(old))
  assert.equal(backProgress(40,{backPeak:80}),.5)
  assert.equal(backCue(60,{backPeak:60}),backCue(100))
  const off={backLift:0,backArch:0,backFollow:0}
  assert.match(backCue(100,off),/avstängd/)
  const p=techniqueSwimmer(4,'backstroke')
  for(const [technique,a,b] of [[off,0,100],[{backPeak:60},60,100]]){
    const from={...p,technique,startLevel:a},to={...p,technique,startLevel:b}
    for(const t of [0,.16,.3,.85,1.1]){
      assert.deepEqual(pose(from,t).center,pose(to,t).center)
      assert.deepEqual(toes(from,t),toes(to,t))
    }
    assert.deepEqual(blockContacts(from),blockContacts(to))
  }
})
