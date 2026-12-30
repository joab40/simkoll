import test from 'node:test'
import assert from 'node:assert/strict'
import { availability, product, stations, tiers } from '../shared/legends-shop.js'
import { roundRules, trainingAction, trainingView } from '../shared/legends-training.js'
import { awardCareer,careerProgress } from '../src/legends-graphics/development.js'
import {
  defaultPlan, liveRules, beforeSharedRules, previousRules, purchaseGap, pricePath, profiles, simulateSeason,
} from '../src/legends-balance.js'

const weeks = run=>run.purchases.map(p=>p.week)

test('the baseline follows actual training, shopping and avatar progression for every week in each station',()=>{
  for (const {id,modes:[mode]} of stations) {
    const {rows} = simulateSeason(profiles[0],{...defaultPlan,area:id},liveRules)
    assert.equal(rows.length,53)
    let state = {}, revision = 0, tier = 0
    const week = Object.fromEntries(stations.map(s=>[s.id,{earned:s.id===id?100:0}]))
    for (const row of rows) {
      const points = row.week*27
      state = {...state,week:'w'+row.week,spent:{}}
      function act(body,now=0) {
        const res = trainingAction({state,revision,week,points,training:100*row.week},{...body,revision},now,'r'+row.week)
        state = res.next
        revision++
        return res
      }
      if(row.week>0) {
        const {roundId} = act({action:'round-start',mode,tier})
        const r = roundRules(mode,tier)
        const moves = Array.from({length:r.count},(_,i)=>i<4?Math.round(r.period*r.target):0)
        const {result} = act({action:'round-end',roundId,moves},r.period*r.count)
        assert.equal(result.bonus,row.bonus)
      }
      state=awardCareer(state,100*row.week,liveRules.levels,revision)
      assert.equal(state.levelRewards?.energy||0,row.levelEnergy)
      while(tier<tiers.length-1) {
        const item = product(id+'-'+(tier+1))
        const {short,missing} = availability(trainingView(state,week,points,revision,undefined,100*row.week),item)
        if(short||missing) break
        act({action:'gear',product:item.id})
        tier++
      }
      const center = trainingView(state,week,points,revision,undefined,100*row.week)
      const career = careerProgress({real:{distance:100*row.week},played:center.gainz,gearBonus:center.gearBonus})
      assert.equal(row.gainz,center.gainz[mode]||0)
      assert.equal(row.level,center.avatarLevel)
      assert.equal(row.coins,center.coins)
      assert.equal(row.model,tiers[tier].label)
      assert.equal(row.xp,career.xp)
      assert.equal(row.level,career.level)
    }
  }
})

test('the live shop matches the tested upgrade path and the old rules remain available',()=>{
  const base = simulateSeason(profiles[0],defaultPlan,previousRules)
  const trial = simulateSeason(profiles[0],defaultPlan,liveRules)
  assert.deepEqual(weeks(base),[3,13,37,undefined])
  assert.deepEqual(weeks(trial),[2,4,10,18])
  assert.deepEqual(trial.purchases.map(p=>p.price),[75,125,200,250])
  assert.deepEqual([base.end.coins,trial.end.coins],[429,1079])
  assert.deepEqual([base.rows[12].xp,trial.rows[12].xp],[1238,1200])
  assert.deepEqual([base.rows[12].level,trial.rows[12].level],[5,9])
  assert.equal(trial.rows[2].bonus,0)
  assert.equal(trial.rows[4].bonus,7)
  const gear = liveRules.gear.map((item,i)=>({...item,cost:[75,25,30,100][i]}))
  assert.deepEqual(pricePath({...liveRules,gear},false).map(p=>p.price),[75,0,0,25])
  assert.deepEqual(tiers.map(t=>t.cost),[0,75,200,400,650])
  assert.deepEqual(weeks(simulateSeason(profiles[0],defaultPlan,previousRules)),weeks(base))
})

