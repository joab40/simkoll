import test from 'node:test'
import assert from 'node:assert/strict'
import { Float32BufferAttribute } from 'three'
import { bindSpine, bodyWave, spineOffset } from '../src/legends-arena/body-wave.js'
import { motion, techniqueSwimmer } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} ≠ ${y}`)

test('the first dolphin kick travels from chest to abdomen, pelvis, knees and feet on both lengths',()=>{
  for(let id=0;id<5;id++)for(const stroke of ['freestyle','backstroke','butterfly']){
    const p=techniqueSwimmer(id,stroke)
    for(const start of [p.reaction+1.02,p.split+(stroke==='butterfly' ? .97 : .46)]){
      const pose=phase=>skeleton(p,start+phase/(1.9*2*Math.PI))
      assert.equal(pose(-.1).wave,null)
      const {wave,limbs}=pose(.8)
      assert.ok(wave.chest<0)
      near(wave.abdomen,0)
      near(wave.hip,0)
      near(wave.thigh,0)
      for(const {arm} of limbs)near(arm.shoulder.y,.002+spineOffset(wave,.514))
      assert.ok(pose(1.8).wave.abdomen<0)
      near(pose(1.8).wave.hip,0)
      const pelvis=pose(2.8).wave
      assert.ok(pelvis.hip<0)
      near(pelvis.calf,pelvis.thigh)
      const knee=pose(4.4).wave
      assert.ok(knee.calf<knee.thigh)
      near(knee.ankle,0)
      assert.ok(pose(6.6).wave.ankle<0)
    }
  }
})

test('the underwater wave preserves segment lengths, lane timing and replay seeking',()=>{
  const p=techniqueSwimmer(4,'freestyle')
  const start=p.reaction+1.02
  const original=skeleton(p,start+.56)
  for(const kick of [1.2,2.6])for(let i=0;i<60;i++){
    const t=start+i/60
    const {m,wave,limbs}=skeleton({...p,technique:{kick}},t)
    near(m.x,motion(p,t).x)
    if(!wave)continue
    for(const [x,y] of [[0,wave.hip],[.21,wave.abdomen],[.42,wave.chest],[.63,wave.neck]]){
      near(spineOffset(wave,x)+wave.hip,y)
    }
    for(const {arm,leg} of limbs){
      near(arm.shoulder.distanceTo(arm.elbow),.322)
      near(arm.elbow.distanceTo(arm.wrist),.282)
      near(leg.hip.distanceTo(leg.knee),.456)
      near(leg.knee.distanceTo(leg.ankle),.44)
      assert.ok(wave.calf<=wave.thigh)
    }
  }
  assert.deepEqual(skeleton(p,start+.56),original)
  for(const t of [p.reaction,p.split,p.finish])assert.equal(skeleton(p,t).wave,null)
})

test('surface butterfly has two separately tunable kicks, breaststroke one underwater pullout kick',()=>{
  const p=techniqueSwimmer(2,'butterfly')
  const sample=(clock,settings={})=>{
    const m=motion(p,6)
    return bodyWave({...m,clock,settings:{...m.settings,...settings}})
  }
  const first=sample(.12),second=sample(.62)
  near(first.chest,second.chest)
  near(first.thigh,second.thigh)
  assert.notEqual(sample(.12,{kickOne:70}).thigh,first.thigh)
  near(sample(.62,{kickOne:70}).thigh,second.thigh)
  assert.notEqual(sample(.62,{kickTwo:130}).thigh,second.thigh)
  near(sample(.12,{wave:70}).chest,first.chest*.7)
  near(sample(.12,{hipWave:130}).hip,first.hip*1.3)
  near(sample(.12,{abdomenWave:70}).abdomen,first.abdomen*.7)
  near(sample(.12,{abdomenWave:70}).chest,first.chest)
  for(const stroke of ['breaststroke','freestyle','backstroke']){
    assert.equal(skeleton(techniqueSwimmer(2,stroke),6).wave,null)
  }
  const breast=techniqueSwimmer(0,'breaststroke')
  for(const start of [breast.reaction+1.22,breast.split+1.14]){
    assert.equal(skeleton(breast,start-.04).wave,null)
    assert.ok(skeleton(breast,start+.1).wave.chest<0)
    assert.equal(skeleton(breast,start+.76).wave,null)
  }
})

test('the torso, suit and trim always bend from their rest geometry and reset when the wave ends',()=>{
  const part=()=>({geometry:{attributes:{
    position:new Float32BufferAttribute([-.1,0,0,.32,.11,.08],3),
    normal:new Float32BufferAttribute([0,1,0,0,1,0],3),
  }}})
  const meshes=[part(),part()]
  const bend=bindSpine(meshes)
  const p=techniqueSwimmer(0,'freestyle')
  const wave=skeleton(p,p.reaction+1.67).wave
  bend(wave)
  bend(skeleton(p,p.reaction+1.47).wave)
  bend(wave)
  for(const {geometry:{attributes:{position,normal}}} of meshes){
    near(position.getY(0),0)
    near(position.getY(1),.11+spineOffset(wave,.32))
    near(normal.getX(1),-spineOffset(wave,.32,true))
  }
  bend(null)
  const {position,normal}=meshes[0].geometry.attributes
  near(position.getY(1),.11)
  near(normal.getX(1),0)
  const version=position.version
  bend(null)
  assert.equal(position.version,version)
})
