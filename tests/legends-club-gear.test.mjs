import assert from 'node:assert/strict'
import test from 'node:test'
import { capPrints, shopCapPrints, initial, options, presets, saveOutfit, validPlayerModel, wearOutfit } from '../shared/legends-player.js'
import { changeSwimmer, collarGoggles, customize, designFor, kitFor, wearProduct } from '../shared/legends-outfit.js'
import { product } from '../shared/legends-shop.js'
import { capColor, capOrder } from '../src/legends-graphics/caps.js'

test('All cap IDs have colours, names and exactly one place in the wardrobe',()=>{
  assert.equal(options.cap[14],'Sundsvall 1871')
  assert.deepEqual([...capOrder].sort((a,b)=>a-b),options.cap.slice(1).map((_,i)=>i+1))
  assert.equal(capPrints.length,8)
  for(const cap of capOrder){
    assert.match(capColor(cap),/^#[0-9a-f]{6}$/i)
    assert.ok(options.cap[cap])
    for(const preset of presets)assert.ok(validPlayerModel({...initial,...preset,cap}))
  }
  for(const tier of [1,2,3]){
    const bonus=product('cap-'+tier)
    assert.ok(shopCapPrints.includes(14))
    for(const cap of shopCapPrints)assert.deepEqual(wearProduct(initial,bonus,cap),{...initial,cap})
    assert.equal(wearProduct(initial,bonus,1000).cap,[9,6,5][tier-1])
  }
})

test('All five swimmers can mix and restore free deck clothing without replacing their race kit',()=>{
  for(const preset of presets){
    const base=customize({...initial,...preset},{pattern:'plain',strap:'#c05274'})
    for(const clubTop of [null,'hood','tee','zip'])for(const clubBottom of [null,'loose','shorts']){
      const dressed=customize(base,{clubTop,clubBottom,cap:14})
      assert.equal(collarGoggles(dressed),clubTop?clubTop==='zip':base.suit===3)
      const saved=JSON.parse(JSON.stringify(saveOutfit(dressed,0)))
      assert.equal(validPlayerModel(saved),true)
      const off=customize(saved,{clubTop:null,clubBottom:null,cap:base.cap})
      assert.deepEqual(kitFor(off),kitFor(base))
      assert.deepEqual(wearOutfit(off,0),saved)
      const switched=changeSwimmer(saved,(preset.avatar+1)%5)
      assert.equal(validPlayerModel(switched),true)
      assert.deepEqual(designFor(switched),designFor(saved))
    }
  }
})

test('Server rejects unrecognised garments and extra fields in active and saved looks',()=>{
  for(const bad of [{clubTop:'loose'},{clubBottom:'hood'},{clubTop:'__proto__'},{clubBottom:null},
    {clubTop:['zip']},{clubTop:'tee',bonus:50},{shirt:undefined}]){
    const model={...initial,design:{...designFor(initial),...bad}}
    assert.equal(validPlayerModel(model),false)
    assert.equal(validPlayerModel({...initial,outfits:saveOutfit(model,0).outfits}),false)
  }
})
