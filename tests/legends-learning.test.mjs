import test from 'node:test'
import assert from 'node:assert/strict'
import { trainingAction,sprintTraining,roundRules } from '../shared/legends-training.js'
import { defaultSpecial,trainStroke,strokeReceipt,swimBenefit } from '../shared/legends-special.js'
import { initial } from '../shared/legends-player.js'
import { coachPlan } from '../shared/legends-coach-plan.js'
import { breakoutRules } from '../shared/legends-rhythm.js'
import { turnRules } from '../shared/legends-turn.js'
import { techniqueLog,myLessons } from '../server/legends-learning.js'
import { acceptCardOffer,cardOffer,cardResult } from '../server/legends-card-actions.js'
import { dayStories } from '../src/legends-day.js'
import { careerProgress } from '../src/legends-graphics/development.js'

const stroke='breaststroke'
const key=part=>stroke+'/'+part
const context=(...parts)=>({
  state:{week:'2026-12-28',techniqueMemory:Object.fromEntries(parts.map(part=>[key(part),{
    from:'private-peer',at:10,automatic:true,uses:[]}]))},
  week:{swim:{earned:150},dryland:{earned:0},strength:{earned:0}},points:0,revision:0,favoriteStroke:stroke,
})
const view=ctx=>trainingAction(ctx,{action:'center'}).center
const saved=(ctx,data)=>({...ctx,state:data.next,revision:data.center.revision})

test('Only the first three matching paid workouts receive 10% of base in that exercise, once per revision',()=>{
  let ctx=context('kick')
  const before=structuredClone(ctx)
  const original=ctx
  assert.deepEqual(view(ctx).techniquePasses,{'breaststroke/kick':3})
  assert.doesNotMatch(JSON.stringify(view(ctx)),/private-peer|techniqueMemory/)
  const log=[]
  function train(part,style=stroke){
    const roundId=String(ctx.revision)
    const opened=trainingAction(ctx,{action:'special-start',part,stroke:style,revision:ctx.revision,price:defaultSpecial[part]},100,roundId)
    assert.deepEqual(opened.next.techniqueMemory,ctx.state.techniqueMemory)
    const next=saved(ctx,opened)
    const finish={action:'special-end',roundId,moves:[100,200,300],revision:next.revision,lesson:{extra:999}}
    assert.throws(()=>trainingAction(next,finish,150))
    const done=trainingAction(next,finish,5000)
    ctx=saved(next,done)
    const retry=trainingAction(ctx,finish,6000)
    assert.equal(retry.next,undefined)
    assert.deepEqual(retry.result,done.result)
    log.push(done.result.lesson)
    return done
  }
  train('kick','freestyle')
  train('turn')
  assert.equal(techniqueLog(ctx.state.techniqueMemory)[0].remaining,3)
  for(let i=1;i<=4;i++){
    const done=train('kick')
    assert.equal(done.center.special[stroke].kick,i*12+Math.min(i,3))
    assert.equal(done.result.strokeBonus,2)
    assert.equal(done.center.gainz.jump,(i+1)*10)
    const progress=careerProgress({played:done.center.gainz,special:done.center.special})
    assert.equal(progress.xp,Math.round(progress.gainz*.6))
  }
  assert.deepEqual(log,[undefined,undefined,{extra:1,remaining:2},{extra:1,remaining:1},{extra:1,remaining:0},undefined])
  assert.deepEqual(original,before)
  const lessons=techniqueLog(ctx.state.techniqueMemory,()=> 'Ebba')
  assert.equal(lessons.length,1)
  assert.deepEqual(lessons[0].uses,Array(3).fill({kind:'special',base:10,extra:1,at:5000}))
  assert.equal(lessons[0].remaining,0)
  const withoutBonus={[stroke]:{...ctx.state.special[stroke],kick:48}}
  assert.ok(swimBenefit(ctx.state.special,stroke,50,25)>swimBenefit(withoutBonus,stroke,50,25))
  assert.equal(swimBenefit(ctx.state.special,'backstroke',50,25),0)
  assert.match(dayStories({lessons})[0].text,/bröstbenspark från Ebba/)
  assert.doesNotMatch(JSON.stringify(lessons),/private-peer/)
})

