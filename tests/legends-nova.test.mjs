import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, options, presets } from '../shared/legends-player.js'
import { baseBuild, novaBuild, programBuild } from '../src/legends-graphics/nova/build.js'
import { motions, novaPose } from '../src/legends-graphics/nova/motion.js'

const distance = ([x,y],[a,b]) => Math.hypot(x-a,y-b)
const peak = id => novaPose(id,motions.find(m=>m.id===id).pose)

test('Nova poses are repeatable when scrubbing and all animations loop to the same rest pose',()=>{
  const rest=novaPose('idle',0)
  for(const {id,pose,duration} of motions){
    assert.ok(duration>0 && pose>0 && pose<1)
    const still=peak(id)
    assert.deepEqual(novaPose(id,0),rest)
    const end=novaPose(id,1)
    for(const key of ['hip','top','head'])assert.ok(distance(end[key],rest[key])<1e-8)
    for(const side of ['left','right']){
      for(const key of ['shoulder','elbow','wrist']){
        assert.ok(distance(end[side][key],rest[side][key])<1e-8)
      }
    }
    assert.deepEqual(peak(id),still)
  }
})

test('Projected arms stay connected and move continuously through every transition',()=>{
  for(const {id} of motions){
    let prev=novaPose(id,0)
    for(let i=1;i<=1000;i++){
      const frame=novaPose(id,i/1000)
      for(const side of ['left','right']){
        const {shoulder,elbow,wrist,turn}=frame[side]
        const length=distance(elbow,wrist)
        assert.ok(length>40 && length<72 && distance(shoulder,elbow)>=48,id)
        assert.ok(distance(prev[side].wrist,wrist)<3,id)
        assert.ok(distance(prev[side].elbow,elbow)<2,id)
        assert.ok(Math.abs(turn-prev[side].turn)<4,id)
      }
      assert.ok(frame.blink>=0 && frame.blink<=1)
      prev=frame
    }
  }
})

test('The key frames show distinct gestures and stacked hands in streamline',()=>{
  const glasses=peak('glasses'), wave=peak('wave'), line=peak('line'), win=peak('win')
  assert.equal(glasses.nudge,1)
  assert.ok(distance(glasses.left.wrist,glasses.head)<45)
  assert.ok(wave.left.wrist[1]<wave.head[1] && wave.right.wrist[1]>wave.hip[1]+200)
  assert.ok(win.right.wrist[1]<win.head[1] && win.left.wrist[1]>win.hip[1]+180)
  assert.ok(distance(line.left.wrist,line.right.wrist)<6)
  assert.ok(line.left.wrist[1]<line.head[1]-55)
  assert.ok(line.right.wrist[1]<line.head[1]-55)
})

test('Nova starts with the former distance preview at zero Gainz and stays within the original distance limit',()=>{
  const keys=['shoulders','arms','thighs','calves']
  const distance=programBuild('distance',1200)
  const limits=[-.63,-.65,-.59,-.54]
  assert.equal(baseBuild.total,0)
  keys.forEach((key,i)=>{
    const previous=limits[i]*(1-Math.exp(-800/400))
    assert.ok(Math.abs(baseBuild[key]-previous)<1e-8)
    assert.ok(distance[key]>=limits[i] && distance[key]<baseBuild[key])
  })
  assert.equal(novaBuild({bench:800}).calves,baseBuild.calves)
  assert.equal(novaBuild({pullup:800}).thighs,baseBuild.thighs)
})

test('Training changes the silhouette gradually with bounded, exercise-specific weights',()=>{
  const gym=programBuild('gym',800), sprint=programBuild('sprint',800)
  assert.ok(gym.arms>sprint.arms && gym.shoulders>sprint.shoulders)
  assert.ok(sprint.thighs>gym.thighs && sprint.calves>gym.calves)
  assert.deepEqual(novaBuild({turn:200,bench:-1,squat:NaN,rope:Infinity,jump:'5'}),baseBuild)
  assert.equal(novaBuild({squat:400,pullup:350,jump:150,turn:77}).total,900)
  for(const name of ['gym','sprint','distance']){
    assert.deepEqual(programBuild(name,0),baseBuild)
    const light=programBuild(name,100), trained=programBuild(name,800), limit=programBuild(name,1e6)
    for(const key of ['shoulders','arms','thighs','calves']){
      const sign=name==='distance'?-1:1
      assert.ok(sign*light[key]>sign*baseBuild[key] && sign*light[key]<sign*trained[key])
      assert.ok(sign*trained[key]<sign*limit[key] && Math.abs(limit[key])<=1)
    }
  }
})

