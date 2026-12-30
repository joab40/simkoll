import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,presets,validPlayerModel,canWearTechSuits,saveOutfit,wearOutfit } from '../shared/legends-player.js'
import { wearProduct,removeTechSuit,shopOutfit } from '../shared/legends-outfit.js'
import { defaultShop,priced,product,shopConfig,shopError,stations } from '../shared/legends-shop.js'
import { trainingAction } from '../shared/legends-training.js'
import { techSuits,recordSuitRace,replacementPrice,suitCondition } from '../shared/legends-tech-suits.js'
import { beginTrial,finishTrial } from '../shared/legends-trials.js'
import { careerProgress } from '../src/legends-graphics/development.js'

const suit=product('tech-primo')
const week=Object.fromEntries(stations.map(a=>[a.id,{earned:0}]))
const buy=(state,data={},points=2000)=>trainingAction({state,points,revision:0,week},
  {action:'gear',revision:0,product:suit.id,...data},0).next
const event={pool:25,stroke:'freestyle',distance:50}
const model=wearProduct(initial,suit)
const start=wallet=>beginTrial(event,model,careerProgress(),{wallet},'example',0)

test('all eleven suits fit all five avatars, keep the saved race cap and require ownership in every slot',()=>{
  assert.equal(techSuits.length,11)
  assert.equal(suit.level,21)
  assert.equal(product('tech-veloce').level,23)
  for(const preset of presets)for(const item of techSuits){
    const original=saveOutfit({...initial,...preset,cap:2},1)
    const outfit=wearProduct({...original,cap:0},item)
    assert.equal(validPlayerModel(outfit),true)
    assert.equal(outfit.cap,0)
    assert.equal(wearOutfit(outfit,1).cap,2)
    assert.equal(wearOutfit(outfit,1).design.print,item.id)
    assert.equal(canWearTechSuits(outfit,[item.id]),true)
    assert.equal(canWearTechSuits(outfit,[]),false)
    assert.equal(canWearTechSuits({...original,outfits:outfit.outfits},[]),false)
    const plain=removeTechSuit(outfit)
    assert.equal(canWearTechSuits(plain,[]),true)
    assert.equal(wearOutfit(plain,1).cap,2)
    assert.equal(wearOutfit(outfit,1).design.print,item.id)
    assert.equal(original.design,undefined)
  }
})

test('old shop settings upgrade on read without dropping published prices or categories',()=>{
  const legacy=structuredClone(defaultShop)
  legacy.order=legacy.order.filter(id=>id!=='tech').reverse()
  for(const item of techSuits)delete legacy.items[item.id]
  legacy.items['suit-1'].cost=100
  const next=shopConfig(legacy)
  assert.equal(shopError(next),'')
  assert.equal(next.items['suit-1'].cost,100)
  assert.deepEqual(next.order.filter(id=>id!=='tech'),legacy.order)
  assert.equal(next.order.indexOf('tech'),next.order.indexOf('suit')+1)
  assert.equal(shopConfig(next),next)
  assert.equal(legacy.items[suit.id],undefined)
})

test('Rare Pink Nova keeps existing Valor prices, ownership and race statistics separate',()=>{
  const pink=product('tech-valor-pink'),standard=product('tech-valor')
  assert.equal(pink.rarity,'rare')
  assert.equal(pink.profile,standard.profile)
  const legacy=structuredClone(defaultShop)
  delete legacy.items[pink.id]
  legacy.items[standard.id].cost=440
  legacy.featured.tech=standard.id
  const next=shopConfig(legacy)
  assert.equal(shopError(next),'')
  assert.deepEqual(next.items[pink.id],{level:26,cost:98})
  assert.equal(next.items[standard.id].cost,440)
  assert.equal(next.featured.tech,standard.id)
  assert.equal(legacy.items[pink.id],undefined)
  const old=buy({gainz:{turn:10000}},{product:standard.id})
  assert.equal(canWearTechSuits(wearProduct(initial,pink),old.owned),false)
  const state=buy({...old,techStats:{[standard.id]:{used:17}}},{product:pink.id})
  assert.equal(state.cost,standard.cost+pink.cost)
  assert.equal(suitCondition(state,pink.id).left,20)
  assert.equal(suitCondition(state,standard.id).left,3)
})

test('published area rules migrate once and premium suits require Klubbnivå even with custom prices',()=>{
  const old=structuredClone(defaultShop)
  delete old.avatarLevels
  old.items['tech-valor']={level:2,cost:44}
  old.items['tech-valor-pink'].level=4
  old.items['tech-glide'].level=8
  old.items['suit-3'].level=4
  const updated=shopConfig(old)
  assert.deepEqual(techSuits.map(s=>s.level),[3,5,7,9,11,13,15,18,21,23,26])
  assert.deepEqual(updated.items['tech-valor'],{level:11,cost:44})
  assert.equal(priced(product('tech-valor-pink'),{value:old}).level,26)
  assert.equal(updated.items['tech-glide'].level,8)
  assert.equal(updated.items['suit-3'].level,9)
  assert.equal(shopConfig(updated),updated)
  assert.equal(shopError(updated),'')
  updated.items['tech-valor'].level=10
  assert.match(shopError(updated),/Klubbnivå/)
  assert.equal(priced(product('tech-valor'),{value:updated}).level,11)
})

