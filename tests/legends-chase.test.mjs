import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,playerCategory } from '../shared/legends-player.js'
import { validTechniques } from '../shared/legends-technique.js'
import { beginTrial,finishTrial,trialEvents,trialKey,withSwim } from '../shared/legends-trials.js'
import { chaseTiming } from '../shared/legends-chase.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { trialRace,trialReplayHeat } from '../src/legends-arena/trial.js'
import { chaseMoments,chaseClip } from '../src/legends-arena/chase.js'
import { motion,raceFromHeat } from '../src/legends-arena/race.js'
import { lookupRecord,referenceLines } from '../src/legends-arena/records.js'
import { laneTrack,referenceDistance,referenceTime } from '../src/legends-arena/telemetry.js'
import { guideX } from '../src/legends-arena/guide-position.js'

const player={model:initial,nickname:'Test'}
const event={pool:25,stroke:'freestyle',distance:100}
const code=trialKey(25,event)
const key=code+'|Dam|KR'
const record={time:'58,55',splits:'27,88',holder:'Private fixture',date:'',meet:''}
const request={id:'KR',category:'Dam',total:5855}
const book={lookupRecord,changes:{[key]:record}}
const start=(data={},settings=book)=>beginTrial({...event,chase:request,...data},initial,careerProgress(),settings,'id',0)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
const finish=active=>finishTrial({active},{id:active.id,simulate:true},0,'2026-12-28')

test('a record chase is possible in both categories on all individual courses, with the original PB pace',()=>{
  let count=0
  for(const pool of [25,50])for(const entry of trialEvents(pool))for(const category of ['Dam','Herr']){
    const row=lookupRecord(trialKey(pool,entry),category,'VR')
    const data={pool,...entry}
    const active=start({...data,chase:row})
    const {race,me}=trialRace(active,player)
    assert.deepEqual(active.base,start({...data,chase:undefined}).base)
    const ghost=race.swimmers[1]
    assert.equal(ghost.lane,5)
    assert.equal(ghost.ghost,true)
    assert.equal(me.lane,4)
    assert.equal(ghost.total,row.total)
    assert.equal(ghost.marks.at(-1),row.total/100)
    assert.equal(ghost.startLevel,100)
    assert.equal(ghost.strokes.length,entry.distance/pool)
    assert.equal(playerCategory(ghost.model),category)
    assert.ok(validTechniques(ghost.techniques))
    const pose=motion(ghost,ghost.reaction+.12)
    assert.equal(race.back?pose.backLevel:pose.sweep,1)
    assert.deepEqual(me.strokes,ghost.strokes)
    const moments=chaseMoments(race)
    assert.equal(moments.filter(m=>m.kind==='turn').length,entry.distance/pool-1)
    assert.equal(moments.filter(m=>m.kind==='swim').length,entry.stroke==='medley'?4:1)
    assert.equal(moments.at(-1).gap,me.total-row.total)
    assert.equal(moments.at(-1).estimated,false)
    assert.equal(new Set(moments.map(m=>m.anchor)).size,moments.length)
    for(const m of moments){
      const clip=chaseClip(m,race)
      assert.ok(m.times.every(n=>n>0))
      assert.ok(clip.from<=clip.at&&clip.at<clip.to)
      close(clip.at+clip.offset,m.marks[1]/100)
      assert.ok(clip.chapters.every(([t])=>t>=clip.from&&t<=clip.to))
    }
    count++
  }
  assert.equal(count,70)
})

