import { defaultGym, gymProgress, gymView, gymError, gymLoads, gymHistoryLimit, gymWindow, gymPeriod, gymGreenMs, streakLimit } from '../shared/legends-gym.js'
import { strengthProgress, strengthLoads, totalLifts } from '../shared/legends-strength.js'
import { sharedPractice } from '../server/legends-player-card.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { trainingAction, roundRules, shotPoints } from '../shared/legends-training.js'
import { squatLoads, squatProgress } from '../shared/legends-squat.js'
import { initial,presets } from '../shared/legends-player.js'
import { athleteShape } from '../src/legends-arena/race.js'
import { gymPose } from '../src/legends-arena/gym-pose.js'
import { careerProgress } from '../src/legends-graphics/development.js'

const context=()=>({
  state:{week:'test',reserve:{shared:50},records:{'squat-0':487},bests:{glide:{value:12}}},
  week:{swim:{earned:0},strength:{earned:0},dryland:{earned:0}},points:1000,revision:0,
})
function play(game,body,time=0){
  const revision=game.revision
  const data=trainingAction(game,{revision,...body},time,'round-'+revision)
  if(data.next){game.state=data.next;game.revision++}
  return data
}
const start=(kg,pb=true)=>({action:'round-start',mode:'squat',tier:0,squat:{kg,pb},limit:5})
const end=(roundId,moves)=>({action:'round-end',roundId,moves})
const green=1540
const clean=Array(3).fill(green)

test('the first five normal lifts give regular XP without instantly unlocking weights',()=>{
  const game=context()
  assert.equal(squatProgress().max,25)
  assert.throws(()=>play(game,start(30)),/upplåst/)
  const {roundId}=play(game,start(20,false))
  assert.throws(()=>play(game,end(roundId,clean),15000),/läsas/)
  const {center,result}=play(game,end(roundId,Array(5).fill(green)),14000)
  assert.equal(center.gainz.squat,5)
  assert.equal(center.energy,45)
  assert.equal(result.score,500)
  assert.equal(center.records['squat-0'],500)
  assert.equal(center.bests.squat,undefined)
  assert.equal(careerProgress({played:center.gainz}).xp,3)
  assert.equal(squatProgress(center.gainz.squat).max,30)
  assert.equal(strengthProgress('squat',center).max,20)
  assert.equal(center.strength.squat.points,100)
  assert.throws(()=>play(game,start(25)),/upplåst/)
})

test('personal best uses saved weight and three clean lifts, never an equipment save, tie or retry',()=>{
  const game=context()
  Object.assign(game.state,{extras:{squat:'shoes-3'},owned:['shoes-3'],gainz:{squat:5}})
  const {roundId}=play(game,start(25))
  const finish={...end(roundId,clean),squat:{pb:true,kg:140},record:true}
  assert.throws(()=>play(game,finish,5500),/inte klar/)
  assert.throws(()=>play(game,end(roundId,[...clean,green]),9000),/läsas/)
  const {result,center}=play(game,finish,8400)
  assert.equal(result.record,true)
  assert.equal(result.energy+result.bonus,0)
  assert.deepEqual(center.bests,{glide:{value:12},squat:{value:25,at:8400}})
  const retry=play(game,finish,9500)
  assert.equal(retry.next,undefined)
  assert.deepEqual(retry.result,result)
  for(const [kg,moves] of [[30,[green,0,green]],[30,[green,green,null]],[25,clean],[20,clean]]){
    const attempt=play(game,start(kg))
    const {result,center}=play(game,end(attempt.roundId,moves),10000)
    assert.equal(result.record,false)
    assert.equal(result.saves,0)
    assert.equal(center.bests.squat.value,25)
  }
  const attempt=play(game,start(30))
  const better=play(game,end(attempt.roundId,clean),11000)
  assert.equal(better.result.previous,25)
  assert.equal(better.center.bests.squat.value,30)
  assert.equal(better.center.energy,50)
  assert.equal(better.center.gainz.squat,5)
  assert.equal(better.center.records['squat-0'],487)
  assert.equal(game.state.history,undefined)
})

