import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { haircuts } from '../shared/legends-hair.js'
import { initial, neutralPart, presets } from '../shared/legends-player.js'
import { hairPalette } from '../src/legends-graphics/nova/materials.js'
import { makeAthlete } from '../src/legends-arena/athlete.js'
import { athleteDetail } from '../src/legends-arena/detail.js'
import { hairstyle } from '../src/legends-arena/hair.js'
import { raceExpression } from '../src/legends-arena/portrait.js'
import { raceFromHeat, motion, techniqueSwimmer } from '../src/legends-arena/race.js'
import { trialHeat } from '../src/legends-arena/trial.js'

function setup(preset,settings={},mobile=false){
  const root=new Group()
  const model={...initial,...preset,cap:0,goggles:0,...settings}
  const p=techniqueSwimmer(model.avatar,'freestyle',model)
  const move=makeAthlete(root,p,mobile)
  return {p,move,root,get:name=>root.getObjectByName(name)}
}

test('Each portrait has its own profile and saved changes survive a replay seek',()=>{
  const shapes=new Set()
  for(const preset of presets){
    const base=setup(preset)
    const {get,move,p}=setup(preset,{face:{v:1,chin:4,jaw:3,noseWidth:-5,tip:5}})
    const face=get('portrait')
    const original=base.get('portrait').geometry.attributes.position.array
    shapes.add(original.join())
    assert.notDeepEqual(face.geometry.attributes.position.array,original)
    const before=face.geometry.attributes.position.array.slice()
    move(6,undefined,{mood:'breath'})
    assert.equal(face.morphTargetInfluences[0],1)
    move(p.finish+1,undefined,{mood:'win'})
    move(-3,undefined,{mood:'idle'})
    assert.equal(face.morphTargetInfluences[0],0)
    assert.deepEqual(face.geometry.attributes.position.array,before)
    assert.deepEqual(p.marks,base.p.marks)
  }
  assert.equal(shapes.size,5)
})

test('Cap replaces hair and the rolled edge straddles the actual scalp at brow, ears and nape',()=>{
  for(const preset of presets)for(const mobile of [false,true]){
    const {get}=setup(preset,{cap:22,hair:9,goggles:4,face:{v:1,width:5,length:-4}},mobile)
    assert.equal(get('hair'),undefined)
    const cap=get('race-cap').geometry.attributes.position
    const head=get('portrait').geometry.attributes.position
    const n=mobile?40:72,stride=n+2
    for(let i=0;i<n;i++){
      const index=i+(i>n/2?1:0)
      const x=cap.getX(index)
      let b=i+n
      while(b<head.count&&head.getX(b)<x)b+=n
      assert.ok(b<head.count)
      const a=b-n
      const u=(x-head.getX(a))/(head.getX(b)-head.getX(a))
      const surface=new Vector3().fromBufferAttribute(head,a).lerp(new Vector3().fromBufferAttribute(head,b),u)
      const axis=new Vector3(0,Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n))
      const clearance=row=>new Vector3().fromBufferAttribute(cap,index+stride*row).sub(surface).dot(axis)
      assert.ok(clearance(0)<0)
      assert.ok(clearance(1)>0&&clearance(1)<.003)
    }
  }
})

test('The three detail levels follow the lens and restore the original face, hair and hands',()=>{
  const camera=new PerspectiveCamera(40,1,.04,100)
  const {move,get}=setup(presets[2])
  const pose=move(2.5)
  const geometries=['portrait','hair','fingers'].map(name=>get(name).geometry)
  const original=geometries.map(g=>g.index.array.slice())
  const counts=[]
  for(const [d,level] of [[2,0],[6,1],[25,2],[2,0]]){
    camera.position.copy(pose.center)
    camera.position.z+=d
    const detail=athleteDetail(camera,pose)
    assert.equal(detail,level)
    move(2.5,pose,{detail})
    counts.push(geometries.map(g=>Math.min(g.index.count,g.drawRange.count)))
  }
  for(const [i,g] of geometries.entries()){
    assert.ok(counts[0][i]>counts[1][i]&&counts[1][i]>counts[2][i])
    assert.equal(counts[0][i],counts[3][i])
    assert.deepEqual(g.index.array,original[i])
  }
})

test('Wet hair follows the race clock in both directions for every cut on both quality settings',()=>{
  for(const mobile of [false,true])for(const hair of haircuts.keys()){
    const root=new Group(),model={...initial,hair}
    const move=hairstyle(root,model,hairPalette(model),mobile)
    const mesh=root.getObjectByName('hair')
    const dry=mesh.material.color.clone()
    move(5,1,1)
    const frame=mesh.morphTargetInfluences.slice()
    assert.ok(mesh.material.color.r<dry.r)
    for(const attr of mesh.geometry.morphAttributes.position)assert.ok(attr.array.every(Number.isFinite))
    move(14,1,2)
    move(-3,0,0)
    assert.ok(mesh.material.color.equals(dry))
    move(5,1,1)
    assert.deepEqual(mesh.morphTargetInfluences,frame)
  }
})

test('Hands relax on deck, grip the block and reach the same target at all hand sizes',()=>{
  for(const hands of [0,neutralPart,2*neutralPart]){
    const {root,move,p}=setup(presets[4],{hands})
    const fingers=[]
    root.traverse(o=>{if(o.name==='fingers')fingers.push(o)})
    assert.equal(fingers.length,2)
    move(-3)
    for(const mesh of fingers)assert.deepEqual(mesh.morphTargetInfluences,[1,0])
    move(-.25)
    for(const mesh of fingers)assert.deepEqual(mesh.morphTargetInfluences,[0,1])
    const pose=move(p.finish)
    for(const [i,mesh] of fingers.entries()){
      const point=new Vector3(.19,0,0)
      mesh.parent.updateMatrix()
      point.applyMatrix4(mesh.parent.matrix)
      assert.ok(point.distanceTo(pose.limbs[i].arm.tip)<1e-6)
      assert.deepEqual(mesh.morphTargetInfluences,[0,0])
    }
  }
})

test('The finish celebrates an improved trial time only for the swimmer, including a tired player',()=>{
  const person={model:initial,nickname:'Test',exhausted:true}
  const score={times:[1510,1610],total:3120,reactions:[73]}
  const ghost={...score,times:[1510,1620],total:3130}
  const heat=trialHeat({stroke:'freestyle',distance:50,relay:false},25,person,score,ghost)
  const [player,shadow]=raceFromHeat(heat).swimmers
  const mood=(p,t)=>raceExpression(p,motion(p,t),t)
  assert.equal(mood(player,-3),'rest')
  assert.equal(mood(player,-.25),'focus')
  assert.equal(mood(player,player.finish-1),'effort')
  assert.equal(mood(player,player.finish+1),'win')
  assert.equal(mood({...player,best:player.total},player.finish+1),'rest')
  assert.notEqual(mood({...shadow,best:shadow.total+1},shadow.finish+1),'win')
})
