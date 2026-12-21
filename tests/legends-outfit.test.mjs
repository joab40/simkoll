import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,presets,validPlayerModel,saveOutfit,wearOutfit,prints } from '../shared/legends-player.js'
import { catalog } from '../shared/legends-shop.js'
import { clubColors,customize,changeSwimmer,kitChoice,kitFor,wearable,wearProduct,selectKit } from '../shared/legends-outfit.js'
import { gameFabric } from '../src/legends-graphics/materials.js'
import { materials } from '../src/legends-graphics/nova/materials.js'
import { patterns,randomKit } from '../src/legends-graphics/leo/kit.js'

test('All four original swimmers have a matching illustrated kit and motion palette',()=>{
  assert.deepEqual(Object.keys(patterns),prints)
  for(const preset of presets){
    const model={...initial,...preset}
    const {shirt,shorts,trim}=kitFor(model)
    assert.deepEqual([shirt,shorts,trim],clubColors[preset.avatar])
    for(const pattern of prints){
      const look=customize(model,{...randomKit(),shirt:'#002244',shorts:'#adc018',pattern})
      assert.ok(validPlayerModel(look))
      assert.equal(kitFor(look).pattern,pattern)
      assert.equal(gameFabric(look)[1],'#002244')
      assert.equal(materials(look).shorts[2],'#adc018')
    }
    for(const item of catalog){
      const fitted=wearProduct(model,item)
      assert.ok(validPlayerModel(fitted),item.id)
      assert.equal(model!==fitted,wearable(item))
    }
  }
})

test('Outfit slots keep clothing separate from the swimmer and training bonuses',()=>{
  const look=customize({...initial,cap:12,fins:1},{watch:2,pattern:'pixel',strap:'#230045',shirt:'#0a72ff'})
  const switched=changeSwimmer(look,3)
  assert.equal(switched.hair,presets[3].hair)
  assert.deepEqual(kitFor(switched),kitFor(look))
  assert.equal(kitChoice(switched,'color'),-1)
  assert.equal(kitChoice(selectKit(switched,{color:2}),'color'),2)
  const edited=selectKit(look,{pattern:1})
  assert.equal(edited.design.print,'wave')
  assert.equal(edited.design.shirt,look.design.shirt)
  assert.equal(selectKit(edited,{color:6}).design.strap,look.design.strap)
  let player=saveOutfit(look,0)
  player=saveOutfit({...edited,outfits:player.outfits},1)
  player=saveOutfit({...initial,outfits:player.outfits},2)
  const now={...player,...presets[1],favoriteStroke:'butterfly'}
  const restored=wearOutfit(now,0)
  assert.equal(restored.avatar,1)
  assert.equal(restored.favoriteStroke,'butterfly')
  assert.equal(restored.fins,1)
  assert.deepEqual(restored.design,look.design)
  assert.deepEqual(wearOutfit(now,1).design,edited.design)
  assert.equal(wearOutfit(restored,2).design,undefined)
  assert.ok(validPlayerModel(JSON.parse(JSON.stringify(restored))))
  assert.equal(validPlayerModel({...now,outfits:[null]}),false)
  for(const invalid of [{coins:10},{shirt:'#fff'},{print:'other'},{band:100},{cuff:[]},{dial:0}]){
    const model={...look,design:{...look.design,...invalid}}
    assert.equal(validPlayerModel(model),false)
    assert.equal(validPlayerModel({...initial,outfits:saveOutfit(model,0).outfits}),false)
  }
  assert.equal(validPlayerModel({...initial,outfits:saveOutfit({...initial,cap:99},2).outfits}),false)
})
