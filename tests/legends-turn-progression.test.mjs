import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { techniqueDefaults,validTechniques } from '../shared/legends-technique.js'
import { progressTurnLevel,turnLevel,turnProfile,turnRules,flipTurn,turnFields } from '../shared/legends-turn.js'
import { swimRace,raceSkills } from '../shared/legends-km-engine.js'
import { visibleHeat } from '../shared/legends-km.js'
import { beginTrial,finishTrial,trialScore } from '../shared/legends-trials.js'
import { logSwim } from '../shared/legends-tour-season.js'
import { practiceView,recordSprint } from '../shared/legends-practice.js'
import { trainingAction,roundRules } from '../shared/legends-training.js'
import { clock } from '../server/legends-duels.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { turnFeedback,turnPoses } from '../src/legends-quick-turn.js'
import { practiceLane,turnMetrics } from '../src/legends-arena/practice-lane.js'
import { motion,raceFromHeat,sectionPlan,techniqueSwimmer } from '../src/legends-arena/race.js'
import { laneTrack,timeAt } from '../src/legends-arena/telemetry.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { trialRace,trialReplayHeat,trialClip } from '../src/legends-arena/trial.js'
import { chaseClip,chaseMoments } from '../src/legends-arena/chase.js'

const event={stroke:'freestyle',distance:50,pool:25}
const athlete={nickname:'Test',model:initial}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y)

test('issued trial level is shared with KM, live swimming, PB, tour and duel clocks without adding a time bonus',()=>{
  const progress=careerProgress({played:{turn:4200,launch:1200}})
  const level=progressTurnLevel(progress)
  assert.ok(level>0&&level<100)
  assert.equal(turnLevel(100,0),50)
  assert.equal(turnLevel(0,5000),32)
  assert.equal(progressTurnLevel(careerProgress()),0)
  const skills=raceSkills(progress)
  const actual=swimRace(event,25,[{...athlete,skills}],()=>.5)
  assert.equal(actual.turnLevel,level)
  assert.equal(swimRace(event,50,[{...athlete,skills}],()=>.5).turnLevel,undefined)
  const attempt=beginTrial(event,initial,progress,{},'test',0)
  const live=trialRace(attempt,athlete)
  assert.equal(live.me.turnLevel,level)
  live.press(.22)
  live.press(live.me.split)
  assert.equal(live.me.turnLevel,level)
  const moves=[220,0]
  const {last,tests}=finishTrial({active:attempt},{id:'test',moves,turnLevel:100},50000,'2026-01-15')
  const score=last.result
  assert.equal(score.turnLevel,level)
  assert.equal(logSwim({...score,award:{coins:0}}).turnLevel,level)
  assert.equal(clock(score,2).turnLevel,level)
  const next=beginTrial(event,initial,careerProgress(),{tests},'new',0)
  assert.equal(next.ghost.turnLevel,level)
  assert.equal(next.base.turnLevel,0)
  const changes={...attempt.base,turnLevel:100}
  assert.deepEqual(trialScore({base:changes},moves).times,score.times)
  const replay=raceFromHeat(trialReplayHeat(event,25,athlete,score))
  const p=replay.winner
  const release=p.split+sectionPlan(p,1).turn.release
  assert.equal(p.turnLevel,level)
  near(replay.chapters.find(([,name])=>name==='Frånskjut')[0],release)
  const clip=trialClip({kind:'turn',index:1},score,null,25,event)
  near(clip.chapters.find(([,name])=>name==='Frånskjut')[0],release)
  const archived=raceFromHeat(trialReplayHeat(event,25,athlete,{...score,turnLevel:undefined})).winner
  assert.equal(sectionPlan(archived,1).turn,null)
  assert.equal(archived.finish,p.finish)
  assert.deepEqual(archived.marks,p.marks)
})