test('A tap on the avatar card applies the quoted lesson and Min dag uses Stockholm dates for the receipts',()=>{
  const wallet=context('kick','start','turn','under','timing')
  const progress=careerProgress()
  const offer=cardOffer({wallet},progress,{...initial,favoriteStroke:stroke},null,undefined,'2026-12-29')
  const {day,revision,coach}=offer.quick
  const body={action:'card-train',size:'all',day,revision,...coach.all}
  const next=acceptCardOffer(offer,{...body,lessonBonus:999})
  const result=cardResult(body,{offer,progress,state:wallet.state},{state:next,progress:careerProgress({played:next.gainz,special:next.special})})
  const lessons=techniqueLog(next.techniqueMemory,()=> 'Ebba')
  const total=lessons.flatMap(l=>l.uses).reduce((sum,use)=>sum+use.extra,0)
  assert.ok(total>0)
  assert.equal(result.lessonBonus,total)
  assert.equal(result.lessonBonus,coach.all.lessonBonus)
  assert.equal(result.gainz,coach.all.gainz)
  const before=wallet.state.techniqueMemory
  assert.ok(techniqueLog(before).every(l=>l.remaining===3))
  const memory=structuredClone(next.techniqueMemory)
  const use=memory[key(lessons.find(l=>l.uses.length).part)].uses[0]
  use.at=Date.parse('2026-12-29T23:00:00Z')
  const receipt=list=>list.find(l=>l.uses[0]?.at===use.at)
  const today=receipt(myLessons(memory,{lessons},'2026-12-30'))
  assert.equal(today.earnedToday,use.extra)
  assert.equal(today.peer,'Ebba')
  assert.equal(today.remaining,2)
  const older=receipt(myLessons(memory,undefined,'2026-12-29'))
  assert.equal(older.earnedToday,undefined)
  assert.equal(older.peer,undefined)
})

test('A coach plan consumes one pass per matching exercise even with multiple sets. Previews never spend a pass',()=>{
  const ctx=context('kick','start')
  const input={budget:120,focus:'swim',stroke}
  const preview=coachPlan(view(ctx),input)
  const other=coachPlan(view(context()),input)
  const body={action:'coach-train',revision:0,...input}
  assert.throws(()=>trainingAction(ctx,{...body,quote:other.quote}),{status:409})
  assert.equal(ctx.state.techniqueMemory[key('kick')].uses.length,0)
  const done=trainingAction(ctx,{...body,quote:preview.quote},8000)
  assert.deepEqual(done.plan,preview)
  for(const {part,gainz,lessonBonus,sets} of preview.lines){
    if(['start','kick'].includes(part)){
      assert.ok(sets>1)
      assert.equal(lessonBonus,gainz/10)
      assert.deepEqual(done.next.techniqueMemory[key(part)].uses,[{at:8000,kind:'coach',base:gainz,extra:gainz/10}])
      assert.equal(done.center.techniquePasses[key(part)],2)
    }else assert.equal(lessonBonus,undefined)
  }
  assert.throws(()=>trainingAction(saved(ctx,done),{...body,quote:preview.quote}),{status:409})
})

test('Free turns and breakouts do not consume lessons. A paid 3D drill credits fractional Gainz only once',()=>{
  let ctx=context('under','turn')
  for(const part of ['turn','under'])for(const limit of [0,5]){
    const roundId=part+limit
    const turn=part==='turn'
    const opened=trainingAction(ctx,{action:'round-start',mode:turn?'turn':'fifteen',tier:0,
      [turn?'turn':'breakout']:{stroke,calm:false},limit,revision:ctx.revision},100,roundId)
    ctx=saved(ctx,opened)
    const moves=turn?turnRules(roundRules('turn',0),stroke,false).steps.map(({period,target})=>Math.round(period*target)):
      breakoutRules(stroke,false).targets
    const finish={action:'round-end',roundId,moves,revision:ctx.revision}
    const done=trainingAction(ctx,finish,8000)
    ctx=saved(ctx,done)
    assert.deepEqual(done.result.lesson,limit?{extra:.5,remaining:2}:undefined)
    assert.equal(ctx.state.techniqueMemory[key(part)].uses.length,limit?1:0)
    assert.equal(trainingAction(ctx,finish,9000).next,undefined)
    if(limit)assert.equal(ctx.state.special[stroke][part],(turn?0:done.result.energy+done.result.bonus)+.5)
  }
})

test('Interrupted sprints keep the start bonus. Paid starts and test races use separate counters',()=>{
  const ctx=context('start','timing')
  const opened=trainingAction(ctx,{action:'special-start',part:'start',sprint:true,stroke,price:defaultSpecial.start,revision:0},0,'s')
  const attempt={stroke,id:'s'}
  const paid=saved(ctx,opened)
  const interrupted=sprintTraining(paid,attempt,500)
  assert.equal(interrupted.result.skipped,true)
  assert.deepEqual(interrupted.next.techniqueMemory,ctx.state.techniqueMemory)
  const finished=sprintTraining(paid,attempt,6000)
  assert.deepEqual(finished.result.lesson,{extra:.5,remaining:2})
  const receipt=strokeReceipt(finished.next,stroke,defaultSpecial.trial)
  const next=trainStroke(finished.next,finished.center,defaultSpecial.trial,stroke,'trial',7000)
  assert.equal(next.techniqueMemory[key('start')].uses[0].kind,'sprint')
  assert.equal(next.techniqueMemory[key('timing')].uses[0].extra,receipt.lesson.extra)
  assert.equal(next.techniqueMemory[key('timing')].uses[0].at,7000)
})
