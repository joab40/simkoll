import test from 'node:test'
import assert from 'node:assert/strict'
import { coachPlan } from '../shared/legends-coach-plan.js'
import { gymDay,gymTotal,strengthLoads,strengthProgress,strengthen } from '../shared/legends-strength.js'
import { defaultGym,gymConfig,gymError,gymModes,gymView } from '../shared/legends-gym.js'
import { defaultSpecial,totalStroke } from '../shared/legends-special.js'
import { trainingAction } from '../shared/legends-training.js'
import { careerProgress } from '../src/legends-graphics/development.js'

const game=()=>({week:{strength:{earned:13},swim:{earned:2},dryland:{earned:0}},
  state:{week:'2026-12-21',reserve:{shared:300}},points:0,revision:0,raceClass:'Dam-senior'})
const now=Date.parse('2026-12-25T10:00:00Z')
function act(g,body={},time=now){
  const res=trainingAction(g,{revision:g.revision,action:'center',...body},time,'round'+g.revision)
  if(res.next){g.state=res.next;g.revision++}
  return res
}
function lift(g,kg,pb=true,moves=Array(pb?3:5).fill(pb?1708:1830),time=now){
  const {roundId}=act(g,{action:'round-start',tier:0,mode:'deadlift',gym:{kg,pb},limit:5},time)
  return act(g,{action:'round-end',roundId,moves},time+16000)
}
function request(g,choice={}){
  const input={action:'coach-train',focus:'mixed',budget:315,stroke:'breaststroke',revision:g.revision,...choice}
  return {...input,quote:coachPlan(act(g).center,input)?.quote}
}

test('profiles have independent fictional loads. Legacy settings survive publication and old PBs stay selectable',()=>{
  const {squat,bench,pullup}=defaultGym
  const old=gymConfig({squat,bench:{...bench,window:83},pullup})
  assert.equal(old.bench.window,83)
  assert.deepEqual(old.deadlift,defaultGym.deadlift)
  for(const delta of [{repeat:-1},{repeat:76},{coach:101},{coach:0.5},{extra:1}]){
    assert.ok(gymError({...old,progression:{...old.progression,...delta}}))
  }
  for(const [mode,{steps}] of Object.entries(gymModes)){
    for(const profile of ['Dam','Herr','Öppen'])for(const step of steps){
      const rows=strengthLoads(mode,profile,{...old,[mode]:{...old[mode],step}})
      assert.equal(rows[0].points,0)
      for(let i=1;i<rows.length;i++){
        assert.ok(rows[i].kg>rows[i-1].kg)
        assert.ok(rows[i].points>=rows[i-1].points+200)
      }
    }
  }
  for(const [gymProfile,bench,deadlift] of [['Dam',70,110],['Herr',120,210],['Öppen',95,160]]){
    const view={gymProfile,strength:{bench:{points:54000},deadlift:{points:54000}}}
    assert.equal(strengthProgress('bench',view).max,bench)
    assert.equal(strengthProgress('deadlift',view).max,deadlift)
    assert.equal(strengthProgress('pullup',view).max,0)
    assert.equal(strengthProgress('deadlift',view).rank,'Världselit')
  }
  const saved={gainz:{bench:120},bests:{bench:{value:26.25}}}
  const progress=strengthProgress('bench',saved)
  assert.equal(progress.max,30)
  assert.ok(progress.loads.some(x=>x.kg===26.25))
  const {strength}=strengthen(saved,'bench',old)
  assert.equal(strengthProgress('bench',{strength,gainz:{bench:10000}}).max,30)
})

test('deadlift weight advances by accurate sets on different Stockholm days, independent of XP',()=>{
  const g=game()
  assert.equal(gymDay(Date.parse('2026-12-25T23:10:00Z')),'2026-12-26')
  const good=lift(g,20,false)
  assert.equal(good.result.strength.earned,100)
  assert.equal(careerProgress({played:g.state.gainz}).xp,3)
  assert.equal(lift(g,20,false).result.strength.earned,50)
  assert.equal(lift(g,20,false,[0,0,0,0,0]).result.strength.earned,5)
  assert.equal(lift(g,20,false,undefined,now+86400000).result.strength.earned,100)
  assert.throws(()=>lift(g,25),/upplåst/)
  for(let i=2;i<=5;i++)lift(g,20,false,undefined,now+i*86400000)
  assert.equal(g.state.last.strength.unlocked,25)
  assert.equal(strengthProgress('bench',act(g).center).max,10)
  const other=game()
  const {roundId}=act(other,{action:'round-start',tier:0,mode:'deadlift',limit:100,gym:{kg:20,pb:false}})
  const end=act(other,{action:'round-end',roundId,moves:Array(5).fill(1830)},now+15000)
  assert.equal(end.center.strength.deadlift.points,100)
  assert.equal(end.center.gainz.deadlift,100)
  assert.throws(()=>lift(other,25),/upplåst/)
})

