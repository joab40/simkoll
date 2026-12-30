import test from 'node:test'
import assert from 'node:assert/strict'
import { energyCountdown,energyDate,nextEnergyTime } from '../src/legends-energy-clock.js'
import { swimmerTips } from '../src/legends-tips.js'

test('the countdown targets Swedish midnight, including both clock changes',()=>{
  for(const [start,hours] of [['2026-03-28T23:00Z',23],['2026-10-24T22:00Z',25],['2026-12-31T23:00Z',24]]){
    const from=Date.parse(start)
    const until=from+hours*3600000
    assert.equal(nextEnergyTime(from),until)
    assert.equal(energyCountdown(from),hours+' h')
    assert.equal(energyCountdown(until-4330000),'1 h 13 min')
    assert.equal(energyCountdown(until-60200),'2 min')
    assert.equal(energyCountdown(until-60000),'60 s')
    assert.equal(energyCountdown(until-1),'1 s')
    assert.notEqual(energyDate(until-1),energyDate(until))
    assert.equal(energyCountdown(until),'24 h')
  }
})

const player={model:{favoriteStroke:'breaststroke'},firstStart:true,firstRelay:true,
  costs:{start:3,trial:7,relay:0},energy:7,remaining:12}
test('offer only affordable training and respect the configured costs',()=>{
  const tips=swimmerTips(player)
  assert.equal(tips[0].screen,'trial')
  assert.match(tips[0].text,/7 energi kvar.*bröstsim/)
  assert.match(tips[0].label,/7 energi/)
  for(const state of [player,{...player,energy:0},{...player,firstRelay:false}]) {
    assert.equal(swimmerTips(state).find(t=>t.screen==='club'&&t.options?.panel==='cup')?.label,'Mina lag')
    assert.ok(!swimmerTips(state).some(t=>t.screen==='relay'))
  }
  assert.equal(swimmerTips({...player,energy:3})[0].screen,'start')
  assert.equal(swimmerTips({...player,energy:12,firstRelay:false})[0].screen,'club')
  assert.equal(swimmerTips({...player,firstStart:false})[0].screen,'start')
  assert.ok(!swimmerTips({...player,model:{favoriteStroke:'medley'}}).some(t=>t.screen==='trial'))
})

test('free practice at rest, no invented balance during an outage, and duels go to the inbox',()=>{
  for(const energy of [0,2]){
    const [tip]=swimmerTips({...player,energy})
    assert.equal(tip.screen,'special')
    assert.match(tip.text+tip.label,/gratis/)
  }
  const unknown=swimmerTips({...player,energy:null})
  assert.deepEqual(unknown.map(t=>t.screen),['progress','records'])
  const [unread,free]=swimmerTips({...player,energy:0,duelCount:3})
  assert.deepEqual([unread.screen,unread.options],['trial',{panel:'challenges'}])
  assert.equal(free.screen,'special')
})

test('a resting swimmer explains refills on the card and keeps free practice in the game',()=>{
  for(const dailyRate of [null,0,8]){
    const rest={...player,energy:0,dailyRate}
    const [tip,duel]=swimmerTips({...rest,showEnergy:true,duelCount:2})
    assert.equal(tip.screen,'energy')
    assert.match(tip.text,/energi är slut/)
    assert.equal(tip.refill,dailyRate)
    assert.equal(duel.options.panel,'challenges')
    assert.equal(swimmerTips(rest)[0].screen,'special')
  }
  assert.ok(!swimmerTips({...player,showEnergy:true}).some(t=>t.screen==='energy'))
})
