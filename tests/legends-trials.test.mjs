import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,presets,playerCategory } from '../shared/legends-player.js'
import { beginTrial,competitionBook,finishTrial,recordsFor,trialEvents,trialKey,trialScore,withSwim } from '../shared/legends-trials.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { trialRace,trialReplayHeat } from '../src/legends-arena/trial.js'
import { raceFromHeat } from '../src/legends-arena/race.js'
import { referenceLines } from '../src/legends-arena/records.js'
import { laneTrack } from '../src/legends-arena/telemetry.js'
import { guideX } from '../src/legends-arena/guide-position.js'

const event={pool:25,stroke:'freestyle',distance:50}
const person={model:initial,nickname:'Nova'}
const start=(input=event,book={})=>beginTrial(input,person.model,careerProgress(),book,'abc',0)
const key=trialKey(25,event)
const date='2026-12-20'
const pb={date,times:[1499,1601],total:3100,reactions:[81]}

test('all five avatars can compete in all 35 individual events in the appropriate pool',()=>{
  assert.equal(trialEvents(25).length+trialEvents(50).length,35)
  for(const pool of [25,50])for(const e of trialEvents(pool)){
    assert.equal(e.relay,false)
    const baseline={}
    for(const preset of presets){
      const model={...initial,...preset,size:4,build:3,raceSuit:0,hair:9,beard:5,hands:0,arms:4,thighs:4,belly:4}
      const attempt=beginTrial({...e,pool},model,careerProgress(),{},'abc',0)
      const category=playerCategory(model)
      baseline[category]??=beginTrial({...e,pool},{...initial,raceClass:category},careerProgress(),{},'abc',0).base
      assert.deepEqual(attempt.base,baseline[category])
      const game=trialRace(attempt,{model,nickname:'Test'})
      assert.equal(game.me.avatar,preset.avatar)
      assert.equal(game.me.model.beard,5)
      assert.equal(game.me.model.hands,0)
      assert.equal(game.race.swimmers.length,1)
      assert.equal(game.me.times.length,e.distance/pool)
      assert.equal(game.press(-.1),false)
      assert.ok(game.press(.14))
      for(let i=1;i<game.me.times.length;i++)assert.ok(game.press(game.me.marks[i-1]))
      assert.deepEqual(game.me.times,trialScore(attempt,game.moves).times)
      assert.equal(game.me.total,attempt.base.total-9-10*(game.me.times.length-1))
    }
  }
  for(const bad of [{pool:75},{distance:51},{stroke:'other'},{relay:true},{stroke:'medley',pool:50,distance:100}]){
    assert.throws(()=>start({...event,...bad}),{status:400})
  }
})

test('instant races use the issued pace and can never match perfect manual inputs in any event',()=>{
  for(const pool of [25,50])for(const e of trialEvents(pool)){
    const active=start({...e,pool})
    const done=body=>finishTrial({active},{id:active.id,...body},active.started,date)
    const perfect=active.base.times.map((_,i)=>i?0:120)
    assert.throws(()=>done({moves:perfect}),/inte klart/)
    assert.throws(()=>done({simulate:true,moves:perfect}),/egna tryck/)
    const state=done({simulate:true,total:1})
    const row=state.last.result
    assert.equal(row.simulated,true)
    assert.deepEqual(done({simulate:true}),state)
    assert.equal(row.moves.length,e.distance/pool)
    assert.ok(row.moves[0]>=200&&row.moves[0]<=250)
    assert.ok(row.moves.slice(1).every(n=>Math.abs(n)>=110&&Math.abs(n)<=180))
    const ideal=trialScore(active,perfect)
    assert.ok(row.times.every((time,i)=>time>ideal.times[i]))
    assert.equal(row.total,trialScore(active,row.moves).total)
    assert.equal(state.tests[active.key].best,row)
    const next=start({...e,pool},state)
    assert.ok(next.ghost.simulated)
    const replay=raceFromHeat(trialReplayHeat(e,pool,person,row,null))
    assert.deepEqual(replay.swimmers[0].times,row.times)
    assert.equal(replay.swimmers[0].reaction,row.reactions[0]/100)
  }
})

