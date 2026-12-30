import assert from 'node:assert/strict'
import test from 'node:test'
import { trainingWeeks } from '../server/legends-training.js'
import { earnedTotal, roundRules, shotPoints, stations, trainingAction, trainingView } from '../shared/legends-training.js'
import { stationFor, stationGainz, product } from '../shared/legends-shop.js'
import { careerProgress } from '../src/legends-graphics/development.js'

const since='2026-12-14'
const swim=[{start_date:since,target_sessions_per_week:4,active:true}]
const cross=[{start_date:since,strength_sessions_per_week:2,dryland_sessions_per_week:3}]
const slot=(activity_type,session_date=since)=>({activity_type,session_date})
const source={
  since, today:'2026-12-20',state:{},swim,cross,rests:[],
  sessions:[slot('swim'),slot('strength'),slot('dryland'),slot('dryland','2026-12-15'),slot('swim','2026-12-21'),slot('swim','2026-12-13')],
}
const setup=()=>({...trainingWeeks(source),points:1000,revision:0})
const advanced=()=>{const base=setup();return {...base,state:{...base.state,gainz:{core:200}}}}
const act=(data,body,now=0,id='round')=>trainingAction(data,{revision:data.revision,...body},now,id)
const apply=(data,{next})=>({...data,state:next,revision:data.revision+1})
const view=data=>trainingView(data.state,data.week,data.points,data.revision)
const buy={action:'gear',mode:'rope',tier:2}
const start={action:'round-start',mode:'rope',tier:0}
const finish={action:'round-end',roundId:'round',moves:Array(10).fill(1094)}

test('Energy is tied to completed slots and shared weekly goals, capped and disabled for rest or missing goals',()=>{
  const {week}=setup()
  assert.deepEqual(week.swim,{target:4,done:1,rest:false,earned:8})
  assert.equal(week.strength.earned,17)
  assert.equal(week.dryland.earned,22)
  const full=trainingWeeks({...source,cross:[],sessions:Array(6).fill(slot('swim'))})
  assert.equal(full.week.swim.earned,100)
  for(const params of [{swim:[],cross:[]},{swim:[{...swim[0],active:false}],cross:[]},{rests:[{week_start:since}]}]){
    const paused=trainingWeeks({...source,...params})
    for(const {id} of stations)assert.equal(paused.week[id].earned,0)
  }
})

test('one, two and three goals share 100, with one rounding step and no compensation for missed goals',()=>{
  const energy=({week,state})=>trainingView(state,week,0).energy
  const swims=Array(5).fill(slot('swim'))
  const gym=Array(2).fill(slot('strength'))
  const land=Array(3).fill(slot('dryland'))
  const two=[{...cross[0],dryland_sessions_per_week:0}]
  assert.equal(energy(trainingWeeks({...source,sessions:swims,cross:[]})),100)
  assert.equal(energy(trainingWeeks({...source,sessions:[...swims,...gym],cross:two})),100)
  assert.equal(energy(trainingWeeks({...source,sessions:[...swims,gym[0]],cross:two})),75)
  assert.equal(energy(trainingWeeks({...source,sessions:[...swims,...gym,...land]})),100)
  assert.equal(energy(trainingWeeks({...source,sessions:[...swims,...gym]})),67)
  assert.equal(energy(trainingWeeks({...source,sessions:[gym[0]],swim:[],cross:two})),50)
})

test('SQL 192 preserves old sessions and savings once and grants only the shared credit on new slots',()=>{
  const cutover='2026-12-17T10:00:00Z'
  const old=source.sessions.map(row=>({...row,created_at:'2026-12-16T12:00:00Z'}))
  const state={week:since,spent:{swim:10,strength:30},reserve:{swim:3,dryland:8}}
  const context={...source,cutover,state,sessions:old}
  const saved=trainingWeeks(context)
  assert.deepEqual(Object.values(saved.week).map(a=>a.earned),[25,50,67])
  assert.equal(view(saved).energy,142-40+11)
  assert.deepEqual(trainingWeeks({...context,state:saved.state}),saved)
  const sessions=[...old,{...slot('swim'),created_at:cutover}]
  const changed=trainingWeeks({...context,sessions})
  const normal=trainingWeeks({...source,sessions})
  assert.equal(view(changed).energy-view(saved).energy,view(normal).energy-view(setup()).energy)
  const rolled=trainingWeeks({...context,sessions,today:'2026-12-21'})
  assert.equal(rolled.state.reserve.shared,view(changed).energy)
  assert.equal(view(rolled).earned,8)
  assert.equal(view(rolled).energy,view(changed).energy+8)
})

