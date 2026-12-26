import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultSpecial, favoriteRate, specialRules, specialError, totalStroke, trainStroke, trainingPrice } from '../shared/legends-special.js'
import { trainingAction,sprintTraining } from '../shared/legends-training.js'
import { coachPlan } from '../shared/legends-coach-plan.js'
import { raceRates,settleRace } from '../shared/legends-competition.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { demoWeek } from '../src/legends-demo.js'

const context={state:{week:'2026-03-23'},week:demoWeek,points:10,revision:0,favoriteStroke:'breaststroke'}
const options=(bonus,changes)=>({...defaultSpecial,favorite:{bonus,changes}})
const center=ctx=>trainingAction(ctx,{action:'center'}).center
const update=(ctx,data)=>({...ctx,state:data.next,revision:data.center.revision,favoriteStroke:data.center.favoriteStroke})
const change=(ctx,stroke,now)=>trainingAction(ctx,{action:'special-change',revision:ctx.revision,stroke},now)

test('older studios preserve prices and default to 20 percent and one weekly change',()=>{
  const {favorite,...legacy}=defaultSpecial
  legacy.start={energy:3,gainz:7}
  assert.deepEqual(specialRules(legacy),{...legacy,favorite:{bonus:20,changes:1}})
  for(const settings of [options(-1,1),options(101,2),options(2.5,1),options(20,1.5),options(10,8),
    {...legacy,favorite:null},{...legacy,bonus:1},{...legacy,favorite:{...favorite,extra:true}}])assert.ok(specialError(settings))
  assert.equal(specialError(options(0,0)),undefined)
  assert.equal(specialError(options(100,7)),undefined)
  assert.equal(favoriteRate('medley','freestyle',options(25,2)),6.25)
})

test('weekly changes follow Stockholm Mondays across daylight saving and never reset a stroke, goal, remainder or PB',()=>{
  const sunday=Date.parse('2026-03-29T21:59:59.999Z')
  const state={...context.state,special:{breaststroke:{under:99},backstroke:{turn:15}},
    strokeRemainders:{breaststroke:300},gainz:{turn:15},bests:{turn:{value:300}},strokeGoals:{breaststroke:{time:3200}}}
  const before=structuredClone(state)
  const ctx={...context,state}
  for(const id of ['breaststroke','constructor','crawl',null])assert.throws(()=>change(ctx,id,sunday),{status:400})
  const first=change(ctx,'backstroke',sunday)
  assert.deepEqual(first.center.favoriteStatus,{left:0,used:1,reset:'2026-03-30'})
  assert.deepEqual(first.next,{...before,favoriteChanges:{week:'2026-03-23',count:1}})
  assert.deepEqual(state,before)
  const saved=update(ctx,first)
  assert.throws(()=>change(saved,'butterfly',sunday),{status:409})
  const second=change(saved,'breaststroke',sunday+1)
  assert.deepEqual(second.next,{...before,favoriteChanges:{week:'2026-03-30',count:1}})
  assert.equal(second.center.energy,first.center.energy)
  assert.equal(second.center.favoriteStroke,'breaststroke')
  assert.throws(()=>change({...ctx,special:options(20,0)},'backstroke',sunday),{status:409})
  assert.equal(change({...saved,special:options(10,2)},'medley',sunday).center.favoriteStatus.left,0)
  assert.equal(change({...ctx,favoriteStroke:undefined},'medley',sunday).center.favoriteStatus.left,1)
})

test('a started drill keeps its server offer, gains 6 in the stroke and pays only 3 XP once',()=>{
  const body={action:'special-start',part:'start',stroke:'breaststroke',revision:0,price:{...defaultSpecial.start,rate:100}}
  const opened=trainingAction(context,body,0,'id')
  const ctx={...update(context,opened),favoriteStroke:'butterfly',special:options(0,0)}
  const finish={action:'special-end',roundId:'id',moves:[100,200,300],revision:1}
  const done=trainingAction(ctx,finish,10000)
  assert.equal(done.center.special.breaststroke.start,6)
  assert.equal(done.result.strokeBonus,1)
  assert.equal(done.center.energy,45)
  assert.equal(done.center.gainz.launch,5)
  assert.equal(careerProgress({played:done.center.gainz,special:done.center.special}).xp,3)
  const retry=trainingAction(update(ctx,done),finish,20000)
  assert.equal(retry.next,undefined)
  assert.deepEqual(retry.result,done.result)
  const sprint=trainingAction(context,{...body,sprint:true},0,'sprint')
  assert.equal(sprintTraining(update(context,sprint),{id:'sprint',stroke:body.stroke},3000).result.strokeBonus,1)
  assert.equal(trainingPrice(defaultSpecial,'trial',null,0,body.stroke,body.stroke),null)
})

test('medley and odd prices carry subpoints by stroke across sessions and changes',()=>{
  let state=context.state
  function train(favorite,stroke){
    const price=trainingPrice(defaultSpecial,'trial',defaultSpecial.trial,50,favorite,stroke)
    state=trainStroke(state,center({...context,state}),price,stroke,'trial')
  }
  for(let i=0;i<3;i++)train('medley','freestyle')
  train('medley','butterfly')
  train('backstroke','freestyle')
  assert.equal(totalStroke(state.special,'freestyle'),20)
  assert.equal(totalStroke(state.special,'butterfly'),5)
  train('medley','freestyle')
  assert.equal(totalStroke(state.special,'freestyle'),26)
  assert.equal(state.gainz.fifteen,30)
  assert.equal(state.strokeRemainders.butterfly,100)
})

test('coach preview matches swim-only and mixed training, rejecting a stale bonus quote',()=>{
  for(const focus of ['mixed','swim','gym','land']){
    const input={focus,stroke:'breaststroke',budget:45}
    const plan=coachPlan(center(context),input)
    const swim=plan.lines.reduce((n,row)=>n+(row.part?row.gainz:0),0)
    const body={...input,action:'coach-train',revision:0,quote:plan.quote}
    const done=trainingAction(context,body)
    assert.equal(done.plan.strokeBonus||0,swim/5)
    assert.equal(totalStroke(done.center.special,input.stroke),swim*1.2)
    assert.equal(Object.values(done.center.gainz).reduce((a,b)=>a+b,0),plan.gainz)
    if(swim)assert.throws(()=>trainingAction({...context,special:options(30,1)},body),{status:409})
  }
})

test('free competition starts award bonus stroke points without increasing XP or paying beyond the limit',()=>{
  const view=center(context)
  const award={stroke:'breaststroke',distance:100,energy:0,gainz:10,xp:6,coins:5,played:'2026-03-28'}
  const rates=raceRates(context.favoriteStroke,defaultSpecial)
  const receipt={}
  const next=settleRace(context.state,view,award,25,rates,receipt)
  assert.equal(receipt.strokeBonus,2)
  assert.equal(totalStroke(next.special,award.stroke),12)
  assert.equal(next.raceCredit.xp,6)
  assert.equal(next.raceCredit.gainz,10)
  assert.equal(settleRace(context.state,view,{...award,free:'limit',gainz:0,xp:0},25,rates),context.state)
})