test('Gymtotalen uses three approved PBs, excludes chins and ignores missed lifts, free play and retries',()=>{
  const g=game()
  g.state.bests={bench:{value:17.5},squat:{value:40},weighted:{value:10}}
  g.state.strength={deadlift:{points:600}}
  assert.equal(gymTotal(g.state.bests).kg,null)
  assert.equal(lift(g,20,true,[1708,0,1708]).result.record,false)
  assert.equal(gymTotal(g.state.bests).kg,null)
  const first=lift(g,20)
  assert.deepEqual(first.result.total,{kg:77.5,previous:null})
  assert.equal(lift(g,20).result.total,undefined)
  const pb=lift(g,25)
  assert.deepEqual(pb.result.total,{kg:82.5,previous:77.5})
  const retry=act(g,{action:'round-end',roundId:pb.result.id})
  assert.equal(retry.next,undefined)
  assert.equal(gymView(g.state).deadlift.count,4)
  assert.equal(g.state.strength.deadlift.points,600)
  assert.equal(pb.center.energy,315)
  assert.deepEqual(pb.center.gainz,{})
})

test('simulated training uses the quoted budget, pools and history once. No fake PBs, records or bonus',()=>{
  const g=game()
  g.state.bests={bench:{value:15}}
  const original=structuredClone(g.state)
  const input=request(g)
  assert.deepEqual(g.state,original)
  const {center,plan}=act(g,{...input,energy:0,gainz:1000,records:{bench:999}})
  assert.equal(plan.energy,315)
  assert.equal(center.energy,0)
  assert.equal(center.gearBonus,0)
  assert.equal(g.state.spent.shared,15)
  assert.equal(g.state.reserve.shared,0)
  assert.deepEqual(center.bests,original.bests)
  assert.deepEqual(center.records,{})
  assert.equal(g.state.gymHistory,undefined)
  assert.equal(g.state.practice,undefined)
  assert.deepEqual(g.state.history.recent[g.state.week],center.gainz)
  assert.equal(careerProgress({played:center.gainz,special:center.special}).xp,189)
  assert.equal(totalStroke(center.special,'breaststroke'),plan.lines.filter(x=>x.part).reduce((sum,r)=>sum+r.gainz,0))
  assert.ok(center.strength.deadlift.points<150)
  assert.equal(center.strength.deadlift.floor,20)
  assert.throws(()=>act(g,input),e=>e.status===409)
})

test('coach prioritizes undertrained skills, respects the current price, and never spends unconfirmed energy',()=>{
  const g=game()
  g.state.special={breaststroke:{under:5,kick:10,start:5,timing:5}}
  const choice={focus:'swim',budget:7}
  const input=request(g,choice)
  for(const change of [{budget:0},{budget:316},{budget:2.5},{budget:'7'},{stroke:'unknown'},{focus:'toString'},{focus:'relay'}]){
    assert.throws(()=>act(g,{...input,...change}))
  }
  g.special={...defaultSpecial,turn:{energy:6,gainz:8}}
  assert.throws(()=>act(g,input),e=>e.status===409)
  assert.equal(act(g).center.energy,315)
  const {center}=act(g,request(g,choice))
  assert.equal(center.energy,309)
  assert.equal(center.special.breaststroke.turn,8)
  assert.deepEqual(center.gainz,{turn:8})
  assert.equal(center.strength,undefined)
  const land=act(g,request(g,{focus:'land',budget:17}))
  assert.equal(land.center.energy,294)
  assert.deepEqual(land.center.gainz,{turn:8,core:5,jump:5,rope:5})
  assert.equal(land.center.strength,undefined)
})

test('recommendations rotate across the gym before repeating even if a lift is far behind',()=>{
  const g=game()
  g.state.gainz={squat:100,bench:400,pullup:10}
  const {plan}=act(g,request(g,{focus:'gym',budget:25}))
  assert.equal(plan.lines.length,4)
  assert.equal(plan.lines[0].mode,'deadlift')
  assert.equal(plan.lines[0].sets,2)
  assert.equal(plan.lines[0].percent,16)
  const {plan:second}=act(g,request(g,{focus:'gym',budget:5}))
  assert.equal(second.lines[0].mode,'pullup')
})

test('disabling simulation invalidates an open quote for every focus without consuming energy',()=>{
  const g=game()
  const input=request(g,{focus:'land'})
  g.gym={...defaultGym,progression:{...defaultGym.progression,simulation:false}}
  assert.equal(gymError(g.gym),null)
  assert.equal(coachPlan(act(g).center,input),null)
  assert.throws(()=>act(g,input),e=>e.status===409)
  assert.equal(act(g).center.energy,315)
})

test('splitting simulations cannot reset the daily rate. Manual and automatic sets share one ledger',()=>{
  const a=game(),b=game()
  const simulate=(g,budget)=>act(g,request(g,{focus:'gym',budget}))
  simulate(a,120)
  for(let i=0;i<24;i++)simulate(b,5)
  assert.deepEqual(a.state.strength,b.state.strength)
  assert.equal(lift(a,20,false).result.strength.earned,2)
  const c=game()
  c.gym={...defaultGym,progression:{coach:25,repeat:0,simulation:true}}
  simulate(c,40)
  assert.equal(c.state.strength.deadlift.points,25)
  assert.equal(lift(c,20,false).result.strength.earned,0)
})
