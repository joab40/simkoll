import test from 'node:test'
import assert from 'node:assert/strict'
import { creditLevels,defaultLevels,levelAt,levelGains,levelRules,levelsError,xpForLevel } from '../shared/legends-levels.js'
import { raceCredit } from '../shared/legends-history.js'
import { homeBalances,trainingView } from '../shared/legends-training.js'
import { awardCareer,careerProgress,gameXp } from '../src/legends-graphics/development.js'
import { rewardChanges,rewardReceipt } from '../src/legends-home.js'
import { demoDevelopment,demoEnergy } from '../src/legends-demo.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { defaultPlan,liveRules,profiles,simulateSeason } from '../src/legends-balance.js'

test('cumulative thresholds, intervals, next prize and fractions agree at every boundary',()=>{
  const thresholds=[0,20,60,125,225,375,575,825,1075,1325]
  for(const [i,xp] of thresholds.entries()){
    const stage=levelAt(xp)
    assert.equal(stage.level,i+1)
    assert.equal(stage.percent,0)
    assert.equal(xpForLevel(i+1),xp)
    assert.equal(stage.remaining,stage.reward.xp-(i>=6?0:xp))
    if(i){
      assert.equal(levelAt(xp-1).level,i)
      assert.equal(levelAt(xp-1).remaining,1)
    }
  }
  assert.equal(levelAt(40).percent,50)
  assert.equal(levelAt(575+250*100000).level,100007)
  assert.deepEqual(levelGains(1,100007),{coins:1000145,energy:40})
  assert.equal(levelAt(gameXp(defaultEnergyRules.welcome+defaultEnergyRules.daily)).level,2)
})

test('custom rules require whole, increasing XP and bounded rewards, with safe fallback',()=>{
  assert.equal(levelsError(defaultLevels),undefined)
  const bad=[null,{},[],{...defaultLevels,extra:true},{...defaultLevels,steps:[]}]
  for(const [row,key,value] of [[0,'xp',0],[2,'xp',60],[3,'xp',NaN],[4,'energy',26],[5,'coins',101],
    [6,'xp',49],[6,'energy',1.5],[6,'coins',-1],[0,'coins','5'],[1,'other',5]]){
    const rules=structuredClone(defaultLevels)
    ;(rules.steps[row]||rules.repeat)[key]=value
    bad.push(rules)
  }
  for(const rules of bad){
    assert.ok(levelsError(rules))
    assert.equal(levelRules(rules),defaultLevels)
  }
})

test('a level payout preserves active rounds, old reserves and already spent rewards',()=>{
  const old={reserve:{swim:3,shared:4},round:{id:'r'},giftCoins:5,prizeCoins:7,cost:10}
  const paid=creditLevels(old,825,defaultLevels,12)
  assert.deepEqual(paid.levelRewards,{through:8,coins:155,energy:40})
  assert.deepEqual(paid.reserve,{swim:3,shared:44})
  assert.equal(paid.round.beforeGrant,12)
  assert.deepEqual(old.reserve,{swim:3,shared:4})
  const week={swim:{earned:1},strength:{earned:0},dryland:{earned:0}}
  const balances=homeBalances(trainingView(paid,week,100,13))
  assert.equal(balances.coins,257)
  assert.equal(balances.energy,48)
  const spent={...paid,reserve:{shared:0},cost:200}
  assert.equal(creditLevels(spent,0,defaultLevels,14),spent)
  assert.equal(creditLevels(spent,825,defaultLevels,15),spent)
  const custom={...defaultLevels,repeat:{xp:100,energy:2,coins:0}}
  const next=creditLevels(spent,825,custom,16)
  assert.equal(next.round.beforeGrant,12)
  assert.deepEqual(next.levelRewards,{through:9,coins:155,energy:42})
  assert.equal(next.reserve.shared,2)
  const zero={...custom,repeat:{xp:100,energy:0,coins:0}}
  const free=creditLevels(next,875,zero,17)
  assert.equal(free.levelRewards.through,10)
  assert.equal(creditLevels(free,875,custom,18),free)
})

test('career, training and receipts count race, equipment, goal and level bonuses once',()=>{
  const state={gainz:{squat:25,turn:25,unknown:99999},gearBonus:5,goalBonus:{xp:10},raceCredit:{xp:15,gainz:10}}
  const report=careerProgress({real:{gym:40,sprint:10},played:state.gainz,gearBonus:5,goalXp:10,...raceCredit(state)})
  assert.equal(report.xp,66)
  const paid=awardCareer(state,50,defaultLevels,1)
  assert.deepEqual(paid.levelRewards,{through:report.level,coins:40,energy:10})
  const prior={points:0,gifts:0,training:0,xp:0}
  const current=rewardReceipt(report,{...prior,levelRewards:paid.levelRewards})
  const changes=rewardChanges(current,prior)
  assert.deepEqual([changes.levelUp,changes.levelThrough,changes.levelCoins,changes.levelEnergy],[true,2,40,10])
  const same=rewardChanges(current,current)
  assert.deepEqual([same.levelUp,same.levelCoins,same.levelEnergy],[false,0,0])
  assert.equal(rewardChanges(current,{...current,xp:10}).levelUp,false)
})

test('the published curve affects levels in the season test and local demo, without changing skill XP',()=>{
  const levels={...defaultLevels,repeat:{xp:50,coins:1,energy:2}}
  const demo=demoDevelopment(undefined,{},defaultEnergyRules,levels)
  const career=careerProgress(demo.now,{levels})
  assert.equal(demo.balances.levelRewards.through,career.level)
  const state=demoEnergy({gainz:demo.now.played},defaultEnergyRules,levels)
  assert.equal(demoEnergy(state,defaultEnergyRules,levels),state)
  assert.deepEqual(state.levelRewards,demo.balances.levelRewards)
  const {end}=simulateSeason(profiles[0],defaultPlan,{...liveRules,levels})
  assert.equal(end.xp,5200)
  assert.equal(end.level,99)
  assert.equal(end.levelCoins,145+92)
  assert.equal(end.levelEnergy,40+2*92)
})
