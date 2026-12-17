import test from 'node:test'
import assert from 'node:assert/strict'
import { jumpCue, sampleJump } from '../src/jump-video.js'

function camera(t, source) {
  t.mock.timers.enable({ apis: ['Date','setTimeout','setInterval'] })
  t.mock.method(performance,'now',()=>Date.now())
  const context = { drawImage(){}, getImageData(){ return {} } }
  globalThis.document = { createElement:()=>({getContext:()=>context}) }
  globalThis.requestAnimationFrame = fn => setTimeout(()=>fn(Date.now()),16)
  globalThis.cancelAnimationFrame = clearTimeout
  t.after(()=>{
    delete globalThis.document
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  })
  const video = Object.assign(new EventTarget(), {
    videoWidth:640, videoHeight:480, readyState:4, currentTime:0, paused:false,
    requestVideoFrameCallback(fn) {
      return setTimeout(()=>{
        const mediaTime=source(Date.now())
        if (mediaTime!==null) fn(Date.now(),{mediaTime})
      },32)
    },
    cancelVideoFrameCallback:clearTimeout,
  })
  return video
}
function tick(t, ms) {
  for (let i=0;i<ms;i+=10) t.mock.timers.tick(10)
}

for(const [name,source] of [
  ['frozen stream timestamps',()=>0],
  ['missing video callbacks',()=>null],
  ['video callbacks stopping mid-recording',ms=>ms>1300?null:ms/1000+120],
]) {
  test('live countdown and automatic stop with '+name,async t=>{
    const video=camera(t,source)
    const prompts=new Set()
    const result=sampleJump(video,true,new AbortController().signal,elapsed=>prompts.add(jumpCue(elapsed)))
    tick(t,5400)
    const frames=await result
    assert.deepEqual([...prompts],['Gör dig redo · 2','Gör dig redo · 1','Hoppa nu!'])
    assert.ok(frames.at(-1).time-frames[0].time>4.8)
    assert.ok(frames.every((f,i)=>!i || f.time>frames[i-1].time))
  })
}
test('a working camera retains its own presentation timestamps',async t=>{
  const video=camera(t,ms=>100+ms/1000)
  const result=sampleJump(video,true,new AbortController().signal,()=>{})
  tick(t,5200)
  const frames=await result
  assert.ok(frames[0].time>=100 && frames.at(-1).time<106)
})
test('no camera image produces an actionable error instead of a countdown',async t=>{
  const video=camera(t,()=>null)
  video.readyState=1
  const result=sampleJump(video,true,new AbortController().signal,()=>assert.fail('no frames'))
  tick(t,2200)
  await assert.rejects(result,/Inga nya kamerabilder/)
})
test('closing a live test cancels timers and frames',async t=>{
  const video=camera(t,()=>0)
  const controller=new AbortController()
  let calls=0
  const result=sampleJump(video,true,controller.signal,()=>calls++)
  tick(t,500)
  controller.abort()
  const atCancel=calls
  tick(t,6000)
  await assert.rejects(result,/Avbrutet/)
  assert.equal(calls,atCancel)
})
