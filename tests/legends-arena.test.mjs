import test from 'node:test'
import assert from 'node:assert/strict'
import { swimmers, intro, end, winner, chapters, motion, phaseAt, studio, raceFromHeat, cameraSwimmer } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { eventChoices, lengthsFor, swimRace } from '../shared/legends-km-engine.js'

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

function heatLane(event,pool,lane){
  const source=studio.swimmers[lane%5]
  const model={...source.model,size:lane%5,cap:lane+2}
  const look={model,nickname:'Spelare '+lane,build:{shoulders:.5},growth:{height:1.04,width:1.06}}
  return {...swimRace(event,pool,[source],()=>.5),swimmers:[look],lane}
}

test('official replays preserve every saved lane and split, ties and gaps, without generating a new result',()=>{
  const event={distance:50,stroke:'freestyle'}
  const lanes=Array.from({length:8},(_,i)=>heatLane(event,25,i+1))
  assert.deepEqual(studio.swimmers.map(p=>p.name),['Ren','Nova','David','Leo','Lia'])
  for(const row of lanes.slice(1,3))Object.assign(row,{reactions:[77],times:[1099,1200],total:2299})
  const saved=structuredClone(lanes)
  const race=raceFromHeat({lanes,event,pool:25,laneCount:8,round:'Final'})
  assert.equal(race.sorted.filter(p=>p.total===race.winner.total).length,2)
  assert.equal(race.winner.finish,22.99)
  assert.equal(race.winner.reaction,.77)
  assert.equal(race.winner.split,10.99)
  assert.equal(race.end,Math.max(...lanes.map(p=>p.total))/100+3)
  for(const [i,p] of race.swimmers.entries()){
    assert.equal(p.model,lanes[i].swimmers[0].model)
    assert.equal(p.z,8.75-2.5*i)
    assert.equal(cameraSwimmer(race,i+1,5),p)
    assert.deepEqual(skeleton(p,9),skeleton(p,9))
  }
  assert.deepEqual(lanes,saved)
  const partial=raceFromHeat({lanes:[lanes[6]],pool:25,laneCount:8,event,partial:true})
  assert.equal(partial.winner.z,-6.25)
  assert.ok(partial.partial)
})

test('all individual KM events use their actual pool, stroke sequence, contacts and finish wall',()=>{
  for(const pool of [25,50])for(const event of eventChoices(pool).filter(e=>!e.relay)){
    const lanes=Array.from({length:5},(_,i)=>heatLane(event,pool,i+1))
    const race=raceFromHeat({lanes,event,pool,laneCount:6})
    for(const p of race.swimmers){
      assert.deepEqual(p.strokes,lengthsFor(event,pool))
      assert.equal(p.marks.at(-1),p.finish)
      for(const [i,t] of p.marks.entries()){
        const wall=i%2?0:pool
        const s=skeleton(p,t)
        const last=i===p.marks.length-1
        const tumble=!last&&p.strokes[i]===p.strokes[i+1]&&['freestyle','backstroke'].includes(p.strokes[i])
        if(!last){
          assert.equal(s.m.stroke,p.strokes[i+1])
          const before=skeleton(p,t-.001)
          assert.ok(before.center.distanceTo(s.center)<.015)
        }
        if(tumble)for(const {leg} of s.limbs){
          const ankle=world(leg.ankle.clone().multiplyScalar(s.scale),s.lower,s.center)
          near(Math.abs(ankle.x-wall),.046*s.scale,.001)
        }else{
          const tip=world(s.limbs[0].arm.tip.clone().multiplyScalar(s.scale),s.trunk,s.center)
          near(tip.x,wall,.005)
        }
      }
    }
  }
})
