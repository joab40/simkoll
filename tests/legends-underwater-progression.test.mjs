import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { techniqueDefaults,validTechniques } from '../shared/legends-technique.js'
import { underwaterLevel,progressUnderwaterLevel,underwaterProfile } from '../shared/legends-underwater.js'
import { breakoutRules,finishRules } from '../shared/legends-rhythm.js'
import { trainingAction } from '../shared/legends-training.js'
import { swimRace,raceSkills } from '../shared/legends-km-engine.js'
import { visibleHeat } from '../shared/legends-km.js'
import { beginTrial,finishTrial,trialScore } from '../shared/legends-trials.js'
import { logSwim } from '../shared/legends-tour-season.js'
import { clock } from '../server/legends-duels.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { breakoutPose,drillFlow } from '../src/legends-arena/breakout.js'
import { practiceLane } from '../src/legends-arena/practice-lane.js'
import { motion,raceFromHeat,sectionPlan } from '../src/legends-arena/race.js'
import { laneTrack,timeAt } from '../src/legends-arena/telemetry.js'
import { trialRace,trialReplayHeat } from '../src/legends-arena/trial.js'
import { bodyWave } from '../src/legends-arena/body-wave.js'

const athlete={nickname:'Test',model:initial}
const event={stroke:'freestyle',distance:50,pool:25}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y)

test('only line and technique transfer between strokes, using the published training curve',()=>{
  assert.equal(underwaterLevel({technique:100},'freestyle'),20)
  assert.equal(underwaterLevel({line:100},'freestyle'),15)
  for(const [part,weight] of [['under',30],['kick',25],['timing',10],['start',0],['turn',0]]){
    const skills={special:{freestyle:{[part]:1000000}}}
    assert.equal(underwaterLevel(skills,'freestyle'),weight)
    assert.equal(underwaterLevel(skills,'backstroke'),0)
  }
  const data={special:{freestyle:{under:100}}}
  const progress=careerProgress(data,{strokeCurve:{pace:150}})
  assert.equal(progressUnderwaterLevel(progress,'freestyle'),underwaterLevel(raceSkills(progress),'freestyle'))
  assert.ok(progressUnderwaterLevel(progress,'freestyle')>underwaterLevel(data,'freestyle'))
})

test('first completed breakout per stroke is trusted, repeatable and charged only once when training',()=>{
  const week={swim:{earned:35},dryland:{earned:0},strength:{earned:0}}
  let state={week:'2026-12-28',practice:{firstTurns:{freestyle:{turnLevel:18}}},gainz:{fifteen:100}},revision=0
  for(const [kind,stroke,limit,underLevel] of [['finish','freestyle',5,4],['breakout','freestyle',0,0],
    ['breakout','freestyle',5,22],['breakout','breaststroke',5,14]]){
    const id=String(revision)
    const start={action:'round-start',mode:'fifteen',tier:0,[kind]:{stroke,calm:false},limit,revision}
    state=trainingAction({state,week,revision,points:0},start,0,id).next
    revision++
    const rules=(kind==='finish'?finishRules:breakoutRules)(stroke,false)
    const body={action:'round-end',roundId:id,revision,moves:rules.targets,underLevel:100,stroke:'butterfly'}
    const ctx={state,week,revision,points:0,underLevel}
    assert.throws(()=>trainingAction(ctx,body,50))
    const saved=trainingAction(ctx,body,5000)
    state=saved.next
    revision++
    const again=trainingAction({...ctx,state,revision},body,6000)
    assert.equal(again.next,undefined)
    assert.equal(saved.result.energy,limit)
    assert.equal(saved.result.score,kind==='finish'?200:400)
    if(kind==='finish')assert.equal(state.practice.firstBreakouts,undefined)
    if(!limit||kind==='finish')assert.equal(state.special,undefined)
  }
  assert.deepEqual(state.special,{freestyle:{under:5},breaststroke:{under:5}})
  assert.equal(state.spent.shared,15)
  assert.equal(state.gainz.fifteen,115)
  assert.equal(state.practice.firstTurns.freestyle.turnLevel,18)
  assert.deepEqual(state.practice.firstBreakouts,{freestyle:{underLevel:0,at:5000},breaststroke:{underLevel:14,at:5000}})
})

