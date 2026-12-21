import test from 'node:test'
import assert from 'node:assert/strict'
import { motions, novaPose } from '../src/legends-graphics/nova/motion.js'

const distance = ([x,y],[a,b]) => Math.hypot(x-a,y-b)
const peak = id => novaPose(id,motions.find(m=>m.id===id).pose)

test('Nova poses are repeatable when scrubbing and all animations loop to the same rest pose',()=>{
  const rest=novaPose('idle',0)
  for(const {id,pose,duration} of motions){
    assert.ok(duration>0 && pose>0 && pose<1)
    const still=peak(id)
    assert.deepEqual(novaPose(id,0),rest)
    const end=novaPose(id,1)
    for(const key of ['hip','top','head'])assert.ok(distance(end[key],rest[key])<1e-8)
    for(const side of ['left','right']){
      for(const key of ['shoulder','elbow','wrist']){
        assert.ok(distance(end[side][key],rest[side][key])<1e-8)
      }
    }
    assert.deepEqual(peak(id),still)
  }
})

test('Projected arms stay connected and move continuously through every transition',()=>{
  for(const {id} of motions){
    let prev=novaPose(id,0)
    for(let i=1;i<=1000;i++){
      const frame=novaPose(id,i/1000)
      for(const side of ['left','right']){
        const {shoulder,elbow,wrist,turn}=frame[side]
        const length=distance(elbow,wrist)
        assert.ok(length>40 && length<72 && distance(shoulder,elbow)>=48,id)
        assert.ok(distance(prev[side].wrist,wrist)<3,id)
        assert.ok(distance(prev[side].elbow,elbow)<2,id)
        assert.ok(Math.abs(turn-prev[side].turn)<4,id)
      }
      assert.ok(frame.blink>=0 && frame.blink<=1)
      prev=frame
    }
  }
})

test('The key frames show distinct gestures and stacked hands in streamline',()=>{
  const glasses=peak('glasses'), wave=peak('wave'), line=peak('line'), win=peak('win')
  assert.equal(glasses.nudge,1)
  assert.ok(distance(glasses.left.wrist,glasses.head)<45)
  assert.ok(wave.left.wrist[1]<wave.head[1] && wave.right.wrist[1]>wave.hip[1]+200)
  assert.ok(win.right.wrist[1]<win.head[1] && win.left.wrist[1]>win.hip[1]+180)
  assert.ok(distance(line.left.wrist,line.right.wrist)<6)
  assert.ok(line.left.wrist[1]<line.head[1]-55)
  assert.ok(line.right.wrist[1]<line.head[1]-55)
})
