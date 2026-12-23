import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Scene } from 'three'
import { mountViewport } from '../src/legends-arena/viewport.js'
import { rippleMap } from '../src/legends-arena/procedural.js'
import { spray } from '../src/legends-arena/water.js'
import { studio, swimmers } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { makeAthlete } from '../src/legends-arena/athlete.js'

function viewport(t){
  const canvas=Object.assign(new EventTarget(),{clientWidth:320,clientHeight:180})
  const frames=[]
  const calls={failures:0,disposals:0,disconnects:0}
  const original=globalThis.ResizeObserver
  t.after(()=>{
    if(original)globalThis.ResizeObserver=original
    else delete globalThis.ResizeObserver
  })
  globalThis.ResizeObserver=class {
    constructor(resize){calls.resize=resize}
    observe(node){assert.equal(node,canvas)}
    disconnect(){calls.disconnects++}
  }
  const engine=mountViewport(canvas,draw=>{
    calls.loaded=draw
    return {
      render(...frame){
        if(calls.broken)throw new Error('render failed')
        frames.push(frame)
      },
      dispose(){calls.disposals++},
    }
  },()=>calls.failures++)
  const lose=()=>canvas.dispatchEvent(new Event('webglcontextlost'))
  return {canvas,engine,frames,calls,lose}
}

test('replays redraw the latest camera on actual resize and ignore late callbacks after closing',t=>{
  const {canvas,engine,frames,calls,lose}=viewport(t)
  assert.equal(engine.render(-1,'tv'),true)
  calls.resize()
  engine.render(5,4,16)
  canvas.clientWidth=480
  calls.resize()
  calls.loaded()
  engine.dispose()
  calls.loaded()
  calls.resize()
  lose()
  assert.equal(engine.render(8,4),false)
  assert.deepEqual(frames,[[-1,'tv',0],[5,4,16],[5,4,0],[5,4,0]])
  assert.equal(calls.disposals,1)
  assert.equal(calls.disconnects,1)
  assert.equal(calls.failures,0)
})

for(const reason of ['lost context','animation','texture','resize']){
  test('arena stops rendering and releases the failed scene once on '+reason,t=>{
    const {canvas,engine,calls,frames,lose}=viewport(t)
    engine.render(1,'tv')
    calls.broken=true
    if(reason==='lost context')lose()
    if(reason==='animation')assert.equal(engine.render(2,'wide',17),false)
    if(reason==='texture')calls.loaded()
    if(reason==='resize'){canvas.clientHeight=185;calls.resize()}
    assert.equal(calls.failures,1)
    assert.equal(calls.disposals,1)
    calls.broken=false
    calls.loaded()
    lose()
    engine.dispose()
    assert.equal(calls.disposals,1)
    assert.equal(calls.disconnects,1)
    assert.equal(calls.failures,1)
    assert.equal(frames.length,1)
  })
}

test('initialisation failure leaves a safe inactive viewport',()=>{
  let failed=0
  const view=mountViewport(new EventTarget(),()=>{throw new Error('no WebGL')},()=>failed++)
  assert.equal(failed,1)
  assert.equal(view.render(0,'tv'),false)
  view.dispose()
})

test('parallel replays share the water pixels but release their own textures',()=>{
  const a=rippleMap(),b=rippleMap()
  assert.notEqual(a,b)
  assert.equal(a.image.data,b.image.data)
  assert.equal(a.image.data.byteLength,256*256*4)
  let disposed=false
  b.addEventListener('dispose',()=>disposed=true)
  a.dispose()
  assert.equal(disposed,false)
  b.dispose()
  assert.equal(disposed,true)
})

test('spray skips idle frames and can be scrubbed backwards from the finish to the dive',()=>{
  const scene=new Scene(),p=swimmers[0]
  const draw=spray(scene,p.lane,p.pool)
  const cloud=scene.children[0],positions=cloud.geometry.attributes.position
  const seek=t=>draw(skeleton(p,t),t,480)
  seek(-1)
  assert.equal(cloud.visible,false)
  assert.equal(positions.version,0)
  seek(p.reaction+1)
  assert.equal(cloud.visible,true)
  const splash=positions.array.slice()
  seek(p.split)
  assert.equal(cloud.visible,true)
  assert.notDeepEqual(positions.array,splash)
  seek(p.finish+1)
  assert.equal(cloud.visible,false)
  assert.equal(positions.version,2)
  seek(p.reaction+1)
  assert.deepEqual(positions.array,splash)
})

test('all five swimmers reuse rigid spheres and recover the same limb shape after seeking',()=>{
  for(const p of studio.swimmers){
    const root=new Group()
    const move=makeAthlete(root,{...p,model:{...p.model,cap:0,goggles:0}})
    const spheres=[],limbs=[]
    move(4)
    root.traverse(obj=>{
      if(obj.geometry?.type==='SphereGeometry')spheres.push(obj.geometry)
      if(obj.isMesh&&!obj.frustumCulled)limbs.push(obj.geometry.attributes.position.array)
    })
    assert.equal(new Set(spheres).size,1)
    assert.ok(spheres.length>10)
    const snapshot=limbs.map(a=>a.slice())
    move(p.split)
    assert.ok(limbs.some((array,i)=>array.some((n,j)=>n!==snapshot[i][j])))
    move(4)
    assert.deepEqual(limbs,snapshot)
  }
})