test('only valid individual results for the current player are available as KM ghosts',()=>{
  const entry={...pb,id:'key',seed:3000}
  const heat={event:0,done:true,entries:[{...entry,id:'another',nickname:'Private'},entry]}
  const meet={events:[event,{...event,relay:true}],pool:25,meet_date:date,status:'racing',heats:[
    {...heat,done:false},{...heat,event:1},{...heat,entries:[{...entry,dns:true}]},
    {...heat,entries:[{...entry,total:2}]},{...heat,entries:[{...entry,times:[3100]}]},heat,
  ]}
  const km=competitionBook([meet,{...meet,status:'seeded'}],'key')
  assert.deepEqual(km,{[key]:{best:{...pb,km:true},recent:[{...pb,km:true}]}})
  assert.deepEqual(competitionBook([meet],'new career'),{})
  assert.equal(start({...event,pool:50},{km}).ghost,null)
  assert.equal(start({...event,stroke:'backstroke'},{km}).ghost,null)
  assert.equal(start(event,{km}).ghost.total,3100)
  const tests=withSwim({},key,{...pb,times:[1489,1601],total:3090})
  assert.equal(start(event,{km,tests}).ghost.total,3090)
  assert.equal(recordsFor({km,tests},key).meet.total,3100)
})

test('a late turn changes only the following length and the PB swimmer keeps its own clock in the replay',()=>{
  const attempt=start(event,{tests:withSwim({},key,pb)})
  const game=trialRace(attempt,person)
  assert.equal(game.cue(.651).ready,false)
  assert.ok(game.press(.21))
  assert.equal(game.press(.24),false)
  const {split,total}=game.me
  assert.equal(game.press(split-.55),false)
  assert.ok(game.press(split+.1))
  assert.equal(game.me.split,split)
  assert.equal(game.me.total,total-34)
  assert.equal(game.press(split+.2),false)
  const replay=raceFromHeat(game.heat)
  assert.deepEqual(replay.swimmers,game.race.swimmers)
  assert.equal(replay.swimmers[1].ghost,true)
  assert.deepEqual(replay.swimmers[1].marks,[14.99,31])
  assert.equal(replay.swimmers[1].reaction,.81)
  assert.deepEqual(game.moves,[210,100])
})

test('a duel follows the friend on lane five and keeps a separate personal guide through the turn and replay',()=>{
  const opponent={model:{...initial,...presets[4]},nickname:'David',score:{total:3020,times:[1440,1580],reactions:[63]}}
  for(const previous of [true,false]){
    const attempt=start(event,previous?{tests:withSwim({},key,pb)}:{})
    const game=trialRace(attempt,person,opponent)
    assert.ok(game.press(.18))
    assert.ok(game.press(game.me.split))
    for(const race of [game.race,raceFromHeat(game.heat)]){
      assert.equal(race.duel,true)
      assert.equal(race.swimmers.length,2)
      const [me,friend]=race.swimmers
      assert.equal(friend.lane,5)
      assert.equal(friend.avatar,4)
      assert.ok(!friend.ghost)
      assert.equal(friend.reaction,.63)
      assert.deepEqual(friend.marks,[14.4,30.2])
      const [mine,theirs]=referenceLines(race,race.swimmers.map(laneTrack),me,null,'Dam')
      assert.equal(theirs.id,'PB 5')
      assert.equal(theirs.track.p,friend)
      assert.equal(guideX(theirs,race,14.4),25)
      assert.equal(guideX(theirs,race,30.2),0)
      assert.equal(mine.id,'PB')
      if(previous){
        assert.deepEqual(mine.track.p.marks,[14.99,31])
        assert.equal(guideX(mine,race,14.99),25)
        assert.ok(guideX(mine,race,14.4)<25)
      }else assert.ok(!mine.track&&!mine.total)
    }
  }
})

test('no client times, bonus claims or invalid taps influence the score and older best times survive slower swims',()=>{
  const active=start()
  const body={id:active.id,moves:[120,0],total:1,xp:500,energy:500}
  for(const moves of [[120],[null,null,null],[-1,0],[651,0],[10.5,0],[0,-451],[0,451],['0',0]]){
    assert.throws(()=>trialScore(active,moves),{status:400})
  }
  assert.throws(()=>finishTrial({active},body,10,date),{status:400})
  const first=finishTrial({active},body,60000,date)
  assert.equal(first.last.result.total,active.base.total-21)
  assert.deepEqual(Object.keys(first).sort(),['last','tests'])
  let state=first
  for(let i=0;i<12;i++){
    const attempt=start(event,state)
    state=finishTrial({...state,active:attempt},{id:attempt.id,moves:[null,null]},60000,date)
  }
  const page=recordsFor(state,key)
  assert.equal(page.recent.length,8)
  assert.ok(page.recent.every(row=>row.total>page.best.total))
  assert.deepEqual(page.best,first.last.result)
})