test('FAQ examples match a shop purchase, a full turn round and a shared avatar level',()=>{
  const base={...setup(),...trainingWeeks({...source,cross:[]})}
  const real={technique:base.week.swim.earned}
  assert.equal(careerProgress({real}).xp,10)
  assert.equal(product('dryland-1').name,'Speed Rope')
  const bought=apply(base,act(base,{action:'gear',product:'dryland-1'}))
  assert.equal(view(bought).coins,925)
  assert.equal(view(bought).points,1000)
  const begun=apply(bought,act(bought,{...start,mode:'turn',limit:25}))
  const {center}=act(begun,{...finish,moves:Array(6).fill(2156)},16000)
  assert.equal(center.gainz.turn,25)
  assert.equal(careerProgress({real,played:center.gainz}).xp,25)
  const gainz={rope:60,jump:40}
  assert.equal(stationGainz({gainz},stationFor('rope')),100)
  assert.equal(view({...base,state:{gainz}}).avatarLevel,careerProgress({played:gainz}).level)
})

test('calculating lifetime XP does not roll old sessions or level energy into the reserve twice',()=>{
  const state={week:'2026-12-21',reserve:{shared:15},spent:{shared:3},levelRewards:{through:2,coins:15,energy:5}}
  const input={...source,state,today:'2026-12-29'}
  let training=0
  const career=trainingWeeks(input,(_,areas)=>{training+=earnedTotal(areas)})
  const wallet=trainingWeeks({...input,since:state.week})
  assert.deepEqual(career,wallet)
  assert.equal(training,47+8)
  assert.equal(career.state.reserve.shared,15+8-3)
  assert.deepEqual(career.state.levelRewards,state.levelRewards)
})

test('Unspent energy rolls over once through rest weeks, using previous savings first',()=>{
  const rolled=trainingWeeks({...source,cross:[],today:'2026-12-28',state:{week:since,spent:{swim:10},reserve:{swim:5}},
    rests:[{week_start:'2026-12-21'}],sessions:[...source.sessions,slot('swim','2026-12-28')]})
  assert.equal(rolled.state.reserve.shared,20)
  const data={...setup(),...rolled}
  assert.equal(view(data).energy,45)
  const begun=apply(data,act(data,{...start,mode:'turn',limit:25}))
  const result=act(begun,{...finish,moves:Array(6).fill(2156)},16000)
  assert.equal(result.next.reserve.shared,0)
  assert.equal(result.next.spent.shared,5)
  assert.equal(result.center.energy,20)
  const refreshed=trainingWeeks({...source,cross:[],today:'2026-12-28',since:'2026-12-28',state:result.next,sessions:[slot('swim','2026-12-28')]})
  assert.deepEqual(refreshed.state,result.next)
})

test('Kits are permanent for a station and only spend available game coins',()=>{
  const base=advanced()
  assert.throws(()=>act({...base,points:199},{...buy,coins:9000}),/tillräckligt/)
  for(const tier of [0,-1,1.1,'2',5])assert.throws(()=>act(base,{...buy,tier}))
  assert.throws(()=>act(base,{...start,tier:2}),/äger/)
  const data=apply(base,act(base,buy))
  assert.equal(view(data).coins,800)
  assert.equal(view({...data,points:1015}).coins,815)
  assert.throws(()=>act(data,buy),/redan/)
  assert.throws(()=>act(data,{...buy,revision:0}),{status:409})
  assert.throws(()=>act(data,{...start,mode:'squat',tier:2}),/äger/)
  assert.equal(act(data,{...start,mode:'core',tier:2}).roundId,'round')
  assert.throws(()=>act(data,{...start,mode:'constructor'}))
})

