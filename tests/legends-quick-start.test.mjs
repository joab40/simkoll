import test from 'node:test'
import assert from 'node:assert/strict'
import { angleScale, quickStart, startResult, startTip } from '../src/legends-quick-start.js'
import { entryRange, forearmAngle } from '../shared/legends-entry.js'
import { techniqueSwimmer, studio } from '../src/legends-arena/race.js'
import { blockContacts, skeleton } from '../src/legends-arena/skeleton.js'
import { sprint25 } from '../shared/legends-km-engine.js'
import { validSprint, recordSprint, practiceView } from '../shared/legends-practice.js'

function attempt(options={}){
  const state={renders:[],finishes:[]}
  const game=quickStart({calm:false,back:false,skill:0,random:()=>0,
    change:stage=>state.stage=stage,lock:angle=>{state.angle=angle;return .66},
    draw:(...args)=>state.renders.push(args),finish:result=>state.finishes.push(result),...options})
  game.begin(0)
  return {...game,state}
}

test('a normal 3D start gives a result in under five seconds, with a separate display and tap clock',()=>{
  for(const back of [false,true])for(const calm of [false,true]){
    const game=attempt({back,calm,random:()=>.99})
    const {state}=game
    game.frame(1480)
    assert.equal(state.stage,'wait')
    game.frame(1510)
    game.press(1740)
    assert.equal(state.stage,'drive')
    game.frame(2270)
    assert.equal(state.stage,'aim')
    const lock=2270+(calm?2550:1580)/2
    game.frame(lock)
    game.press(lock+12)
    game.press(lock+20)
    assert.equal(state.angle,back?32.5:36.5)
    assert.equal(game.frame(lock+720),false)
    assert.ok(lock+720<5000)
    assert.equal(state.stage,'done')
    const [result]=state.finishes
    assert.equal(result.tap,230)
    assert.equal(result.block,76)
    assert.equal(result.clean,true)
    assert.equal(state.renders.at(-1)[0],.66)
    game.replay(5000)
    game.frame(7100)
    assert.ok(state.renders.at(-1)[0]>.66)
    game.pause(7200)
    game.frame(8100)
    assert.equal(state.stage,'done')
    assert.equal(state.finishes.length,1)
  }
})

test('false starts, missed signals, missed angles and interruptions do not finish a sprint',()=>{
  for(const stage of ['false','signal','aim','pause']){
    const game=attempt()
    if(stage==='false')game.press(800)
    else{
      game.frame(900)
      if(stage==='signal')game.press(2501)
      else{
        game.press(1130)
        game.frame(1660)
        if(stage==='pause')game.pause(1800)
        else game.press(3300)
      }
    }
    assert.equal(game.frame(10000),false)
    assert.equal(game.state.finishes.length,0)
    assert.equal(game.state.stage,['signal','aim'].includes(stage)?'miss':stage)
  }
})

test('the 25 m clock rewards both precision and reaction and keeps the existing practice ledger',()=>{
  const model=techniqueSwimmer(4,'breaststroke').model
  const progress={scores:[{id:'technique',value:15}],points:{}}
  const time=score=>sprint25(score.marker,'breaststroke',model,progress)
  const perfect=startResult(120,36.5,false,.5)
  const slow=startResult(320,36.5,false,.5)
  const shallow=startResult(320,26.5,false,.5)
  const steep=startResult(320,46.5,false,.5)
  assert.equal(perfect.marker,.5)
  assert.equal(time(slow)-time(perfect),20)
  assert.ok(time(shallow)>time(slow))
  assert.equal(time(shallow),time(steep))
  assert.match(startTip(shallow,false),/senare/)
  assert.match(startTip(steep,false),/tidigare/)
  assert.equal(startResult(2400,8,false,0).marker,1)
  const attempt={marker:slow.marker,stroke:'breaststroke',calm:false,clock:2,id:crypto.randomUUID()}
  assert.ok(validSprint(attempt))
  const state={}
  const save=()=>recordSprint(state,attempt,model.favoriteStroke,100000,{model,progress})
  state.practice=save()
  assert.equal(save(),state.practice)
  const history=practiceView(state)['sprint-breaststroke-normal']
  assert.equal(history.count,1)
  assert.equal(history.best,time(slow))
})

test('the selected angle is visible at hand entry for all four strokes, without moving the takeoff',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of ['butterfly','breaststroke','freestyle','backstroke']){
    const original=techniqueSwimmer(avatar,stroke)
    const {min,target,max}=angleScale(stroke==='backstroke')
    for(const angle of [min,target,max])for(const size of [.93,1.16]){
      const base={...original,size}
      const p={...base,drill:{angle}}
      const {hands,feet}=blockContacts(p)
      assert.ok(feet.time>hands.time)
      const pose=skeleton(p,hands.time)
      const point=v=>v.clone().applyQuaternion(pose.trunk).multiplyScalar(pose.scale).add(pose.center)
      const measured=(a,b)=>Math.atan2(a.y-b.y,b.x-a.x)*180/Math.PI
      for(const {arm} of pose.limbs){
        const hand=point(arm.tip)
        assert.ok(Math.abs(hand.y)<.003)
        const back=stroke==='backstroke'
        assert.ok(Math.abs(measured(pose.center,back?point(arm.shoulder):hand)-angle)<.01)
        if(back)assert.ok(Math.abs(measured(point(arm.elbow),point(arm.wrist))-forearmAngle(angleScale(true),angle))<.01)
      }
      assert.equal(skeleton(p,p.reaction).m.pitch,skeleton(base,p.reaction).m.pitch)
      assert.equal(skeleton(p,5).m.pitch,skeleton(base,5).m.pitch)
    }
  }
})

test('the studio profile is shared by the drill, competition rig and the green zone',()=>{
  assert.equal(entryRange(angleScale(false)),'35–38°')
  assert.equal(entryRange(angleScale(true)),'30–35°')
  for(const angle of [30,32.5,35])assert.equal(startResult(220,angle,true,0).arm,2*angle-15)
  for(const stroke of ['freestyle','breaststroke','butterfly','backstroke']){
    const back=stroke==='backstroke'
    const settings=back?{backEntry:34,backArm:52,backWindow:1}:{blockEntry:38,blockWindow:2}
    const scale=angleScale(back,settings)
    const example=techniqueSwimmer(4,stroke)
    const drill={...example,technique:settings,drill:{angle:scale.target}}
    const live={...example,techniques:{[stroke]:settings}}
    assert.equal(drill.drill.angle,back?34:38)
    assert.deepEqual(blockContacts(drill),blockContacts(live))
    for(const time of [0,.45,.67,.95,1.08,1.26,1.61,2.1])assert.deepEqual(skeleton(live,time),skeleton(drill,time))
    const hit=angle=>startResult(230,angle,back,.4,settings).clean
    for(const sign of [-1,1]){
      assert.equal(hit(scale.target+sign*scale.zone),true)
      assert.equal(hit(scale.target+sign*(scale.zone+.5)),false)
    }
    const game=attempt({back,technique:settings})
    game.frame(900);game.press(1130);game.frame(1660);game.frame(2450);game.press(2450)
    assert.equal(game.state.angle,scale.target)
  }
})
