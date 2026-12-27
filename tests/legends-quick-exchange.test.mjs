import test from 'node:test'
import assert from 'node:assert/strict'
import { exchangeRecord,exchangeResult,exchangeRules,nextStroke,driveMs } from '../shared/legends-exchange.js'
import { trainingAction } from '../shared/legends-training.js'
import { quickExchange,exchangeTip } from '../src/legends-quick-exchange.js'
import { exchangePose } from '../src/legends-arena/exchange.js'
import { techniqueSwimmer,studio,footRelease } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'

const options={stroke:'freestyle',calm:false,guide:true}
const rules=exchangeRules('abc',options)
const ideal=rules.touch-driveMs

function simulate(rules){
  const events={saved:[]}
  const game=quickExchange({rules,change:(stage,result)=>Object.assign(events,{stage,result}),
    draw:(ms,tap,replay,frozen)=>{events.frame={ms,tap,replay,frozen}},finish:moves=>events.saved.push(moves)})
  game.begin(0)
  return {...game,events}
}

test('relay practice targets the last foot leaving, with equivalent timing in calm mode',()=>{
  assert.notEqual(rules.touch,exchangeRules('abd',options).touch)
  for(const calm of [true,false])for(const gap of [-61,-1,0,1,80,81,372]){
    const r=exchangeRules('abc',{...options,calm})
    const game=simulate(r)
    const tap=ideal+gap
    // Input between two frames counts at press time. A second press is ignored.
    game.frame((tap-25)*r.scale)
    game.press(tap*r.scale)
    game.press(tap*r.scale+41)
    const {events}=game
    assert.equal(events.result.gap,gap)
    assert.equal(events.result.clean,gap>=0&&gap<=80)
    assert.match(exchangeTip(events.result),gap<0?/Tjuvväxling/:gap>80?/tidigare/:/precis/)
    const end=events.result.end*r.scale
    assert.ok(game.frame(end-5))
    assert.deepEqual(events.saved,[])
    assert.equal(game.frame(end),false)
    assert.equal(events.stage,'done')
    assert.equal(events.frame.ms,r.touch)
    assert.equal(events.frame.frozen,true)
    game.replay(9000)
    assert.equal(events.frame.tap,undefined)
    game.frame(12500)
    assert.equal(events.frame.ms,r.touch)
    game.pause()
    assert.equal(events.stage,'done')
    game.replay(14000)
    assert.equal(game.frame(24000),false)
    assert.deepEqual(events.saved,gap<0?[]:[[tap]])
  }
})

test('interruption, a very early press and a missed exchange never finish a training round',()=>{
  for(const action of ['early','miss','pause','flight']){
    const game=simulate(rules)
    if(action==='early')game.press(100)
    if(action==='miss')game.frame(rules.last+1)
    if(action==='flight')game.press(ideal)
    game.pause()
    game.frame(7000)
    assert.equal(game.events.stage,action==='flight'?'pause':action)
    assert.deepEqual(game.events.saved,[])
  }
})

test('in 3D the actual fingers touch at zero and the toe lifts at the measured gap',()=>{
  for(const {avatar} of studio.swimmers)for(const [stroke,out] of Object.entries(nextStroke)){
    const partner=techniqueSwimmer(avatar,stroke)
    const atWall=skeleton(partner,partner.finish)
    const tips=atWall.limbs.map(({arm})=>arm.tip.clone().applyQuaternion(atWall.trunk)
      .multiplyScalar(atWall.scale).add(atWall.center).x)
    assert.equal(tips.filter(x=>Math.abs(x)<.002).length,['butterfly','breaststroke'].includes(stroke)?2:1)
    const p={...techniqueSwimmer(avatar,out),exchange:true,exchangeDrill:true}
    for(const gap of [-110,0,38,295]){
      const tap=ideal+gap
      function pose(ms){
        const {t,reaction}=exchangePose(rules,ms,tap)
        const {m,center,lower,limbs,scale}=skeleton({...p,reaction},t)
        const {leg}=limbs[0]
        const toe=leg.ankle.clone().addScaledVector(leg.foot,.165).applyQuaternion(lower).multiplyScalar(scale).add(center)
        return {toe,m}
      }
      const liftoff=rules.touch+gap
      assert.equal(exchangePose(rules,rules.touch,tap).incoming,0)
      assert.deepEqual(exchangePose(rules,tap-100,tap),exchangePose(rules,tap-100))
      assert.ok(Math.abs(pose(liftoff).m.launch-footRelease)<1e-6)
      assert.ok(pose(liftoff-10).toe.y<.77)
      assert.ok(pose(liftoff+40).toe.y>.81)
      assert.equal(pose(rules.touch).toe.y>.78,gap<0)
    }
  }
})

const week={swim:{earned:35},dryland:{earned:0},strength:{earned:0}}
const initial={state:{bests:{launch:{value:81}},records:{'finish-freestyle':170}},week,revision:0,points:0}
const start={action:'round-start',mode:'launch',tier:0,exchange:options,revision:0,limit:5}
const finish={action:'round-end',roundId:'abc',revision:1}
const open=body=>({...initial,state:trainingAction(initial,body,0,'abc').next,revision:1})

test('server awards launch practice once with isolated records for every incoming stroke, pace and guide',()=>{
  const keys=new Set()
  for(const stroke of Object.keys(nextStroke))for(const calm of [true,false])for(const guide of [true,false]){
    const exchange={stroke,calm,guide}
    const key=exchangeRecord(exchange)
    keys.add(key)
    const r=exchangeRules('abc',exchange)
    for(const limit of [0,5]){
      const round=open({...start,limit,exchange})
      const tap=ideal+38
      const end=exchangeResult(r,tap).end*r.scale
      const body={...finish,moves:[tap]}
      const {next,center,result}=trainingAction(round,body,end)
      assert.equal(result.gap,38)
      assert.equal(center.gainz.launch,limit)
      assert.equal(center.energy,35-limit)
      assert.deepEqual(center.bests,initial.state.bests)
      assert.deepEqual(center.records,{...initial.state.records,[key]:962})
      const retry=trainingAction({...round,state:next,revision:2},body,9000)
      assert.equal(retry.next,undefined)
      assert.deepEqual(retry.result,result)
    }
  }
  assert.equal(keys.size,16)
})

test('invalid exchange settings, mixed modes, early releases and stale or partial runs cannot score',()=>{
  for(const bad of [{mode:'jump'},{limit:25},{exchange:null},{exchange:{...options,stroke:'medley'}},
    {exchange:{...options,guide:0}},{exchange:{...options,calm:0}},{finish:options},{turn:options}]){
    assert.throws(()=>open({...start,...bad}))
  }
  const round=open(start)
  for(const moves of [[],[ideal,ideal],[ideal-1],[null],[ideal+.2],[rules.last+1],null]){
    assert.throws(()=>trainingAction(round,{...finish,moves},5000))
  }
  for(const now of [rules.touch,7200000])assert.throws(()=>trainingAction(round,{...finish,moves:[ideal]},now))
  const {result}=trainingAction(round,{...finish,moves:[ideal]},5000)
  assert.equal(result.gap,0)
  assert.equal(result.score,1000)
})