test('Each exercise has a reachable scoring zone with shorter timing windows for faster kits',()=>{
  for(const area of stations)for(const mode of area.modes){
    const base=roundRules(mode,0),pro=roundRules(mode,1),elite=roundRules(mode,2)
    assert.ok(elite.period<pro.period && pro.period<base.period)
    assert.equal(base.hold,area.id==='strength')
    for(const rules of [base,pro,elite]){
      assert.equal(shotPoints(rules,Math.round(rules.period*rules.target)),100)
      assert.equal(shotPoints(rules,null),0)
      assert.equal(shotPoints(rules,0),0)
    }
  }
})

test('the mat exercises keep separate records and share only dryland credit',()=>{
  let state=setup()
  const before=view(state).energy
  for(const mode of ['pushup','crunch','handstand']){
    const rules=roundRules(mode,0)
    const area=stationFor(mode)
    assert.equal(area.id,'dryland')
    const begun=apply(state,act(state,{...start,mode,limit:5},0,mode))
    const moves=Array(rules.count).fill(Math.round(rules.period*rules.target))
    const round=act(begun,{...finish,moves,roundId:mode},rules.count*rules.period)
    assert.equal(round.result.hits,rules.count)
    assert.equal(round.center.records[mode+'-0'],100*rules.count)
    assert.equal(round.center.gainz[mode],5)
    state=apply(begun,round)
  }
  const center=view(state)
  assert.equal(before-center.energy,15)
  assert.equal(stationGainz(center,stationFor('core')),15)
  const progress=careerProgress({played:center.gainz})
  assert.equal(progress.xp,9)
  assert.deepEqual(progress.conditioning,{land:9,gym:0})
})

test('Only server-timed rounds grant Gainz and gear bonus scales with successful moves',()=>{
  const base=advanced(),bought=apply(base,act(base,buy))
  const begun=apply(bought,act(bought,{...start,tier:2,limit:25}))
  const moves=Array(10).fill(829)
  assert.throws(()=>act(begun,{...finish,moves},100),/klar/)
  assert.throws(()=>act(begun,{...finish,roundId:'guess'},20000),{status:409})
  for(const invalid of [[],[1,2],...[-1,1.5,'1',1153].map(n=>Array(10).fill(n))])
    assert.throws(()=>act(begun,{...finish,moves:invalid},20000),/läsas/)
  const outcome=act(begun,{...finish,moves,bonus:250,energy:1000,score:99999},20000)
  assert.equal(outcome.result.score,1000)
  assert.equal(outcome.result.bonus,5)
  assert.equal(outcome.center.gainz.rope,30)
  assert.equal(outcome.center.energy,22)
  assert.equal(outcome.center.records['rope-2'],1000)
  const retry=act(apply(begun,outcome),{...finish,revision:begun.revision},30000)
  assert.equal(retry.next,undefined)
  assert.deepEqual(retry.result,outcome.result)
  assert.equal(act(begun,{...finish,moves:[829,829,...Array(8).fill(0)]},20000).result.bonus,1)
  assert.equal(outcome.center.avatarLevel,careerProgress({played:outcome.center.gainz,gearBonus:outcome.center.gearBonus}).level)
})

test('Practice, idle, missed attempts and corrected attendance do not create or duplicate energy',()=>{
  const data=setup(),active=apply(data,act(data,start))
  for(const limit of [-25,1,'25',500])assert.throws(()=>act(data,{...start,limit}))
  const practice=apply(data,act(data,{...start,limit:0}))
  const played=act(practice,finish,20000)
  assert.equal(played.result.energy,0)
  assert.equal(played.result.record,true)
  assert.equal(act(active,{...finish,moves:Array(10).fill(null)},20000).result.energy,0)
  const partial=act(active,{...finish,moves:[1094,0,...Array(8).fill(null)]},20000)
  assert.equal(partial.result.energy,9)
  assert.equal(partial.result.saved,38)
  assert.equal(partial.center.energy,38)
  const missed=act(active,{...finish,moves:Array(10).fill(0)},20000)
  assert.equal(missed.result.energy,47)
  assert.equal(missed.result.score,0)
  const settled=apply(active,missed)
  const remove=trainingWeeks({...source,state:settled.state,sessions:[]})
  const restore=trainingWeeks({...source,state:remove.state})
  assert.equal(view({...settled,...restore}).energy,0)
  const swim=apply(settled,act(settled,{...start,mode:'turn'},21000,'swim'))
  assert.equal(act(swim,{...finish,roundId:'swim',moves:Array(6).fill(2156)},41000).result.energy,0)
})
