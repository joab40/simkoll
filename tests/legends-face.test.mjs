import test from 'node:test'
import assert from 'node:assert/strict'
import { presets, options } from '../shared/legends-player.js'
import { applyStyle, beginDraft, editDraft, faceValues, groups, limit, randomFace, subjects } from '../src/legends-graphics/face/model.js'
import { faceMap, rigs } from '../src/legends-graphics/face/rig.js'
import { paintSurface } from '../src/legends-graphics/face/sample.js'

test('Draft values are bounded and cannot introduce swimmer or gameplay fields',()=>{
  const edited=faceValues(1,{width:-20,jaw:33,height:1.75,iris:20,browColor:21,freckles:true,mole:'true',coins:100,avatar:4})
  assert.deepEqual(edited,{...faceValues(1),width:-limit,jaw:limit,freckles:true})
  assert.equal(edited.iris,presets[1].eyes)
  assert.equal(faceValues(4).iris,presets[4].eyes)
  for(const id of subjects){
    for(const n of [0,.5,.999]){
      const random=randomFace(id,()=>n)
      assert.deepEqual(faceValues(id,random),random)
      assert.notDeepEqual(random,faceValues(id))
    }
  }
})

test('Choosing and resetting a shape keeps other parts and colours intact',()=>{
  const start=faceValues(4,{jaw:3,iris:0,slant:-5,mole:true})
  const group=groups.find(g=>g.id==='eyes')
  const changed=applyStyle(start,group,group.styles.Runda)
  assert.deepEqual(changed,{...start,...group.styles.Runda})
  assert.deepEqual(applyStyle(changed,group),{...start,slant:0})
  assert.equal(start.slant,-5)
})

test('A single slider drag is one undo step. Saving does not destroy history.',()=>{
  const start=beginDraft(1)
  const drag=Symbol()
  let draft=start
  for(const width of [1,2,3])draft=editDraft(draft,'edit',{...draft.current,width},drag)
  assert.equal(draft.past.length,1)
  draft=editDraft(draft,'save')
  assert.deepEqual(beginDraft(1,JSON.parse(JSON.stringify(draft.saved))).current,draft.current)
  const undo=editDraft(draft,'undo')
  assert.deepEqual(undo.current,start.current)
  assert.deepEqual(editDraft(undo,'redo').current,draft.saved)
  assert.equal(editDraft(undo,'edit',{...undo.current,space:2}).future.length,0)
  assert.equal(draft.saved.width,3)
})

for(const id of subjects){
  const rig=rigs[id]
  test(options.avatar[id]+' · original geometry is exact and all controls influence the portrait',()=>{
    const initial=faceValues(id)
    const neutral=faceMap(id,initial)
    const samples=[]
    for(let y=60;y<305;y+=6)for(let x=385;x<655;x+=6){
      assert.deepEqual(neutral(x,y),[x,y])
      samples.push([x,y])
    }
    for(const group of groups)for(const key of Object.keys(group.controls)){
      const map=faceMap(id,{...initial,[key]:limit})
      assert.ok(samples.some(([x,y])=>{
        const [u,v]=map(x,y)
        return Math.hypot(u-x,v-y)>1
      }),key)
      assert.deepEqual(map(rig.center,28),[rig.center,28])
      assert.deepEqual(map(rig.center,313),[rig.center,313])
    }
    // Increasing spacing moves the sampled source inwards on both sides.
    const spacing=faceMap(id,{...initial,space:limit})
    for(const [x,y,side] of rig.eyes)assert.ok((spacing(x,y)[0]-x)*side<0)
  })

  test(options.avatar[id]+' · face, jaw and feature extremes preserve local orientation',()=>{
    const fields=groups.flatMap(g=>Object.keys(g.controls))
    const extremes=[fields,...groups.map(g=>Object.keys(g.controls))]
    for(const keys of extremes)for(const sign of [-1,1])for(const alternate of [false,true]){
      const values=faceValues(id,Object.fromEntries(keys.map((k,i)=>[k,limit*sign*(alternate && i%2?-1:1)])))
      const map=faceMap(id,values,alternate)
      for(let y=rig.top-10;y<rig.chin+40;y+=5)for(let x=rig.center-115;x<rig.center+115;x+=5){
        const [u,v]=map(x,y), [a,b]=map(x+1,y), [c,d]=map(x,y+1)
        const area=(a-u)*(d-v)-(b-v)*(c-u)
        assert.ok(area>0 && area<5,'Fold or discontinuity at '+x+','+y)
      }
    }
  })
}

test('Surface sampling keeps original pixels intact and soft outline pixels retain their colour',()=>{
  const sheet=()=>({width:7,height:7,data:new Uint8ClampedArray(7*7*4)})
  const src=sheet(), output=sheet()
  for(let i=0;i<49;i++)if(i%7<3)src.data.set([30,80,150,255],i*4)
  const original=src.data.slice()
  paintSurface(src,output,[0,0,7,7],(x,y)=>[x+.5,y])
  assert.deepEqual([...output.data.slice(8,12)],[30,80,150,128])
  assert.deepEqual(src.data,original)
  paintSurface(src,output,[0,0,7,7],(x,y)=>[x,y])
  assert.deepEqual(output.data,original)
})
