import test from 'node:test'
import assert from 'node:assert/strict'
import { eventChoices } from '../shared/legends-km-engine.js'
import { relayExample, motion, footRelease } from '../src/legends-arena/race.js'
import { startingTeams, relayAnalysis, clipFrame, clipPosition, clipStart, clipEnd, seconds } from '../src/legends-arena/relay.js'

test('start lists include only complete visible teams, in lane and relay order, with no simulation',()=>{
  const roster=Array.from({length:16},(_,id)=>({nickname:'Person '+id,model:{avatar:id%5},growth:{height:1.04}}))
  const people=new Map(roster.map((p,id)=>[id,p]))
  people.delete(5)
  const teams=Array.from({length:4},(_,i)=>({name:'Lag '+i,color:i,crest:i,ids:[3,1,0,2].map(n=>n+i*4)}))
  const entries=[{id:0,lane:4},{id:1,lane:5},{id:2,lane:3},{id:3,lane:6,dns:true}]
  for(const pool of [25,50]){
    for(const event of eventChoices(pool).filter(e=>e.relay)){
      const shown=startingTeams(entries,{...event,teams},pool,people)
      assert.deepEqual(shown.map(t=>[t.lane,t.name,t.crest]),[[3,'Lag 2',2],[4,'Lag 0',0]])
      const [team]=shown
      assert.deepEqual(team.legs.map(l=>l.name),teams[2].ids.map(id=>roster[id].nickname))
      assert.equal(team.legs[0].model,roster[11].model)
      assert.equal(team.legs[0].growth,roster[11].growth)
      assert.deepEqual(team.legs.flatMap(l=>l.strokes),event.stroke==='medley'?
        ['backstroke','breaststroke','butterfly','freestyle']:Array(4).fill('freestyle'))
      assert.equal(team.times,undefined)
    }
  }
  assert.deepEqual(startingTeams(entries,{teams,relay:true,distance:50,stroke:'freestyle'},25,new Map()),[])
})

test('three takeovers exclude start reaction and preserve the original split clocks for all KM formats',()=>{
  let formats=0
  for(const pool of [25,50])for(const event of eventChoices(pool).filter(e=>e.relay)){
    formats++
    const {swimmers}=relayExample(event.stroke,event.distance,pool)
    for(const team of swimmers){
      const before=structuredClone(team)
      const {changes,total,spread}=relayAnalysis(team)
      const [,a,b,c]=team.reactions
      assert.equal(total,a+b+c)
      assert.equal(spread,Math.max(a,b,c)-Math.min(a,b,c))
      assert.equal(changes.length,3)
      for(const [index,change] of changes.entries()){
        const {incoming,outgoing,touch,delay,release}=change
        assert.equal(incoming,team.legs[index])
        assert.equal(outgoing,team.legs[index+1])
        assert.equal(touch,team.times.slice(0,(index+1)*event.distance/pool).reduce((a,b)=>a+b,0))
        assert.deepEqual(clipFrame(change,0),{stamp:touch,phase:'Hand i väggen'})
        assert.deepEqual(clipFrame(change,delay),{stamp:release,phase:'Fötterna lämnar pallen'})
        assert.equal(release,touch+team.reactions[index+1])
        assert.ok(Math.abs(motion(incoming,touch/100-incoming.start).done)<1e-10)
        assert.ok(Math.abs(motion(outgoing,release/100-outgoing.start).launch-footRelease)<1e-10)
      }
      assert.deepEqual(team,before)
    }
  }
  assert.equal(formats,12) // includes 4 × 200 m freestyle on both courses
})

test('comparison synchronizes wall contact without aligning different release times',()=>{
  const a={touch:2801,delay:17},b={touch:3180,delay:28}
  for(const offset of [clipStart,-1,0,17,28,clipEnd]){
    assert.equal(clipFrame(b,offset).stamp-clipFrame(a,offset).stamp,b.touch-a.touch)
  }
  assert.equal(clipFrame(a,17).phase,'Fötterna lämnar pallen')
  assert.equal(clipFrame(b,17).phase,'På pallen')
  assert.equal(clipFrame(a,28).phase,'Dyk')
  assert.equal(seconds(7),'0,07 s')
})

test('slow motion stops precisely on contact even on a dropped frame and can resume through release',()=>{
  for(const speed of [.25,.5,1]){
    assert.deepEqual(clipPosition(clipStart,400/speed,speed,true),{position:clipStart+40,paused:false})
    assert.deepEqual(clipPosition(-1,180,speed,true),{position:0,paused:true})
    assert.deepEqual(clipPosition(0,200/speed,speed,true),{position:20,paused:false})
    assert.deepEqual(clipPosition(clipStart,30000,speed,false),{position:clipEnd,paused:true})
  }
})
