import test from 'node:test'
import assert from 'node:assert/strict'
import { cardReader } from '../src/legends-card-reader.js'

function pageForTest(connection={},hidden=false){
  const page=Object.assign(new EventTarget(),{hidden})
  const idle=new Set()
  const target={
    requestIdleCallback(callback){idle.add(callback);return callback},
    cancelIdleCallback(callback){idle.delete(callback)},
  }
  return {page,target,connection,idle}
}

test('a swipe reuses the pending card, then keeps it fresh for 30 seconds from completion',async()=>{
  const env=pageForTest()
  let calls=0,time=0,resolve
  const reader=cardReader(()=>{
    if(++calls===1)return new Promise(done=>{resolve=done})
  },{...env,now:()=>time})
  assert.equal(calls,0)
  for(const prepare of env.idle)prepare()
  await Promise.resolve()
  assert.equal(calls,1)
  const selected=reader.refresh()
  time=700
  resolve()
  await selected
  time=30699
  await reader.refresh()
  assert.equal(calls,1)
  time++
  await reader.refresh()
  assert.equal(calls,2)
  reader.dispose()
})

test('a saved session supersedes stale card reads and a removal bypasses fresh data even on a hidden slide',async()=>{
  const env=pageForTest({saveData:true})
  const reads=[]
  const reader=cardReader((signal,change)=>{
    reads.push({signal,change})
    return reads.length
  },env)
  const stale=reader.refresh()
  await Promise.resolve()
  const tick=reader.afterSession('new')
  assert.equal(reads[0].signal.aborted,true)
  assert.equal(await tick,2)
  await stale
  assert.equal(reads[1].change.addedSessionId,'new')
  await reader.refresh()
  assert.equal(reads.length,2)
  env.page.hidden=true
  assert.equal(await reader.afterSession(null),3)
  assert.equal(reads[2].change.addedSessionId,null)
  reader.dispose()
  await reader.afterSession('no longer active')
  assert.equal(reads.length,3)
})

test('a quick action replaces an older read with the committed card without fetching twice',async()=>{
  const reads=[]
  const reader=cardReader((signal,change)=>{reads.push({signal,change})},pageForTest())
  await reader.refresh()
  await reader.afterAction({energy:7})
  assert.ok(reads[0].signal.aborted)
  await reader.refresh()
  assert.deepEqual(reads.map(r=>r.change),[undefined,{card:{energy:7}}])
  reader.dispose()
})

test('no speculative avatar downloads with data saving, a slow connection or a hidden page',async()=>{
  for(const connection of [{saveData:true},{effectiveType:'2g'},{effectiveType:'slow-2g'}]){
    const env=pageForTest(connection)
    let calls=0
    const reader=cardReader(()=>calls++,env)
    assert.equal(env.idle.size,0)
    await reader.refresh()
    assert.equal(calls,1)
    reader.dispose()
  }
  const env=pageForTest({},true)
  const reader=cardReader(()=>assert.fail('stale profile loaded'),env)
  await reader.refresh()
  assert.equal(env.idle.size,0)
  env.page.hidden=false
  env.page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(env.idle.size,1)
  reader.dispose()
  assert.equal(env.idle.size,0)
  await reader.refresh()
})

test('a failed idle read can immediately retry when selected, including without requestIdleCallback',async()=>{
  const env=pageForTest()
  let calls=0,prepare
  env.target={setTimeout(fn){prepare=fn;return 1},clearTimeout(){prepare=null}}
  const reader=cardReader(()=>{if(++calls===1)throw Error('offline')},env)
  prepare()
  await assert.rejects(reader.refresh(),/offline/)
  await reader.refresh()
  assert.equal(calls,2)
  reader.dispose()
  assert.equal(prepare,null)
})
