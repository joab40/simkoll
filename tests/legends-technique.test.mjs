import test from 'node:test'
import assert from 'node:assert/strict'
import { turnPose } from '../src/legends-graphics/turn.js'
import { motion, studio, techniqueSwimmer } from '../src/legends-arena/race.js'
import { skeleton, vec } from '../src/legends-arena/skeleton.js'
import { crawlBreath, standardTechnique } from '../src/legends-arena/technique.js'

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
    for(const start of [p.reaction+(p.avatar===1?2.055:2.18),p.split+2.05]){
      const at=start+(.61+first*.5)/p.tempo
      for(let t=start;t<start+.6;t+=.1)near(motion(swimmer,t).breath,0)
      const {headRotation,m,limbs}=skeleton(swimmer,at)
      const neutral=motion(tune(p,{first:5}),at)
      near(m.breath,1)
      near(neutral.breath,0)
      near(m.y,neutral.y)
      near(m.pitch,neutral.pitch)
      near(vec(1).applyQuaternion(headRotation).x,1)
      assert.ok(vec(0,-1).applyQuaternion(headRotation).z*side>.9)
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
    for(const start of [p.reaction+1.04,p.split+.92]){
      const sample=phase=>skeleton(p,start+phase).limbs
      for(const {arm} of sample(0))assert.ok(arm.wrist.x>1.04)
      for(const {arm} of sample(.78))assert.ok(arm.wrist.x<0 && Math.abs(arm.wrist.z)<.15)
      for(const {arm,leg} of sample(1.24)){
        assert.ok(leg.knee.y<-.2)
        assert.ok(arm.wrist.x>.78 && Math.abs(arm.wrist.z)<.09)
      }
      for(const {arm} of sample(1.53))assert.ok(arm.wrist.x>1.04)
      near(motion(tune(p,{glide:.2,pull:.15}),start+.35).pullout,0)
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
