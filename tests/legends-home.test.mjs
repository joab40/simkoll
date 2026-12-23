import test from 'node:test'
import assert from 'node:assert/strict'
import { careerProgress } from '../src/legends-graphics/development.js'
import { rewardChanges, rewardReceipt } from '../src/legends-home.js'
import { demoDevelopment } from '../src/legends-demo.js'

test('v1 receipts get a distinct shop celebration without losing simultaneous training rewards',()=>{
  const old={points:1000,gifts:25,training:600,xp:240}
  const now=rewardReceipt({training:625,xp:250},{points:1002,gifts:75,shopRefund:125})
  assert.deepEqual(rewardChanges(now,old),{points:2,gifts:50,shopRefund:125,training:25,xp:10,levelUp:true})
  assert.equal(rewardChanges(now,now).shopRefund,0)
  const demo=demoDevelopment({}, {owned:['dryland-1','dryland-2'],cost:325})
  assert.equal(demo.balances.coins,800)
  assert.equal(demo.balances.shopRefund,125)
})

test('A receipt counts new Simkoll credits independently of spending and crossing a level',()=>{
  const previous=rewardReceipt(careerProgress({real:{distance:600}}),{points:1000,gifts:0,coins:1000})
  const current=rewardReceipt(careerProgress({real:{distance:625}}),{points:1002,gifts:0,coins:927})
  assert.deepEqual(rewardChanges(current,previous),{points:2,gifts:0,training:25,xp:10,levelUp:true})
  assert.deepEqual(rewardChanges(current,current),{points:0,gifts:0,training:0,xp:0,levelUp:false})
  assert.deepEqual(rewardChanges(previous,current),{points:0,gifts:0,training:0,xp:0,levelUp:false})
  for(const first of [null,{},'bad',{...current,training:-1}])assert.equal(rewardChanges(current,first),null)
})

test('Playing a round and receiving a coach grant do not create a Simkoll reward',()=>{
  const previous=demoDevelopment()
  const next=demoDevelopment({...previous.now.played,turn:100},{spent:{swim:25},cost:75,giftCoins:50})
  assert.deepEqual(next.balances,{coins:975,gifts:50,points:1000,energy:{swim:25,strength:50,dryland:50}})
  const receipt=history=>rewardReceipt(careerProgress(history.now),history.balances)
  assert.deepEqual(rewardChanges(receipt(next),receipt(previous)),{points:0,gifts:50,training:0,xp:15,levelUp:false})
})
