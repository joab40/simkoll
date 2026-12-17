import test from 'node:test'
import assert from 'node:assert/strict'
import { detectJump, jumpMeasurement } from '../src/jump-measure.js'
import { accountNavigation } from '../shared/coach-navigation.js'

function clip(fps, airborne, floor=76) {
  const width=80, height=100
  return Array.from({length:fps*2},(_,i)=>{
    const data=new Uint8ClampedArray(width*height*4).fill(210)
    const edge=airborne(i) ? floor-23 : floor
    for (const x of [25,47]) for(let y=0;y<edge;y++) data.fill(25,(y*width+x)*4,(y*width+x+9)*4)
    return {image:{data,width,height},time:17+i/fps}
  })
}

test('jump module requires an explicit grant on a coach account',()=>{
  assert.equal(accountNavigation({role:'coach'}).coach.jump,false)
  assert.equal(accountNavigation({role:'coach',navigation_assignment:{coach:{jump:true}}}).coach.jump,true)
})
test('flight time is based on actual timestamps at different sampling rates',()=>{
  for (const fps of [30,60,120]) {
    const frames=clip(fps,i=>i>=fps/2 && i<fps)
    const marks=detectJump(frames)
    assert.deepEqual(marks,[fps/2,fps])
    const result=jumpMeasurement(frames,...marks)
    assert.equal(result.ms,500)
    assert.equal(result.cm.toFixed(1),'30.7')
    assert.ok(result.frameEffect>0)
    frames.splice(fps/2+1,4)
    assert.equal(jumpMeasurement(frames,...detectJump(frames)).ms,500)
  }
})
test('no automatic result for still footage, two jumps, truncated flight or a noisy frame',()=>{
  for(const airborne of [()=>false, i=>i>20 && i<36 || i>55 && i<76, i=>i>40, i=>i===18]) {
    assert.equal(detectJump(clip(60,airborne)),null)
  }
})
test('a fixed band beneath the feet does not hide a jump or create one',()=>{
  for (const airborne of [i=>i>=15 && i<30,()=>false,i=>i>10 && i<19 || i>35 && i<45]) {
    const frames=clip(30,airborne)
    for (const {image:{data,width}} of frames) data.fill(20,82*width*4,86*width*4)
    assert.deepEqual(detectJump(frames),airborne(20) ? [15,30] : null)
  }
})
test('moving the line restores detection when the feet were outside the guide',()=>{
  const frames=clip(30,i=>i>=10 && i<23,53)
  assert.equal(detectJump(frames),null)
  assert.deepEqual(detectJump(frames,.53),[10,23])
})
test('manual marks cannot score inverted, impossible or interrupted events',()=>{
  const frames=clip(30,()=>false)
  for(const marks of [[null,null],[4,2],[5,6],[1,56],[8,60],[0,12]]) assert.equal(jumpMeasurement(frames,...marks),null)
  frames.splice(10,6)
  assert.equal(jumpMeasurement(frames,10,20),null)
})
