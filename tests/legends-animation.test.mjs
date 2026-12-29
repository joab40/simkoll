import test from 'node:test'
import assert from 'node:assert/strict'
import { presets, initial, options, defaultSize } from '../shared/legends-player.js'
import { proportions, partScales, customProportions, fitSwimmer, gameDimensions, scaleAt } from '../src/legends-graphics/proportions.js'
import { clips, reactions, fps, poseAt, rigs } from '../src/legends-graphics/animation/motion.js'
import { baseBuild, programBuild, programs } from '../src/legends-graphics/nova/build.js'
import { materials } from '../src/legends-graphics/nova/materials.js'
import { lineupOrder, references, matchReference } from '../src/legends-graphics/references.js'

const builds=[baseBuild,...Object.keys(programs).map(id=>programBuild(id,1200))]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`)

test('The graphics studio keeps a distinct Jon or Dave reference for every swimmer',()=>{
  assert.deepEqual(references.map(id=>options.avatar[id]),['Dave','Jon'])
  assert.deepEqual([...lineupOrder].sort(),presets.map(p=>p.avatar))
  for(const reference of references)for(const id of lineupOrder){
    const other=matchReference(reference,id)
    assert.ok(references.includes(other))
    assert.notEqual(other,id)
    if(id!==reference)assert.equal(other,reference)
  }
})

test('recovery relaxes both arms and lowers the shoulders on every rig without changing bone lengths',()=>{
  for(const model of presets)for(const build of builds){
    const sample=time=>poseAt('idle',time,build,model,true)
    assert.deepEqual(sample(0),sample(1))
    assert.ok(sample(0).chest.y>sample(.5).chest.y)
    assert.ok(sample(.82).blink>.99)
    for(const time of [0,.38,.5,.82,1]){
      const normal=poseAt('idle',time,build,model)
      const pose=sample(time)
      assert.ok(pose.head.y>normal.head.y)
      assert.ok(pose.blink>=.55)
      assert.ok(Math.abs(pose.head.tilt)>.14)
      assert.deepEqual(poseAt('wave',time,build,model,true),poseAt('wave',time,build,model))
      for(const [i,arm] of pose.arms.entries()){
        assert.ok(arm.shoulder.y>normal.arms[i].shoulder.y)
        assert.equal(arm.relax,1)
        close(distance(arm.shoulder,arm.elbow),rigs[model.avatar].lengths[0])
        close(distance(arm.elbow,arm.wrist),rigs[model.avatar].lengths[1])
      }
    }
  }
})

test('card reactions move both arms with fixed bones and chew four times on every face',()=>{
  for(const model of presets){
    for(const id of Object.keys(reactions))for(let i=0;i<=60;i++){
      const pose=poseAt(id,i/60,baseBuild,model)
      for(const arm of pose.arms){
        close(distance(arm.shoulder,arm.elbow),rigs[model.avatar].lengths[0])
        close(distance(arm.elbow,arm.wrist),rigs[model.avatar].lengths[1])
        if(id==='flex'&&i===30)assert.ok(arm.wrist.y<arm.elbow.y)
      }
    }
    for(let i=0;i<4;i++){
      close(poseAt('snack',.26+.12*i,baseBuild,model).chew,0)
      close(poseAt('snack',.32+.12*i,baseBuild,model).chew,1)
    }
    assert.equal(poseAt('grumpy',.5,baseBuild,model).pout,1)
  }
})

test('All five clips have the same continuous start and finish, with deterministic seeking',()=>{
  assert.equal(fps,60)
  for(const build of builds){
    const base=poseAt('idle',0,build)
    for(const [id,clip] of Object.entries(clips)){
      const sample=poseAt(id,clip.preview,build)
      assert.deepEqual(poseAt(id,0,build),base)
      assert.deepEqual(poseAt(id,1,build),base)
      assert.deepEqual(poseAt(id,clip.preview,build),sample)
      assert.notDeepEqual(sample,base)
    }
  }
})

test('Bone lengths and shoulder attachment hold through every frame, including the extreme training profiles',()=>{
  for(const build of builds)for(const [id,clip] of Object.entries(clips)){
    let previous=poseAt(id,0,build)
    for(let i=1;i<=clip.seconds*fps;i++){
      const pose=poseAt(id,i/(clip.seconds*fps),build)
      for(const [index,arm] of pose.arms.entries()){
        const {shoulder,elbow,wrist,tip,side}=arm
        const last=previous.arms[index]
        close(distance(shoulder,elbow),183)
        close(distance(elbow,wrist),169)
        assert.ok((shoulder.x-pose.chest.x)*side>95)
        assert.ok(distance(shoulder,pose.chest)<155)
        assert.ok(distance(shoulder,last.shoulder)<12)
        assert.ok(distance(tip,last.tip)<65)
        assert.ok(arm.fist>=0 && arm.fist<=1 && arm.spread>=0 && arm.spread<=1)
        if(id==='idle' || (id!=='streamline' && index===0)){
          close(wrist.x,488+151*side)
          close(wrist.y,617)
        }
      }
      previous=pose
    }
  }
})

test('Raised shoulders travel up toward the ears, both hands meet overhead and the elbows straighten',()=>{
  for(const build of builds){
    const base=poseAt('idle',0,build)
    for(const time of [.43,.5,.61]){
      const {arms,head}=poseAt('streamline',time,build)
      assert.ok(distance(arms[0].tip,arms[1].tip)<20)
      for(const [i,arm] of arms.entries()){
        assert.ok(arm.shoulder.y<base.arms[i].shoulder.y-50)
        assert.ok(Math.abs(arm.a-arm.b)<.08)
        assert.ok(arm.tip.y<arm.wrist.y && arm.wrist.y<0 && arm.elbow.y<head.y)
        close(arm.fist,0)
      }
    }
  }
})

test('Hand shape, blink and breathing belong to the pose, independent of playback speed',()=>{
  assert.equal(poseAt('wave',.42).arms[1].spread,1)
  assert.equal(poseAt('cheer',.315).arms[1].fist,1)
  assert.ok(poseAt('idle',.42).chest.y<poseAt('idle',0).chest.y)
  for(const [id,clip] of Object.entries(clips)){
    assert.equal(poseAt(id,0).blink,0)
    for(const t of clip.blinks)assert.equal(poseAt(id,t).blink,1)
  }
})


test('Max relaxes his arms in swimwear while his jacket and Jon keep their hand-on-hip poses',()=>{
  const ren={...initial,...presets[3]}
  for(const suit of [0,1]){
    const swimmer={...ren,suit}
    const idle=poseAt('idle',0,baseBuild,swimmer)
    assert.ok(idle.arms.every(arm=>arm.relax===1 && arm.wrist.y>700))
    for(const id of Object.keys(clips)){
      assert.deepEqual(poseAt(id,0,baseBuild,swimmer),idle)
      assert.deepEqual(poseAt(id,1,baseBuild,swimmer),idle)
    }
    for(const model of [ren,{...swimmer,design:{clubTop:'tee'}},{...presets[1],suit}]){
      assert.ok(poseAt('idle',0,baseBuild,model).arms.every(arm=>arm.hipGrip===1))
    }
  }
})

test('All five registered athletes keep bone lengths and close every loop across training profiles',()=>{
  assert.equal(presets.length,5)
  assert.equal(rigs.length,presets.length)
  for(const preset of presets)for(const build of builds){
    const model={...initial,...preset}
    const idle=poseAt('idle',0,build,model)
    const [upper,lower]=rigs[model.avatar].lengths
    for(const [id,clip] of Object.entries(clips)){
      const sample=time=>poseAt(id,time,build,model)
      assert.deepEqual(sample(0),idle)
      assert.deepEqual(sample(1),idle)
      let previous=idle
      for(let frame=1;frame<=clip.seconds*fps;frame++){
        const pose=sample(frame/(clip.seconds*fps))
        for(const [i,arm] of pose.arms.entries()){
          close(distance(arm.shoulder,arm.elbow),upper)
          close(distance(arm.elbow,arm.wrist),lower)
          assert.ok(distance(previous.arms[i].tip,arm.tip)<71)
          assert.ok(distance(previous.arms[i].shoulder,arm.shoulder)<16)
          assert.ok((arm.shoulder.x-pose.chest.x)*arm.side>90)
        }
        previous=pose
      }
    }
    const {arms}=poseAt('streamline',.5,build,model)
    assert.ok(distance(arms[0].tip,arms[1].tip)<20)
    for(const arm of arms){
      assert.ok(arm.tip.y<arm.wrist.y && arm.wrist.y<0)
      assert.ok(Math.abs(arm.a-arm.b)<.08)
    }
  }
})

test('Index and thumb follow the outer eyecup through the push, with the other fingers clear',()=>{
  for(const preset of presets)for(const position of [0,1])for(const t of [.38,.48,.55,.62]){
    const model={...initial,...preset,suit:0,goggles:1,position}
    const {nudge,head,arms}=poseAt('glasses',t,baseBuild,model)
    const arm=arms[model.avatar===1?1:0]
    const rig=rigs[model.avatar]
    const [x,y]=position?rig.eyes:rig.brow
    const [nx,ny]=rig.neck
    const cos=Math.cos(head.tilt),sin=Math.sin(head.tilt)
    if(t===.48)assert.equal(nudge,1)
    assert.ok(arm.elbow.z>0)
    assert.ok((arm.elbow.x-head.x)*arm.side>100)
    assert.equal(arm.pinch,1)
    close(arm.tip.x,head.x+(x-nx)*cos-(y-ny-8*nudge)*sin)
    close(arm.tip.y,head.y+(x-nx)*sin+(y-ny-8*nudge)*cos)
    const {thumb,fingers,width,length}=arm.handPose
    function pad(x,y){
      const across=x*arm.width*width,along=y*length
      return {x:arm.wrist.x+arm.side*(Math.sin(arm.hand)*along+Math.cos(arm.hand)*across),
        y:arm.wrist.y+Math.cos(arm.hand)*along-Math.sin(arm.hand)*across}
    }
    const lower=pad(...thumb)
    assert.ok(Math.abs(arm.tip.x-lower.x)<10)
    assert.ok(lower.y-arm.tip.y>23 && lower.y-arm.tip.y<31)
    for(const [,,fx,fy] of fingers.slice(0,3)){
      assert.ok((pad(fx,fy).x-arm.tip.x)*arm.side>34)
    }
  }
})

test('Independent body choices keep legacy shapes, fingertips on the goggles and joints connected',()=>{
  for(const preset of presets){
    const model={...initial,...preset,goggles:2,suit:0}
    const neutral={...model,hands:2,arms:2,thighs:2,belly:2}
    assert.deepEqual(poseAt('idle',0,baseBuild,neutral),poseAt('idle',0,baseBuild,model))
    assert.equal(customProportions(neutral),false)
    for(const part of ['hands','arms','thighs','belly']){
      const small=partScales({...model,[part]:0}),large=partScales({...model,[part]:4})
      assert.ok(small[part]<1 && large[part]>1)
      assert.deepEqual({...small,[part]:1},partScales(model))
      assert.deepEqual({...large,[part]:1},partScales(model))
    }
    const [upper,lower]=rigs[model.avatar].lengths
    for(const hands of [0,4])for(const arms of [0,4])for(const position of [0,1]){
      const next={...model,hands,arms,position,thighs:hands,belly:arms}
      assert.equal(customProportions(next),true)
      const reference=poseAt('glasses',.48,baseBuild,{...model,position})
      const pose=poseAt('glasses',.48,baseBuild,next)
      for(const [i,arm] of pose.arms.entries()){
        close(distance(arm.shoulder,arm.elbow),upper)
        close(distance(arm.elbow,arm.wrist),lower)
        if(arm.touch)close(distance(arm.tip,reference.arms[i].tip),0)
      }
    }
  }
})

test('An uncovered forehead gets a brushing gesture without a pinch or a moving lens',()=>{
  for(const preset of presets)for(const gear of [{goggles:0},{suit:3,goggles:2,position:0}]){
    const {arms,nudge}=poseAt('glasses',.48,baseBuild,{...initial,...preset,...gear})
    assert.equal(nudge,0)
    assert.ok(arms.some(a=>a.touch===1))
    assert.ok(arms.every(a=>a.pinch===0))
  }
})

test('Waving keeps a relaxed wrist and an arched fan of fingers',()=>{
  for(const preset of presets)for(const t of [.32,.42,.52,.62]){
    const arm=poseAt('wave',t,baseBuild,preset).arms[1]
    const [little,ring,middle,index]=arm.handPose.fingers
    assert.ok(Math.abs(arm.hand-arm.b)<Math.PI/10)
    assert.ok(little[3]<ring[3] && ring[3]<middle[3] && index[3]<middle[3])
    assert.ok(arm.handPose.thumb[0]>index[2]+15)
  }
})

test('Dave keeps the illustrated contours and chest midtones across wardrobe skin choices',()=>{
  const chest=['#f9caa8','#f1a169','#d27946','#c57339','#743f30']
  for(const [skin,color] of chest.entries()){
    const tones=materials({...initial,...presets[4],skin}).skin
    assert.equal(tones.ink,'#130a08')
    assert.equal(tones.mid,color)
    assert.ok(tones.deep<tones.shadow && tones.shadow<tones.mid && tones.mid<tones.light)
  }
})

test('A clenched fist retains palm length and the open hand extends well beyond the wrist',()=>{
  for(const preset of presets){
    const active=(id,t)=>poseAt(id,t,baseBuild,preset).arms[1]
    const fist=active('cheer',.315),wave=active('wave',.4)
    assert.equal(fist.fist,1)
    assert.ok(distance(fist.wrist,fist.tip)>=85)
    assert.ok(distance(fist.wrist,fist.tip)>.6*distance(wave.wrist,wave.tip))
    assert.ok(distance(wave.wrist,wave.tip)>130)
    assert.ok(fist.handPose.width*fist.width>1)
  }
  for(const arm of poseAt('idle',0,baseBuild,presets[4]).arms){
    assert.ok(Math.max(...arm.handPose.fingers.map(finger=>finger[3]))>=120)
    assert.ok(distance(arm.wrist,arm.tip)>110)
  }
})

test('Free hands curl towards the thigh with space under the thumb throughout breathing',()=>{
  for(const [avatar,index] of [[4,0],[4,1],[0,1],[2,0]]){
    for(const build of builds)for(const time of [0,.42,.76,1]){
      const arm=poseAt('idle',time,build,presets[avatar]).arms[index]
      const {thumb,fingers}=arm.handPose
      assert.equal(arm.relax,1)
      assert.ok(thumb[0]<-30 && thumb[1]<fingers[0][3]-10)
      assert.ok(fingers.every(([mx,my,x,y])=>x<mx && y>my))
      assert.ok((arm.tip.x-arm.wrist.x)*arm.side < -8)
      assert.ok(distance(arm.tip,arm.wrist)>110)
    }
  }
})

test('Fingers stay ordered as the hand opens, bends and closes on every swimmer',()=>{
  for(const preset of presets)for(const [id,clip] of Object.entries(clips)){
    const frames=clip.seconds*fps
    for(let i=0;i<=frames;i++){
      const {arms}=poseAt(id,i/frames,baseBuild,preset)
      for(const {handPose:{fingers,thumb,width}} of arms){
        assert.equal(fingers.length,4)
        assert.ok(thumb.every(Number.isFinite) && width>0)
        for(let j=1;j<4;j++){
          const previous=fingers[j-1]
          assert.ok(fingers[j][0]>previous[0] && fingers[j][2]>=previous[2]+12)
        }
      }
    }
  }
})

test('Each body type scales from the deck without moving the joints relative to the swimmer',()=>{
  for(const preset of presets)for(const build of options.build.keys()){
    const model={...preset,build}
    const base=proportions(model)
    assert.deepEqual(base,proportions({...model,size:defaultSize}))
    const pose=poseAt('streamline',.5,baseBuild,model)
    for(const team of [false,true]){
      let previous=0
      for(const size of options.size.keys()){
        const player={...model,size}
        const {height,width}=proportions(player,team)
        assert.ok(height>previous && height<=1)
        previous=height
        close(width/height,base.width/base.height)
        let floor=0,scale=1
        fitSwimmer({translate:(_,y)=>{floor+=scale*y},scale:(_,y)=>{scale*=y}},player,team)
        close(floor+1520*scale,1520)
        assert.deepEqual(poseAt('streamline',.5,baseBuild,player),pose)
      }
    }
  }
})

test('Minigame rigs share the body scale and keep the active contact point fixed',()=>{
  for(const preset of presets)for(const build of options.build.keys())for(const size of options.size.keys()){
    const model={...preset,build,size}
    const shape=gameDimensions(model)
    close(shape.height,proportions(model).height)
    for(const [x,y] of [[300,64],[300,260],[129,0]]){
      let a=1,b=1,tx=0,ty=0
      scaleAt({
        translate:(dx,dy)=>{tx+=a*dx;ty+=b*dy},
        scale:(sx,sy)=>{a*=sx;b*=sy},
      },x,y,shape)
      close(tx+a*x,x)
      close(ty+b*y,y)
    }
  }
})

test('Body choices change the silhouette and keep both shoulders lateral across training profiles',()=>{
  for(const model of presets)for(const training of builds){
    const rest=options.build.map((_,build)=>poseAt('idle',0,training,{...model,build}))
    const span=pose=>pose.arms[1].shoulder.x-pose.arms[0].shoulder.x
    assert.ok(span(rest[1])>span(rest[0]))
    assert.ok(proportions({...model,build:2}).height<proportions({...model,build:3}).height)
    for(const [build,pose] of rest.entries()){
      for(const arm of pose.arms)assert.ok((arm.shoulder.x-pose.chest.x)*arm.side>105)
      const {arms}=poseAt('streamline',.5,training,{...model,build})
      assert.ok(distance(arms[0].tip,arms[1].tip)<20)
      for(const arm of arms)assert.ok(arm.shoulder.y<pose.chest.y-60)
    }
  }
})
