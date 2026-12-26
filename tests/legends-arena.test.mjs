import test from 'node:test'
import assert from 'node:assert/strict'
import { swimmers, intro, end, winner, chapters, motion, phaseAt, studio, raceFromHeat, cameraSwimmer, blockLoad, footRelease,
  relayExample, legAt, exchangeAt, chaptersFor } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { eventChoices, lengthsFor, swimRace } from '../shared/legends-km-engine.js'
import { newTeam } from '../shared/legends-club.js'

const world=(point,rotation,center)=>point.clone().applyQuaternion(rotation).add(center)
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`)

test('a single relay replay keeps its visible team even when another lane wins the heat',()=>{
  const heat=relayExample('medley',50,50)
  const team=heat.swimmers.find(p=>p!==heat.winner)
  const review={...heat,review:true,swimmers:[team]}
  for(const view of ['wide','tv','under',team.lane]){
    for(const time of [-1,heat.exchanges[0].start,heat.winner.finish]){
      assert.equal(cameraSwimmer(review,view,time),team)
    }
  }
})

test('arena reuses KM reaction and split clocks for two fixed 50 m performances',()=>{
  assert.deepEqual(swimmers.map(p=>[p.lane,p.name]),[[4,'Dave'],[5,'Jon']])
  for(const p of swimmers){
    const event={distance:50,stroke:'freestyle',relay:false}
    const race=swimRace(event,25,[p],()=>.5)
    assert.equal(p.reaction,race.reactions[0]/100)
    assert.equal(p.split,race.times[0]/100)
    assert.equal(p.finish,race.total/100)
    assert.equal(race.times.length,2)
  }
  assert.ok(swimmers[0].split<swimmers[1].split)
  assert.equal(winner.name,'Jon')
})

test('paused poses are reproducible through seeks, including the turn and both lengths',()=>{
  for(const p of swimmers){
    const times=chapters.map(([t])=>t).concat([p.split,p.finish,end])
    const frames=times.map(t=>skeleton(p,t))
    times.forEach((t,i)=>assert.deepEqual(skeleton(p,t),frames[i]))
    assert.equal(phaseAt(p,-.4),'På era platser')
    near(motion(p,.01).x,motion(p,p.reaction+blockLoad-footRelease).x)
    assert.ok(motion(p,p.reaction-footRelease).x>motion(p,.01).x)
    near(motion(p,p.reaction).launch,.118)
    assert.ok(motion(p,p.reaction).x>motion(p,.01).x)
    assert.equal(phaseAt(p,p.reaction+.1),'Dyk')
    assert.ok(motion(p,p.reaction+1.55).dolphin>.9)
    assert.equal(phaseAt(p,p.split-.1),'Voltvändning')
    assert.equal(phaseAt(p,p.split+.22),'Frånskjut')
    assert.equal(phaseAt(p,p.finish),'I mål')
  }
})

test('the front ankle and toes stay fixed until the reaction time for every avatar',()=>{
  for(const p of studio.swimmers){
    const foot=dt=>{
      const {limbs,center,lower,scale}=skeleton(p,p.reaction+dt)
      const {leg}=limbs.find(l=>l.side===1)
      return [0,.18].map(x=>leg.ankle.clone().addScaledVector(leg.foot,x).applyQuaternion(lower).multiplyScalar(scale).add(center))
    }
    const planted=foot(-.2)
    for(const dt of [-.118,-.09,-.04,0]){
      foot(dt).forEach((point,i)=>near(point.distanceTo(planted[i]),0))
    }
    assert.ok(foot(.05)[1].y>planted[1].y)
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
  assert.deepEqual(studio.swimmers.map(p=>p.name),['Max','Nova','Dave','Jon','Lisa'])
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

test('all KM relays preserve the four saved looks, split clocks, stroke order and takeover walls',()=>{
  for(const pool of [25,50])for(const event of eventChoices(pool).filter(e=>e.relay)){
    const race=relayExample(event.stroke,event.distance,pool)
    const strokes=lengthsFor(event,pool)
    const n=event.distance/pool
    assert.equal(race.distance,4*event.distance)
    assert.deepEqual(race.swimmers.map(p=>p.legs.map(l=>l.name)),[['Nova','Max','Lisa','Dave'],['Jon','Lisa','Dave','Nova']])
    for(const team of race.swimmers){
      let total=0
      for(const [i,leg] of team.legs.entries()){
        assert.equal(leg.start,total/100)
        assert.equal(leg.reaction,team.reactions[i]/100)
        assert.deepEqual(leg.strokes,strokes.slice(i*n,(i+1)*n))
        assert.equal(legAt(team,leg.start),leg)
        assert.equal(legAt(team,leg.start-.01),team.legs[Math.max(0,i-1)])
        const fromFar=i*n%2===1
        const ready=skeleton(leg,-.1)
        assert.equal(ready.m.backStart,i===0&&event.stroke==='medley')
        assert.equal(ready.m.returning,fromFar)
        if(i){
          const wall=fromFar?pool:0
          const foot=ready.limbs[0].leg.ankle.clone().multiplyScalar(ready.scale)
          near(world(foot,ready.lower,ready.center).x,wall-ready.m.dir*.127*ready.scale,.002)
          near(motion(leg,leg.reaction).launch,.118)
          assert.equal(exchangeAt(team,leg.start-.3),leg)
          assert.equal(phaseAt(team,leg.start),'Växling '+i)
          assert.equal(motion(leg,leg.reaction+.8).dir,fromFar?-1:1)
          assert.ok(Math.abs(motion(leg,leg.reaction+.8).x-wall)>2)
        }
        for(const [k,mark] of leg.marks.entries()){
          total+=team.times[i*n+k]
          near(leg.start+mark,total/100)
          const wall=(i*n+k)%2?0:pool
          const s=skeleton(leg,mark)
          if(k===n-1){
            for(const {arm} of s.limbs.slice(0,['breaststroke','butterfly'].includes(s.m.stroke)?2:1)){
              near(world(arm.tip.clone().multiplyScalar(s.scale),s.trunk,s.center).x,wall,.005)
            }
          }else{
            assert.equal(exchangeAt(team,total/100),undefined)
            assert.ok(s.center.distanceTo(skeleton(leg,mark-.001).center)<.015)
          }
        }
      }
      assert.equal(total,team.total)
      assert.equal(phaseAt(team,team.finish),'I mål')
    }
  }
})

test('eight independent relay clocks follow the leading exchange or the selected team through seeks',()=>{
  const teams=Array.from({length:8},(_,i)=>newTeam(i))
  const event={relay:true,distance:50,stroke:'medley',teams}
  const lanes=teams.map((team,id)=>{
    const swimmers=Array.from({length:4},(_,j)=>heatLane(event,25,(j+id)%8+1).swimmers[0])
    const times=[1300+id,1350,1490-id*2,1600,1250+id*3,1300,1230,1250]
    return {id,lane:8-id,swimmers:swimmers.flatMap(p=>[p,p]),times,reactions:[68,28,21,32],
      total:times.reduce((a,b)=>a+b,0)}
  })
  const saved=structuredClone(lanes)
  const heat={lanes,event,pool:25,laneCount:8,round:'Final'}
  const race=raceFromHeat(heat)
  assert.deepEqual(race.exchanges.map(x=>x.lane),[8,1,8])
  for(const [index,entry] of race.swimmers.entries()){
    const row=lanes[7-index]
    assert.equal(entry.name,teams[row.id].name)
    assert.equal(entry.lane,row.lane)
    const chapters=chaptersFor(race,entry.lane)
    for(const i of [3,1,2]){
      const leg=entry.legs[i],at=chapters[i+1][0]
      assert.equal(cameraSwimmer(race,entry.lane,at),entry)
      assert.equal(exchangeAt(entry,at),leg)
      assert.equal(leg.model,row.swimmers[i*2].model)
      assert.equal(leg.growth,row.swimmers[i*2].growth)
      assert.equal(leg.build,row.swimmers[i*2].build)
      assert.equal(cameraSwimmer(race,'tv',race.chapters[i+1][0]).lane,race.exchanges[i-1].lane)
    }
    near(chapters.at(-1)[0],entry.finish-2.7)
  }
  assert.deepEqual(lanes,saved)
  const partial=raceFromHeat({...heat,lanes:[lanes[1],lanes[7]],partial:true})
  assert.equal(partial.partial,true)
  assert.deepEqual(partial.swimmers.map(p=>p.lane),[1,7])
  assert.equal(partial.swimmers[0].z,8.75)
})
