import test from 'node:test'
import assert from 'node:assert/strict'
import { clips, fps, poseAt } from '../src/legends-graphics/animation/motion.js'
import { baseBuild, programBuild, programs } from '../src/legends-graphics/nova/build.js'

const builds=[baseBuild,...Object.keys(programs).map(id=>programBuild(id,1200))]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`)

test('All four clips have the same continuous start and finish, with deterministic seeking',()=>{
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