test('calm, live and replay use the same positions and measured speeds, including the breast pullout',()=>{
  for(const stroke of strokes){
    const p=practiceLane(initial,stroke).winner
    const rules=breakoutRules(stroke,false)
    const calm=breakoutRules(stroke,true)
    const moves=rules.targets
    function at(t,level,r=rules,taps=r.targets){
      const ms=t*r.scale
      const breakoutDrill=breakoutPose(r,ms,taps.filter(n=>n<=ms),level)
      return motion({...p,breakoutDrill},p.split+breakoutDrill.since)
    }
    let prev
    for(const level of [0,25,50,75,100]){
      const flow=drillFlow(rules,moves,level)
      const speed=t=>(at(t+1,level).distance-at(t,level).distance)*1000
      near(speed(moves[2]+310),flow.kickSpeed)
      near(speed(moves[3]+240),flow.firstSpeed)
      for(const t of [0,moves[0]+300,moves[2]+250,rules.duration]){
        const a=at(t,level),b=at(t,level,calm)
        for(const key of ['distance','pitch','y','swim','pulse'])near(a[key],b[key])
        if(rules.breast)assert.equal(a.dolphin,0)
      }
      if(prev){
        assert.ok(flow.firstSpeed>prev.firstSpeed&&flow.kickSpeed>prev.kickSpeed)
        assert.ok(flow.kept>prev.kept)
      }
      prev=flow
    }
    const low=bodyWave(at(moves[0]+400,0)),high=bodyWave(at(moves[0]+400,100))
    assert.ok(Math.abs(high.chest)>Math.abs(low.chest))
    assert.ok(low.thigh-low.calf>high.thigh-high.calf)
    assert.equal(prev.kept,96)
    for(const offset of [-230,230]){
      const earlyOrLate=moves.with(3,moves[3]+offset)
      const miss=drillFlow(rules,earlyOrLate,100)
      assert.equal(miss.kickSpeed,prev.kickSpeed)
      assert.ok(miss.firstSpeed<prev.firstSpeed)
      const end=at(rules.duration,100,rules,earlyOrLate)
      assert.ok(end.distance<at(rules.duration,100).distance)
      near(end.distance,at(rules.duration,100,rules,earlyOrLate).distance)
      assert.ok(drillFlow(rules,moves.with(0,moves[0]+offset),100).kickSpeed<prev.kickSpeed)
    }
  }
})

test('each level carries more speed past the start and the wall, reaching 15 m sooner on the same split',()=>{
  for(const stroke of strokes){
    const p={...practiceLane(initial,stroke).winner,turnLevel:50}
    assert.equal(sectionPlan(p,0).flow,undefined)
    for(const i of [0,1]){
      let prev
      for(let level=0;level<=100;level++){
        p.underLevels={[stroke]:level}
        const a=sectionPlan(p,i)
        const {origin,start,flow}=a
        if(prev){
          assert.ok(a.outFifteen<prev.outFifteen,stroke+' '+i+' '+level)
          assert.ok(flow.firstSpeed>prev.flow.firstSpeed)
          assert.equal(a.beats,prev.beats)
        }
        prev=a
        if(level%25)continue
        const d=t=>motion(p,t).distance
        near(d(a.outTen),10)
        near(d(a.outFifteen),15)
        near(d(a.inFive),20)
        near((d(start+origin+.0001)-d(start+origin))/.0001,flow.firstSpeed)
        if(stroke==='breaststroke'){
          assert.equal(a.beats,1)
          assert.ok(a.pull>a.kickoff&&a.pull+1.6<origin)
        }else near(d(start+origin),10-.82*p.size)
        const tr=laneTrack(p)
        near(timeAt(tr,25*i+15),a.outFifteen)
        near(timeAt(tr,25),p.split)
        near(timeAt(tr,50),p.finish)
      }
    }
  }
})

test('studio defaults hydrate older versions and drive both the exercise and the race',()=>{
  const config=techniqueDefaults({freestyle:{depth:95,underPeak:75,underDrive:52,underAngle:7}})
  assert.ok(validTechniques(config))
  const rules=breakoutRules('freestyle',false)
  const s=config.freestyle
  assert.equal(s.underLoss,22)
  assert.equal(s.depth,95)
  assert.equal(underwaterProfile(75,s).angle,7)
  const p={...practiceLane(initial,'freestyle',s).winner,underLevels:{freestyle:75}}
  const flow=drillFlow(rules,rules.targets,75,s)
  assert.deepEqual(sectionPlan(p,1).underwater,flow.profile)
  assert.equal(sectionPlan(p,0).flow.kept,flow.kept)
  assert.deepEqual(underwaterProfile(75,s),underwaterProfile(100,s))
  s.underDrive=56
  assert.equal(validTechniques(config),false)
})

