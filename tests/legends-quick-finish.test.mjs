import test from 'node:test'
import assert from 'node:assert/strict'
import { finishRules,finishLoss,rhythmScore,rhythmDuration,rhythmRecord } from '../shared/legends-rhythm.js'
import { strokes } from '../shared/legends-special.js'
import { trainingAction } from '../shared/legends-training.js'
import { quickRhythm,finishTip } from '../src/legends-quick-rhythm.js'
import { finishPose } from '../src/legends-arena/finish.js'
import { techniqueSwimmer,studio } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'

test('two taps, no credit until contact, replay uses the original taps and adjusted time',()=>{
  for(const stroke of strokes)for(const calm of [false,true]){
    const rules=finishRules(stroke,calm)
    const moves=[rules.targets[0],rules.targets[1]+180*rules.scale]
    const end=rhythmDuration(rules,rhythmScore(rules,moves).score)
    assert.ok(end>rules.duration&&end<4000*rules.scale)
    let stage,frame
    const saved=[]
    const game=quickRhythm({rules,change:s=>{stage=s},finish:ms=>saved.push(ms),
      draw:(ms,taps)=>{frame=[ms,[...taps]]}})
    game.begin(0)
    for(const t of moves){
      game.frame(t)
      game.press(t)
      game.press(t+1)
    }
    game.frame(rules.duration)
    assert.deepEqual(saved,[])
    assert.equal(game.frame(end),false)
    assert.equal(stage,'done')
    game.replay(8000)
    game.frame(8000+1.65*(moves[0]+100))
    assert.deepEqual(frame[1],[moves[0]])
    game.frame(8000+end*2)
    assert.deepEqual(frame,[end,moves])
    assert.deepEqual(saved,[moves])
  }
})

test('coaching identifies the larger timing error and time loss is independent of pace',()=>{
  for(const calm of [false,true]){
    const rules=finishRules('breaststroke',calm)
    for(const [index,offset,cue] of [[0,-200,/glida/],[0,200,/dra klart/],[1,-200,/tidigt/],[1,200,/båda samtidigt/]]){
      const moves=rules.targets.map((t,i)=>t+(i===index?offset*rules.scale:0))
      const score=rhythmScore(rules,moves)
      assert.equal(score.hits,1)
      assert.match(finishTip(rules,score),cue)
      assert.equal(finishLoss(score.score),13)
    }
  }
})

test('the 3D swimmer keeps moving into the wall and touches with the correct hands',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of strokes){
    const p=techniqueSwimmer(avatar,stroke)
    const rules=finishRules(stroke,false)
    const both=['breaststroke','butterfly'].includes(stroke)
    for(const error of [0,-235,235]){
      const moves=rules.targets.map(t=>t+error)
      const end=rhythmDuration(rules,rhythmScore(rules,moves).score)
      const pose=ms=>{
        const finishDrill=finishPose(rules,ms,moves.filter(t=>t<=ms))
        const body=skeleton({...p,finishDrill},p.finish-finishDrill.until)
        const {limbs,trunk,scale,center}=body
        return {...body,tips:limbs.map(({arm})=>arm.tip.clone().applyQuaternion(trunk).multiplyScalar(scale).add(center).x)}
      }
      assert.equal(finishPose(rules,0,[]).distance,5)
      const near=pose(end-100),before=pose(end-10),touch=pose(end)
      assert.ok(near.center.x>before.center.x&&before.center.x>touch.center.x)
      assert.ok(before.tips.every(x=>x>.01))
      assert.equal(touch.tips.filter(x=>Math.abs(x)<.002).length,both?2:1)
      if(!both)assert.ok(touch.m.kickClock>before.m.kickClock)
      assert.equal(touch.m.padReach,1)
    }
  }
})

const week={swim:{earned:35},dryland:{earned:0},strength:{earned:0}}
const initial={state:{bests:{fifteen:{value:890,replay:{block:640}}},records:{'breakout-freestyle':319}},week,revision:0,points:0}
const start={action:'round-start',mode:'fifteen',tier:0,finish:{stroke:'freestyle',calm:false},revision:0,limit:5}
const finish={action:'round-end',roundId:'abc',revision:1}
const open=body=>({...initial,state:trainingAction(initial,body,0,'abc').next,revision:1})

test('paid and free runs preserve the other drills and a retried receipt pays only once',()=>{
  for(const stroke of strokes)for(const calm of [true,false])for(const limit of [0,5]){
    const rules=finishRules(stroke,calm)
    const round=open({...start,limit,finish:{stroke,calm}})
    const body={...finish,moves:rules.targets}
    const {next,center,result}=trainingAction(round,body,rules.duration)
    assert.equal(center.gainz.fifteen,limit)
    assert.equal(center.energy,35-limit)
    assert.equal(result.score,200)
    assert.deepEqual(center.bests,initial.state.bests)
    assert.deepEqual(center.records,{...initial.state.records,[rhythmRecord('finish',stroke,calm)]:200})
    const retry=trainingAction({...round,state:next,revision:2},body,9000)
    assert.equal(retry.next,undefined)
    assert.deepEqual(retry.result,result)
  }
})

test('server rejects mixed drills and incomplete, out-of-window or prematurely submitted finishes',()=>{
  for(const bad of [{mode:'jump'},{limit:25},{finish:null},{finish:{stroke:'medley',calm:true}},
    {finish:{stroke:'freestyle',calm:0}},{breakout:start.finish},{turn:start.finish}]){
    assert.throws(()=>open({...start,...bad}))
  }
  const round=open(start)
  const {targets,duration}=finishRules('freestyle',false)
  for(const moves of [null,targets.slice(1),[...targets,3300],targets.with(0,null),targets.with(0,1580.3),targets.with(0,1200)]){
    assert.throws(()=>trainingAction(round,{...finish,moves},4500))
  }
  const moves=targets.map(t=>t-260)
  assert.throws(()=>trainingAction(round,{...finish,moves},duration))
  assert.throws(()=>trainingAction(round,{...finish,moves:targets},7200000))
})