test('only valid loads on squat rounds, and higher weights narrow the timing window',()=>{
  const game=context()
  for(const squat of [null,{},start(0).squat,start(21).squat,start('20').squat,start(25,'true').squat]){
    assert.throws(()=>play(game,{...start(20),squat}),/upplåst/)
  }
  assert.throws(()=>play(game,{...start(20),mode:'bench'}),/upplåst/)
  for(const pb of [true,false]){
    let previous=Infinity
    for(const {kg,gainz} of squatLoads){
      const rules=roundRules('squat',0,null,{kg,pb})
      assert.ok(rules.window<previous&&rules.window>0)
      assert.ok(squatProgress(gainz).max>=kg)
      previous=rules.window
    }
  }
  assert.equal(squatProgress(100000).next,undefined)
})

test('all five avatars keep their hands on the bar and heels planted through a squat and deadlift',()=>{
  for(const preset of presets){
    const p=athleteShape({model:{...initial,...preset}})
    for(const mode of ['bench','squat','pullup','deadlift']){
      const first=gymPose(p,mode,0)
      let y=0
      if(mode==='deadlift')assert.ok(Math.abs(first.bar.y-.225)<1e-6)
      for(let i=0;i<=20;i++){
        const pose=gymPose(p,mode,i/20)
        const {center,bar,limbs,trunk}=pose
        if(mode==='deadlift'){
          assert.ok(bar.y>y)
          y=bar.y
          if(i===20)assert.ok(y>.78)
        }
        for(const {side,arm,leg} of limbs){
          const palm=arm.wrist.clone().addScaledVector(arm.hand,.1).applyQuaternion(trunk).add(center)
          assert.ok(Math.abs(palm.z)>.30)
          assert.ok(palm.clone().sub(bar).setZ(0).length()<.035)
          assert.ok(Math.abs(arm.shoulder.distanceTo(arm.elbow)-.322)<1e-6)
          assert.ok(Math.abs(arm.elbow.distanceTo(arm.wrist)-.282)<1e-6)
          if(!['squat','deadlift'].includes(mode))continue
          assert.ok(Math.abs(leg.hip.distanceTo(leg.knee)-.456)<1e-6)
          assert.ok(Math.abs(leg.ankle.distanceTo(leg.knee)-.44)<1e-6)
          const heel=leg.ankle.clone().add(center)
          assert.ok(Math.abs(heel.y-.066)<1e-6&&Math.abs(heel.x+.045)<1e-6&&Math.abs(heel.z-side*(mode==='deadlift'?.152:.199))<1e-6)
          assert.equal(bar.x,first.bar.x)
        }
      }
    }
  }
})

const lift=(mode,kg,pb=true)=>({action:'round-start',mode,tier:0,gym:{kg,pb},limit:5})
const perform=(game,body,moves)=>{
  const {roundId}=play(game,body)
  return play(game,end(roundId,moves),3000*moves.length)
}
test('legacy unlocks migrate per exercise using existing Gainz and club settings',()=>{
  const gains=[0,5,15,30,50,120,300]
  for(const [mode,expected] of Object.entries({
    squat:[25,30,35,40,45,55,70],bench:[12.5,15,17.5,20,22.5,30,40],pullup:[0,2.5,5,7.5,10,15,20],
  })){
    assert.deepEqual(gains.map(n=>gymProgress(mode,n).max),expected)
    for(const factor of [.5,1,2]){
      const config={...defaultGym,[mode]:{step:defaultGym[mode].step*factor,gainz:200,window:60}}
      assert.equal(gymError(config),null)
      const rows=gymLoads(mode,config)
      assert.equal(rows.at(-1).kg,gymLoads(mode).at(-1).kg)
      assert.equal(rows.at(-1).gainz,6000)
      assert.ok(rows.every((r,i)=>!i||r.kg>rows[i-1].kg&&r.gainz>=rows[i-1].gainz))
    }
  }
  for(const change of [{gainz:0},{window:131},{step:2},{step:'5'},{extra:10}]){
    assert.ok(gymError({...defaultGym,bench:{...defaultGym.bench,...change}}))
  }
  const game=context()
  game.state.gainz={bench:120}
  for(const [mode,kg] of [['turn',20],['bench',0],['bench',11.25],['pullup',2.5],['squat',30]]){
    assert.throws(()=>play(game,lift(mode,kg)),/upplåst/)
  }
  assert.throws(()=>play(game,{...lift('squat',20),squat:{pb:true,kg:25}}),/upplåst/)
  assert.ok(play(game,lift('bench',30)).roundId)
})

