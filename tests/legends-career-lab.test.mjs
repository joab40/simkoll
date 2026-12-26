import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../shared/legends-player.js'
import { defaultSpecial } from '../shared/legends-special.js'
import { eventChoices,eventCode,raceSkills,swimRace,trialPace } from '../shared/legends-km-engine.js'
import { beginTrial,finishTrial,trialScore } from '../shared/legends-trials.js'
import { strategies,trainingFocus } from '../shared/legends-pacing.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { simulateCareers,openingLab } from '../src/legends-career-simulation.js'
import { loadAt,motion,raceFromHeat,relayExample,sectionPlan } from '../src/legends-arena/race.js'
import { laneTrack,telemetry } from '../src/legends-arena/telemetry.js'
import { trialHeat } from '../src/legends-arena/trial.js'
import { skeleton } from '../src/legends-arena/skeleton.js'

const lab=delta=>simulateCareers({...openingLab,...delta})
const sum=times=>times.reduce((a,b)=>a+b,0)
const person={model:initial,nickname:'Nova'}
const event={stroke:'freestyle',distance:400,relay:false}
const progress=careerProgress({real:{distance:4000},played:{turn:1200,distance:2500}})

test('level titles remain open-ended, with no speed from titles, clothing style or goal XP',()=>{
  const veteran=careerProgress({goalXp:250*500})
  assert.equal(veteran.level,504)
  assert.equal(veteran.rank,'Legend')
  assert.equal(veteran.nextRank,undefined)
  assert.deepEqual(trialPace(event,25,initial,veteran),trialPace(event,25,{...initial,style:1},careerProgress()))
  assert.equal(trainingFocus({sprint:50}).label,'Allround')
  assert.equal(trainingFocus({sprint:5000}).label,'Sprint')
  assert.equal(trainingFocus({sprint:5000,distance:16000}).label,'Distans')
  assert.equal(trainingFocus({technique:8000,sprint:5000}).label,'Teknik')
})

test('equal XP produces different race strengths, including after Legend, on both courses',()=>{
  for(const pool of [25,50])for(const distance of [50,100,400,1500]){
    const [a,b]=lab({pool,horizon:20,code:distance+'-freestyle'}).lanes
    assert.deepEqual(a[0].times,b[0].times)
    for(const i of [4,8,12,20]){
      assert.equal(a[i].progress.xp,b[i].progress.xp)
      assert.equal(a[i].progress.xp,100*44*i)
      assert.ok(distance<=100?a[i].total<b[i].total:a[i].total>b[i].total)
      assert.ok(a[i].efforts[0].load>b[i].efforts[0].load)
    }
    const specialist=distance<=100?a:b
    assert.ok(specialist[0].total-specialist[4].total>specialist[12].total-specialist[20].total)
    assert.ok(specialist[20].total<specialist[12].total)
  }
})

test('the lab uses the active special prices, same training and same underlying race as a neutral trial',()=>{
  const config={...defaultSpecial,start:{energy:15,gainz:20}}
  const settings={...openingLab,profiles:['all','all'],plan:'finish'}
  const {lanes}=simulateCareers(settings,config)
  const [a,b]=lanes.map(rows=>rows.at(-1))
  assert.equal(a.total,b.total)
  assert.ok(a.rounds<simulateCareers(settings).lanes[0].at(-1).rounds)
  assert.equal(a.progress.xp,settings.horizon*settings.weeks*settings.budget+3*a.rounds)
  const run=beginTrial({...event,pool:25,plan:'finish'},a.swimmers[0].model,a.progress,{},'sample',0)
  assert.equal(trialScore(run,run.base.times.map((_,i)=>i?125:230)).total,a.total)
  assert.equal(lab({...settings,category:'Dam'}).lanes[0][5].total,lab(settings).lanes[1][5].total+1754)
})

test('pacing redistributes splits, survives storage and keeps a PB ghost independent of the new plan',()=>{
  const play=plan=>beginTrial({...event,pool:25,plan},initial,progress,{},'run',0)
  for(const plan of ['not-a-plan','constructor',null,{}])assert.throws(()=>play(plan),/loppstrategi/)
  assert.throws(()=>beginTrial({...event,pool:25,plan:'attack',distance:50},initial,progress,{},'x',0),/loppstrategi/)
  const active=play('attack'),even=play('even'),finish=play('finish')
  assert.ok(active.base.times[0]<even.base.times[0]&&even.base.times[0]<finish.base.times[0])
  assert.ok(active.base.times.at(-1)>even.base.times.at(-1)&&even.base.times.at(-1)>finish.base.times.at(-1))
  const next=finishTrial({active},{id:active.id,moves:active.base.times.map(()=>null)},900000,'2026-12-26')
  const retry=beginTrial({...event,pool:25,plan:'finish'},initial,progress,JSON.parse(JSON.stringify(next)),'again',0)
  const replay=raceFromHeat(trialHeat(event,25,person,retry.base,retry.ghost))
  assert.deepEqual(replay.swimmers.map(p=>p.effort.plan),['finish','attack'])
  const old={...retry.base}
  delete old.efforts
  const legacy=raceFromHeat(trialHeat(event,25,person,old)).winner
  assert.equal(loadAt(legacy,legacy.finish),0)
  assert.equal(legacy.total,retry.base.total)
})

test('all supported events keep positive complete splits with exact totals at both ends of a career',()=>{
  for(const pool of [25,50])for(const e of eventChoices(pool)){
    for(const plan of Object.keys(strategies)){
      if(e.distance<100&&plan!=='even')continue
      const {lanes}=lab({code:e.distance+'-'+e.stroke,pool,horizon:20,plan})
      const people=lanes.flatMap(rows=>[rows[0],rows.at(-1)]).map(row=>({...person,skills:raceSkills(row.progress)}))
      const score=swimRace(e,pool,e.relay?people:people.slice(1,2),()=>.5,plan)
      assert.equal(score.times.length,(e.relay?4:1)*e.distance/pool,eventCode(e))
      assert.ok(score.times.every(t=>Number.isSafeInteger(t)&&t>pool*28),eventCode(e))
      assert.equal(score.total,sum(score.times))
      assert.equal(score.efforts.length,e.relay?4:1)
      assert.ok(score.efforts.every(s=>s.load>=0&&s.load<=100))
    }
  }
})

test('in a 4 × 200 the relay clock stays continuous and each leg starts fresh in telemetry and in 3D',()=>{
  for(const pool of [25,50]){
    const race=relayExample('freestyle',200,pool)
    const tracks=race.swimmers.map(laneTrack)
    const p=race.swimmers[0]
    assert.equal(race.distance,800)
    assert.equal(sum(p.legs.map(leg=>leg.total)),p.total)
    for(const leg of p.legs){
      assert.equal(loadAt(leg,0),0)
      const late=leg.marks.length-1
      assert.ok(sectionPlan(leg,late).from<sectionPlan(leg,1).from)
      const t=leg.finish-4
      const frame=motion(leg,t)
      assert.ok(frame.fatigue>0&&frame.effort>0)
      assert.ok(frame.settings.legs<motion({...leg,effort:null},t).settings.legs)
      assert.ok(Number.isFinite(skeleton(leg,t).center.y))
      const data=time=>telemetry(race,tracks,time).rows[0].fatigue
      assert.equal(data(leg.start),0)
      assert.equal(data(leg.start+t),Math.round(100*frame.fatigue))
      if(leg.exchange)assert.ok(data(leg.start-.01)>0)
    }
  }
})
