import assert from 'node:assert/strict'
import test from 'node:test'
import { careerHistory } from '../shared/legends-history.js'
import { raceSkills } from '../shared/legends-km-engine.js'
import { initial } from '../shared/legends-player.js'
import { energyGrantOptions,reviewPlayerEdit, skillValue } from '../shared/legends-player-card.js'
import { beginTrial } from '../shared/legends-trials.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { rewardChanges, rewardReceipt } from '../src/legends-home.js'

test('monitor offers a 1000 grant and verifies the reviewed balance before saving',()=>{
  const card={coins:150,energy:25,skills:{}}
  assert.equal(energyGrantOptions.at(-1),1000)
  const review=energy=>reviewPlayerEdit(card,{coins:0,energy,skills:{}})
  for(const n of energyGrantOptions)assert.equal(review(n).next.energy,25+n)
  assert.equal(review(1001),null)
  assert.equal(card.energy,25)
})

test('Additional energy shows once on both legacy and current receipts, independent of energy spent',()=>{
  const now={training:100,xp:100}
  const balances={gifts:10,points:100,energy:0}
  const old=rewardReceipt(now,balances)
  const granted=rewardReceipt(now,{...balances,giftEnergy:25,energy:25})
  assert.deepEqual(rewardChanges(granted,old),{training:0,xp:0,gifts:0,points:0,giftEnergy:25,levelUp:false})
  const spent=rewardReceipt({...now,xp:115},{...balances,giftEnergy:25})
  assert.deepEqual(rewardChanges(spent,granted),{training:0,xp:15,gifts:0,points:0,giftEnergy:0,levelUp:false})
})

test('All six coach modifiers affect new races only and never override the earned profile',()=>{
  const week='2026-03-09'
  const state={gainz:{launch:750,turn:650},history:{since:week,recent:{}}}
  const progress=careerProgress({played:state.gainz})
  const card={coins:150,energy:25,skills:Object.fromEntries(progress.scores.map(s=>[s.id,{label:s.label,trained:s.value,offset:0}]))}
  const edits=Object.fromEntries(progress.scores.map(s=>[s.id,80]))
  const {next}=reviewPlayerEdit(card,{coins:0,energy:0,skills:edits})
  const skillAdjustments=Object.fromEntries(Object.entries(next.skills).map(([id,s])=>[id,s.offset]))
  const history=careerHistory({state:{...state,skillAdjustments},since:week,week,training:{}})
  assert.deepEqual(careerProgress(history.week),progress)
  const adjusted=careerProgress(history.now)
  const skills=raceSkills(adjusted)
  for(const key of Object.keys(edits))assert.equal(skills[key],80)
  for(const key of ['level','gainz','xp','growth','build'])assert.deepEqual(adjusted[key],progress[key])
  const trial=p=>beginTrial({pool:25,distance:50,stroke:'freestyle'},initial,p,{},'test',0)
  const underway=trial(progress)
  assert.ok(trial(adjusted).base.total<underway.base.total)
  assert.deepEqual(trial(progress).base,underway.base)
  const earned=careerProgress({played:{launch:4000}}).scores.find(s=>s.id==='start')
  const later=careerProgress({played:{launch:4000},skillAdjustments}).scores.find(s=>s.id==='start')
  assert.equal(later.value,100)
  assert.equal(later.earned,earned.progress)
  next.skills.start.trained=earned.value
  const restored=reviewPlayerEdit(next,{coins:0,energy:0,skills:{start:null}})
  assert.equal(skillValue(restored.next.skills.start),earned.value)
  assert.equal(restored.next.skills.technique.offset,next.skills.technique.offset)
  const lowered=reviewPlayerEdit(restored.next,{coins:0,energy:0,skills:{start:0}})
  assert.equal(lowered.next.skills.start.offset,-earned.value)
  assert.equal(skillValue(lowered.next.skills.start),0)
})
