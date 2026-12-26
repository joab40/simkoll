import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../shared/legends-player.js'
import { defaultSpecial,specialRules,specialError,goalCourses } from '../shared/legends-special.js'
import { coachPlan,simulateTraining } from '../shared/legends-coach-plan.js'
import { trialPace } from '../shared/legends-km-engine.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { lookupRecord } from '../src/legends-arena/records.js'
import { forecast,weeksTo,speedBreakdown,bestDrill,ambitionTip,activeGoal } from '../shared/legends-forecast.js'

const event={stroke:'breaststroke',distance:50}
const model={...initial,favoriteStroke:event.stroke,raceClass:'Dam'}
const context={model,event,pool:25,rules:defaultSpecial,data:{}}
const active={logged:true,budget:170}

test('Nova reaches the three example record times in successive blocks with a focused weekly plan',()=>{
  const {times}=forecast(context,active)
  assert.deepEqual([3119,2953,2837].map(time=>weeksTo(times,time,true)),[5,9,14])
  assert.equal(weeksTo(times,times[0]),0)
  assert.equal(weeksTo(times,times[0],true),1)
  assert.equal(weeksTo(times,null),null)
  assert.equal(weeksTo(times,1),-1)
  const rest=forecast(context,{budget:0,logged:false})
  assert.ok(rest.times.every(t=>t===times[0]))
  assert.ok(forecast(context,{budget:70,logged:false}).times[14]>times[14])
  for(const plan of ['focus','mixed']){
    const {split,times:alternate}=forecast(context,{...active,plan})
    assert.equal(split.swim+split.land+split.gym,170)
    assert.ok(split.land&&split.gym&&alternate[14]>times[14])
  }
})

test('short and long course records are in reach across strokes without changing saved results',()=>{
  for(const [stroke,distances] of Object.entries(goalCourses))for(const distance of distances)for(const pool of [25,50]){
    const {times}=forecast({...context,pool,event:{stroke,distance},model:{...model,favoriteStroke:stroke}},active)
    const target=lookupRecord([pool,distance,stroke].join('-'),'Dam','VR')
    const week=weeksTo(times,target.total,true)
    assert.ok(week>=11&&week<=16,stroke+' '+distance+' m, '+pool+' m pool, week '+week)
  }
})

test('one week matches the real coach transaction, including favorite bonus and kicks',()=>{
  const view={energy:170,reserve:170,gainz:{},favoriteStroke:event.stroke,specialPrices:defaultSpecial}
  const request={stroke:event.stroke,focus:'swim',budget:170}
  const proposal=coachPlan(view,request)
  const {next}=simulateTraining({},view,{...request,quote:proposal.quote})
  const data={special:next.special,played:next.gainz,poolKickGainz:next.poolKickGainz,real:{sprint:17,technique:17,gym:33,land:33}}
  const before=structuredClone(data)
  assert.ok(next.poolKickGainz>0)
  assert.equal(careerProgress({...data,real:{}}).conditioning,undefined)
  assert.equal(trialPace(event,25,model,careerProgress(data),'even').total,forecast(context,active).times[1])
  const {saved,rows,current,base}=speedBreakdown({...context,data})
  assert.equal(saved,base-current)
  assert.equal(saved,rows.reduce((n,r)=>n+r.saved,0))
  for(const id of ['gym','land','special'])assert.ok(rows.find(r=>r.id===id).saved>0)
  const other=speedBreakdown({...context,event:{stroke:'freestyle',distance:50},data})
  const cross=other.rows.find(r=>r.id==='transfer')
  assert.ok(cross.saved>0&&cross.saved<rows.at(-1).saved)
  assert.equal(other.rows.at(-1).saved,0)
  forecast({...context,data},active)
  assert.deepEqual(data,before)
})

test('studio normalizes older publications and scales each source of speed independently',()=>{
  const {speed,...curve}=defaultSpecial.curve
  assert.deepEqual(specialRules({...defaultSpecial,curve}),defaultSpecial)
  const tune=changes=>({...defaultSpecial,curve:{...curve,speed:{...speed,...changes}}})
  assert.ok(specialError(tune({transfer:26})))
  assert.ok(specialError(tune({gym:201})))
  assert.ok(specialError(tune({land:-1})))
  assert.ok(specialError(tune({focus:null})))
  const data={played:{squat:400,core:400},special:{backstroke:{kick:600},breaststroke:{under:100}}}
  const base=speedBreakdown({...context,data})
  for(const id of Object.keys(speed)){
    const reduced=speedBreakdown({...context,data,rules:tune({[id]:0})})
    assert.ok(reduced.current>base.current,id)
  }
})

test('goal tips respect course, energy and non-time choices without overwriting earlier goals',()=>{
  const data={strokeGoals:{breaststroke:{time:3200,distance:50,pool:25}}}
  assert.equal(activeGoal(data,'breaststroke').kind,'time')
  assert.equal(ambitionTip({model,data,energy:0}),undefined)
  assert.ok(ambitionTip({model,data,energy:5}).options)
  assert.notEqual(bestDrill({...context,pool:50}).part,'turn')
  assert.equal(bestDrill(context,1),undefined)
  for(const [kind,screen] of [['friends','club'],['avatar','studio'],['all','special']]){
    assert.equal(ambitionTip({model,data:{...data,ambition:{kind}},energy:10}).screen,screen)
  }
  assert.equal(data.strokeGoals.breaststroke.time,3200)
  const ambition={kind:'record',record:'club',...event,pool:25}
  const records={'25-50-breaststroke|Dam|KJR':{time:'39,08',holder:'',date:'',meet:'',splits:''}}
  const tip=ambitionTip({model,data:{ambition},energy:0,records,stage:'youth'})
  assert.equal(tip.screen,'trial')
  assert.equal(tip.options.event.stroke,'breaststroke')
  assert.equal(ambitionTip({model,data:{ambition},energy:0,records,stage:'senior'}),undefined)
})
