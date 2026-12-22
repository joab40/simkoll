import test from 'node:test'
import assert from 'node:assert/strict'
import { swimmers, intro, end, winner, chapters, motion, phaseAt } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { swimRace } from '../shared/legends-km-engine.js'

const world=(point,rotation,center)=>point.clone().applyQuaternion(rotation).add(center)
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`)

test('arena reuses KM reaction and split clocks for two fixed 50 m performances',()=>{
  assert.deepEqual(swimmers.map(p=>[p.lane,p.name]),[[4,'David'],[5,'Leo']])
  for(const p of swimmers){
    const event={distance:50,stroke:'freestyle',relay:false}
    const race=swimRace(event,25,[p],()=>.5)
    assert.equal(p.reaction,race.reactions[0]/100)
    assert.equal(p.split,race.times[0]/100)
    assert.equal(p.finish,race.total/100)
    assert.equal(race.times.length,2)
  }
  assert.ok(swimmers[0].split<swimmers[1].split)
  assert.equal(winner.name,'Leo')
})

test('paused poses are reproducible through seeks, including the turn and both lengths',()=>{
  for(const p of swimmers){
    const times=chapters.map(([t])=>t).concat([p.split,p.finish,end])
    const frames=times.map(t=>skeleton(p,t))
    times.forEach((t,i)=>assert.deepEqual(skeleton(p,t),frames[i]))
    assert.equal(phaseAt(p,-.4),'På era platser')
    near(motion(p,.01).x,motion(p,p.reaction).x)
    assert.equal(phaseAt(p,p.reaction+.1),'Dyk')
    assert.ok(motion(p,p.reaction+1.55).dolphin>.9)
    assert.equal(phaseAt(p,p.split-.1),'Voltvändning')
    assert.equal(phaseAt(p,p.split+.22),'Frånskjut')
    assert.equal(phaseAt(p,p.finish),'I mål')
  }
})

test('both feet reach the 25 m pad and the lead hand touches at the official finish',()=>{
  for(const p of swimmers){
    const turn=skeleton(p,p.split)
    for(const {leg} of turn.limbs){
      near(world(leg.ankle,turn.lower,turn.center).x+.046,25)
      assert.ok(Math.abs(leg.foot.clone().applyQuaternion(turn.lower).y)>.99)
    }
    const tip=t=>{
      const s=skeleton(p,t)
      return world(s.limbs[0].arm.tip,s.trunk,s.center)
    }
    assert.ok(tip(p.finish-.01).x>.008)
    near(tip(p.finish).x,0)
    near(tip(p.finish+.45).x,0)
  }
})

test('bone lengths, lane boundaries and pose continuity hold at every race hundredth',()=>{
  for(const p of swimmers){
    let previous
    for(let i=Math.round(intro*100);i<=end*100;i++){
      const s=skeleton(p,i/100)
      const points=[]
      for(const {arm,leg} of s.limbs){
        near(arm.shoulder.distanceTo(arm.elbow),.322)
        near(arm.elbow.distanceTo(arm.wrist),.282)
        near(leg.hip.distanceTo(leg.knee),.456)
        near(leg.knee.distanceTo(leg.ankle),.44)
        for(const v of [s.head,arm.elbow,arm.wrist,arm.tip])points.push(world(v,s.trunk,s.center))
        for(const v of [leg.knee,leg.ankle,leg.ankle.clone().addScaledVector(leg.foot,.18)])points.push(world(v,s.lower,s.center))
      }
      points.forEach((v,j)=>{
        assert.ok(Number.isFinite(v.length())&&Math.abs(v.z-p.z)<1.25)
        if(i>200)assert.ok(v.x>=-.001&&v.x<=25)
        if(previous)assert.ok(v.distanceTo(previous[j])<.19,`${p.name}, t=${i/100} joint=${j}`)
      })
      previous=points
    }
  }
})
