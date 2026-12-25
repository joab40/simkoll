import test from 'node:test'
import assert from 'node:assert/strict'
import { trainingAction, roundRules } from '../shared/legends-training.js'
import { squatLoads, squatProgress } from '../shared/legends-squat.js'
import { initial,presets } from '../shared/legends-player.js'
import { athleteShape } from '../src/legends-arena/race.js'
import { gymPose } from '../src/legends-arena/gym-pose.js'
import { careerProgress } from '../src/legends-graphics/development.js'

const context=()=>({
  state:{week:'test',reserve:{shared:50},records:{'squat-0':487},bests:{glide:{value:12}}},
  week:{swim:{earned:0},strength:{earned:0},dryland:{earned:0}},points:1000,revision:0,
})
function play(game,body,time=0){
  const revision=game.revision
  const data=trainingAction(game,{revision,...body},time,'round-'+revision)
  if(data.next){game.state=data.next;game.revision++}
  return data
}
const start=(kg,pb=true)=>({action:'round-start',mode:'squat',tier:0,squat:{kg,pb},limit:5})
const end=(roundId,moves)=>({action:'round-end',roundId,moves})
const green=1540
const clean=Array(3).fill(green)

test('the first five normal lifts unlock the next pair and still award regular XP',()=>{
  const game=context()
  assert.equal(squatProgress().max,25)
  assert.throws(()=>play(game,start(30)),/upplåst/)
  const {roundId}=play(game,start(20,false))
  assert.throws(()=>play(game,end(roundId,clean),15000),/läsas/)
  const {center,result}=play(game,end(roundId,Array(5).fill(green)),14000)
  assert.equal(center.gainz.squat,5)
  assert.equal(center.energy,45)
  assert.equal(result.score,500)
  assert.equal(center.records['squat-0'],500)
  assert.equal(center.bests.squat,undefined)
  assert.equal(careerProgress({played:center.gainz}).xp,3)
  assert.equal(squatProgress(center.gainz.squat).max,30)
  assert.ok(play(game,start(30)).roundId)
})

test('personal best uses saved weight and three clean lifts, never an equipment save, tie or retry',()=>{
  const game=context()
  Object.assign(game.state,{extras:{squat:'shoes-3'},owned:['shoes-3'],gainz:{squat:5}})
  const {roundId}=play(game,start(25))
  const finish={...end(roundId,clean),squat:{pb:true,kg:140},record:true}
  assert.throws(()=>play(game,finish,5500),/inte klar/)
  assert.throws(()=>play(game,end(roundId,[...clean,green]),9000),/läsas/)
  const {result,center}=play(game,finish,8400)
  assert.equal(result.record,true)
  assert.equal(result.energy+result.bonus,0)
  assert.deepEqual(center.bests,{glide:{value:12},squat:{value:25,at:8400}})
  const retry=play(game,finish,9500)
  assert.equal(retry.next,undefined)
  assert.deepEqual(retry.result,result)
  for(const [kg,moves] of [[30,[green,0,green]],[30,[green,green,null]],[25,clean],[20,clean]]){
    const attempt=play(game,start(kg))
    const {result,center}=play(game,end(attempt.roundId,moves),10000)
    assert.equal(result.record,false)
    assert.equal(result.saves,0)
    assert.equal(center.bests.squat.value,25)
  }
  const attempt=play(game,start(30))
  const better=play(game,end(attempt.roundId,clean),11000)
  assert.equal(better.result.previous,25)
  assert.equal(better.center.bests.squat.value,30)
  assert.equal(better.center.energy,50)
  assert.equal(better.center.gainz.squat,5)
  assert.equal(better.center.records['squat-0'],487)
  assert.equal(game.state.history,undefined)
})

test('only valid loads on squat rounds, and higher weights narrow the timing window',()=>{
  const game=context()
  for(const squat of [null,{},start(0).squat,start(21).squat,start('20').squat,start(25,'true').squat]){
    assert.throws(()=>play(game,{...start(20),squat}),/upplåst/)
  }
  assert.throws(()=>play(game,{...start(20),mode:'bench'}),/upplåst/)
  for(const pb of [true,false]){
    let previous=Infinity
    for(const {kg,gainz} of squatLoads){
      const rules=roundRules('squat',0,null,{kg,pb})
      assert.ok(rules.window<previous&&rules.window>0)
      assert.ok(squatProgress(gainz).max>=kg)
      previous=rules.window
    }
  }
  assert.equal(squatProgress(100000).next,undefined)
})

test('all five avatars keep their hands on the bar and heels planted through a squat',()=>{
  for(const preset of presets){
    const p=athleteShape({model:{...initial,...preset}})
    for(const mode of ['bench','squat','pullup']){
      const first=gymPose(p,mode,0)
      for(let i=0;i<=20;i++){
        const pose=gymPose(p,mode,i/20)
        const {center,bar,limbs,trunk}=pose
        for(const {side,arm,leg} of limbs){
          const palm=arm.wrist.clone().addScaledVector(arm.hand,.1).applyQuaternion(trunk).add(center)
          assert.ok(Math.abs(palm.z)>.30)
          assert.ok(palm.clone().sub(bar).setZ(0).length()<.035)
          assert.ok(Math.abs(arm.shoulder.distanceTo(arm.elbow)-.322)<1e-6)
          assert.ok(Math.abs(arm.elbow.distanceTo(arm.wrist)-.282)<1e-6)
          if(mode!=='squat')continue
          assert.ok(Math.abs(leg.hip.distanceTo(leg.knee)-.456)<1e-6)
          assert.ok(Math.abs(leg.ankle.distanceTo(leg.knee)-.44)<1e-6)
          const heel=leg.ankle.clone().add(center)
          assert.ok(Math.abs(heel.y-.066)<1e-6&&Math.abs(heel.x+.045)<1e-6&&Math.abs(heel.z-side*.199)<1e-6)
          assert.equal(bar.x,first.bar.x)
        }
      }
    }
  }
})