test('normal and free sessions keep progress separate from the six PB disciplines',()=>{
  const game=context()
  game.state.bests.squat={value:25,at:4000}
  game.state.strength={bench:{points:600},pullup:{points:1800}}
  const a=perform(game,lift('bench',10,false),Array(5).fill(1836))
  assert.equal(a.center.gainz.bench,5)
  assert.equal(a.center.bests.bench,undefined)
  assert.equal(careerProgress({played:a.center.gainz}).xp,3)
  const b=perform(game,{...lift('pullup',0,false),limit:0},[1740,1740,0,1740,0])
  assert.equal(b.center.energy,45)
  assert.equal(b.center.bests.pullup,undefined)
  assert.equal(gymView(game.state).pullup.recent[0][1],2)
  perform(game,lift('pullup',0,false),Array(5).fill(1740))
  game.state.reserve={shared:0}
  Object.assign(game.state,{owned:['wraps-3','straps-3'],extras:{bench:'wraps-3',pullup:'straps-3'}})
  const fail=perform(game,lift('bench',15),[1904,1904,0])
  assert.equal(fail.result.saves,0)
  assert.equal(fail.result.record,false)
  const pb=perform(game,lift('bench',15),[1904,1904,1904])
  assert.equal(pb.result.record,true)
  assert.equal(perform(game,lift('bench',15),[1904,1904,1904]).result.record,false)
  perform(game,lift('pullup',2.5),[1624,1624,1624])
  const {roundId}=play(game,lift('pullup',0))
  const rules=roundRules('pullup',0,null,game.state.round.gym)
  const last=play(game,end(roundId,[...gymMoves(rules,4),0]),15000)
  assert.equal(last.center.energy,0)
  assert.deepEqual(last.center.gainz,{bench:5,pullup:5})
  const read=gymView(game.state)
  assert.deepEqual(Object.values(read).map(row=>row.best),[25,15,4,2.5,0,0])
  assert.equal(read.bench.count,4)
  assert.equal(read.squat.count,1)
  assert.equal(read.squat.recent[0][0],4)
  assert.doesNotMatch(JSON.stringify(sharedPractice(game.state)),/squat|bench|pullup|weighted/)
})

const gymMoves=(rules,count,offset=0)=>Array.from({length:count},(_,i)=>Math.round(gymPeriod(rules,i)*rules.target)+offset)
const gymTime=(rules,count)=>Array.from({length:count},(_,i)=>gymPeriod(rules,i)).reduce((a,b)=>a+b,0)

test('barbells and weighted pull-ups ease between unlocks and fatigue matters most near the limit',()=>{
  for(const mode of [...totalLifts,'pullup'])for(const gymProfile of ['Dam','Herr','Öppen']){
    const weights=strengthLoads(mode,gymProfile)
    const index=Math.floor(weights.length/3)
    const {kg,points}=weights[index]
    const progress=n=>strengthProgress(mode,{gymProfile,strength:{[mode]:{points:n}}})
    const halfway=progress((points+weights[index+1].points)/2)
    assert.equal(halfway.max,kg)
    assert.equal(halfway.capacity,(kg+weights[index+1].kg)/2)
    for(const pb of [true,false])for(const window of [60,100,130]){
      const rulesFor=capacity=>roundRules(mode,0,null,{kg,pb,capacity,window})
      const heavy=rulesFor(kg),medium=rulesFor(halfway.capacity),light=rulesFor(weights.at(-1).kg)
      const last=heavy.count-1
      assert.equal(last,pb?2:4)
      for(let i=0;i<=last;i++){
        assert.ok(gymWindow(heavy,i)<gymWindow(medium,i)&&gymWindow(medium,i)<gymWindow(light,i))
        assert.ok(gymPeriod(heavy,i)<gymPeriod(light,i))
        assert.equal(shotPoints(light,gymMoves(light,last+1)[i],i),100)
        assert.ok(gymWindow(light,i)<=.27)
      }
      const decline=rules=>gymGreenMs(rules,0)-gymGreenMs(rules,last)
      assert.ok(decline(heavy)>decline(light)&&decline(light)>0)
      assert.ok(gymPeriod(heavy,0)>gymPeriod(heavy,last))
    }
  }
})

