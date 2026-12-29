import assert from 'node:assert/strict'
import test from 'node:test'
import { capPrints, shopCapPrints, initial, options, presets, saveOutfit, validPlayerModel, wearOutfit } from '../shared/legends-player.js'
import { changeSwimmer, collarGoggles, customize, deckTop, designFor, kitChoice, kitFor, selectKit, starterKits, swimwearOnly, wearProduct, wearSwimwear, removeTechSuit, wearTop } from '../shared/legends-outfit.js'
import { goalGear, wearGoalGear } from '../shared/legends-goal-rewards.js'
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

test('Deck tops replace each other on all five swimmers and can be removed independently',()=>{
  for(const preset of presets){
    const base=customize({...initial,...preset,favoriteStroke:'breaststroke'},{cap:14,goggles:4,position:1,watch:2,clubBottom:'loose'})
    assert.equal(deckTop(base),['swim','shirt','swim','jacket','swim'][preset.avatar])
    let look=base
    for(const choice of ['swim','shirt','hood','jacket','tee','zip','swim']){
      look=wearTop(look,choice)
      assert.equal(deckTop(look),choice)
      assert.equal(look.suit,choice==='shirt'?2:choice==='jacket'?3:0)
      assert.equal(collarGoggles(look),choice==='jacket'||choice==='zip')
      assert.equal(look.design.clubBottom,'loose')
      assert.ok(validPlayerModel(look))
    }
    assert.deepEqual(look,{...base,suit:0})
    const saved=JSON.parse(JSON.stringify(saveOutfit(look,1)))
    assert.deepEqual(wearOutfit(wearTop(saved,'jacket'),1),saved)
    assert.equal(deckTop(changeSwimmer(saved,3)),'swim')
    const swim=swimwearOnly(wearTop(saved,'hood'))
    assert.deepEqual(swim,customize(saved,{clubBottom:null}))
    assert.equal(deckTop(swim),'swim')
    assert.equal(kitFor(swim).clubBottom,undefined)
    assert.equal(kitFor(swim).watch,2)
    assert.ok(validPlayerModel(swim))
  }
})

test('Old club looks never bring back the preset jacket or shirt when changing clothes',()=>{
  for(const suit of [2,3]){
    const legacy={...customize(initial,{clubTop:'tee',clubBottom:'shorts',cap:14}),suit}
    assert.equal(deckTop(legacy),'tee')
    assert.equal(kitChoice(legacy,'suit'),-1)
    assert.equal(collarGoggles(legacy),false)
    assert.equal(deckTop(wearTop(legacy,'swim')),'swim')
    assert.equal(deckTop(customize(legacy,{clubTop:null})),'swim')
    assert.equal(deckTop(selectKit(legacy,{suit:3})),'jacket')
    assert.equal(deckTop(selectKit(legacy,{color:1})),'tee')
    assert.equal(deckTop(wearProduct(legacy,product('cap-1'))),'tee')
    const race=wearProduct(legacy,product('suit-1'))
    assert.equal(deckTop(race),'tee')
    assert.equal(deckTop(swimwearOnly(race)),'swim')
    assert.equal(race.design.clubBottom,undefined)
    assert.equal(race.cap,14)
    assert.ok(validPlayerModel(race))
  }
  assert.equal(swimwearOnly(wearTop({...initial,suit:1},'hood')).suit,1)
})

test('Server rejects unrecognised garments and extra fields in active and saved looks',()=>{
  for(const bad of [{clubTop:'loose'},{clubBottom:'hood'},{clubTop:'__proto__'},{clubBottom:null},
    {clubTop:['zip']},{clubTop:'tee',bonus:50},{shirt:undefined}]){
    const model={...initial,design:{...designFor(initial),...bad}}
    assert.equal(validPlayerModel(model),false)
    assert.equal(validPlayerModel({...initial,outfits:saveOutfit(model,0).outfits}),false)
  }
})
test('Changing swimwear clears deck bottoms only, even when changing or removing a saved tech suit',()=>{
  const polar=goalGear.find(item=>item.at===5)
  for(const preset of presets)for(const top of ['hood','tee','zip','shirt','jacket','legend','swim']){
    const base=wearTop(customize({...initial,...preset},{clubBottom:'loose',watch:2,cap:14}),top)
    const saved=saveOutfit(base,1)
    const tech=wearProduct(saved,product('tech-primo'))
    const looks=[
      ...starterKits(base.avatar).map(({design})=>wearSwimwear(saved,design)),
      wearProduct(saved,product('suit-2')),wearGoalGear(saved,polar),
      tech,wearOutfit(tech,1),removeTechSuit(tech),wearOutfit(removeTechSuit(tech),1),
    ]
    for(const look of looks){
      assert.ok(validPlayerModel(look))
      assert.equal(deckTop(look),top)
      assert.equal(look.design.clubBottom,undefined)
      assert.equal(look.cap,14)
      assert.equal(kitFor(look).watch,2)
      assert.equal(deckTop(swimwearOnly(look)),'swim')
    }
    assert.equal(saved.design.clubBottom,'loose')
  }
})
