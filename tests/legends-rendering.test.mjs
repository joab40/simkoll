import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Scene, Triangle, Vector3 } from 'three'
import { goggles } from '../src/legends-graphics/goggle-styles.js'
import { mountViewport } from '../src/legends-arena/viewport.js'
import { arenaResolution } from '../src/legends-arena/quality.js'
import { rippleMap } from '../src/legends-arena/procedural.js'
import { spray } from '../src/legends-arena/water.js'
import { studio, swimmers } from '../src/legends-arena/race.js'
import { blockContacts, skeleton } from '../src/legends-arena/skeleton.js'
import { makeAthlete } from '../src/legends-arena/athlete.js'
import { sceneScale } from '../src/legends-graphics/resolution.js'

test('small training, pool and avatar previews use fewer pixels without changing the drawing coordinates',()=>{
  assert.equal(sceneScale(96,600,3),1)
  assert.equal(sceneScale(296,600,3),1)
  assert.equal(sceneScale(360,600,3),1.25)
  assert.equal(sceneScale(360,800,3),1)
  assert.equal(sceneScale(215,600,3),1)
  assert.equal(sceneScale(0,600),2)
  assert.equal(sceneScale(720,600,1),2)
  for(const [width,height] of [[600,296],[800,420],[424,600],[260,600]]){
    for(const size of [80,170,290,320,375,430,480,512,600,800]){
      const ratio=sceneScale(size,width,3)
      assert.ok(ratio>=1 && ratio<=2)
      assert.ok(Number.isInteger(width*ratio) && Number.isInteger(height*ratio))
      assert.ok(width*ratio>=2*Math.min(width,size))
    }
  }
})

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

test('mobile resolution reacts to sustained slow frames and recovers gradually',()=>{
  const resolution=arenaResolution(true)
  const next=elapsed=>resolution(360,240,3,elapsed)
  const start=next(0)
  // A shader compilation stall followed by normal frames is not sustained load.
  next(325)
  for(let i=0;i<16;i++)assert.deepEqual(next(16),start)
  for(let i=0;i<9;i++)next(210)
  const reduced=next(0)
  assert.ok(reduced.width<start.width)
  assert.ok(reduced.width>=360*.95)
  for(const ms of [0,0,5000,0])assert.deepEqual(next(ms),reduced)
  for(let i=0;i<60;i++)assert.deepEqual(next(16),reduced)
  for(let i=0;i<150;i++)next(16)
  assert.ok(next(0).width>reduced.width)
  for(let i=0;i<600;i++)next(16)
  assert.ok(next(0).width<=360*1.5)
})

test('fullscreen and paired mobile replays have bounded independent pixel budgets',()=>{
  const full=arenaResolution(true)
  const pane=arenaResolution(true,true)
  const px=({width,height})=>width*height
  const single=full(1024,768,3)
  const half=pane(1024,768,3)
  assert.ok(px(single)<=521000)
  assert.ok(px(half)<=261000)
  assert.ok(px(half)<px(single))
  assert.ok(Math.abs(half.width/half.height-4/3)<.01)
  const rotated=full(375,250,3)
  assert.deepEqual(rotated,arenaResolution(true)(375,250,3))
  assert.equal(arenaResolution(true)(390,260,1).width,390)
  assert.deepEqual(arenaResolution(false)(800,450,2),{width:1280,height:720})
})

test('mobile meshes preserve all five swimming poses while reducing draw calls and triangles',()=>{
  for(const p of studio.swimmers){
    const swimmer={...p,model:{...p.model,cap:0,goggles:0}}
    function setup(mobile){
      const root=new Group()
      const move=makeAthlete(root,swimmer,mobile)
      let meshes=0,triangles=0
      root.traverse(obj=>{
        if(!obj.isMesh)return
        meshes++
        triangles+=obj.geometry.index.count/3
      })
      return {move,meshes,triangles}
    }
    const phone=setup(true),regular=setup(false)
    assert.ok(phone.meshes<regular.meshes)
    assert.ok(phone.triangles<regular.triangles*.6)
    for(const t of [-1,1.2,5,p.split,p.finish,2]){
      assert.deepEqual(phone.move(t),regular.move(t))
    }
  }
})

test('all mirrored racing lenses face outwards after mobile batching',()=>{
  const swimmer=studio.swimmers[0]
  for(let id=1;id<goggles.length;id++){
    const root=new Group()
    makeAthlete(root,{...swimmer,model:{...swimmer.model,goggles:id}},true)
    const lenses=[]
    root.traverse(obj=>{if(obj.material?.name==='race-lens')lenses.push(obj.geometry)})
    assert.equal(lenses.length,1)
    const {index,attributes:{position,uv,normal}}=lenses[0]
    assert.ok(uv.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    for(const start of [0,index.count/2]){
      const triangle=new Triangle()
      const [a,b,c]=index.array.slice(start,start+3)
      triangle.setFromAttributeAndIndices(position,a,b,c)
      const out=triangle.getNormal(new Vector3())
      assert.ok(out.y<-.7)
      assert.ok(out.dot(new Vector3().fromBufferAttribute(normal,a))>.8)
    }
  }
})

test('spray skips idle frames and can be scrubbed backwards from the finish to the dive',()=>{
  const scene=new Scene(),p=swimmers[0]
  const entry=blockContacts(p)
  const draw=spray(scene,p.lane,p.pool,false,entry)
  const cloud=scene.children[0],positions=cloud.geometry.attributes.position
  const seek=t=>draw(skeleton(p,t),t,480)
  seek(-1)
  seek(entry.hands.time-.005)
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
  // Live timing can change the release after the scene has cached its contacts.
  const late={...p,reaction:p.reaction+.42}
  const first=late.reaction+entry.hands.since
  draw(skeleton(late,first-.005),first-.005,480)
  assert.equal(cloud.visible,false)
  draw(skeleton(late,first+.02),first+.02,480)
  assert.equal(cloud.visible,true)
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
