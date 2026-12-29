import test from 'node:test'
import assert from 'node:assert/strict'
import { FitBaseType as F, FitEncoder } from 'fit-file-parser/encoder'
import { zipSync } from 'fflate'
import { initial } from '../shared/legends-player.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { trialRace } from '../src/legends-arena/trial.js'
import { matchingEvent, poolReplay, watchTrial } from '../src/legends-arena/workout.js'
import { readPoolFile } from '../shared/swim-file.js'
import { poolWorkout, sampleWorkout, workoutFrame } from '../shared/swim-workout.js'

function fit(pool=25,sport=5) {
  const file=new FitEncoder()
  const field=(number,value,size=1)=>({number,value,size,baseType:[,F.Enum,F.Uint16,,F.Uint32][size]})
  let start=1150000000
  for(const [index,secs] of [18,19,10,20,20].entries()){
    file.writeMessage(101,[field(254,index,2),field(2,start,4),field(3,secs*1000,4),
      field(5,9,2),field(7,index<2?0:2),field(12,index===2?0:1)],1)
    start+=secs
  }
  file.writeMessage(19,[field(35,0,2)],2)
  file.writeMessage(18,[field(5,sport),field(6,17),field(44,pool*100,2)],3)
  return file.close()
}

test('FIT and a single archived activity give the same splits and rest without identifiers',async()=>{
  const bytes=fit(), workout=await readPoolFile(new Blob([bytes]))
  assert.deepEqual(await readPoolFile(new Blob([zipSync({'activity.FIT':bytes,'other.txt':new Uint8Array(2)})])),workout)
  assert.deepEqual([workout.distance,workout.total,workout.active],[100,8700,7700])
  assert.deepEqual(workout.lengths[3],{start:6700,stroke:'breaststroke',count:9,duration:2000,set:1})
  assert.deepEqual(workout.sets.map(set=>set.rest),[1000,0])
  assert.equal(workoutFrame(workout,3700).rest,1000)
  assert.equal(workoutFrame(workout,4100).meters,50)
  assert.equal(workoutFrame(workout,4700).index,2)
  assert.equal(workoutFrame(workout,8700).meters,100)
  assert.equal((await readPoolFile(new Blob([fit(50)]))).distance,200)
})

test('incomplete, corrupt, non-pool, multiple and oversized activities fail clearly',async()=>{
  const data=fit()
  await assert.rejects(readPoolFile(new Blob([zipSync({'1.fit':data,'2.fit':data})])),/enda FIT/)
  await assert.rejects(readPoolFile(new Blob([fit(25,1)])),/bassäng/)
  await assert.rejects(readPoolFile(new Blob([fit(20)])),/25 eller 50/)
  await assert.rejects(readPoolFile({size:6000000}),/5 MB/)
  data[data.length-1]^=1
  await assert.rejects(readPoolFile(new Blob([data])),/läsas/)
  assert.throws(()=>poolWorkout(25,[]),/saknar/)
  assert.throws(()=>poolWorkout(25,[{type:1}]),/giltig tid/)
})

test('the watch clock respects lap boundaries, gaps and missing stroke detection',()=>{
  const row={type:1,ms:19870}
  const w=poolWorkout(50,[{...row,start:100},{...row,start:120,lap:true},{...row,start:150,stroke:4}])
  assert.deepEqual(w.sets.map(s=>s.rest),[0,1013,0])
  assert.equal(matchingEvent(50,w.sets[0]),undefined)
  assert.equal(matchingEvent(50,w.sets[2]),undefined)
})

test('Garmin test binds to a swimmer session, uses a single authorized download and returns only a pool clock',async t=>{
  process.env.SUPABASE_URL='https://pool-test.invalid'
  process.env.SUPABASE_SECRET_KEY='example'
  process.env.SIMKOLL_SWIMMER_CODE='mock-swimmer'
  const {default:handler}=await import('../api/training.js')
  const call=async (key,code='mock-swimmer',profileId='local')=>{
    const response={setHeader(){},status(s){this.code=s;return this},json(d){this.data=d}}
    await handler({method:'POST',headers:{'x-simkoll-code':code,cookie:'simkoll_session=fixture'},body:{action:'garmin-test',profileId,key},query:{}},response)
    return response
  }
  const calls=[]
  let mode='success'
  t.mock.method(globalThis,'fetch',async(raw,options)=>{
    const url=new URL(raw)
    if(url.hostname==='pool-test.invalid')return Response.json(url.pathname.endsWith('/profiles')?
      [{id:'local',terms_accepted_at:'2026-01-01'}]:[{profile_id:'local'}])
    calls.push({url,options})
    if(url.pathname.endsWith('/token'))return mode==='denied'?new Response('private-key',{status:401}):new Response('private.token.test')
    if(url.pathname.endsWith('/activities'))return Response.json(mode==='empty'?[]:[
      {activityType:{typeKey:'lap_swimming'},activityId:1234,startTimeLocal:'2026-09-10 14:26:00',description:'private-note'}])
    if(mode==='error')throw new Error('private-key')
    return new Response(zipSync({'activity.fit':fit()}))
  })
  assert.equal((await call('private-key','not-a-swimmer')).code,403)
  assert.equal((await call('private-key','mock-swimmer','another-profile')).code,403)
  assert.equal((await call('bad key')).code,400)
  assert.equal(calls.length,0)
  const {code,data}=await call('private-key')
  assert.equal(code,200)
  assert.deepEqual(data,{workout:{date:'2026-09-10',...await readPoolFile(new Blob([fit()]))}})
  assert.equal(calls.length,3)
  assert(calls.every(({url,options})=>url.origin==='https://personal.connectapi.garmin.com'&&!url.href.includes('private-key')&&options.redirect==='error'))
  assert.deepEqual(calls.map(c=>c.options.headers.Authorization),['ApiKey private-key','Bearer private.token.test','Bearer private.token.test'])
  assert.equal(calls[1].url.searchParams.get('activitySubType'),'lap_swimming')
  assert.equal(calls[2].url.pathname,'/download-service/files/activity/1234')
  for(mode of ['denied','empty','error']){
    const result=await call('private-key')
    assert.equal(result.code,502)
    assert.doesNotMatch(JSON.stringify(result),/private-/)
  }
})

test('replay starts in the water and every split including medley is a playable local ghost',()=>{
  const person={model:initial,nickname:'Test'}
  const w=sampleWorkout(), sim=poolReplay(person,w.pool,w.sets[0])
  const swimmer=sim.race.swimmers[0]
  assert.ok(skeleton(swimmer,0).center.y<0)
  for(let t=0;t<=w.total;t+=50){
    const frame=workoutFrame(w,t)
    sim.select(frame.set)
    const {x,y,z}=skeleton(swimmer,frame.seconds).center
    assert.ok([x,y,z].every(Number.isFinite)&&x>=0&&x<=w.pool&&y<.5)
  }
  for(const set of w.sets){
    const event=matchingEvent(w.pool,set)
    const round=watchTrial(event,w.pool,set,initial,careerProgress())
    const {race}=trialRace(round,person)
    const ghost=race.swimmers.find(p=>p.lane===5)
    assert.equal(ghost.finish,set.total/100)
    assert.deepEqual(ghost.times,set.times)
    assert.deepEqual(ghost.strokes,set.strokes)
  }
})
