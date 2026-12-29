import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,presets,validPlayerModel,canWearTechSuits,saveOutfit,wearOutfit } from '../shared/legends-player.js'
import { wearProduct,removeTechSuit } from '../shared/legends-outfit.js'
import { defaultShop,product,shopConfig,shopError,stations } from '../shared/legends-shop.js'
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
  assert.equal(suit.level,4)
  assert.equal(product('tech-veloce').level,4)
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
  assert.deepEqual(next.items[pink.id],{level:4,cost:975})
  assert.equal(next.items[standard.id].cost,440)
  assert.equal(next.featured.tech,standard.id)
  assert.equal(legacy.items[pink.id],undefined)
  const old=buy({gainz:{turn:300}},{product:standard.id})
  assert.equal(canWearTechSuits(wearProduct(initial,pink),old.owned),false)
  const state=buy({...old,techStats:{[standard.id]:{used:17}}},{product:pink.id})
  assert.equal(state.cost,standard.cost+pink.cost)
  assert.equal(suitCondition(state,pink.id).left,20)
  assert.equal(suitCondition(state,standard.id).left,3)
})

test('wear is charged on completion, declines over 20 races, and renewal preserves personal stats',()=>{
  const renew={renew:true,quotedPrice:replacementPrice(suit)}
  assert.throws(()=>buy({gainz:{turn:20}}),/nivå 4/)
  let state=buy({gainz:{turn:300}})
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
  const newer=buy(state,renew)
  assert.deepEqual(newer.owned,[suit.id])
  assert.equal(newer.cost,suit.cost+renew.quotedPrice)
  assert.deepEqual(suitCondition(newer,suit.id),{used:0,left:20,races:20,meters:1000,pbs:1,renewals:1,compression:100})
  assert.throws(()=>recordSuitRace(newer,start(state),{}),{status:409})
  assert.equal(recordSuitRace(newer,standard,{}),newer)
})