test('fixed anchors, game estimates and personal best are separate clocks, even after a record edit',()=>{
  const pb={times:[1500,1600,1650,1650],total:6400,reactions:[83],date:'2026-11-02'}
  const active=start({chase:{...request,times:[1],reactions:[1],holder:'Private fixture'}},
    {...book,tests:withSwim({},code,pb)})
  assert.deepEqual(active.ghost,pb)
  assert.equal(active.chase.step,2)
  assert.doesNotMatch(JSON.stringify(active.chase),/Private fixture/)
  const live=trialRace(active,player)
  const ghost=live.race.swimmers[1]
  assert.equal(ghost.marks[1],27.88)
  assert.equal(ghost.marks[3],58.55)
  const snapshot=structuredClone(active.chase)
  assert.ok(live.press(.12))
  for(let i=0;i<3;i++)assert.ok(live.press(live.me.marks[i]))
  assert.deepEqual(ghost.times,snapshot.times)
  assert.deepEqual(ghost.reactions,snapshot.reactions)
  const saved=finishTrial({active},{id:'id',moves:live.moves,chase:{total:1}},120000,'2026-12-28')
  const history=JSON.parse(JSON.stringify(saved.tests[code].recent[0]))
  assert.equal(history.total,live.me.total)
  assert.deepEqual(history.chase,snapshot)
  assert.equal(history.award,undefined)
  assert.equal(history.training,undefined)
  assert.equal(history.duel,undefined)
  const race=raceFromHeat(trialReplayHeat(event,25,player,history,history.ghost))
  assert.deepEqual(chaseMoments(race),chaseMoments(live.race))
  const tracks=race.swimmers.map(laneTrack)
  const lines=referenceLines(race,tracks,race.swimmers[0],null,'Dam',{[key]:null})
  const line=lines.find(r=>r.id==='KR')
  assert.equal(line.total,5855)
  assert.equal(line.track,tracks[1])
  assert.equal(lines.find(r=>r.id==='PB').track.p.total,6400)
  assert.equal(referenceTime(line,50,100),27.88)
  assert.equal(referenceDistance(line,27.88,100),50)
  assert.equal(guideX(line,race,27.88),0)
  assert.equal(referenceLines(race,tracks,live.me,null,'Herr',{}).find(r=>r.id==='KR').total,undefined)
  const turns=chaseMoments(race).filter(m=>m.kind==='turn')
  assert.deepEqual(turns.map(t=>t.estimated),[true,false,true])
  assert.equal(turns[1].marks[1],2788)
  const later=start({chase:undefined},saved)
  assert.equal(later.ghost.chase,undefined)
  assert.equal(trialRace(later,player).race.chase,undefined)
})

test('a first chase never invents a PB and supports signal, release and wall synchronisation',()=>{
  const active=start()
  const {race,me}=trialRace(active,player)
  const ghost=race.swimmers[1]
  const [first,swim,turn]=chaseMoments(race)
  const lines=referenceLines(race,race.swimmers.map(laneTrack),me,null,'Dam',book.changes)
  assert.equal(lines.find(l=>l.id==='PB').total,undefined)
  assert.equal(chaseClip(first,race).offset,0)
  close(chaseClip(first,race,true).offset+me.reaction,ghost.reaction)
  assert.equal(chaseClip(turn,race).speed,.25)
  assert.equal(swim.anchor,15)
  assert.equal(turn.anchor,25)
  assert.notEqual(turn.gap,turn.delta)
  const archived=finish(active).last.result
  assert.deepEqual(archived.chase,active.chase)
  assert.equal(archived.simulated,true)
})

test('missing marks are labelled and complete splits are reproduced with no rounding drift',()=>{
  const issue=splits=>start({}, {lookupRecord,changes:{[key]:{...record,splits}}}).chase
  assert.match(chaseTiming(issue('')),/Simulerad/)
  assert.match(chaseTiming(issue('27,88')),/registrerade/)
  const exact=issue('13,40 27,88 42,75')
  assert.equal(exact.step,1)
  assert.deepEqual(exact.times,[1340,1448,1487,1580])
  assert.match(chaseTiming(exact),/varje vägg/)
})

test('an unpublished, stale or invalid record cannot be run or combined with a paid race, duel or meet',()=>{
  const bad={status:400}
  for(const patch of [{price:{}},{meetId:'meet'},{challengeId:'a'},{opponentId:'a'},
    {chase:null},{chase:{...request,id:'PB'}},{chase:{...request,category:'x'}},{relay:true}])
    assert.throws(()=>start(patch),bad)
  assert.throws(()=>start({}, {...book,duel:true}),bad)
  assert.throws(()=>start({}, {lookupRecord,changes:{[key]:{...record,splits:'00,05'}}}),bad)
  for(const patch of [{pool:50},{distance:50},{chase:{...request,total:5854}},{chase:{...request,category:'Herr'}}])
    assert.throws(()=>start(patch),{status:409})
  assert.throws(()=>start({}, {lookupRecord,changes:{[key]:null}}),{status:409})
})
