import test from 'node:test'
import assert from 'node:assert/strict'
import { presets } from '../shared/legends-player.js'
import { poseAt } from '../src/legends-graphics/animation/motion.js'
import { baseBuild } from '../src/legends-graphics/nova/build.js'
import { disciplines, monthsMax, plans, simulate } from '../src/legends-graphics/development.js'

const score=(result,id)=>result.scores.find(s=>s.id===id).value
const effectsAt=n=>Object.fromEntries(Object.keys(disciplines).map(id=>[id,n]))

test('Every training plan starts at the same untrained avatar and a blank week stays there',()=>{
  const start=simulate({},0)
  assert.deepEqual(start.build,baseBuild)
  assert.deepEqual(start.growth,{width:1,height:1})
  assert.equal(start.level,1)
  assert.equal(start.gainz,0)
  assert.equal(start.scores.length,6)
  assert.ok(start.scores.every(s=>s.value===0))
  assert.deepEqual(simulate({},monthsMax),start)
  for(const {week} of Object.values(plans)){
    assert.deepEqual(simulate(week,0),start)
    assert.deepEqual(simulate(week,-1),start)
    assert.deepEqual(simulate(week,36),simulate(week,24))
  }
})

test('Four weeks per month with a shared pool for swim disciplines and independent gym and land caps',()=>{
  assert.equal(simulate({sprint:1},1).gainz,100)
  assert.equal(simulate({distance:1,gym:1,land:1},1).gainz,500)
  assert.equal(simulate({sprint:4,distance:4,technique:3},1).gainz,400)
  const full=simulate({sprint:4,distance:4,technique:4,gym:4,land:4},24)
  assert.equal(full.gainz,24*4*300)
  assert.equal(full.level,116)
  assert.equal(simulate({sprint:-3,gym:NaN,land:Infinity},12).gainz,0)
  assert.deepEqual(simulate({sprint:2,distance:2},12),simulate({sprint:4,distance:4},12))
})

test('Career results depend on training mix, not just accumulated Gainz',()=>{
  const gym=simulate({gym:2},12),land=simulate({land:2},12)
  const technique=simulate({technique:4},12),distance=simulate({distance:4},12),sprint=simulate({sprint:4},12)
  for(const result of [gym,land,technique,distance,sprint])assert.equal(result.gainz,4800)
  assert.ok(gym.build.arms>land.build.arms && land.build.calves>gym.build.calves)
  assert.ok(sprint.growth.width>distance.growth.width)
  assert.ok(score(gym,'strength')>score(land,'strength'))
  assert.ok(score(land,'power')>score(gym,'power'))
  assert.ok(score(technique,'line')>score(distance,'line'))
  assert.ok(score(sprint,'start')>score(technique,'start'))
  assert.ok(score(distance,'endurance')>score(sprint,'endurance'))
})

test('Changing the visual controls preserves training, skill points and rank',()=>{
  const week=Object.freeze({...plans.all.week})
  const base=simulate(week,18)
  const fixed=simulate(week,18,{grow:false})
  assert.equal(fixed.growth.height,1)
  assert.deepEqual(fixed.build,base.build)
  assert.deepEqual(fixed.scores,base.scores)
  for(const id of Object.keys(disciplines)){
    const tuned=simulate(week,18,{effects:{[id]:150}})
    assert.notDeepEqual(tuned.build,base.build)
    for(const key of ['level','rank','gainz','scores'])assert.deepEqual(tuned[key],base[key])
  }
  const disabled=simulate(week,18,{grow:false,effects:effectsAt(0)})
  assert.deepEqual(disabled.growth,{height:1,width:1})
  assert.deepEqual(disabled.build,{...baseBuild,total:base.gainz})
  assert.deepEqual(simulate(week,18),base)
})

test('Seeking through two years keeps the five silhouettes bounded and hands together in streamline',()=>{
  for(const {week} of Object.values(plans)){
    let previous=simulate(week,0)
    for(let month=1;month<=monthsMax;month++){
      const state=simulate(week,month,{effects:effectsAt(150)})
      assert.ok(state.growth.height>previous.growth.height && state.growth.height<1.13)
      assert.ok(state.growth.width>0 && state.growth.width<1.2)
      assert.ok(state.scores.every(({value},i)=>value>=previous.scores[i].value && value<=100))
      for(const preset of presets){
        const {arms:[a,b]}=poseAt('streamline',.5,state.build,preset)
        assert.ok(Math.hypot(a.tip.x-b.tip.x,a.tip.y-b.tip.y)<20)
      }
      previous=state
    }
  }
})