test('relays retain each leg’s own turns and filter levels by swimmer visibility',()=>{
  const levels=[0,32,63,100]
  const ids=['a','b','c','d']
  const relay={...event,relay:true,teams:[{ids,name:'Lag'}]}
  const swimmers=levels.map(turn=>({...athlete,skills:{turn}}))
  const row={...swimRace(relay,25,swimmers,()=>.5),id:0,lane:4,swimmers:swimmers.flatMap(a=>[a,a])}
  const {winner}=raceFromHeat({lanes:[row],event:relay,pool:25,laneCount:8})
  assert.deepEqual(winner.legs.map(p=>p.turnLevel),levels)
  assert.deepEqual(winner.legs.map(p=>sectionPlan(p,1).turn.u),levels.map(n=>n/100))
  const [filtered]=visibleHeat({entries:[row]},relay.teams,new Set(['b','d'])).entries
  assert.deepEqual(filtered.turnLevels,[null,32,null,100])
  assert.equal(filtered.startLevel,undefined)
  assert.deepEqual(row.turnLevels,levels)
  assert.equal(visibleHeat({entries:[{id:'a',turnLevel:21}]},null,new Set()).entries[0].turnLevel,undefined)
})

test('higher levels compress each turn, improve the measured 15 m and leave on a faster, flatter line',()=>{
  for(const stroke of strokes){
    const p=practiceLane(initial,stroke).winner
    let previous
    for(const level of [0,25,50,75,100]){
      p.turnLevel=level
      const t=turnMetrics(p,level)
      const track=laneTrack(p)
      assert.equal(t.section,Math.round((timeAt(track,35)-timeAt(track,20))*100))
      assert.equal(timeAt(track,25),p.split)
      assert.equal(timeAt(track,50),p.finish)
      assert.equal(t.flip,flipTurn(stroke))
      assert.equal(t.target,6)
      const at=dt=>motion(p,p.split+t.release+dt)
      const a=at(.18),b=at(.23)
      near(a.pitch*180/Math.PI,-t.angle)
      near((b.y-a.y)/(b.distance-a.distance),Math.tan(a.pitch))
      near(Math.hypot(b.distance-a.distance,b.y-a.y)/.05,t.velocity)
      if(previous){
        for(const key of ['rotation','contact','release','section','angle'])assert.ok(t[key]<previous[key],stroke+' '+key)
        for(const key of ['tuck','velocity'])assert.ok(t[key]>previous[key])
      }
      previous=t
    }
    assert.equal(previous.angle,6)
    assert.equal(previous.contact,.18)
  }
})

test('feet stay on the pad and both hands touch on open turns across body sizes and slider limits',()=>{
  for(const stroke of [...strokes,'medley'])for(const size of [.93,1.13])for(const column of [3,4]){
    const technique=Object.fromEntries(turnFields(false).map(row=>[row[0],row[column]]))
    const p={...techniqueSwimmer(4,stroke,null,stroke==='medley'?100:50,column===3?0:100),size,technique}
    for(let i=1;i<p.marks.length;i++){
      const {start,turn}=sectionPlan(p,i)
      assert.equal(turn.flip,flipTurn(stroke))
      const gap=(frame,v,q)=>{
        const x=frame.center.x+frame.scale*v.clone().applyQuaternion(q).x
        return i%2?p.pool-x:x
      }
      if(!turn.flip&&p.strokes[i-1]!=='backstroke'){
        const touch=skeleton(p,start)
        for(const {arm} of touch.limbs)near(gap(touch,arm.tip,touch.trunk),0)
      }
      for(const f of [0,.25,.5,.75,1]){
        const frame=skeleton(p,start+turn.plant+f*turn.contact)
        for(const {leg} of frame.limbs){
          near(leg.hip.distanceTo(leg.knee),.456)
          near(leg.knee.distanceTo(leg.ankle),.44)
          near(gap(frame,leg.ankle,frame.lower),size*(turn.flip?.046:.055))
          assert.ok(gap(frame,leg.ankle.clone().addScaledVector(leg.foot,.19),frame.lower)>=-1e-6)
        }
      }
    }
  }
})

