import { randomUUID } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,presets,validPlayerModel } from '../shared/legends-player.js'
import { trainingAction } from '../shared/legends-training.js'
import { clubSplit,relayClock } from '../shared/legends-club.js'
import { raceSkills,simulateNext,sprint25,trialPace } from '../shared/legends-km-engine.js'
import { beginTrial,trialScore } from '../shared/legends-trials.js'
import { practiceView,recordSprint,sprintKey } from '../shared/legends-practice.js'
import { defaultSpecial,parts,strokes,raceClasses,specialError,strokeLevel,swimBenefit,totalStroke,strokeTotals,targetFor } from '../shared/legends-special.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { demoDevelopment,demoWeek } from '../src/legends-demo.js'
import { raceRecordKey,isRelayRecord } from '../src/legends-relay.js'

const lia={...initial,...presets[2],favoriteStroke:'backstroke',raceClass:'Dam-junior'}
const progress=careerProgress(demoDevelopment().now)
const event={stroke:'backstroke',distance:50,pool:25,relay:false}

test('compare all four lifetime stroke totals, even when crossing a level',()=>{
  assert.deepEqual(strokeTotals(),{freestyle:0,breaststroke:0,backstroke:0,butterfly:0})
  const amounts=strokeTotals({freestyle:{kick:95},breaststroke:{under:100,turn:5},backstroke:{start:3,timing:2}})
  assert.deepEqual(amounts,{freestyle:95,breaststroke:105,backstroke:5,butterfly:0})
  assert.equal(strokeLevel(amounts.breaststroke),2)
})

test('Lia at 30.46 over 50 backstroke has a maximal 25 near 14.40, including one favorite bonus',()=>{
  const data=demoDevelopment().now
  const progress=careerProgress({...data,played:{...data.played,launch:1420,fifteen:1420,jump:1420,glide:1420,turn:1420}})
  const trial=beginTrial(event,lia,progress,{},'test',0)
  assert.equal(trialScore(trial,[330,225]).total,3046)
  const best=sprint25(.5,'backstroke',lia,progress)
  assert.ok(best>=1420&&best<=1460)
  const handoff=relayClock({model:lia,skills:raceSkills(progress)},'medley',0)
  assert.equal(clubSplit([600,555,510],{pace:1200,...handoff}),best)
  assert.equal(sprint25(.5,'backstroke',{...lia,favoriteStroke:'freestyle'},progress),best+20)
  assert.equal(sprint25(.5,'backstroke',{...lia,favoriteStroke:'medley'},progress),best+10)
  assert.ok(sprint25(.7,'backstroke',lia,progress)>best)
  assert.equal(sprint25(.3,'backstroke',lia,progress),sprint25(.7,'backstroke',lia,progress))
  for(const stroke of strokes){
    const first=trialPace({...event,stroke},25,lia,progress).times[0]
    const perfect=sprint25(.5,stroke,lia,progress)
    assert.ok(perfect<first&&perfect>first*.97)
    assert.ok(sprint25(.5,stroke,lia,careerProgress({played:{launch:15000,jump:5000}}))<perfect)
  }
})

test('old 25 clocks and new sprint results have independent bests, histories and browser keys',()=>{
  const state={}
  const key=sprintKey('backstroke',false)
  const old={id:randomUUID(),stroke:'backstroke',marker:.5,calm:false}
  const current={...old,id:randomUUID(),clock:2}
  const run=a=>recordSprint(state,a,lia.favoriteStroke,100000,{model:lia,progress})
  state.practice=run(old)
  state.practice=run(current)
  assert.equal(run(current),state.practice)
  state.practice=run({...old,id:randomUUID()})
  assert.equal(state.practice.weekly.bests,0)
  const view=practiceView(state)
  assert.equal(view[key].count,1)
  assert.equal(view[key].best,sprint25(.5,'backstroke',lia,progress))
  assert.equal(view['previous-'+key].count,2)
  assert.equal(view['previous-'+key].best,1280)
  for(const solo of [true,false]){
    const record=raceRecordKey('id',solo,'backstroke',false,true)
    assert.notEqual(record,raceRecordKey('id',solo,'backstroke',false))
    assert.ok(isRelayRecord(record.slice(3)))
  }
})

