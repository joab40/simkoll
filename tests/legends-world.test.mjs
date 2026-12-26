import test from 'node:test'
import assert from 'node:assert/strict'
import {places,pointAt,remainingPath,stops,walkFrame,worldLight} from '../src/legends-world.js'

test('A swimmer can travel in both directions between every pair of doors',()=>{
  assert.deepEqual(Object.keys(places).sort(),['club','gym','hall','pool'])
  const doors=Object.keys(places).map(id=>stops[id])
  assert.equal(new Set(doors).size,4)
  for(const start of [...doors,stops.quay])for(const end of doors){
    assert.ok(Number.isFinite(end))
    let previous=start
    for(let ms=0;ms<=6000;ms+=50){
      const {distance,fraction,stride}=walkFrame(start,end,ms)
      assert.ok(fraction>=0&&fraction<=1&&stride>=0&&stride<=1)
      assert.ok((distance-previous)*Math.sign(end-start)>=0)
      assert.ok(Math.abs(distance-previous)<18)
      const {x,y}=pointAt(distance)
      assert.ok(x>=432&&x<=1486&&y>=318&&y<=645)
      if(x>=510&&x<=800)assert.ok(y>452,'stay off the water')
      if(x>800&&x<1390)assert.ok(y>600,'stay off the roof')
      previous=distance
    }
    assert.equal(previous,end)
    assert.deepEqual(walkFrame(start,end,Infinity),{distance:end,fraction:1,stride:0})
  }
})

test('Changing direction starts at the current foot position and retraces the promenade',()=>{
  const {distance}=walkFrame(stops.gym,stops.club,2100)
  assert.ok(distance>stops.pool&&distance<stops.club)
  assert.equal(walkFrame(distance,stops.gym,0).distance,distance)
  const back=remainingPath(distance,stops.gym).split(' ')
  assert.deepEqual(back,remainingPath(stops.gym,distance).split(' ').reverse())
  assert.equal(back.at(-1),'432,318')
  assert.ok(back.includes('527,491'))
})

test('Visiting a venue only opens an activity and sets its initial selection',()=>{
  const action=(place,screen)=>places[place].actions.find(([,id])=>id===screen)?.[2]
  assert.deepEqual(action('pool','trial'),{pool:50})
  assert.deepEqual(action('pool','special'),{pool:50})
  assert.deepEqual(action('hall','trial'),{pool:25})
  assert.deepEqual(action('gym','center'),{gym:true})
  assert.deepEqual(action('club','trial'),{panel:'challenges'})
  assert.ok(places.hall.actions.some(([,id])=>id==='relay'))
  assert.ok(places.hall.actions.some(([,id])=>id==='tour'))
})

test('Light follows Stockholm time, including summer time, with dawn and dusk fades',()=>{
  const winter=(hour,mode)=>worldLight(new Date('2026-12-26T'+hour+':00Z'),mode)
  assert.deepEqual(winter('05:00'),{time:'06:00',night:1})
  assert.equal(winter('06:00').night,.5)
  assert.equal(winter('07:00').night,0)
  assert.equal(winter('17:00').night,0)
  assert.equal(winter('18:30').night,.75)
  assert.equal(winter('19:00').night,1)
  assert.equal(winter('23:00').night,1)
  assert.deepEqual(worldLight(new Date('2026-07-26T17:00:00Z')),{time:'19:00',night:.5})
  assert.deepEqual(winter('20:05','day'),{time:'21:05',night:0})
  assert.deepEqual(winter('10:05','evening'),{time:'11:05',night:1})
})
