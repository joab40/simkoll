import test from 'node:test'
import assert from 'node:assert/strict'
import { tourMeets, programme, tourEntry, tourResult, maxStarts, awardStart } from '../shared/legends-tour.js'
import { eventCode } from '../shared/legends-km-engine.js'
import { calendarPhase, defaultTour, planTour, setTourGoal, tourView, seasonStats, seasons, careerRows, tourHeadline, turnGap, tourError, coinsLeft } from '../shared/legends-tour-season.js'
import { initial,presets,validPlayerModel } from '../shared/legends-player.js'
import { customize,kitFor,starterKits } from '../shared/legends-outfit.js'
import { beginTrial,combinedMeets,finishTrial,recordsFor,withSwim } from '../shared/legends-trials.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { fitTrialHistory } from '../server/legends-trials.js'
import { raceFromHeat } from '../src/legends-arena/race.js'
import { trialHeat, trialRace, trialReplayHeat } from '../src/legends-arena/trial.js'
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
    const {plans}=planTour({}, {...input,events:[eventCode(event)]},meet.start,defaultTour)
    const begin=book=>beginTrial(input,model,careerProgress(),{plans,tour:{today:meet.start,config:defaultTour},...book},'abc',0)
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
    const state=finishTrial({active,plans},{id:active.id,moves:game.moves},2e6,'2026-12-27')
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

