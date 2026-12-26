import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,presets } from '../shared/legends-player.js'
import { defaultSpecial,parts,skillCurve,specialError,specialRules,strokes } from '../shared/legends-special.js'
import { distances,raceSkills,strokeSavings,swimRace,trainingTime,trialPace } from '../shared/legends-km-engine.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { openingLab,simulateCareers } from '../src/legends-career-simulation.js'

const ren={...initial,...presets[1],raceClass:'Herr',favoriteStroke:'breaststroke'}
const dose=level=>Object.fromEntries(parts.map(id=>[id,(level-1)*100/parts.length]))
const athlete=(level,curve={})=>careerProgress({special:Object.fromEntries(strokes.map(id=>[id,dose(level)]))},
  {strokeCurve:{...defaultSpecial.curve,...curve}})
const breast=progress=>trainingTime('breaststroke',50,25,ren,progress)

test('50 m short course benchmarks with the new speed bonuses off isolate practice and taper past level 50',()=>{
  const speed={focus:0,gym:0,land:0,transfer:0}
  for(const [level,saved] of [[1,0],[5,70],[10,130],[20,200],[30,240],[50,280],[500,300]]){
    assert.deepEqual(breast(athlete(level,{speed})),{baseline:3565,current:3565-saved,saved})
  }
  assert.deepEqual(strokeSavings(ren,athlete(10,{speed})),{freestyle:108,breaststroke:130,backstroke:117,butterfly:113})
  assert.ok(breast(athlete(60,{speed})).saved>280)
  let slope=1
  for(let n=1;n<2200;n++){
    const step=skillCurve(n)-skillCurve(n-1)
    assert.ok(step>=0&&step<=slope+1e-12&&skillCurve(n)<=1)
    slope=step
  }
})

test('clock comparison agrees with actual splits at every distance, with ordinary skills held fixed',()=>{
  for(const model of [ren,{...initial,...presets[2],raceClass:'Dam',favoriteStroke:'medley'}]){
    const state={played:{turn:1200,jump:2800},real:{distance:3600,sprint:800},special:athlete(10).special}
    const progress=careerProgress(state)
    for(const stroke of strokes)for(const pool of [25,50])for(const distance of distances[stroke]){
      const event={stroke,distance,relay:false}
      const without={...progress,special:{...progress.special,[stroke]:undefined}}
      const {baseline,current,saved}=trainingTime(stroke,distance,pool,model,progress)
      assert.equal(baseline,trialPace(event,pool,model,without,'even').total)
      assert.equal(current,trialPace(event,pool,model,progress,'even').total)
      assert.ok(saved>0&&saved===baseline-current)
      assert.ok(trainingTime(stroke,distance,pool,model,athlete(20)).saved>=trainingTime(stroke,distance,pool,model,athlete(10)).saved)
    }
  }
})

test('the studio controls timing separately from earned points and per stroke',()=>{
  const base=athlete(10),half=athlete(10,{breaststroke:50}),slow=athlete(10,{pace:50})
  assert.equal(breast(half).saved,407)
  assert.equal(breast(base).saved,661)
  assert.equal(breast(athlete(10,{breaststroke:0})).saved,0)
  assert.deepEqual(half.special,base.special)
  assert.equal(half.xp,base.xp)
  for(const id of strokes){
    if(id!=='breaststroke')assert.equal(strokeSavings(ren,half)[id],strokeSavings(ren,base)[id])
    assert.ok(strokeSavings(ren,slow)[id]<strokeSavings(ren,base)[id])
  }
  assert.ok(breast(athlete(10,{pace:150})).saved>breast(base).saved)
  const simulation=curve=>simulateCareers({...openingLab,code:'50-breaststroke'},{
    ...defaultSpecial,curve:{...defaultSpecial.curve,...curve}
  }).lanes[0][1]
  assert.ok(simulation({}).total<simulation({breaststroke:0}).total)
})

test('the same curve follows each stroke in medley and each swimmer in a relay',()=>{
  const runner=p=>({model:ren,skills:raceSkills(p)})
  const fast=runner(athlete(10)),off=runner(athlete(10,{breaststroke:0}))
  const swim=(team,relay)=>swimRace({stroke:relay?'breaststroke':'medley',distance:relay?50:100,relay},25,team,()=>.5)
  const first=swim([fast],false),other=swim([off],false)
  assert.deepEqual(first.reactions,other.reactions)
  assert.deepEqual(first.times.map((t,i)=>t<other.times[i]),[false,false,true,false])
  const all=swim([fast,fast,fast,fast],true),one=swim([fast,off,fast,fast],true)
  assert.equal(one.total-all.total,breast(athlete(10)).saved)
  assert.deepEqual(one.times.slice(4),all.times.slice(4))
})

test('published price lists survive the upgrade, invalid curves are rejected',()=>{
  const {curve,favorite,...prices}=defaultSpecial
  const older={...prices,trial:{energy:8,gainz:7}}
  assert.deepEqual(specialRules(older),{...older,favorite,curve})
  const custom={...older,favorite:{bonus:36,changes:0}}
  assert.deepEqual(specialRules(custom),{...custom,curve})
  for(const invalid of [null,[],{pace:100},{...curve,extra:1},{...curve,pace:151},{...curve,pace:49},
    {...curve,pace:'100'},{...curve,backstroke:-1},{...curve,butterfly:2.5},{...curve,freestyle:126}])
    assert.ok(specialError({...custom,curve:invalid}))
})
