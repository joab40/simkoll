import test from 'node:test'
import assert from 'node:assert/strict'
import { careerProgress } from '../src/legends-graphics/development.js'
import { careerRules,defaultCareer,defaultLevels,levelsError,xpForLevel } from '../shared/legends-levels.js'
import { initial,presets,avatarCategory } from '../shared/legends-player.js'
import { eventCode,trialPace,swimRace } from '../shared/legends-km-engine.js'
import { beginTrial,combinedMeets,competitionBook,finishTrial,recordsFor,stageRecords,trialEvents,withSwim } from '../shared/legends-trials.js'
import { planTour,defaultTour } from '../shared/legends-tour-season.js'
import { tourMeets,programme } from '../shared/legends-tour.js'
import { confirmRace } from '../shared/legends-competition.js'
import { lookupRecord } from '../src/legends-arena/records.js'
import { trialReplayHeat } from '../src/legends-arena/trial.js'
import { seedMeet,runMeet } from '../shared/legends-km.js'

const rules=patch=>({...defaultLevels,career:{...defaultCareer,...patch}})
const at=(level,levels=defaultLevels)=>careerProgress({goalXp:xpForLevel(level,levels)},{levels})
const model=(avatar,stroke)=>({...initial,...presets[avatar],favoriteStroke:stroke})
const event={stroke:'breaststroke',distance:50,relay:false}
const key='25-50-breaststroke'
const date='2027-01-03'

test('career boundaries are inclusive, configurable and backward compatible with XP-only publications',()=>{
  const {steps,repeat}=defaultLevels
  assert.equal(levelsError({steps,repeat}),undefined)
  assert.deepEqual(careerRules({steps,repeat}),defaultCareer)
  assert.deepEqual([1,10,11,75,76,151,300].map(n=>at(n).stage),['youth','youth','junior','junior','senior','senior','senior'])
  assert.deepEqual([xpForLevel(11),xpForLevel(76)],[1575,17825])
  assert.equal(at(20,rules({junior:21})).stage,'youth')
  assert.equal(at(50,rules({senior:50})).stage,'senior')
  for(const invalid of [{junior:1},{junior:12.5},{senior:11},{senior:160},{gap:-1},{gap:126},{qualify:99},{qualify:121},{bonus:200}]){
    assert.ok(levelsError(rules(invalid)))
  }
})

test('all 35 race clocks match the snapshot difference with equal timing, skills and strategy',()=>{
  for(const pool of [25,50])for(const e of trialEvents(pool)){
    const code=pool+'-'+eventCode(e)
    const gap=lookupRecord(code,'Dam','VR').total-lookupRecord(code,'Herr','VR').total
    for(const progress of [at(1),careerProgress({played:{jump:40000,launch:28000,turn:6500,glide:7000}})]){
      const [girls,boys]=[0,1].map(id=>trialPace(e,pool,model(id,e.stroke),progress))
      assert.equal(girls.total-boys.total,gap,code)
      assert.deepEqual(girls.reactions,boys.reactions)
      assert.equal(girls.times.reduce((a,b)=>a+b),girls.total)
      if(pool===50&&progress.level===1){
        assert.ok(girls.total>trialPace(e,25,model(0,e.stroke),progress).total,code)
        assert.ok(boys.total>trialPace(e,25,model(1,e.stroke),progress).total,code)
      }
    }
  }
  const time=(id,gap)=>trialPace(event,25,model(id,event.stroke),at(1,rules({gap}))).total
  assert.deepEqual([time(1,100),time(2,100),time(0,50),time(0,0)],[3565,3907,3736,3565])
})

test('a mixed medley relay applies each leg’s own stroke gap without changing the takeover clock',()=>{
  const race=ids=>swimRace({...event,stroke:'medley',relay:true},25,ids.map(id=>({model:model(id,'medley')})),()=>.5)
  const mixed=race([2,0,1,3]),boys=race([1,3,1,3])
  assert.deepEqual(mixed.reactions,boys.reactions)
  assert.equal(mixed.total-boys.total,301+342)
  assert.deepEqual(mixed.times.slice(4),boys.times.slice(4))
})