test('legacy and current classes share event-specific differences, mixed relays have a separate label',()=>{
  const swimmers=['Dam-junior','Herr-senior','Dam','Herr'].map((raceClass,id)=>({id,model:{...lia,avatar:id,raceClass}}))
  assert.ok(swimmers.every(p=>validPlayerModel(p.model)))
  assert.ok(!validPlayerModel({...lia,raceClass:'unknown'}))
  const ids=swimmers.map(p=>p.id)
  const run=relay=>simulateNext({events:[relay?{...event,stroke:'medley',relay,teams:[{ids}]}:event],pool:25,
    heats:[{event:0,round:'direct',entries:(relay?[0]:ids).map(id=>({id}))}]},swimmers,()=>.5)
  const result=run(false)
  const rows=result.heats[0].entries
  assert.equal(rows[0].total-rows[1].total,301)
  assert.equal(rows[0].total,rows[2].total)
  assert.equal(rows[1].total,rows[3].total)
  assert.deepEqual(rows.map(r=>r.raceClass),[...Object.keys(raceClasses),...Object.keys(raceClasses)])
  assert.equal(result.records['25-50-backstroke'][0].raceClass,'Dam')
  assert.equal(run(true).heats[0].entries[0].raceClass,'mixed')
  swimmers[1].model.raceClass='Dam-senior'
  swimmers[3].model.raceClass='Dam'
  assert.equal(run(true).heats[0].entries[0].raceClass,'Dam')
})

const context={state:{reserve:{swim:3},week:'test'},week:demoWeek,points:123,revision:0}
const start={action:'special-start',part:'start',stroke:'breaststroke',revision:0,price:{energy:7,gainz:10}}
test('all twenty drills train a single stroke, charge once and do not duplicate XP',()=>{
  for(const stroke of strokes)for(const part of parts){
    const special={...defaultSpecial,[part]:start.price}
    const open=trainingAction({...context,special},{...start,stroke,part},0,'round')
    assert.equal(open.center.energy,53)
    const moves=[0,1,2].map(i=>{
      const {period,center}=targetFor(stroke,part,i)
      return Math.round(period*center)
    })
    const finish={action:'special-end',roundId:'round',moves,revision:1}
    const before={...context,state:open.next,revision:1}
    assert.throws(()=>trainingAction(before,finish,100),{status:400})
    assert.throws(()=>trainingAction(before,{...finish,moves:[0,0,0]},100),{status:400})
    const done=trainingAction(before,finish,10000)
    assert.equal(done.center.energy,46)
    assert.equal(done.center.reserve,0)
    assert.equal(done.center.coins,123)
    assert.equal(done.result.hits,3)
    assert.deepEqual(done.center.special,{[stroke]:{[part]:10}})
    assert.equal(careerProgress({played:done.center.gainz,special:done.center.special}).xp,6)
    assert.equal(totalStroke(done.center.special,stroke),10)
    const retry=trainingAction({...context,state:done.next,revision:2},finish,20000)
    assert.equal(retry.next,undefined)
    assert.deepEqual(retry.result,done.result)
    assert.equal(retry.center.energy,46)
  }
  assert.equal(strokeLevel(99),1)
  assert.equal(strokeLevel(100),2)
})

test('prices, time goals, incomplete exercises, stale edits and relay input are validated',()=>{
  assert.equal(specialError(defaultSpecial),undefined)
  assert.ok(specialError({...defaultSpecial,relay:{energy:1,gainz:26}}))
  assert.throws(()=>trainingAction(context,start,0,'x'),{status:409})
  const relay={...start,part:'relay',price:defaultSpecial.relay}
  assert.equal(trainingAction({...context,state:{spent:{shared:50}}},relay,0,'x').center.energy,0)
  const opened=trainingAction(context,relay,0,'x')
  const complete=moves=>trainingAction({...context,state:opened.next,revision:1},
    {action:'special-end',roundId:'x',revision:1,moves},15000)
  assert.throws(()=>complete([500,500,500]),{status:400})
  const done=complete([500,620,450,690])
  assert.equal(done.center.energy,53)
  assert.deepEqual([done.result.energy,done.result.gainz,done.result.xp],[0,10,6])
  assert.deepEqual(done.center.special,{breaststroke:{start:10}})
  const goal={...event,action:'special-goal',time:3200,revision:0}
  const saved=trainingAction(context,goal)
  assert.deepEqual(saved.center.strokeGoals.backstroke,{pool:25,distance:50,time:3200})
  assert.equal(saved.center.energy,53)
  assert.throws(()=>trainingAction(context,{...goal,distance:400}),{status:400})
  assert.throws(()=>trainingAction(context,{...goal,revision:1}),{status:409})
  assert.deepEqual(trainingAction({...context,state:saved.next},{...goal,time:null}).center.strokeGoals,{})
})

test('stroke-specific practice is bounded and turn benefits require a wall',()=>{
  const special={breaststroke:Object.fromEntries(parts.map(id=>[id,1e6]))}
  assert.ok(Math.abs(swimBenefit(special,'breaststroke',50,25)*3580-300)<1e-8)
  assert.equal(swimBenefit(special,'backstroke',50,25),0)
  const turn={backstroke:{turn:500}}
  const time=(pool,special)=>trialPace(event,pool,lia,{...progress,special}).total
  assert.equal(sprint25(.5,'backstroke',lia,{...progress,special:turn}),sprint25(.5,'backstroke',lia,progress))
  assert.ok(time(25,turn)<time(25))
  assert.equal(time(50,turn),time(50))
})
