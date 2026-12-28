import test from 'node:test'
import assert from 'node:assert/strict'
import { turnPose } from '../src/legends-graphics/turn.js'
import { clubCap } from '../shared/legends-player.js'
import { plate } from '../src/legends-arena/kick-plate.js'
import { motion, sectionPlan, raceFromHeat, relayExample, studio, techniqueSwimmer } from '../src/legends-arena/race.js'
import { blockContacts, skeleton, vec } from '../src/legends-arena/skeleton.js'
import { breathMarker, crawlBreath, freestyleProfile, phaseTime, standardTechnique, strokeClock, strokeProfile } from '../src/legends-arena/technique.js'

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} ≠ ${y}`)
const tune=(p,values)=>({...p,technique:{...standardTechnique,...values}})

test('the studio uses all five arena swimmers and keeps its wardrobe and adjustments local',()=>{
  assert.equal(studio.swimmers.length,5)
  for(const {avatar,model} of studio.swimmers){
    for(const stroke of ['freestyle','butterfly','breaststroke','backstroke']){
      const p=techniqueSwimmer(avatar,stroke)
      const clothes={...model,size:4,cap:0,position:0}
      const q=techniqueSwimmer(avatar,stroke,clothes)
      assert.equal(q.model.position,1)
      assert.equal(q.model.cap,0)
      assert.equal(clothes.position,0)
      assert.deepEqual(p.strokes,[stroke,stroke])
      assert.deepEqual(q.marks,p.marks)
      assert.equal(q.reaction,p.reaction)
      const custom=tune(q,{kick:2.6,glide:.45,tuck:100,pull:.15,first:5})
      for(const t of [0,p.reaction,p.split-.36,p.split,p.finish]){
        near(motion(custom,t).x,motion(p,t).x)
      }
      assert.equal(p.technique,undefined)
      assert.notEqual(p.model.cap,0)
    }
  }
})

test('two and four strokes keep the chosen side, three alternate, with no breath at breakout',()=>{
  for(const interval of [2,3,4])for(const side of [-1,1])for(const first of [1,2,5]){
    const settings={...standardTechnique,first,interval,side}
    const at=.61+first/2
    for(let t=0;t<at-.25;t+=.05)near(crawlBreath(t,settings).amount,0)
    for(let i=0;i<5;i++){
      const breath=crawlBreath(at+interval*i/2,settings)
      near(breath.amount,1)
      assert.equal(breath.side,interval===3 && i%2?-side:side)
      near(crawlBreath(at+interval*i/2+.5,settings).amount,0)
    }
  }
})

test('crawl turns the head towards the recovering arm without lifting the torso on either length',()=>{
  for(const p of studio.swimmers)for(const side of [-1,1])for(const first of [2,3]){
    const swimmer=tune(p,{side,first})
    for(const start of [p.reaction+sectionPlan(p,0).origin,p.split+sectionPlan(p,1).origin]){
      const at=start+(.61+first*.5)/p.tempo
      for(let t=start;t<start+.6;t+=.1)near(motion(swimmer,t).breath,0)
      const {headRotation,m,limbs,trunk}=skeleton(swimmer,at)
      const neutral=motion(tune(p,{first:5}),at)
      near(m.breath,1)
      near(neutral.breath,0)
      near(m.y,neutral.y)
      near(m.pitch,neutral.pitch)
      near(vec(1).applyQuaternion(headRotation).x,1)
      const gaze=vec(0,-1).applyQuaternion(headRotation).applyQuaternion(trunk)
      assert.ok(gaze.z*side*m.dir>.95)
      assert.ok(limbs.find(l=>l.side===side).arm.elbow.y>.1)
    }
  }
})

test('streamline stacks both hands after the dive and the push-off, with knees drawn in during the flip',()=>{
  for(const p of studio.swimmers){
    for(const time of [p.reaction+1.5,p.split+1.3]){
      const [a,b]=skeleton(p,time).limbs.map(l=>l.arm.tip)
      for(const tip of [a,b]){
        assert.ok(tip.x>1.24)
        assert.ok(Math.abs(tip.z)<.01)
      }
      assert.ok(a.y-b.y>.03 && a.y-b.y<.06)
    }
    const at=p.split-.36
    function knees(swimmer){
      const {limbs,trunk,lower}=skeleton(swimmer,at)
      return limbs.map(({leg})=>leg.knee.clone().applyQuaternion(lower).applyQuaternion(trunk.clone().invert()))
    }
    const tucked=knees(p),relaxed=knees(tune(p,{tuck:20}))
    for(const [i,knee] of tucked.entries()){
      assert.ok(knee.x>.32 && knee.y>-.32 && knee.y<-.12)
      assert.ok(knee.x>relaxed[i].x+.18)
    }
    near(motion(p,p.split).curl,0)
    near(motion({...p,legacyMotion:true},at).curl,0)
  }
})

test('underwater breaststroke pull reaches the thighs and returns to streamline on both lengths',()=>{
  for(const {avatar} of studio.swimmers){
    const p=techniqueSwimmer(avatar,'breaststroke')
    for(const start of [p.reaction+2.13,p.split+2.05]){
      const sample=phase=>skeleton(p,start+phase).limbs
      for(const {arm} of sample(0))assert.ok(arm.wrist.x>1.04)
      for(const {arm} of sample(.78))assert.ok(arm.wrist.x<0 && Math.abs(arm.wrist.z)<.15)
      for(const {arm,leg} of sample(1.24)){
        assert.ok(leg.knee.y<-.2)
        assert.ok(arm.wrist.x>.78 && Math.abs(arm.wrist.z)<.09)
      }
      for(const {arm} of sample(1.53))assert.ok(arm.wrist.x>1.04)
      near(motion(tune(p,{glide:.2,pull:.15}),start+.15).pullout,0)
    }
  }
})

test('overhead drill folds at the hips and returns to a mirrored push-off',()=>{
  const start=turnPose(0),end=turnPose(1),mid=turnPose(.926)
  for(const key of ['chest','head','knee','ankle'])near(start[key],-end[key])
  assert.ok(start.head>start.chest && start.ankle<start.knee)
  assert.ok(mid.knee>mid.chest && mid.head<mid.chest)
  near(mid.curl,1)
  near(end.ankle,51)
})

function individualRace(distance,pool,stroke='freestyle'){
  const times=Array(distance/pool).fill(pool*54)
  const swimmers=[{nickname:'Leo',model:studio.swimmers[0].model}]
  return raceFromHeat({pool,laneCount:8,event:{stroke,distance,relay:false},
    lanes:[{lane:4,times,total:distance*54,reactions:[69],swimmers}]}).swimmers[0]
}

test('crawl rhythm follows race or relay leg distance, independent of pool length',()=>{
  for(const pool of [25,50]){
    for(const [distance,id] of [[50,'sprint'],[100,'gallop'],[200,'gallop'],[400,'catchup'],[800,'catchup'],[1500,'catchup']]){
      const p=individualRace(distance,pool)
      assert.equal(motion(p,5).profile.id,id)
      assert.equal(motion(p,p.finish-6).profile.id,id)
      assert.equal(motion({...p,legacyMotion:true},5).profile,null)
      if(distance<=100)for(const leg of relayExample('freestyle',distance,pool).swimmers[0].legs){
        assert.equal(motion(leg,5).profile.id,id)
      }
    }
  }
  const sample=meters=>{
    const p=techniqueSwimmer(4,'freestyle',null,meters)
    return skeleton(p,p.reaction+sectionPlan(p,0).origin+2.11/p.tempo)
  }
  const sprint=sample(50),gallop=sample(100),distance=sample(400)
  assert.ok(sprint.m.pitch>gallop.m.pitch && gallop.m.pitch>distance.m.pitch)
  assert.ok(sprint.m.roll>gallop.m.roll && gallop.m.roll>distance.m.roll)
  assert.ok(sprint.limbs[0].arm.wrist.x<distance.limbs[0].arm.wrist.x-.15)
})

test('gallop alternates long and short pulls while breathing on one side and kicking six even beats',()=>{
  for(const meters of [100,200])for(const side of [-1,1])for(const first of [2,3]){
    const p=tune(techniqueSwimmer(1,'freestyle',null,meters),{first,side,interval:3,glide:.15})
    const profile=freestyleProfile(meters)
    const phase=t=>strokeClock(t,profile,p.technique)
    near(phase(1)-phase(0),1)
    assert.ok(Math.abs(phase(.5)-.5)>.05)
    for(const [start,turn] of [[p.reaction,false],[p.split,true]]){
      const time=cycle=>start+sectionPlan(p,Number(turn)).origin+cycle/p.tempo
      near(motion(p,time(0)).breath,0)
      const peak=breathMarker(p.technique,profile)
      for(let i=0;i<4;i++){
        const {m,limbs}=skeleton(p,time(peak+i))
        near(m.breath,1)
        assert.equal(Math.sign(m.lateral),side)
        assert.ok(limbs.find(l=>l.side===side).arm.elbow.y>.1)
        near(motion(p,time(peak+i+.5)).breath,0)
      }
      const knee=cycle=>skeleton(p,time(cycle)).limbs[0].leg.knee.y
      const firstKick=knee(2+1/12)
      assert.ok(Math.abs(firstKick)>.05)
      for(let i=1;i<=6;i++)near(knee(2+1/12+i/6),i%2?-firstKick:firstKick)
    }
  }
})

test('freestyle only accelerates into the final wall, with a steady downward gaze in the last five metres',()=>{
  for(const pool of [25,50])for(const meters of [50,100,200,400]){
    const p=individualRace(meters,pool)
    const normal={...p,legacyMotion:true}
    if(p.split<p.finish){
      let breath=false
      for(let t=p.split-4;t<p.split;t+=.02){
        const m=motion(p,t)
        near(m.charge,0)
        if(m.gap<5 && m.breath>.1)breath=true
      }
      assert.ok(breath)
    }
    let previous,accelerated=false
    for(let t=p.finish-5;t<=p.finish;t+=.01){
      const pose=skeleton(p,t)
      const {m,headRotation,trunk}=pose
      near(m.x,motion(normal,t).x)
      if(m.gap>5)near(m.charge,0)
      else{
        near(m.breath,0)
        near(m.lateral,0)
        near(vec(0,-1).applyQuaternion(headRotation).applyQuaternion(trunk).z,0)
        if(m.gap>2.7 && m.gap<3.5){
          near((m.clock-previous.m.clock)/.01,1.18*p.tempo)
          near(m.clock,m.kickClock)
          accelerated=true
        }
      }
      if(previous)pose.limbs.forEach(({arm},i)=>assert.ok(arm.tip.distanceTo(previous.limbs[i].arm.tip)<.24))
      previous=pose
    }
    assert.ok(accelerated)
  }
})

function atCycle(p,n,phase){
  const {profile,tempo,settings}=motion(p,6)
  const origin=p.reaction+sectionPlan(p,0).origin
  return skeleton(p,origin+(n+phaseTime(phase,profile,settings))/tempo)
}
const elevation=(pose,point)=>point.clone().applyQuaternion(pose.trunk).y*pose.scale+pose.center.y
const mouthHeight=pose=>elevation(pose,pose.head.clone().add(vec(-.074,-.102).applyQuaternion(pose.headRotation)))

test('distance changes stroke cadence while tuning and seeking preserve every recorded split',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of ['breaststroke','backstroke','butterfly']){
    let lastTempo=Infinity
    for(const d of [50,100,200]){
      const p=techniqueSwimmer(avatar,stroke,null,d)
      const normal=motion(p,6)
      assert.ok(normal.tempo<lastTempo)
      lastTempo=normal.tempo
      for(const cadence of [80,120]){
        const edited=tune(p,{cadence,kickDelay:.15,glide:.35})
        near(motion(edited,6).tempo,normal.tempo*cadence/100)
        const first=skeleton(edited,6).limbs
        for(const t of [p.reaction,4.2,...p.marks,p.finish+.3]){
          near(motion(edited,t).x,motion(p,t).x)
        }
        assert.deepEqual(skeleton(edited,6).limbs,first)
      }
    }
  }
})

test('breaststroke gathers the hands, recovers heels, whips out and closes into a longer 200 m glide',()=>{
  for(const {avatar} of studio.swimmers){
    const sample=d=>techniqueSwimmer(avatar,'breaststroke',null,d)
    const phase=u=>atCycle(sample(100),1,u).limbs
    for(const {side,arm} of phase(.25))assert.ok(side*arm.wrist.z>.39)
    for(const {arm} of phase(.435))assert.ok(Math.abs(arm.tip.z)<.1)
    for(const {leg} of phase(.55))assert.ok(leg.ankle.y>.12)
    for(const {side,leg,arm} of phase(.65)){
      assert.ok(side*leg.foot.z>.60 && side*leg.ankle.z>.28)
      assert.ok(arm.wrist.x>1)
    }
    for(const {leg,arm} of phase(.91))assert.ok(Math.abs(leg.ankle.z)<.06 && arm.tip.x>1.24)
    assert.ok(atCycle(sample(200),1,.15).m.steadyClock>atCycle(sample(50),1,.15).m.steadyClock)
  }
})

test('breaststroke lifts the chest high while hips stay submerged and hands recover at the surface',()=>{
  for(const {avatar} of studio.swimmers)for(const distance of [50,100,200]){
    const p=techniqueSwimmer(avatar,'breaststroke',null,distance)
    const peak=atCycle(p,1,.43)
    const angle=peak.m.pitch*180/Math.PI
    assert.ok(angle>49&&angle<55)
    assert.ok(peak.center.y<0&&elevation(peak,peak.head)>.50)
    for(const {arm} of peak.limbs)assert.ok(elevation(peak,arm.shoulder)>.30)
    for(const u of [.43,.48,.54,.60]){
      const pose=atCycle(p,1,u)
      for(const {arm} of pose.limbs){
        near(arm.shoulder.distanceTo(arm.elbow),.322)
        near(arm.elbow.distanceTo(arm.wrist),.282)
        assert.ok(Math.abs(elevation(pose,arm.tip))<.055)
        assert.ok(Math.abs(arm.tip.z)<.10)
      }
    }
    const glide=atCycle(p,1,.87)
    assert.ok(glide.m.pitch<.08&&elevation(glide,glide.head)<0)
    const low=atCycle(tune(p,{lift:75}),1,.43)
    const high=atCycle(tune(p,{lift:120}),1,.43)
    assert.ok(low.m.pitch<peak.m.pitch&&peak.m.pitch<high.m.pitch)
    near(low.m.x,high.m.x)
  }
})

test('backstroke holds an upward gaze through the roll, bends the pull, recovers straight and rolls in with one arm',()=>{
  const alignment=({shoulder,elbow,wrist})=>elbow.clone().sub(shoulder).normalize().dot(wrist.clone().sub(elbow).normalize())
  for(const {avatar} of studio.swimmers){
    const p=tune(techniqueSwimmer(avatar,'backstroke'),{rotation:130,hipRoll:70})
    const at=u=>atCycle(p,1,u)
    near(motion(p,p.reaction).launch,.226)
    for(const dt of [-.22,-.15,0]){
      const {limbs,lower,scale,center}=skeleton(p,p.reaction+dt)
      for(const {leg} of limbs){
        const ankle=leg.ankle.clone().applyQuaternion(lower).multiplyScalar(scale).add(center)
        near(ankle.x,.053*scale)
        near(ankle.y,-.32*scale)
      }
    }
    assert.ok(motion(p,p.reaction+.16).arch>.9)
    for(const u of [.12,.25,.5,.62,.75,.9]){
      const {headRotation,trunk}=at(u)
      const gaze=vec(0,-1).applyQuaternion(headRotation).applyQuaternion(trunk)
      assert.ok(gaze.y>.99)
      near(gaze.z,0)
    }
    assert.ok(at(.025).limbs[0].arm.twist<0 && at(.5).limbs[0].arm.twist>0)
    assert.ok(alignment(at(.25).limbs[0].arm)<.5)
    const high=at(.735)
    assert.ok(alignment(high.limbs[0].arm)>.98 && elevation(high,high.limbs[0].arm.tip)>.55)
    const knee=i=>at(1/12+i/6).limbs[0].leg.knee.y
    assert.ok(Math.abs(knee(0))>.05)
    for(let i=1;i<=6;i++)near(knee(i),i%2?-knee(0):knee(0))
    const [trailing,leading]=skeleton(p,p.split-1.37).limbs
    assert.ok(trailing.arm.wrist.x<.1 && leading.arm.wrist.x>1)
    near(motion(p,p.split-.7).roll,0)
    near(motion(p,p.split+.45).roll,-Math.PI)
  }
})

test('butterfly has two downbeats, a wide recovery and returns the head before the hands',()=>{
  for(const {avatar} of studio.swimmers)for(const flyEvery of [1,2,3]){
    const p=tune(techniqueSwimmer(avatar,'butterfly',null,100),{flyEvery})
    for(let n=1;n<5;n++)near(atCycle(p,n,.435).m.breath,(n+1)%flyEvery===0?1:0)
    const high=atCycle(p,2,.74)
    near(high.m.breath,0)
    assert.ok(elevation(high,high.head)<0)
    for(const {side,arm} of high.limbs){
      assert.ok(side*arm.wrist.z>.69 && side*arm.tip.z>.84)
      assert.ok(elevation(high,arm.tip)>0)
    }
    const ankle=phase=>atCycle(p,1,phase).limbs[0].leg.ankle.y
    for(const beat of [0,.5])assert.ok(ankle(beat+.025)<-.1 && ankle(beat+.25)>.15)
  }
})

test('butterfly holds a forward breath over the pull with immersed hips, then submerges before hand entry',()=>{
  for(const {avatar} of studio.swimmers)for(const meters of [50,100,200]){
    const p=techniqueSwimmer(avatar,'butterfly',null,meters)
    for(const phase of [.38,.435,.5,.55]){
      const height=mouthHeight(atCycle(p,1,phase))
      assert.ok(height>.07 && height<.15)
    }
    const peak=atCycle(p,1,.435)
    assert.ok(peak.center.y<0 && peak.center.y>-.1)
    assert.ok(elevation(peak,peak.limbs[0].arm.shoulder)>.08)
    const recovery=atCycle(p,1,.66)
    assert.ok(mouthHeight(recovery)<0)
    for(const {arm} of recovery.limbs)assert.ok(elevation(recovery,arm.tip)>0)
    assert.ok(mouthHeight(atCycle(p,2,.435))<0)
  }
})

test('both sides clear the surface in crawl and the backstroke mouth stays steady through the roll',()=>{
  for(const {avatar} of studio.swimmers){
    for(const meters of [50,100,200,400])for(const side of [-1,1]){
      const p=tune(techniqueSwimmer(avatar,'freestyle',null,meters),{side})
      const height=mouthHeight(atCycle(p,1,.61))
      assert.ok(height>.02 && height<.07)
    }
    const p=techniqueSwimmer(avatar,'backstroke')
    const heights=Array.from({length:24},(_,i)=>mouthHeight(atCycle(p,1,i/24)))
    assert.ok(Math.min(...heights)>.03)
    assert.ok(Math.max(...heights)-Math.min(...heights)<.015)
  }
})

test('on the mark the hands grip the lip with straight arms and the rear sole stays on the wedge',()=>{
  for(const {avatar} of studio.swimmers)for(const size of [.9,1,1.16]){
    const p={...techniqueSwimmer(avatar,'freestyle'),size}
    const ready=skeleton(p,p.reaction-.3)
    const point=v=>v.clone().applyQuaternion(ready.trunk).multiplyScalar(size).add(ready.center)
    const gaze=vec(0,-1).applyQuaternion(ready.headRotation).applyQuaternion(ready.trunk)
    assert.ok(gaze.y<-.6 && gaze.x<0)
    for(const {arm} of ready.limbs){
      assert.ok(arm.shoulder.distanceTo(arm.wrist)>.6)
      const shoulder=point(arm.shoulder),wrist=point(arm.wrist)
      assert.ok(ready.center.y>shoulder.y+.16 && shoulder.y>point(ready.head).y)
      assert.ok(Math.abs(shoulder.x-wrist.x)<.035 && Math.abs(wrist.x)<.03)
      assert.ok(wrist.y>.74 && point(arm.tip).y<.74)
    }
    let toe
    for(const dt of [-.3,-.25,-.2,-.15,-.102,-.08,-.06,0]){
      const pose=skeleton(p,p.reaction+dt)
      const world=v=>v.applyQuaternion(pose.lower).multiplyScalar(size).add(pose.center)
      const [{leg:front},{leg:rear}]=pose.limbs
      const tip=world(front.ankle.clone().addScaledVector(front.foot,.18))
      toe??=tip
      near(toe.distanceTo(tip),0)
      const sole=world(rear.ankle.clone().addScaledVector(rear.foot,.164)
        .addScaledVector(vec(rear.foot.y,-rear.foot.x),.018))
      const gap=(sole.x+plate.offset)*Math.sin(plate.slope)+(sole.y-plate.height)*Math.cos(plate.slope)-plate.thickness/2
      if(dt<=-.102){
        near(gap,0)
        assert.ok(Math.abs(sole.x+plate.offset)<plate.length/2)
      }else assert.ok(gap>0)
    }
  }
})

test('track starts drive off the front foot with high elbows, then enter hands first in a tight line',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of ['freestyle','butterfly','breaststroke']){
    const p=techniqueSwimmer(avatar,stroke)
    const pose=skeleton(p,p.reaction)
    const [front,rear]=pose.limbs
    const ankle=front.leg.ankle.clone().applyQuaternion(pose.lower).multiplyScalar(pose.scale).add(pose.center)
    near(ankle.x,-.127*pose.scale)
    near(ankle.y,.74+.069*pose.scale)
    assert.ok(rear.leg.ankle.x<-.85 && Math.abs(rear.leg.ankle.y)<.12)
    for(const {arm} of pose.limbs){
      assert.ok(arm.elbow.y>arm.shoulder.y+.13)
      assert.ok(arm.wrist.x<arm.elbow.x && arm.elbow.x<arm.shoulder.x)
    }
    for(const {arm} of skeleton(p,p.reaction+.26).limbs)assert.ok(arm.tip.x>1.2 && Math.abs(arm.tip.z)<.04)
    const {hands,feet}=blockContacts(p)
    assert.ok(hands.time>p.reaction+.5 && hands.time<feet.time)
    assert.ok(Math.abs(hands.x-feet.x)<.38)
    const entry=skeleton(p,hands.time)
    assert.ok(Math.abs(elevation(entry,entry.limbs[0].arm.tip))<.003)
    assert.ok(blockContacts(tune(p,{blockEntry:42})).hands.time<blockContacts(tune(p,{blockEntry:31})).hands.time)
  }
  const wall=techniqueSwimmer(4,'backstroke')
  const {hands,feet}=blockContacts(wall)
  const back=skeleton(wall,hands.time)
  assert.ok(back.center.y>.7 && back.center.y>elevation(back,back.head))
  assert.ok(hands.time>wall.reaction&&hands.time<feet.time)
  assert.ok(Math.abs(hands.x-feet.x)<.38)
  assert.equal(blockContacts(relayExample('medley',50,25).swimmers[0].legs[1]),null)
})

test('breaststroke turns the palms outward on the outsweep only, without changing reach',()=>{
  const p=techniqueSwimmer(4,'breaststroke')
  for(const phase of [.075,.115,.145]){
    const {limbs}=atCycle(p,1,phase)
    for(const {side,arm} of limbs){
      // Hand-local -Y is the palm and +X follows the middle finger.
      assert.ok(-side*Math.sin(arm.twist)>.82)
      near(arm.tip.distanceTo(arm.wrist),.19)
    }
  }
  for(const phase of [.245,.31,.42,.55,.72,.95]){
    for(const {arm} of atCycle(p,1,phase).limbs)near(arm.twist,0)
  }
  for(const t of [p.reaction,p.reaction+1.55,p.split,p.finish])for(const {arm} of skeleton(p,t).limbs)near(arm.twist,0)
})

test('individual, ghost and relay lanes wear caps in 3D without changing saved outfits',()=>{
  const model=Object.freeze({...techniqueSwimmer(1,'breaststroke').model,cap:0})
  const timra=Object.freeze({...model,swimClub:'timra',cap:6})
  const lane={swimmers:[{model}],times:[1600,1800],total:3400,reactions:[67],lane:4}
  const heat={pool:25,laneCount:8,event:{stroke:'breaststroke',distance:50},lanes:[lane,
    {...lane,lane:5,ghost:true,swimmers:[{model:timra}]}]}
  const race=raceFromHeat(heat)
  for(const p of race.swimmers)assert.equal(p.model.cap,clubCap)
  assert.equal(race.swimmers[1].model.swimClub,'timra')
  const team=raceFromHeat({...heat,event:{stroke:'medley',relay:true,distance:25,teams:[{name:'Lag'}]},
    lanes:[{...lane,id:0,swimmers:[model,timra,model,timra].map(model=>({model})),times:[1600,1700,1800,1900],total:7000,reactions:[67,22,22,22]}]})
  assert.ok(team.winner.legs.every(p=>p.model.cap===clubCap))
  assert.equal(model.cap,0)
  assert.equal(timra.cap,6)
})

test('at the breath marker the mouth clears the water across all avatars, distances and breath offsets',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of ['breaststroke','butterfly']){
    for(const distance of [50,100,200])for(const breathAt of [-.15,0,.15]){
      const p=tune(techniqueSwimmer(avatar,stroke,null,distance),{breathAt})
      const pose=atCycle(p,1,(stroke==='butterfly'?.435:.43)+breathAt*motion(p,6).tempo)
      near(pose.m.breath,1)
      assert.ok(mouthHeight(pose)>0)
    }
  }
})

test('medley and relay rhythms follow each section in either pool length',()=>{
  for(const pool of [25,50])for(const meters of [50,100]){
    const p=individualRace(4*meters,pool,'medley')
    for(let i=0;i<4;i++){
      const m=motion(p,meters*.54*i+6)
      assert.equal(m.profile,strokeProfile(m.stroke,meters))
    }
    for(const leg of relayExample('medley',meters,pool).swimmers[0].legs){
      const m=motion(leg,6)
      assert.equal(m.profile,strokeProfile(m.stroke,meters))
    }
  }
})

test('shifting the surface kick leaves the arm phase, breath and underwater start alone',()=>{
  for(const stroke of ['breaststroke','backstroke','butterfly']){
    const p=techniqueSwimmer(4,stroke,null,100)
    for(const kickDelay of [-.15,.15]){
      const delayed=tune(p,{kickDelay})
      const sample=skeleton(delayed,6)
      const now=skeleton(p,6)
      assert.deepEqual(sample.limbs[0].arm,now.limbs[0].arm)
      near(sample.m.breath,now.m.breath)
      near(sample.m.kickClock,motion(p,6-kickDelay).kickClock)
      assert.notDeepEqual(sample.limbs[0].leg,now.limbs[0].leg)
      assert.deepEqual(skeleton(delayed,2).limbs,skeleton(p,2).limbs)
    }
  }
})

test('two-hand turns tuck both knees towards the abdomen before planting the feet and extending',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of ['breaststroke','butterfly']){
    const p=techniqueSwimmer(avatar,stroke,null,100)
    for(const t of p.marks.slice(0,-1)){
      const tucked=skeleton(p,t+.41)
      const relaxed=skeleton(tune(p,{tuck:20}),t+.41)
      for(const [i,{leg}] of tucked.limbs.entries()){
        const knee=leg.knee.clone().applyQuaternion(tucked.lower).applyQuaternion(tucked.trunk.clone().invert())
        assert.ok(knee.x>.3 && knee.y>-.36 && knee.y<-.2)
        assert.ok(knee.x>relaxed.limbs[i].leg.knee.x+.25)
        assert.ok(leg.ankle.distanceTo(leg.hip)<.32)
      }
      for(const {leg} of skeleton(p,t+.99).limbs)assert.ok(leg.ankle.x<-.89)
    }
  }
})

test('wall poses keep feet apart, bone lengths fixed and toes in the pool, including medley changes',()=>{
  for(const stroke of ['breaststroke','butterfly','medley'])for(const turnSpeed of [80,120]){
    const p=tune(techniqueSwimmer(1,stroke,null,100),{tuck:turnSpeed===80?20:100,pivot:75,turnSpeed})
    for(const t of p.marks.slice(0,-1))for(let j=40;j<98;j++){
      const {limbs,center,lower,scale}=skeleton(p,t+j/100)
      const fromWall=v=>{
        const {x}=v.clone().applyQuaternion(lower).multiplyScalar(scale).add(center)
        return Math.min(x,p.pool-x)
      }
      for(const {leg:{knee,hip,ankle,foot},side} of limbs){
        near(knee.distanceTo(hip),.456)
        near(knee.distanceTo(ankle),.44)
        assert.ok(knee.z*side>.06 && ankle.z*side>.06)
        assert.ok(fromWall(ankle.clone().addScaledVector(foot,.19))>=-1e-6)
        if(j===67)near(fromWall(ankle),.055*scale)
      }
    }
  }
})

test('breaststroke has one isolated dolphin kick, a pullout, recovery, glide and high insweep',()=>{
  for(const {avatar} of studio.swimmers)for(const offset of [-.15,.15]){
    const p=tune(techniqueSwimmer(avatar,'breaststroke'),{kickAt:offset,pull:offset})
    for(const i of [0,1]){
      const {start,kickoff,pull,origin,beats}=sectionPlan(p,i)
      assert.equal(beats,1)
      assert.ok(pull>kickoff+.73 && origin>pull+1.6)
      const kick=skeleton(p,start+kickoff+.4)
      assert.ok(kick.wave&&kick.limbs.every(({arm})=>arm.tip.x>1.2))
      const pullout=skeleton(p,start+pull+.78)
      assert.ok(!pullout.wave&&pullout.limbs.every(({arm})=>arm.wrist.x<0))
      const glide=skeleton(p,start+origin-.23)
      assert.ok(!glide.wave&&glide.limbs.every(({leg,arm})=>leg.ankle.x<-.88&&arm.tip.x>1.2))
    }
    const peak=atCycle(p,1,.43)
    assert.ok(elevation(peak,peak.head)>.24)
    assert.ok(elevation(peak,peak.limbs[0].arm.shoulder)>.12)
  }
})

test('studio markers match the race clock and one chosen kick has a normal frequency',()=>{
  for(const stroke of ['freestyle','butterfly','backstroke']){
    const p=tune(techniqueSwimmer(4,stroke),{kick:2.1,beats:1,breakout:14})
    for(const i of [0,1]){
      const plan=sectionPlan(p,i)
      near(motion(p,plan.inFive).gap,5)
      near(motion(p,plan.outFifteen).distance,15)
      near(plan.origin-plan.kickoff,1/2.1)
      assert.ok(motion(p,plan.start+plan.origin).distance<14)
    }
  }
})