test('the first senior result can be slower than a junior PB. All stage bests survive replay eviction and merging',()=>{
  const swim=(total,stage)=>({total,date,stage,reactions:[71],times:[1500,total-1500]})
  let tests=withSwim({},key,swim(2990))
  const active=beginTrial({...event,pool:25,stage:'youth'},model(2,event.stroke),at(76),{tests},'first',0)
  const next=finishTrial({active,tests},{id:'first',simulate:true},0,date)
  assert.equal(next.last.result.stage,'senior')
  assert.equal(next.last.result.stagePB,'first')
  tests=next.tests
  assert.equal(tests[key].best.total,2990)
  let tour=withSwim({},key,swim(3950,'youth'))
  for(let i=0;i<11;i++)tour=withSwim(tour,key,swim(3200-i,'junior'))
  assert.ok(tour[key].recent.every(row=>row.stage==='junior'))
  const km=combinedMeets(withSwim({},key,swim(3100,'junior')),tour)
  const archive=stageRecords({tests,km},key)
  assert.equal(archive.youth.total,3950)
  assert.equal(archive.junior.total,3100)
  assert.equal(archive.senior.simulated,true)
  assert.equal(recordsFor({tests,km},key).best.total,2990)
  assert.equal(beginTrial({...event,pool:25},model(2,event.stroke),at(11),{tests,km},'two',0).stageBest,3100)
})

test('KM freezes the stage and pace at seeding, independent of later promotions',()=>{
  const p={id:'a',level:75,model:model(0,event.stroke)}
  const meet={pool:25,meet_date:date,lanes:4,status:'open',format:'direct',events:[{...event,ids:['a']}]}
  const seeded=seedMeet(meet,[p],{},rules({gap:25}))
  const result=runMeet(seeded,[{...p,level:76}],0,true,()=>.5)
  assert.equal(result.records[key].a.stage,'junior')
  assert.equal(result.lineup.a.skills.gap,25)
  assert.equal(competitionBook([result],'a')[key].best.stage,'junior')
})

test('a championship seeded before career stages keeps its original race clock',()=>{
  const p={id:'a',level:1,model:model(0,event.stroke)}
  const meet={pool:50,meet_date:date,lanes:4,status:'open',format:'direct',events:[{...event,ids:['a']}]}
  const seeded=seedMeet(meet,[p])
  const old=seeded.lineup.a
  delete old.stage
  delete old.skills.gap
  old.model.raceClass='Dam-junior'
  const result=runMeet(seeded,[p],0,true,()=>.5)
  const expected=swimRace(event,50,[{...old,legacyClock:true,skills:{gap:0}}],()=>.5)
  assert.equal(result.heats[0].entries[0].total,expected.total)
  assert.equal(result.heats[0].entries[0].stage,undefined)
  assert.ok(expected.total<swimRace(event,50,[old],()=>.5).total)
})

test('early senior qualification uses the prior PB for this course, retains the junior result and replays the seeded field',()=>{
  const meet=tourMeets.find(m=>m.pool===25&&programme(m).some(e=>eventCode(e)===eventCode(event)))
  const input={...event,meetId:meet.id,pool:25}
  const {plans}=planTour({}, {...input,events:[eventCode(event)]},meet.start,defaultTour)
  const person={model:model(2,event.stroke),nickname:'Lia'}
  function enter(level,total){
    const tests=withSwim({},key,{total,date,reactions:[73],times:[1555,total-1555]})
    const progress=at(level,rules({gap:75}))
    const active=beginTrial(input,person.model,progress,{tests,plans,tour:{today:meet.start,config:defaultTour}},'q',0)
    confirmRace(active,active.tour.terms.fee.energy,100,(_,category,id)=>{
      assert.equal(category,'Dam')
      return {total:{VR:2800,SR:3000,KJR:3310,KR:3070}[id]}
    })
    return active
  }
  const active=enter(75,3150)
  assert.equal(active.tour.terms.seniorStart,true)
  assert.deepEqual(active.tour.terms.lines,{VR:2800,SR:3000,KJR:3310,KR:3070})
  assert.equal(enter(75,3151).tour.terms.lines.KR,undefined)
  assert.equal(enter(76,3100).tour.terms.lines.KJR,undefined)
  assert.equal(enter(1,3100).tour.terms.lines.KR,undefined)
  const result=finishTrial({active,plans},{id:'q',simulate:true},0,meet.start).last.result
  assert.equal(result.award.stage,'junior')
  assert.ok(active.tour.rivals.every(r=>avatarCategory(r.avatar)==='Dam'))
  const heat=trialReplayHeat(event,25,person,result)
  assert.deepEqual(heat.lanes.slice(1).map(l=>l.times),active.tour.rivals.map(r=>r.times))
})