test('the server freezes lift-specific strength and validates each rep and the whole clock',()=>{
  const game={...context(),raceClass:'Herr'}
  game.state.strength={bench:{points:27250},squat:{points:75000}}
  const start=lift('bench',60)
  const {roundId,center}=play(game,{...start,gym:{...start.gym,capacity:999,window:130}})
  assert.equal(center.liftCapacity,90)
  assert.equal(game.state.round.gym.capacity,90)
  const rules=roundRules('bench',0,null,{...start.gym,capacity:center.liftCapacity})
  const moves=gymMoves(rules,3,240)
  assert.deepEqual([gymGreenMs(rules,0),gymGreenMs(rules,2)],[662,611])
  assert.equal(shotPoints(roundRules('bench',0,null,{...start.gym,capacity:60}),moves[2],2),0)
  game.gym={...defaultGym,bench:{...defaultGym.bench,window:60,gainz:200}}
  const duration=gymTime(rules,3)
  assert.throws(()=>play(game,end(roundId,moves.with(2,gymPeriod(rules,2)+1)),duration),/läsas/)
  assert.throws(()=>play(game,end(roundId,moves),duration-151),/inte klar/)
  const saved=play(game,end(roundId,moves),duration)
  assert.equal(saved.result.record,true)
  assert.equal(saved.result.hits,3)
  assert.equal(saved.center.bests.bench.value,60)
  assert.equal(saved.center.energy,50)
  assert.equal(saved.center.strength.bench.points,27250)
  assert.throws(()=>play(game,lift('bench',92.5)),/upplåst/)
})

test('five training lifts improve control in that lift only, with unchanged costs and credit',()=>{
  for(const mode of totalLifts){
    const game=context()
    const kg=strengthLoads(mode,'Öppen')[0].kg
    const {roundId}=play(game,lift(mode,kg,false))
    const rules=roundRules(mode,0,null,game.state.round.gym)
    const saved=play(game,end(roundId,gymMoves(rules,5)),gymTime(rules,5))
    assert.equal(saved.result.hits,5)
    assert.equal(saved.result.score,500)
    assert.equal(saved.center.energy,45)
    assert.equal(saved.center.strength[mode].points,100)
    assert.equal(saved.center.gainz[mode],5)
    assert.equal(saved.center.bests[mode],undefined)
    for(const other of totalLifts.filter(id=>id!==mode)){
      assert.equal(strengthProgress(other,saved.center).capacity,strengthLoads(other,'Öppen')[0].kg)
    }
    play(game,lift(mode,kg,false))
    const trained=roundRules(mode,0,null,game.state.round.gym)
    assert.ok(gymGreenMs(trained,4)>gymGreenMs(rules,4))
  }
})

test('lifts already started without a capacity snapshot keep their fixed timing',()=>{
  const game=context()
  game.state.round={id:'old',mode:'bench',tier:0,start:0,energy:0,gym:{kg:10,pb:true,window:100}}
  assert.equal(play(game,end('old',[2200,2200,2200]),8400).result.record,true)
  game.state.round={id:'old-pull',mode:'pullup',tier:0,start:0,energy:0,gym:{kg:5,pb:true,window:100}}
  const rules=roundRules('pullup',0,null,game.state.round.gym)
  assert.equal(gymPeriod(rules,2),2800)
  assert.equal(gymWindow(rules,2),gymWindow(rules,0))
  assert.equal(play(game,end('old-pull',[1624,1624,1930]),8400).result.record,true)
})

