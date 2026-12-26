import test from 'node:test'
import assert from 'node:assert/strict'
import {places,pointAt,remainingPath,stops,walkFrame,worldLight} from '../src/legends-world.js'
import {walkArm,walkPose} from '../src/legends-graphics/walk-pose.js'
import {venueFor,venues} from '../shared/legends-venues.js'

test('walking keeps a foot planted, counter-swings the arms and loops without a jump',()=>{
  assert.deepEqual(walkPose(0,1),walkPose(1,1))
  for(let i=0;i<100;i++){
    const {near,far,swing}=walkPose(i/100,1)
    const planted=i<50?far:near
    assert.equal(planted.angle,0)
    assert.equal(planted.ankle[1],i<50?240:244)
    for(const leg of [near,far])assert.ok(leg.knee.every(Number.isFinite))
    for(const side of [-1,1]){
      const {root,elbow,wrist}=walkArm(side,26,swing,1,0,0)
      const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
      assert.ok(Math.abs(length(root,elbow)-29)<1e-6)
      assert.ok(Math.abs(length(elbow,wrist)-27)<1e-6)
      if(Math.abs(swing)>.9)assert.ok((wrist[0]-root[0])*swing*side<0)
    }
  }
})

test('the raised hand stays inside the map canvas throughout a greeting',()=>{
  for(let i=0;i<=200;i++)for(const t of [0,Math.PI/26,3*Math.PI/26]){
    const wave=i/200
    const {wrist,lower}=walkArm(1,29,0,0,wave,t)
    const tips=wave>.65?[[-9,14],[-4,19],[2,20],[9,17],[14,7]]:[[-6,13],[5,13],[9,8]]
    for(const [x,y] of tips){
      assert.ok(wrist[0]+1.16*(x*Math.cos(lower)+y*Math.sin(lower))<91)
    }
  }
})

test('A swimmer can travel in both directions between every pair of doors',()=>{
  assert.deepEqual(Object.keys(places).sort(),['club','gym','hall','outdoor','pool'])
  const doors=Object.keys(places).map(id=>stops[id])
  assert.equal(new Set(doors).size,5)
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
  const {distance}=walkFrame(stops.outdoor,stops.gym,2100)
  assert.ok(distance>stops.pool&&distance<stops.club)
  assert.equal(walkFrame(distance,stops.outdoor,0).distance,distance)
  const back=remainingPath(distance,stops.outdoor).split(' ')
  assert.deepEqual(back,remainingPath(stops.outdoor,distance).split(' ').reverse())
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

test('the three gyms have distinct entrances and bodyweight bars share a lift',()=>{
  assert.ok(places.gym.pin[0]>1000 && places.gym.pin[1]<325)
  assert.ok(places.outdoor.pin[0]<places.pool.pin[0])
  const menu=place=>places[place].actions.filter(([,screen])=>screen==='center').map(([,,options])=>options)
  assert.deepEqual(menu('hall'),[{venue:'deck'},{venue:'loft'}])
  assert.deepEqual(venues.deck.modes,['rope','jump','core'])
  assert.deepEqual(venues.loft.modes,['pushup','pullup'])
  assert.deepEqual(menu('outdoor'),['crunch','handstand','pullup'].map(mode=>({venue:'outdoor',mode})))
  for(const [id,room] of Object.entries(venues)){
    for(const mode of room.modes)assert.equal(venueFor(mode,id),id)
    assert.equal(venueFor('deadlift',id),null)
  }
  assert.equal(venueFor('pullup'),null)
  assert.equal(venueFor('handstand'),'outdoor')
  assert.equal(venueFor('pushup'),'loft')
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