test('The celebrating shoulder follows the suit, lifts toward the head and stays connected for every build',()=>{
  for(const build of [baseBuild,...['gym','sprint','distance'].map(id=>programBuild(id,1200))]){
    const rest=novaPose('win',0,build), cheer=novaPose('win',.38,build)
    assert.ok(cheer.right.shoulder[1]-cheer.head[1]<rest.right.shoulder[1]-rest.head[1]-6)
    assert.deepEqual(cheer.head,novaPose('win',.38).head)
    assert.deepEqual(cheer.hip,novaPose('win',.38).hip)
    let prev=rest.right.shoulder
    for(let i=1;i<=500;i++){
      const frame=novaPose('win',i/500,build)
      const [a,b,c,d,x,y]=frame.torso
      const socket=32+build.shoulders*4
      const {shoulder,raised}=frame.right
      assert.ok(distance(prev,shoulder)<1)
      assert.ok(distance(shoulder,[frame.hip[0]+a*socket+c*128+x,frame.hip[1]+b*socket+d*128+y-12*raised])<1e-8)
      prev=shoulder
    }
    const line=novaPose('line',.5,build)
    assert.ok(distance(line.left.wrist,line.right.wrist)<6)
  }
})

test('The studio swimmers have distinct stances and all gestures return to their own rest pose',()=>{
  const stances=new Set()
  for(const preset of presets){
    const model=Object.freeze({...initial,...preset})
    const rest=novaPose('idle',0,baseBuild,model)
    stances.add(JSON.stringify([rest.left.wrist,rest.right.wrist]))
    for(const {id} of motions){
      assert.deepEqual(novaPose(id,0,baseBuild,model),rest)
      const end=novaPose(id,1,baseBuild,model)
      for(const side of ['left','right']){
        for(const key of ['shoulder','elbow','wrist']){
          assert.ok(distance(end[side][key],rest[side][key])<1e-8)
        }
      }
    }
  }
  assert.equal(stances.size,presets.length)
})

test('Streamline keeps the shoulders anchored to the suit throughout the lift for every swimmer and build',()=>{
  const builds=[baseBuild,...['gym','sprint','distance'].map(name=>programBuild(name,1200))]
  for(const preset of presets)for(const build of builds)for(const shape of options.build.keys()){
    const model={...initial,...preset,build:shape}
    let previous=novaPose('line',0,build,model)
    for(let i=1;i<=200;i++){
      const frame=novaPose('line',i/200,build,model)
      const [a,b,c,d,tx,ty]=frame.torso
      for(const [side,x,y,sign] of [['left',-39,126,-1],['right',32,128,1]]){
        const {shoulder,elbow,wrist}=frame[side]
        const anchor=x+sign*build.shoulders*4
        const joint=[frame.hip[0]+a*anchor+c*y+tx,frame.hip[1]+b*anchor+d*y+ty-12*frame.lift]
        assert.ok(distance(joint,shoulder)<1e-8)
        assert.ok(distance(shoulder,previous[side].shoulder)<1.5)
        if(frame.lift===1){
          assert.ok(wrist[1]<elbow[1] && elbow[1]<shoulder[1])
          assert.ok(Math.abs(wrist[0]-frame.head[0])<3)
          assert.ok(distance(shoulder,wrist)>125)
        }
      }
      if(frame.lift===1)assert.ok(distance(frame.left.wrist,frame.right.wrist)<6)
      previous=frame
    }
  }
})

test('Expressions stay relaxed at rest and respond to the wave and celebration',()=>{
  for(const preset of presets){
    const pose=(id,t)=>novaPose(id,t,baseBuild,preset)
    for(const {id} of motions){
      for(let i=0;i<=200;i++){
        const {smile,blink}=pose(id,i/200)
        assert.ok(smile>=0 && smile<=1 && blink>=0 && blink<=1)
        if(id==='idle'||id==='line')assert.ok(smile<.18)
      }
    }
    assert.ok(pose('wave',.43).smile>pose('idle',.43).smile)
    assert.ok(pose('win',.52).smile>pose('wave',.52).smile)
    assert.equal(pose('win',.535).blink,1)
  }
})

test('Each stance recentres over the hips in streamline',()=>{
  for(const preset of presets){
    const rest=novaPose('idle',0,baseBuild,preset)
    assert.notEqual(rest.hip[0],rest.top[0])
    const line=novaPose('line',.5,baseBuild,preset)
    assert.equal(line.hip[0],line.top[0])
    assert.equal(line.tilt,0)
    assert.ok(Math.abs(line.head[0]-line.top[0])<=1)
  }
})