test('weighted PBs use saved pulling strength and keep the streak, total and rewards separate',()=>{
  const game={...context(),raceClass:'Herr'}
  game.state.strength={pullup:{points:14000},bench:{points:75000}}
  game.state.bests={pullup:{value:15},weighted:{value:7.5},bench:{value:40},squat:{value:80},deadlift:{value:90}}
  Object.assign(game.state,{extras:{pullup:'straps-3'},owned:['straps-3']})
  const start=lift('pullup',10)
  const {roundId,center}=play(game,{...start,gym:{...start.gym,capacity:999,window:130,endurance:99}})
  assert.equal(center.liftCapacity,20)
  assert.equal(center.pullupEndurance,undefined)
  const rules=roundRules('pullup',0,'straps-3',game.state.round.gym)
  assert.equal(rules.loadRatio,.5)
  assert.deepEqual([gymGreenMs(rules,0),gymGreenMs(rules,2)],[1057,1014])
  const nearMax=roundRules('pullup',0,null,{...start.gym,capacity:10})
  assert.deepEqual([gymGreenMs(nearMax,0),gymGreenMs(nearMax,2)],[630,480])
  const moves=gymMoves(rules,3,400)
  assert.equal(shotPoints(nearMax,moves[2],2),0)
  const duration=gymTime(rules,3)
  game.gym={...defaultGym,pullup:{...defaultGym.pullup,window:60,gainz:200}}
  assert.throws(()=>play(game,end(roundId,moves.slice(1)),duration),/läsas/)
  assert.throws(()=>play(game,end(roundId,moves),duration-151),/inte klar/)
  const saved=play(game,end(roundId,moves),duration)
  assert.equal(saved.result.record,true)
  assert.equal(saved.result.previous,7.5)
  assert.equal(saved.result.total,undefined)
  assert.equal(saved.center.bests.weighted.value,10)
  assert.equal(saved.center.bests.pullup.value,15)
  assert.equal(saved.center.energy,50)
  assert.equal(saved.center.strength.pullup.points,14000)
  assert.deepEqual(saved.center.gainz,{})
  assert.throws(()=>play(game,lift('pullup',22.5)),/upplåst/)
})

test('a weighted training set helps the next set without changing bodyweight timing rules',()=>{
  const game={...context(),raceClass:'Herr'}
  game.state.strength={pullup:{points:6000}}
  const start=lift('pullup',10,false)
  const {roundId}=play(game,start)
  const rules=roundRules('pullup',0,null,game.state.round.gym)
  assert.equal(rules.count,5)
  const saved=play(game,end(roundId,gymMoves(rules,5)),gymTime(rules,5))
  assert.equal(saved.center.energy,45)
  assert.equal(saved.center.gainz.pullup,5)
  assert.equal(saved.center.strength.pullup.points,6100)
  assert.equal(saved.center.bests.weighted,undefined)
  play(game,start)
  assert.ok(gymGreenMs(roundRules('pullup',0,null,game.state.round.gym),4)>gymGreenMs(rules,4))
  for(const pb of [false,true]){
    const {center}=play(game,lift('pullup',0,pb))
    assert.equal(center.liftCapacity,undefined)
    const set=game.state.round.gym
    const preview=roundRules('pullup',0,null,{...set,capacity:10})
    assert.equal(preview.loadRatio,undefined)
    assert.equal(!!preview.streak,pb)
    assert.deepEqual(preview,roundRules('pullup',0,null,set))
  }
})
function pushups(gainz=0,bench=0,through=1){
  const game=context()
  Object.assign(game.state,{gainz:{pushup:gainz},strength:{bench:{points:bench}},levelRewards:{through}})
  const {roundId,center}=play(game,{...lift('pushup',0),gym:{kg:0,pb:true,endurance:999,window:130}})
  const rules=roundRules('pushup',0,null,game.state.round.gym)
  assert.equal(center.pushupEndurance,rules.endurance)
  assert.equal(center.pullupEndurance,undefined)
  assert.ok(rules.endurance<999)
  return {game,roundId,rules}
}