test('starting money is spendable immediately, but skipping straight to Legend still needs the avatar level',()=>{
  const player = profiles[1]
  assert.deepEqual(weeks(simulateSeason(player,defaultPlan,previousRules)),[0,2,4,undefined])
  assert.deepEqual(weeks(simulateSeason(player,defaultPlan,liveRules)),[0,1,3,16])
  const plan = {...defaultPlan,save:true}
  assert.deepEqual(weeks(simulateSeason(player,plan,previousRules)),[undefined,undefined,undefined,19])
  const trial = simulateSeason(player,plan,liveRules)
  assert.equal(trial.purchases[3].week,16)
  assert.equal(trial.end.paid,650)
  assert.equal(trial.rows[7].gainz,700)
  assert.equal(trial.rows[16].bonus,0)
  assert.equal(trial.rows[17].bonus,23)
})

test('rest pauses both sources, partial goals and partial use keep energy distinct from Gainz',()=>{
  const {rows,end} = simulateSeason(profiles[3],{...defaultPlan,use:50,rest:[1,3]},liveRules)
  assert.equal(rows[1].xp,0)
  assert.equal(rows[2].xp,35)
  assert.equal(rows[3].coins,27)
  assert.equal(rows[3].xp,rows[2].xp)
  assert.equal(rows[3].gainz,25)
  assert.equal(end.used,1250)
  assert.equal(end.energy,2540)
  assert.equal(end.paid+end.coins,785)
  const none = simulateSeason(profiles[0],{...defaultPlan,use:0},liveRules)
  assert.equal(none.end.gainz,0)
  assert.equal(none.end.xp,2080)
  assert.equal(none.end.level,13)
  const noEnergy = simulateSeason(profiles[1],defaultPlan,{...liveRules,energy:0})
  assert.equal(noEnergy.end.level,1)
  assert.equal(noEnergy.end.used,0)
})

test('one to three full goals yield identical energy, Gainz and levels for a season',()=>{
  const trial = simulateSeason(profiles[2],defaultPlan,liveRules)
  const legacy = simulateSeason(profiles[2],defaultPlan,beforeSharedRules)
  assert.equal(legacy.rows[12].xp,3652)
  assert.equal(legacy.end.level,65)
  assert.equal(trial.rows[12].xp,1200)
  assert.equal(trial.rows[12].areaGainz,1330)
  assert.deepEqual(weeks(trial),[2,4,10,18])
  assert.deepEqual([trial.end.xp,trial.end.level,trial.end.energy,trial.end.gainz],[5200,25,5240,6226])
  for(const goals of [1,2])assert.deepEqual(simulateSeason({...profiles[2],goals},defaultPlan,liveRules).rows,trial.rows)
})

test('custom energy, gear bonus and independent level requirements respect per-round rounding',()=>{
  const gear = liveRules.gear.map(item=>({...item,cost:0,bonus:10}))
  const rules = {...liveRules,gear,energy:250,coinsPerPoint:2,xpPerLevel:50}
  const {rows,purchases} = simulateSeason(profiles[0],defaultPlan,rules)
  assert.equal(purchases[0].week,0)
  assert.equal(rows[1].coins,54)
  assert.equal(rows[1].bonus,7+7+3)
  assert.equal(rows[1].level,6)
  assert.equal(purchases[1].week,1)
  assert.equal(simulateSeason(profiles[0],{...defaultPlan,hits:0},rules).end.bonusTotal,0)
  assert.equal(simulateSeason(profiles[0],{...defaultPlan,hits:6},rules).rows[1].bonus,25)
})

test('unmet thresholds reflect both the price path and required avatar XP',()=>{
  const base = simulateSeason(profiles[0],defaultPlan,previousRules)
  assert.deepEqual(purchaseGap(base,3),{coins:1071,gainz:0})
  const gear = liveRules.gear.map((item,i)=>i===1?{...item,level:12}:item)
  const rules = {...liveRules,gear,energy:0}
  const all = simulateSeason({...profiles[0],points:1},defaultPlan,rules)
  assert.deepEqual(purchaseGap(all,3),{coins:598,xp:1825})
  const direct = simulateSeason(profiles[1],{...defaultPlan,save:true},rules)
  assert.deepEqual(purchaseGap(direct,3),{coins:0,xp:1575})
})