test('published target, thresholds and player taps share one exit without moving the feet before release',()=>{
  const updated=techniqueDefaults({freestyle:{push:-3,turnSpeed:110}})
  assert.ok(validTechniques(updated))
  assert.equal(updated.freestyle.turnContact,260)
  assert.equal(turnProfile(true,100,updated.freestyle).target,9)
  updated.freestyle.turnPeak=40
  assert.equal(validTechniques(updated),false)
  for(const stroke of strokes){
    const settings={push:-3,turnPeak:75,turnError:5,turnDrive:65}
    const p={...practiceLane(initial,stroke,settings).winner,turnLevel:75}
    const {turn}=sectionPlan(p,1)
    near(turn.velocity,3.65)
    const rules={...turnRules(roundRules('turn',0),stroke,false),turn}
    const moves=rules.steps.map(({period,target})=>Math.round(period*target))
    const perfect=turnFeedback(rules,moves)
    assert.equal(perfect.angle,9)
    const late=turnFeedback(rules,[moves[0],moves[1]+250,moves[2]+350])
    assert.ok(late.angle>perfect.angle&&late.power<perfect.power)
    const poses=turnPoses(turn.flip,turn)
    assert.ok(poses[2]>turn.plant&&poses[3]<turn.release)
    const game={...p,turnDrill:late}
    for(const dt of [0,poses[2],poses[3]]){
      const a=skeleton(p,p.split+dt),b=skeleton(game,p.split+dt)
      assert.deepEqual(a.center,b.center)
      assert.deepEqual(a.lower,b.lower)
    }
    near(motion(game,p.split+poses[4]).pitch*180/Math.PI,-late.angle)
  }
})

test('first valid 3D turn in each stroke is saved from trusted progress only, including free rounds',()=>{
  const week={swim:{earned:35},dryland:{earned:0},strength:{earned:0}}
  let state={practice:{firstBlockStart:{startLevel:45}}},revision=0
  for(const [stroke,turnLevel] of [['freestyle',0],['freestyle',77],['backstroke',54]]){
    const turn={stroke,calm:false}
    const id=String(revision)
    const start={action:'round-start',mode:'turn',tier:0,turn,limit:0,revision}
    state=trainingAction({state,week,revision,points:0},start,0,id).next
    revision++
    const moves=turnRules(roundRules('turn',0),stroke,false).steps.map(({period,target})=>Math.round(period*target))
    const body={action:'round-end',roundId:id,revision,moves,turnLevel:100}
    const ctx={state,week,revision,points:0,turnLevel}
    assert.throws(()=>trainingAction(ctx,body,50))
    state=trainingAction(ctx,body,4000).next
    revision++
    assert.equal(state.practice.firstTurns.freestyle.turnLevel,0)
  }
  state.practice=recordSprint(state,{stroke:'freestyle',id:'sprint',marker:.5},'freestyle',5000)
  assert.equal(state.practice.firstBlockStart.startLevel,45)
  assert.deepEqual(state.practice.firstTurns,{freestyle:{turnLevel:0,at:4000},backstroke:{turnLevel:54,at:4000}})
  assert.equal(practiceView(state).firstTurns,undefined)
})

test('the record ghost stays at full technique and its own release on the shared wall clock',()=>{
  const row={times:[1600,1700],total:3300,reactions:[67],turnLevel:8,
    chase:{category:'Herr',times:[1300,1400],total:2700,reactions:[62],id:'WR',step:1}}
  const race=raceFromHeat(trialReplayHeat(event,25,athlete,row))
  const [me,ghost]=race.swimmers
  const clip=chaseClip(chaseMoments(race).find(m=>m.kind==='turn'),race)
  assert.equal(ghost.turnLevel,100)
  for(const [key,p] of [['Ditt frånskjut',me],['Spökets frånskjut',ghost]]){
    near(clip.chapters.find(([,name])=>name===key)[0],me.split+sectionPlan(p,1).turn.release)
  }
  near(clip.offset,ghost.split-me.split)
  assert.equal(ghost.finish,27)
})