test('a simulated final awards the same prizes as matching inputs and replays all four swimmers from career history',()=>{
  const meet=tourMeets.find(m=>m.id==='v27-005')
  const event=programme(meet).find(e=>e.stroke==='backstroke'&&e.distance===50)
  const {plans}=planTour({}, {meetId:meet.id,events:[eventCode(event)]},meet.start,defaultTour)
  const person={model:initial,nickname:'Johan'}
  const active=beginTrial({...event,meetId:meet.id,pool:meet.pool},initial,careerProgress(),
    {plans,tour:{today:meet.start,config:defaultTour}},'final',0)
  const done=body=>finishTrial({active,plans},{id:active.id,...body},body.simulate?0:60000,meet.start,20)
  const state=done({simulate:true})
  const {award,moves}=state.last.result
  assert.deepEqual(award,{...done({moves}).last.result.award,simulated:true})
  assert.equal(award.energy,5)
  assert.ok(award.xp>0&&award.gainz>0)
  assert.throws(()=>done({moves:Array(2).fill(0),simulate:true}),/egna tryck/)
  const [history]=careerRows(state.ledger,state.tourLog)
  assert.equal(history.swim.simulated,true)
  const row={...history.swim,meetId:meet.id}
  const race=raceFromHeat(trialReplayHeat(history.award,meet.pool,person,row,active.base))
  assert.equal(race.personal.total,active.base.total)
  assert.equal(race.swimmers.find(p=>p.lane===4).total,award.total)
  assert.deepEqual(race.swimmers.filter(p=>p.lane!==4).map(p=>p.times),active.tour.rivals.map(r=>r.times))
  assert.equal(award.place,race.sorted.findIndex(p=>p.total===award.total)+1)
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

test('Sundsvall Cup uses the published weeks, Monday start and inclusive grace period',()=>{
  const meet=tourMeets.find(m=>m.id==='v27-013')
  const config=structuredClone(defaultTour)
  assert.equal(tourError(config),'')
  assert.ok(tourError({...config,recordsFrom:'2027-02-29'}))
  for(const [date,status,canPlan,canRace] of [
    ['2027-01-10','Kommande',false,false],['2027-01-11','Anmälan',true,false],
    ['2027-01-18','Tävlingsvecka',true,true],['2027-01-23','Tävlingsdag',true,true],
    ['2027-01-24','Tävlingsdag',true,true],['2027-01-31','Extradagar',true,true],
    ['2027-02-01','Arkiverad',false,false],
  ]){
    const phase=calendarPhase(meet,date,config)
    assert.deepEqual([phase.status,phase.canPlan,phase.canRace],[status,canPlan,canRace])
  }
  const plan={meetId:meet.id,events:['50-freestyle','100-medley']}
  assert.throws(()=>planTour({},plan,'2027-01-10',config))
  for(const events of [['50-freestyle','50-freestyle'],['25-freestyle'],[...plan.events,'100-freestyle','200-freestyle']])
    assert.throws(()=>planTour({},{...plan,events},'2027-01-11',config))
  const state=planTour({},plan,'2027-01-11',config)
  assert.equal(tourHeadline({},state.plans,'2027-01-13',config).meetId,meet.id)
  assert.deepEqual(planTour(state,{...plan,events:[]},'2027-01-13',config).plans,{})
  const rules=config.seasons['2027-1']
  Object.assign(rules,{grace:0,notice:0})
  assert.equal(calendarPhase(meet,'2027-01-11',config).canPlan,false)
  assert.equal(calendarPhase(meet,'2027-01-25',config).canRace,false)
  rules.paused.push(meet.id)
  assert.equal(calendarPhase(meet,'2027-01-23',config).canRace,false)
  assert.doesNotThrow(()=>calendarPhase(meet,'2027-01-23',{...config,seasons:{'2027-1':{...rules,grace:1e15,notice:1e15}}}))
  rules.prizes[0]=[1,2,3]
  assert.ok(tourError(config))
})

test('the single-meet December season offers only attainable badges',()=>{
  const goals=season=>seasonStats([],season).badges.map(([, , ,target,key])=>[key,target])
  assert.deepEqual(goals(seasons[0]),[['flag',1],['star',3],['calendar',1]])
  assert.equal(goals(seasons[1]).length,7)
})

test('personal season targets, pre-entry, weekly cap, PB and badges survive a new trial',()=>{
  const meetId='v27-013',date='2027-01-23',input={meetId,pool:25,stroke:'freestyle',distance:50}
  const config=structuredClone(defaultTour)
  config.weeklyCoins=60
  config.seasons['2027-1'].prizes[2]=[40,30,20]
  const season='2027-1'
  const state=setTourGoal({tests:{},tourLog:{old:{date:'2027-01-18',coins:58}}},{season,target:4})
  assert.throws(()=>setTourGoal(state,{season,target:300}))
  const registered=planTour(state,{meetId,events:['50-freestyle','100-medley']},'2027-01-12',config)
  const begin=(data,day)=>beginTrial(input,initial,careerProgress(),{...data,tour:{config,today:day}},'id',0)
  assert.throws(()=>begin(state,date),{status:409})
  assert.throws(()=>begin(registered,'2027-01-17'),{status:409})
  const active=begin(registered,date)
  assert.equal(active.tour.terms.remaining,2)
  assert.equal(tourResult(active.tour,input,1).coins,2)
  const next=finishTrial({...registered,active},{id:'id',moves:[190,-44]},80000,date)
  assert.deepEqual(next.plans[meetId].events,['100-medley'])
  assert.equal(next.targets[season],4)
  assert.equal(next.last.result.award.gainz,10)
  assert.equal(next.ledger[meetId][0].played,date)
  const {log}=tourView(next,date,config)
  assert.equal(coinsLeft(log,'2027-01-25',config),60)
  const first=careerRows(next.ledger,log)[0]
  assert.equal(turnGap(first),44)
  assert.equal(first.swim.planned,true)
  const result=seasonStats([first,{...first,swim:{...first.swim,reactions:[1]}}])
  assert.equal(result.meets,1)
  assert.deepEqual(result.visited,['Sundsvall'])
  assert.equal(result.badges[3][2],1)
  const trial=beginTrial({...input,meetId:undefined},initial,careerProgress(),next,'free',0)
  const finished=finishTrial({...next,active:trial},{id:'free',moves:[160,0]},80000,date)
  assert.deepEqual(finished.tourLog,log)
  assert.deepEqual(finished.targets,next.targets)
  assert.deepEqual(finished.plans,next.plans)
  const legacy=careerRows(next.ledger,{})[0]
  assert.equal(legacy.swim,undefined)
  assert.equal(seasonStats([legacy]).pbs,0)
  assert.equal(seasonStats([legacy]).meets,1)
  assert.equal(tourView({tourBook:next.tourBook},date,config).log[first.id].total,first.swim.total)
})