test('Affordable race suits reprice old defaults once, preserving coach prices and levels',()=>{
  assert.deepEqual(techSuits.map(s=>s.cost),[12,19,27,34,42,50,59,68,82,90,98])
  const old=structuredClone(defaultShop)
  delete old.techPricing
  old.items['tech-glide']={level:2,cost:120}
  old.items['tech-valor'].cost=425
  const updated=shopConfig(old)
  assert.deepEqual(updated.items['tech-glide'],{level:2,cost:12})
  assert.equal(updated.items['tech-valor'].cost,425)
  assert.equal(old.items['tech-glide'].cost,120)
  assert.equal(replacementPrice(priced(product('tech-glide'),{value:old})),3)
  updated.items['tech-glide'].cost=120
  assert.equal(priced(product('tech-glide'),{value:shopConfig(updated)}).cost,120)
})

test('A suit selected for races works on the clock without changing everyday clothes or other saved looks',()=>{
  const wallet={owned:[suit.id,'suit-2'],extras:{turn:'suit-2'},techStats:{[suit.id]:{used:14}}}
  const race=look=>beginTrial(event,look,careerProgress(),{wallet},'example',0)
  for(const preset of presets){
    const everyday=saveOutfit({...initial,...preset},0)
    const selected=shopOutfit(everyday,suit,{})
    assert.equal(validPlayerModel(selected),true)
    assert.deepEqual({...selected,outfits:everyday.outfits},everyday)
    assert.deepEqual(selected.outfits[0],everyday.outfits[0])
    assert.equal(wearOutfit(selected,1).raceSuit,suit.profile)
    const trial=race(selected)
    assert.equal(trial.tech.compression,60)
    assert.throws(()=>shopOutfit(selected,product('tech-valor'),{remove:true}),{status:409})
    const plain=race(shopOutfit(selected,suit,{remove:true}))
    assert.equal(plain.tech,undefined)
    assert.equal(plain.base.total-trial.base.total,Math.round(plain.base.total*.002*.6))
  }
})

test('wear is charged on completion, declines over 20 races, and renewal preserves personal stats',()=>{
  const renew={renew:true,quotedPrice:replacementPrice(suit)}
  assert.throws(()=>buy({gainz:{turn:20}}),/avatarnivå 21/)
  let state=buy({gainz:{turn:10000}})
  assert.equal(buy(state,{product:'tech-glide'}).cost,suit.cost+product('tech-glide').cost)
  assert.throws(()=>buy(state,{product:'tech-glide',quotedPrice:0}),{status:409})
  assert.throws(()=>buy(state,renew),/utsliten/)
  const standard=start({})
  assert.equal(standard.tech,undefined)
  for(let i=0;i<20;i++){
    const active=start(state)
    assert.equal(active.tech.compression,Math.min(100,(20-i)*10))
    assert.equal(active.tech.left,20-i)
    assert.equal(active.base.total,active.base.times.reduce((a,b)=>a+b,0))
    assert.equal(standard.base.total-active.base.total,Math.round(standard.base.total*.002*active.tech.compression/100))
    assert.deepEqual(active.base.reactions,standard.base.reactions)
    assert.equal(suitCondition(state,suit.id).used,i)
    if(i===1)active.ghost={total:9999,times:[4900,5099],reactions:[85],date:'2026-03-01'}
    const {result}=finishTrial({active},{id:active.id,simulate:true},300000,'2026-12-20').last
    assert.equal(result.tech.left,19-i)
    state=recordSuitRace(state,active,result)
    assert.throws(()=>recordSuitRace(state,active,result),{status:409})
  }
  assert.deepEqual(suitCondition(state,suit.id),{used:20,left:0,races:20,meters:1000,pbs:1,renewals:0,compression:0})
  assert.equal(start(state).base.total,standard.base.total)
  assert.throws(()=>buy(state,{...renew,quotedPrice:1}),{status:409})
  assert.throws(()=>buy(state,renew,0),/spelmynt/)
  const newer=buy({...state,owned:[...state.owned,'suit-2'],extras:{turn:'suit-2'}},renew)
  assert.deepEqual(newer.owned,[suit.id,'suit-2'])
  assert.deepEqual(newer.extras,{turn:'suit-2'})
  assert.equal(newer.cost,suit.cost+renew.quotedPrice)
  assert.deepEqual(suitCondition(newer,suit.id),{used:0,left:20,races:20,meters:1000,pbs:1,renewals:1,compression:100})
  assert.throws(()=>recordSuitRace(newer,start(state),{}),{status:409})
  assert.equal(recordSuitRace(newer,standard,{}),newer)
})