test('even extreme studio settings give a forward track through every length of a 50 m pool medley',()=>{
  const medley={stroke:'medley',distance:400}
  const row=swimRace(medley,50,[athlete],()=>.5)
  for(const settings of [{breakout:14,kick:2.6,glide:.45,underDrive:55,underPeak:50},
    {breakout:9,kick:1.2,beats:1,glide:-.25,underDrive:0,underLoss:32}]){
    const heat={event:medley,pool:50,laneCount:8,lanes:[{...row,lane:4,swimmers:[athlete]}]}
    const {winner:p}=raceFromHeat(heat)
    p.technique=settings
    p.underLevels=Object.fromEntries(strokes.map(stroke=>[stroke,100]))
    const track=laneTrack(p)
    for(let i=1;i<track.points.length;i++){
      assert.ok(track.points[i].d>=track.points[i-1].d)
      assert.ok(track.points[i].t>track.points[i-1].t)
    }
    for(const [i,t] of p.marks.entries()){
      const a=sectionPlan(p,i)
      assert.ok(a.hz<=2.60001)
      near(motion(p,a.outFifteen).distance,15)
      near(timeAt(track,i*50+15),a.outFifteen)
      near(timeAt(track,i*50+50),t)
    }
  }
})

test('trial, tour, duel, KM, ghost and archived replays preserve the issued level without re-scoring',()=>{
  const progress=careerProgress({special:{freestyle:{under:600},backstroke:{kick:200}}})
  const levels={freestyle:progressUnderwaterLevel(progress,'freestyle')}
  const me={...athlete,skills:raceSkills(progress)}
  assert.deepEqual(swimRace(event,25,[me],()=>.5).underLevels,levels)
  const medley=swimRace({stroke:'medley',distance:200},50,[me],()=>.5)
  for(const stroke of strokes)assert.equal(medley.underLevels[stroke],progressUnderwaterLevel(progress,stroke))
  const attempt=beginTrial(event,initial,progress,{},'test',0)
  const live=trialRace(attempt,athlete)
  live.press(.22)
  live.press(live.me.split)
  assert.deepEqual(live.me.underLevels,levels)
  const moves=[220,0]
  const {last,tests}=finishTrial({active:attempt},{id:'test',moves,underLevels:{freestyle:100}},50000,'2026-01-15')
  const score=last.result
  assert.deepEqual(score.underLevels,levels)
  assert.deepEqual(clock(score,2).underLevels,levels)
  assert.deepEqual(logSwim({...score,award:{coins:0}}).underLevels,levels)
  assert.deepEqual(beginTrial(event,initial,careerProgress(),{tests},'new',0).ghost.underLevels,levels)
  assert.deepEqual(trialScore({base:{...attempt.base,underLevels:undefined}},moves).times,score.times)
  const replay=row=>raceFromHeat(trialReplayHeat(event,25,athlete,row))
  assert.equal(sectionPlan(replay({...score,underLevels:undefined}).winner,0).flow,undefined)
  const [ours,ghost]=replay({...score,chase:{category:'Herr',times:[1300,1400],total:2700,reactions:[62],id:'WR',step:1}}).swimmers
  assert.deepEqual(ours.underLevels,levels)
  assert.equal(sectionPlan(ghost,1).underwater.u,1)
  assert.equal(visibleHeat({entries:[{id:'p',...score}]},null,new Set()).entries[0].underLevels,undefined)
})

test('each medley relay leg gets its own stroke and only visible swimmers share levels',()=>{
  const relay={...event,stroke:'medley',relay:true,teams:[{ids:['a','b','c','d'],name:'Lag'}]}
  const swimmers=['backstroke','breaststroke','butterfly','freestyle'].map((stroke,i)=>({
    ...athlete,skills:{special:{[stroke]:{under:100*(i+1)}}},
  }))
  const row={...swimRace(relay,25,swimmers,()=>.5),id:0,lane:4,swimmers:swimmers.flatMap(a=>[a,a])}
  const {winner}=raceFromHeat({lanes:[row],event:relay,pool:25,laneCount:8})
  const levels=winner.legs.map((leg,i)=>underwaterLevel(swimmers[i].skills,leg.strokes[0]))
  assert.deepEqual(row.relayUnderLevels,levels)
  for(const [i,leg] of winner.legs.entries())near(sectionPlan(leg,1).underwater.u,levels[i]/100)
  const [filtered]=visibleHeat({entries:[row]},relay.teams,new Set(['b','d'])).entries
  assert.deepEqual(filtered.relayUnderLevels,[null,levels[1],null,levels[3]])
  assert.deepEqual(row.relayUnderLevels,levels)
})
