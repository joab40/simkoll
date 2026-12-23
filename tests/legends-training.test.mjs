import assert from 'node:assert/strict'
import test from 'node:test'
import { trainingWeeks } from '../server/legends-training.js'
import { level, roundRules, shotPoints, stations, trainingAction, trainingView } from '../shared/legends-training.js'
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

test('Energy is tied to completed slots and separate weekly goals, capped and disabled for rest or missing goals',()=>{
  const {week}=setup()
  assert.deepEqual(week.swim,{target:4,done:1,rest:false,earned:25})
  assert.equal(week.strength.earned,50)
  assert.equal(week.dryland.earned,67)
  const full=trainingWeeks({...source,sessions:Array(6).fill(slot('swim'))})
  assert.equal(full.week.swim.earned,100)
  for(const params of [{swim:[],cross:[]},{swim:[{...swim[0],active:false}],cross:[]},{rests:[{week_start:since}]}]){
    const paused=trainingWeeks({...source,...params})
    for(const {id} of stations)assert.equal(paused.week[id].earned,0)
  }
})

test('FAQ examples match a shop purchase, a full turn round and the two types of level',()=>{
  const base=setup()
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
  assert.equal(level(gainz.rope),1)
  assert.equal(level(stationGainz({gainz},stationFor('rope'))),2)
})

test('Unspent energy rolls over once through rest weeks, using previous savings first',()=>{
  const rolled=trainingWeeks({...source,today:'2026-12-28',state:{week:since,spent:{swim:10},reserve:{swim:5}},
    rests:[{week_start:'2026-12-21'}],sessions:[...source.sessions,slot('swim','2026-12-28')]})
  assert.equal(rolled.state.reserve.swim,20)
  const data={...setup(),...rolled}
  assert.equal(view(data).areas.swim.energy,45)
  const begun=apply(data,act(data,{...start,mode:'turn',limit:25}))
  const result=act(begun,{...finish,moves:Array(6).fill(2156)},16000)
  assert.equal(result.next.reserve.swim,0)
  assert.equal(result.next.spent.swim,5)
  assert.equal(result.center.areas.swim.energy,20)
  const refreshed=trainingWeeks({...source,today:'2026-12-28',since:'2026-12-28',state:result.next,sessions:[slot('swim','2026-12-28')]})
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
  assert.equal(outcome.center.areas.dryland.energy,42)
  assert.equal(outcome.center.records['rope-2'],1000)
  const retry=act(apply(begun,outcome),{...finish,revision:begun.revision},30000)
  assert.equal(retry.next,undefined)
  assert.deepEqual(retry.result,outcome.result)
  assert.equal(act(begun,{...finish,moves:[829,829,...Array(8).fill(0)]},20000).result.bonus,1)
  assert.deepEqual([level(99),level(100),level(205)],[1,2,3])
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
  assert.equal(partial.result.energy,13)
  assert.equal(partial.result.saved,54)
  assert.equal(partial.center.areas.dryland.energy,54)
  const missed=act(active,{...finish,moves:Array(10).fill(0)},20000)
  assert.equal(missed.result.energy,67)
  assert.equal(missed.result.score,0)
  const settled=apply(active,missed)
  const remove=trainingWeeks({...source,state:settled.state,sessions:[]})
  const restore=trainingWeeks({...source,state:remove.state})
  assert.equal(view({...settled,...restore}).areas.dryland.energy,0)
  assert.equal(view({...settled,...restore}).areas.strength.energy,50)
})
