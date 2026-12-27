import test from 'node:test'
import assert from 'node:assert/strict'
import { breakoutRecord,breakoutRules,breakoutScore } from '../shared/legends-breakout.js'
import { strokes } from '../shared/legends-special.js'
import { trainingAction } from '../shared/legends-training.js'
import { quickBreakout,breakoutTip } from '../src/legends-quick-breakout.js'
import { breakoutPose } from '../src/legends-arena/breakout.js'
import { techniqueSwimmer,studio } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'

function simulate(rules){
  const events={saved:[]}
  const game=quickBreakout({rules,change:(stage,result)=>Object.assign(events,{stage,result}),
    draw:(ms,moves)=>{events.frame={ms,moves:[...moves]}},finish:moves=>events.saved.push([...moves])})
  game.begin(0)
  return {...game,events}
}

test('four taps on a single clock and a read-only replay for every stroke and pace',()=>{
  for(const stroke of strokes)for(const calm of [false,true]){
    const rules=breakoutRules(stroke,calm)
    const {events,frame,press,replay,pause}=simulate(rules)
    assert.equal(rules.breast,stroke==='breaststroke')
    if(!calm)assert.ok(rules.duration<=4200)
    press(0)
    for(const t of rules.targets){
      frame(t)
      press(t+10)
      press(t+12)
    }
    assert.equal(events.stage,'surface')
    assert.deepEqual(events.saved,[])
    assert.equal(frame(rules.duration),false)
    assert.equal(events.result.score,400)
    assert.equal(events.stage,'done')
    replay(rules.duration)
    frame(rules.duration+rules.targets[0]*2)
    assert.deepEqual(events.frame.moves,[rules.targets[0]])
    pause()
    assert.equal(events.stage,'done')
    replay(8000)
    assert.equal(frame(8000+rules.duration*2),false)
    assert.deepEqual(events.frame,{ms:rules.duration,moves:rules.targets})
    assert.deepEqual(events.saved,[rules.targets])
  }
})

test('interruption, missed beat or a stale marker cannot submit a run',()=>{
  const rules=breakoutRules('butterfly',false)
  for(const count of [0,2,4]){
    const run=simulate(rules)
    for(const t of rules.targets.slice(0,count)){run.frame(t);run.press(t)}
    run.pause()
    run.frame(8000)
    assert.equal(run.events.stage,'pause')
    assert.deepEqual(run.events.saved,[])
  }
  for(const stale of [false,true]){
    const run=simulate(rules)
    run.frame(rules.targets[0])
    if(stale)run.press(2000)
    else run.frame(2000)
    assert.equal(run.events.stage,'miss')
    assert.deepEqual(run.events.saved,[])
  }
})

test('the most mistimed beat gives a specific cue and does not shift later targets',()=>{
  const rules=breakoutRules('breaststroke',false)
  for(const [index,ms,tip] of [[0,210,/kicken/],[1,-190,/svaldraget/],[2,150,/bröstbensparken/],[3,-170,/tidigt/],[3,170,/för länge/]]){
    const game=simulate(rules)
    const moves=rules.targets.map((t,i)=>t+(i===index?ms:0))
    for(const t of moves){game.frame(t);game.press(t)}
    game.frame(rules.duration)
    assert.equal(game.events.result.hits,3)
    assert.match(breakoutTip(rules,game.events.result),tip)
    assert.equal(game.events.result.offsets[index],ms)
  }
})

test('3D starts in streamline, stays submerged for the pull and takes the first stroke on the last tap',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of strokes){
    const p=techniqueSwimmer(avatar,stroke)
    const r=breakoutRules(stroke,false)
    const pose=(ms,moves=r.targets)=>{
      const drill=breakoutPose(r,ms,moves.filter(t=>t<=ms))
      return skeleton({...p,breakoutDrill:drill},p.split+drill.since)
    }
    const [first,second,third,last]=r.targets
    assert.equal(pose(0).wave,null)
    assert.ok(pose(first+360).wave)
    assert.ok(pose(second).m.y<-.3)
    if(r.breast){
      assert.equal(pose(second+460).wave,null)
      assert.ok(Math.abs(pose(second+460).m.pullout-.46)<.001)
      assert.ok(pose(third+110).m.legPull>pose(third+110,[first,second]).m.legPull)
    }else{
      assert.ok(pose(third+300).wave)
      assert.ok(pose(third+300).m.pulse>pose(third+300,[first,second]).m.pulse)
    }
    const delayed=[first,second,third,last+200]
    assert.equal(pose(last+150,delayed).m.swim,0)
    assert.ok(pose(last+150).m.swim>0)
    const end=pose(r.duration)
    assert.equal(end.m.swim,1)
    assert.ok(end.m.y>-.22)
    assert.ok(end.m.distance>pose(r.duration,delayed).m.distance)
    assert.deepEqual(pose(r.duration).center,end.center)
    if(r.breast)assert.ok(end.m.insweep>.6)
  }
})

const week={swim:{earned:35},dryland:{earned:0},strength:{earned:0}}
const initial={state:{bests:{fifteen:{value:890,replay:{block:640}}},records:{'turn-0':555}},week,revision:0,points:0}
const start={action:'round-start',mode:'fifteen',tier:0,breakout:{stroke:'backstroke',calm:false},revision:0,limit:5}
const finish={action:'round-end',roundId:'abc',revision:1}
const open=body=>({...initial,state:trainingAction(initial,body,0,'abc').next,revision:1})

test('server awards transition Gainz exactly once, preserving classic records and separate pace scores',()=>{
  for(const stroke of strokes)for(const calm of [true,false])for(const limit of [0,5]){
    const rules=breakoutRules(stroke,calm)
    const round=open({...start,limit,breakout:{stroke,calm}})
    const moves=rules.targets.map((t,i)=>i===1?t-160:t)
    const body={...finish,moves}
    const {next,center,result}=trainingAction(round,body,rules.duration)
    assert.equal(center.gainz.fifteen,limit)
    assert.equal(center.energy,35-limit)
    assert.equal(result.score,breakoutScore(rules,moves).score)
    assert.deepEqual(center.bests,initial.state.bests)
    assert.deepEqual(center.records,{'turn-0':555,[breakoutRecord(stroke,calm)]:result.score})
    const retry=trainingAction({...round,state:next,revision:2},body,9000)
    assert.equal(retry.next,undefined)
    assert.deepEqual(retry.result,result)
  }
})

test('invalid attempts, partial results and classic 15 m times cannot score a breakout',()=>{
  for(const bad of [{mode:'jump'},{limit:25},{breakout:null},{breakout:{stroke:'medley',calm:true}},
    {breakout:{stroke:'freestyle',calm:0}},{turn:{stroke:'backstroke',calm:false}}]){
    assert.throws(()=>open({...start,...bad}))
  }
  const round=open(start)
  const {targets:moves}=breakoutRules('backstroke',false)
  for(const bad of [null,[0,0,0,0],moves.slice(1),[...moves,3300],moves.with(2,null),moves.with(1,1510.3),moves.with(0,1200)]){
    assert.throws(()=>trainingAction(round,{...finish,moves:bad},4500))
  }
  for(const now of [2400,7200000])assert.throws(()=>trainingAction(round,{...finish,moves},now))
  assert.throws(()=>trainingAction(open({...start,breakout:undefined}),{...finish,moves},9000))
})