test('push-ups have a longer steady start with practice, pressing strength and career level',()=>{
  const first=pushups().rules,trained=pushups(500,18500,87).rules
  assert.equal(first.steady,3)
  assert.equal(trained.steady,17)
  for(const rules of [first,trained,pushups(225).rules,pushups(0,4500).rules,pushups(0,0,76).rules]){
    assert.equal(rules.hold,false)
    if(rules!==first)assert.ok(rules.steady>first.steady)
    for(let i=0;i<rules.steady;i++){
      assert.equal(gymPeriod(rules,i),rules.period)
      assert.equal(gymGreenMs(rules,i),406)
    }
    for(let i=rules.steady;i<streakLimit;i++){
      assert.ok(gymWindow(rules,i)<gymWindow(rules,i-1))
      assert.ok(gymPeriod(rules,i)<=gymPeriod(rules,i-1))
    }
    assert.ok(gymPeriod(rules,60)<gymPeriod(rules,30))
  }
  assert.deepEqual([first,trained].map(r=>gymGreenMs(r,14)),[69,406])
  assert.deepEqual([first,trained].map(r=>gymGreenMs(r,39)),[38,216])
})

test('push-up streaks use a server clock and stay separate from land scores, weighted PBs and Gymtotalen',()=>{
  const {game,roundId,rules}=pushups(500,18500,87)
  game.state.bests={pullup:{value:40},weighted:{value:15},bench:{value:100},squat:{value:130},deadlift:{value:180}}
  game.state.records={'pushup-0':580}
  const moves=[...gymMoves(rules,52,55),null]
  const time=gymTime(rules,moves.length)
  assert.throws(()=>play(game,end(roundId,[null,870]),time),/första missen/)
  assert.throws(()=>play(game,end(roundId,moves),time-151),/inte klar/)
  assert.throws(()=>play(game,end(roundId,[1451]),time),/läsas/)
  assert.throws(()=>play(game,lift('pushup',2.5)),/utan vikt/)
  assert.throws(()=>play(game,lift('pushup',0,false)),/utan vikt/)
  const {center,result}=play(game,end(roundId,moves),time)
  assert.equal(result.record,true)
  assert.equal(result.total,undefined)
  assert.equal(center.bests.pushup.value,52)
  assert.equal(center.bests.pullup.value,40)
  assert.equal(center.bests.weighted.value,15)
  assert.equal(center.records['pushup-0'],580)
  assert.equal(center.energy,50)
  assert.equal(center.gainz.pushup,500)
  assert.equal(play(game,end(roundId,[])).result.hits,52)
  const training=play(game,{action:'round-start',mode:'pushup',tier:0,limit:5})
  const after=play(game,end(training.roundId,Array(6).fill(1320)),13200)
  assert.equal(after.center.records['pushup-0'],600)
  assert.equal(after.center.bests.pushup.value,52)
  assert.equal(after.center.energy,45)
  assert.ok(after.center.pushupEndurance>center.pushupEndurance)
  assert.deepEqual(gymView(game.state).pushup.recent.map(p=>p.slice(1)),[[6,6,6,false,false],[52,52,53,true,true]])
})

function chinStart(level,points,overrides={}){
  const game={...context(),raceClass:'Herr',...overrides}
  game.state.levelRewards={through:level,energy:0,coins:0}
  game.state.strength={pullup:{points}}
  const start=lift('pullup',0)
  const {roundId,center}=play(game,{...start,gym:{...start.gym,endurance:999,window:130}})
  assert.equal(center.pullupEndurance,game.state.round.gym.endurance)
  assert.notEqual(center.pullupEndurance,999)
  const rules=roundRules('pullup',0,null,{...start.gym,window:center.gym.pullup.window,endurance:center.pullupEndurance})
  return {game,roundId,rules}
}

