import test from 'node:test'
import assert from 'node:assert/strict'
import { extras, offsets, validFace } from '../shared/legends-face.js'
import { changeSwimmer, customize, wearProduct } from '../shared/legends-outfit.js'
import { appearanceKeys, initial, options, outfitSlots, presets, saveOutfit, validPlayerModel, wearOutfit } from '../shared/legends-player.js'
import { applyFace, playerFace, applyStyle, beginDraft, editDraft, faceValues, groups, limit, randomFace, subjects } from '../src/legends-graphics/face/model.js'
import { irises, detailAt } from '../src/legends-graphics/leo/fabric.js'
import { faceLandmarks, faceMap, rigs } from '../src/legends-graphics/face/rig.js'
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
    for(let y=rig.top;y<rig.chin+20;y+=6)for(let x=385;x<655;x+=6){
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
      assert.deepEqual(map(rig.center,rig.chin+40),[rig.center,rig.chin+40])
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

test('The five editors share the same bounded face schema as the save API',()=>{
  assert.deepEqual([...subjects].sort(),presets.map(m=>m.avatar))
  assert.deepEqual(groups.flatMap(g=>Object.keys(g.controls)),offsets)
  assert.deepEqual(groups.flatMap(g=>Object.keys(g.extras??{})),extras)
  assert.ok(validFace({v:1,freckles:true,width:-5,tip:5,browColor:4}))
  for(const face of [null,[],{},true,{v:2},{v:1,iris:0},{v:1,coins:1},{v:1,width:1.5},
    {v:1,tip:-6},{v:1,angle:6},{v:1,ears:'1'},{v:1,browColor:5},{v:1,dimple:1}]){
    assert.equal(validPlayerModel({...initial,face}),false)
  }
})

test('Personal faces round-trip separately from clothing, equipment and gameplay',()=>{
  for(const avatar of subjects){
    const original={...initial,...presets[avatar],beard:1,favoriteStroke:'butterfly'}
    assert.deepEqual(applyFace(original,playerFace(original)),original)
    const input=faceValues(avatar,{width:-2,space:3,iris:0,browColor:3,mole:true})
    const edited=applyFace(original,{...input,coins:900,avatar:99})
    assert.deepEqual(edited,{...original,eyes:0,face:{v:1,width:-2,space:3,browColor:3,mole:true}})
    const saved=JSON.parse(JSON.stringify(saveOutfit(edited,0)))
    assert.ok(validPlayerModel(saved))
    assert.deepEqual(playerFace(saved),input)
    const updated=applyFace(saved,{...input,smile:-2})
    const dressed=wearOutfit(wearProduct(updated,{icon:'cap',id:'cap-1'}),0)
    assert.deepEqual(playerFace(dressed),{...input,smile:-2})
    const switched=changeSwimmer(dressed,(avatar+1)%5)
    assert.ok(validPlayerModel(switched))
    assert.deepEqual(playerFace(switched),playerFace(dressed))
    assert.deepEqual(applyFace(edited,faceValues(avatar)),original)
    assert.equal(changeSwimmer({...original,eyes:0},(avatar+1)%5).eyes,0)
  }
})

test('All face settings, body and three full kits fit the existing profile JSONB limit',()=>{
  const body=Object.fromEntries(appearanceKeys.map(key=>[key,options[key].length-1]))
  const face=Object.fromEntries(offsets.map(key=>[key,-limit]))
  let model=applyFace({...initial,...presets[4],...body,favoriteStroke:'breaststroke',raceClass:'Herr-junior',swimClub:'ornskoldsvik'},
    {...face,browColor:4,freckles:true,mole:true,dimple:true})
  model=customize(model,{pattern:'graphite',watch:2,clubTop:'legend',clubBottom:'shorts'})
  for(const index of outfitSlots.keys())model=saveOutfit(model,index)
  assert.ok(validPlayerModel(model))
  const jsonb=JSON.stringify(model).replaceAll(':',': ').replaceAll(',',', ')
  assert.ok(Buffer.byteLength(jsonb)<2048)
})

test('Animated eyelids follow edited eye centres and David’s iris dye stays inside his lids',()=>{
  for(const avatar of subjects){
    const model={...presets[avatar],face:{v:1,space:5,width:4,size:4,length:-4,slant:-3}}
    const targets=faceLandmarks(model,irises[avatar])
    const map=faceMap(avatar,model.face,!!model.cap)
    targets.forEach(([x,y],i)=>{
      const [u,v]=map(x,y)
      const [a,b]=irises[avatar][i]
      assert.ok(Math.hypot(u-a,v-b)<.1)
    })
  }
  assert.equal(detailAt(4,567,143,128,64,22),'eyes')
  assert.notEqual(detailAt(4,567,134,128,64,22),'eyes')
  assert.notEqual(detailAt(4,599,144,128,64,22),'eyes')
})
