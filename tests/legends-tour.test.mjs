import test from 'node:test'
import assert from 'node:assert/strict'
import { tourMeets, programme, tourEntry, tourResult, maxStarts, awardStart } from '../shared/legends-tour.js'
import { initial,presets,validPlayerModel } from '../shared/legends-player.js'
import { customize,kitFor,starterKits } from '../shared/legends-outfit.js'
import { beginTrial,combinedMeets,finishTrial,recordsFor,withSwim } from '../shared/legends-trials.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { fitTrialHistory } from '../server/legends-trials.js'
import { raceFromHeat } from '../src/legends-arena/race.js'
import { trialHeat, trialRace } from '../src/legends-arena/trial.js'
import { rewardReceipt,rewardChanges } from '../src/legends-home.js'

test('the game programme keeps the active swimming events and handles gaps explicitly',()=>{
  assert.equal(tourMeets.length,92)
  assert.equal(new Set(tourMeets.map(m=>m.id)).size,92)
  assert.equal(tourMeets[0].start,'2026-12-27')
  assert.equal(tourMeets.at(-1).end,'2027-03-29')
  assert.equal(tourMeets.filter(m=>m.assumed).length,2)
  assert.equal(tourMeets.filter(m=>m.name.includes('Pingvinracet')).length,1)
  assert.equal(tourMeets.filter(m=>m.name.includes('Medleycup del 1')).length,1)
  for(const meet of tourMeets){
    assert.ok(meet.level>=1&&meet.level<=4)
    assert.ok(['norr','kust','stad'].includes(meet.venue))
    const events=programme(meet)
    assert.ok(events.length>=maxStarts)
    for(const e of events){
      assert.ok(!e.relay&&e.distance%meet.pool===0)
      assert.ok(e.stroke!=='medley'||e.distance%(4*meet.pool)===0)
    }
  }
})

test('the player stays on lane four even with a PB, opponents and changed wall taps',()=>{
  const model=initial
  for(const meet of tourMeets){
    const event=programme(meet)[0]
    const input={...event,meetId:meet.id,pool:meet.pool}
    const begin=book=>beginTrial(input,model,careerProgress(),book,'abc',0)
    const first=begin({})
    const active=begin({tests:withSwim({},first.key,{...first.base,date:'2026-12-23'})})
    assert.ok(active.ghost)
    assert.deepEqual(active.tour,first.tour)
    const game=trialRace(active,{model,nickname:'Player'})
    assert.equal(game.me.lane,4)
    assert.equal(game.race.venue,meet.venue)
    assert.equal(game.race.swimmers.length,4)
    assert.ok(game.press(.14))
    for(let i=1;i<game.me.times.length;i++)assert.ok(game.press(game.me.marks[i-1]))
    const state=finishTrial({active},{id:active.id,moves:game.moves},2e6,'2026-12-27')
    assert.equal(state.last.result.total,game.me.total)
    const replay=trialHeat(event,meet.pool,{model,nickname:'Player'},state.last.result,null)
    assert.equal(raceFromHeat(replay).venue,meet.venue)
    assert.deepEqual(state.ledger[meet.id],[state.last.result.award])
    assert.equal(state.ledger[meet.id][0].place,game.race.sorted.findIndex(p=>p.total===game.me.total)+1)
    assert.equal(state.tests[first.key],undefined)
    assert.equal(recordsFor({km:combinedMeets({},state.tourBook)},active.key).best.id,'abc')
    assert.throws(()=>begin({ledger:state.ledger}),{status:409})
    assert.throws(()=>begin({ledger:{[meet.id]:[{}, {}, {}]}}),{status:409})
  }
})

test('tour prizes stay separate from coach gifts and skill progress also counts for fourth place',()=>{
  const date='2026-12-27'
  const meet=tourMeets[0],event=programme(meet)[0]
  assert.throws(()=>tourEntry('missing',event,25),{status:400})
  const entry=tourEntry(meet.id,event,25)
  const last=tourResult(entry,event,99999)
  assert.equal(last.coins,0)
  const state=awardStart({},last,date)
  assert.equal(careerProgress({played:state.gainz}).xp,3)
  assert.equal(state.history.recent['2026-12-21'].launch,5)
  const won=tourResult(entry,event,1)
  const now=careerProgress()
  const receipt=n=>rewardReceipt(now,{points:0,gifts:10,prizeCoins:n})
  const change=rewardChanges(receipt(won.coins),receipt(0))
  assert.equal(change.gifts,0)
  assert.equal(change.prizeCoins,won.coins)
})

test('all five starters have three ready-to-wear outfits which preserve their appearance',()=>{
  for(const preset of presets){
    const kits=starterKits(preset.avatar)
    assert.equal(kits.length,3)
    for(const {design} of kits){
      const base={...initial,...preset,hair:9,beard:2}
      const suited=customize(base,design)
      assert.ok(validPlayerModel(suited))
      for(const field of ['hair','beard','cap','goggles','eyes','avatar'])assert.equal(suited[field],base[field])
      for(const [key,value] of Object.entries(design))assert.equal(kitFor(suited)[key],value)
    }
  }
})

test('a full calendar leaves space for new races without losing records or paying twice',()=>{
  const keys=['tests','tourBook']
  const history={ledger:{}}
  const id='00000000-0000-0000-0000-000000000000'
  const times=Array(60).fill(1780)
  const best={id,date:'2027-01-21',times,total:106800,moves:Array(60).fill(-339),reactions:[87]}
  const race={...best,ghost:best,total:106801}
  for(const key of keys){
    history[key]=Object.fromEntries(Array.from({length:35},(_,i)=>[i,{best,recent:Array(8).fill(race)}]))
  }
  const award={stroke:'freestyle',distance:50,total:2590,place:1,coins:10,gainz:5,mode:'launch'}
  for(const meet of tourMeets)history.ledger[meet.id]=Array(maxStarts).fill(award)
  fitTrialHistory(history)
  assert.ok(Buffer.byteLength(JSON.stringify(history).replace(/[:,]/g,'$& '))<=240000)
  assert.equal(Object.values(history.ledger).flat().length,tourMeets.length*maxStarts)
  for(const key of keys)for(const record of Object.values(history[key])){
    assert.equal(record.best,best)
    assert.equal(record.recent[0],race)
  }
})