test('pull-up fatigue ramps past 30 and slows with career level and earned pull strength',()=>{
  const youth=chinStart(1,0).rules,junior=chinStart(50,6000).rules
  const novice=chinStart(76,0).rules,senior=chinStart(76,24000).rules
  for(const rules of [youth,junior,novice,senior]){
    assert.equal(gymPeriod(rules,0),2800)
    assert.equal(gymWindow(rules,0),.136)
    for(let i=1;i<=60;i++){
      assert.ok(gymWindow(rules,i)<gymWindow(rules,i-1))
      assert.ok(gymPeriod(rules,i)<gymPeriod(rules,i-1))
    }
    assert.ok(gymWindow(rules,100)*gymPeriod(rules,100)*2>33)
  }
  for(const slower of [youth,novice,chinStart(50,24000).rules]){
    assert.ok(gymPeriod(senior,30)>gymPeriod(slower,30))
    assert.ok(gymWindow(senior,30)>gymWindow(slower,30))
  }
  // Same release error for every avatar. Better timing can beat these ranges.
  const reps=rules=>gymMoves(rules,80,90).findIndex((ms,i)=>!shotPoints(rules,ms,i))
  assert.ok(reps(youth)>=5&&reps(youth)<=9)
  assert.ok(reps(junior)>reps(youth)&&reps(junior)<reps(senior))
  assert.ok(reps(senior)>=40&&reps(senior)<=50)
  assert.ok(reps(novice)<reps(senior))
  assert.equal(chinStart(50,24000,{levels:{career:{junior:8,senior:50}}}).rules.endurance,senior.endurance)
})

test('a saved 30 can be beaten, with the original timing even if balance changes mid-series',()=>{
  const {game,roundId,rules}=chinStart(76,24000)
  game.state.bests.pullup={value:30,at:1}
  game.gym={...defaultGym,pullup:{...defaultGym.pullup,window:60,gainz:200}}
  const moves=gymMoves(rules,51,75)
  const duration=gymTime(rules,moves.length)
  assert.throws(()=>play(game,end(roundId,moves),duration-151),/inte klar/)
  assert.throws(()=>play(game,end(roundId,moves.with(-1,gymPeriod(rules,50)+1)),duration),/läsas/)
  const {result,center}=play(game,end(roundId,moves),duration)
  assert.equal(result.previous,30)
  assert.equal(result.hits,51)
  assert.equal(center.bests.pullup.value,51)
  assert.equal(result.energy+result.bonus,0)
  assert.equal(center.strength.pullup.points,24000)
  assert.equal(perform(game,lift('pullup',0),[1624,0]).center.bests.pullup.value,51)
})

test('a streak started before progressive timing can finish on the original clock',()=>{
  const game=context()
  game.state.round={id:'old',mode:'pullup',tier:0,start:0,energy:0,gym:{kg:0,pb:true,window:100}}
  assert.throws(()=>play(game,end('old',Array(31).fill(1624)),100000),/läsas/)
  assert.equal(play(game,end('old',Array(30).fill(1624)),84000).result.hits,30)
})

test('chins streaks end at the first missed rep and reject forged times and retries',()=>{
  const game=context()
  const start=lift('pullup',0)
  const {roundId}=play(game,start)
  const rules=roundRules('pullup',0,null,start.gym)
  assert.ok(gymWindow(rules,3)<gymWindow(rules,0))
  for(const moves of [[],[null,1624],[1624,0,1624],[1624.5],Array(streakLimit+1).fill(1624)]){
    assert.throws(()=>play(game,end(roundId,moves),100000))
  }
  const finish=end(roundId,gymMoves(rules,3))
  assert.throws(()=>play(game,finish,6000),/inte klar/)
  const {result}=play(game,{...finish,gym:{pb:true,kg:30}},8400)
  assert.equal(result.record,true)
  assert.equal(result.hits,3)
  assert.equal(play(game,finish,8400).next,undefined)
  assert.equal(gymView(game.state).pullup.count,1)
  assert.equal(perform(game,start,[...gymMoves(rules,2),null]).result.record,false)
  assert.equal(perform(game,start,gymMoves(rules,streakLimit)).result.record,true)
  for(let i=0;i<50;i++)perform(game,start,[0])
  const {pullup}=gymView(game.state)
  assert.equal(pullup.count,53)
  assert.equal(pullup.best,streakLimit)
  assert.equal(pullup.recent.length,gymHistoryLimit)
  assert.equal(game.state.gainz,undefined)
})
