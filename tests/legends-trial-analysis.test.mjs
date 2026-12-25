import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../shared/legends-player.js'
import { analyseTrial,simulateTap,tapText,gapText } from '../shared/legends-trial-analysis.js'
import { beginTrial,finishTrial,trialEvents,trialKey,trialScore } from '../shared/legends-trials.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { trialClip,trialHeat } from '../src/legends-arena/trial.js'
import { raceFromHeat,chaptersFor,laneTime,lengthAt } from '../src/legends-arena/race.js'

const event={stroke:'freestyle',distance:100,relay:false}
const person={model:initial,nickname:'Nova'}
const pb={times:[1422,1592,1602,1624],reactions:[83],moves:[240,0,-25,62],total:6240}
const row={times:[1410,1597,1632,1619],reactions:[71],moves:[120,62,400,0],total:6258}
const sum=items=>items.reduce((s,m)=>s+m.delta,0)

test('moment deltas reconcile with the finish while the turn affects only the next length',()=>{
  const {moments,walls,focus,drill}=analyseTrial(row,pb,25)
  assert.deepEqual(moments.map(m=>m.delta),[-12,5,30,-5,0])
  assert.deepEqual(walls.map(m=>m.delta),[-12,-7,23,18])
  assert.equal(sum(moments),row.total-pb.total)
  assert.equal(drill,'turn')
  assert.deepEqual(focus,{index:2,move:400,reference:-25,difference:30,potential:32})
  const original=structuredClone(row)
  const preview=simulateTap(row,focus)
  assert.deepEqual(preview.times,[1410,1597,1602,1619])
  assert.equal(preview.total,6228)
  assert.deepEqual(preview.moves,[120,62,-25,0])
  assert.equal(sum(analyseTrial(preview,pb,25).moments),-12)
  assert.deepEqual(row,original)
  assert.equal(tapText(-25,2),'25 ms före väggen')
  assert.equal(gapText(-12),'−0,12 s')
})

test('old and KM splits include the actual reaction, with no invented tap comparison',()=>{
  const {moves,...old}=pb
  for(const [a,b] of [[row,old],[{...old,km:true},row],[old,old]]){
    const analysis=analyseTrial(a,b,25)
    assert.equal(analysis.detailed,false)
    assert.deepEqual(analysis.moments.map(m=>m.kind),['start','length','length','length','length'])
    assert.equal(analysis.moments[1].delta,0)
    assert.equal(sum(analysis.moments),a.total-b.total)
  }
  const first=analyseTrial(old,null,25)
  assert.equal(first.focus,null)
  assert.ok(first.walls.every(w=>w.delta===null))
  assert.equal(first.drill,'glide')
  const clip=trialClip(first.walls[0],old,null,25)
  assert.equal(clip.offset,0)
  assert.deepEqual(clip.chapters.map(c=>c[1]),['Inför väggen','Väggen','Frånskjut'])
  assert.equal(analyseTrial(old,row,25).drill,'launch')
  assert.equal(analyseTrial(row,old,25).focus.difference,null)
})

test('first swim, missed cues, perfect timing and different avatar skills give attainable suggestions',()=>{
  const base={times:[3142],reactions:[87]}
  const solo=moves=>({...trialScore({base},moves),moves})
  const missed=solo([null])
  const first=analyseTrial(missed,null,50)
  assert.equal(first.drill,'launch')
  assert.equal(first.focus.potential,66)
  assert.equal(first.walls[0].kind,'finish')
  const perfect=solo([0])
  assert.deepEqual(simulateTap(missed,first.focus),{...perfect,moves:[120]})
  assert.equal(analyseTrial(perfect,null,50).drill,'fifteen')
  const other=solo([120])
  other.total-=18;other.times[0]-=18;other.reactions[0]-=3
  const tiedTaps=analyseTrial(perfect,other,50)
  assert.deepEqual(tiedTaps.moments.map(m=>m.delta),[3,15])
  assert.equal(tiedTaps.focus,null)
  assert.equal(tiedTaps.drill,'fifteen')
  const multi=analyseTrial({...row,moves:[0,0,null,0]},null,25)
  assert.equal(multi.focus.index,2)
  assert.equal(multi.focus.potential,42)
  assert.equal(analyseTrial({...row,moves:[0,0,0,0]},null,25).drill,'glide')
})

test('3D replays use original times, synchronize turns only and retain the actual tap offsets',()=>{
  const heat=trialHeat(event,25,person,row,pb)
  const race=raceFromHeat(heat)
  const [me,ghost]=race.swimmers
  const {moments,walls}=analyseTrial(row,pb,25)
  assert.equal(ghost.ghost,true)
  assert.deepEqual([me.lane,ghost.lane],[4,5])
  assert.equal(laneTime(race,ghost,30.07),30.07)
  for(const item of [moments[0],...walls]){
    const clip=trialClip(item,row,pb,25)
    if(item.kind==='start')assert.deepEqual(clip.chapters.find(c=>c[1]==='Fötterna släpper'),[.71,'Fötterna släpper'])
    const scene={...race,clip}
    assert.deepEqual(chaptersFor(scene,4),clip.chapters)
    assert.ok(clip.chapters.every(([at],i)=>at>=clip.from&&at<=clip.to&&(!i||at>=clip.chapters[i-1][0])))
    if(item.kind==='turn'){
      assert.equal(laneTime(scene,me,clip.at),me.marks[item.index-1])
      assert.equal(laneTime(scene,ghost,clip.at),ghost.marks[item.index-1])
      assert.equal(lengthAt(ghost,laneTime(scene,ghost,clip.at)),item.index)
    }else assert.equal(laneTime(scene,ghost,clip.from),clip.from)
    if(item.kind!=='finish'){
      for(const [r,label] of [[row,'Ditt tryck'],[pb,'PB-tryck']]){
        const [at]=clip.chapters.find(c=>c[1]===label)
        assert.equal(Math.round((at-clip.at)*1000),r.moves[item.index])
      }
    }
  }
  const legacy=trialClip({kind:'length',index:2,label:'50–75 m'},row,pb,25)
  assert.equal(legacy.from,30.07)
  assert.equal(legacy.to,46.39)
  assert.equal(raceFromHeat(trialHeat(event,25,person,row,null)).swimmers.length,1)
})

test('all events retain the PB at race start after a new record without nesting past races or outgrowing SQL 192',()=>{
  let state={tests:{}}
  const progress=careerProgress()
  let counter=0
  for(const pool of [25,50])for(const entry of trialEvents(pool)){
    const key=trialKey(pool,entry)
    for(let i=0;i<10;i++){
      const before=state.tests[key]?.best
      const id=String(++counter).padStart(36,'0')
      const active=beginTrial({pool,...entry},initial,progress,state,id,0)
      active.techniqueRevision=counter
      const moves=active.base.times.map((_,j)=>j?-450+i*10:650-i*10)
      state=finishTrial({...state,active},{id,moves,ghost:{total:1}},1e8,'2026-09-10')
      const {best,recent}=state.tests[key]
      assert.equal(recent.length,Math.min(8,i+1))
      assert.equal(best.id,id)
      assert.equal(best.ghost?.total,before?.total)
      assert.equal(best.ghost?.ghost,undefined)
      assert.equal(best.ghost?.id,undefined)
      const {moments,walls}=analyseTrial(best,best.ghost,pool)
      assert.equal(walls.length,entry.distance/pool)
      if(before)assert.equal(sum(moments),best.total-before.total)
    }
  }
  // JSONB prints an extra space after commas and colons.
  assert.ok(Buffer.byteLength(JSON.stringify(state).replace(/([,:])/g,'$1 '))<262144)
})
