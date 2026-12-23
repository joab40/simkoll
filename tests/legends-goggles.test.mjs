import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, options, presets, validPlayerModel } from '../shared/legends-player.js'
import { editionFor, wearProduct } from '../shared/legends-outfit.js'
import { product, tiers } from '../shared/legends-shop.js'
import { goggles, goggleOrder, lenses, lensColor } from '../src/legends-graphics/goggle-styles.js'
import { goggleFit } from '../src/legends-graphics/team/goggles.js'

test('Every saved pair has a product illustration, lens palette and game colour',()=>{
  assert.deepEqual(options.goggles.slice(6,13),['Korall','Mint','Glöd','Koppar','Bärnsten','Blå opal','Rök'])
  assert.deepEqual([...goggleOrder].sort((a,b)=>a-b),[...options.goggles.keys()].slice(1))
  assert.equal(goggles.length,options.goggles.length)
  assert.equal(goggles[0],null)
  for(const id of goggleOrder){
    const style=goggles[id]
    assert.equal(lenses[id],style.colors)
    for(const paint of [lensColor[id],style.band,style.frame,style.bridge]){
      assert.match(paint,/^#[a-f0-9]{6}$/i)
    }
    for(const preset of presets){
      assert.ok(validPlayerModel({...initial,...preset,goggles:id}))
    }
  }
  assert.equal(validPlayerModel({...initial,goggles:goggles.length}),false)
})

test('Bridge tracks eye spacing within the socket, while temple and forehead stay fixed',()=>{
  for(const preset of presets){
    const model={...initial,...preset}
    const brow=goggleFit(model,0),eyes=goggleFit(model,1)
    assert.ok(brow[1]<eyes[1])
    assert.ok(eyes.every(Number.isFinite))
    if(preset.avatar===4)assert.ok(eyes[4]<eyes[3]/2)
    for(const space of [-5,5]){
      const edited={...model,face:{v:1,space,size:space}}
      assert.deepEqual(goggleFit(edited,0),brow)
      const adjusted=goggleFit(edited,1)
      assert.deepEqual(adjusted.slice(5),eyes.slice(5))
      for(const index of [3,4]){
        const ratio=adjusted[index]/eyes[index]
        assert.ok(ratio>=.909 && ratio<=1.091)
        assert.ok(space>0 ? ratio>1 : ratio<1)
      }
    }
  }
})

test('Shop previews and purchased looks agree across the five upgrade tiers',()=>{
  const david={...initial,...presets[4]}
  const ids=tiers.map((_,tier)=>{
    const item=product('swim-'+tier)
    const worn=wearProduct(david,item)
    assert.equal(worn.goggles,editionFor(item))
    assert.ok(validPlayerModel(worn))
    return worn.goggles
  })
  assert.deepEqual(ids,[12,4,6,7,8])
  assert.equal(ids[1],david.goggles)
})
