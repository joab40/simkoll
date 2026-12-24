import test from 'node:test'
import assert from 'node:assert/strict'
import { studio, duel, relayExample, sectionPlan, raceFromHeat } from '../src/legends-arena/race.js'
import { metersAt, timeAt, telemetry, laneTrack, margin, poolX, exchanges, referenceDistance, referenceTime } from '../src/legends-arena/telemetry.js'
import { recordsFor, referenceLines, relayBests } from '../src/legends-arena/records.js'
import { eventChoices, eventCode, swimRace } from '../shared/legends-km-engine.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
test('all events reuse the animation track, hit each wall exactly and remain monotone on turns and exchanges',()=>{
  for(const pool of [25,50])for(const event of eventChoices(pool)){
    const p=studio.swimmers[0]
    const score=swimRace(event,pool,[p],()=>.5)
    const race=event.relay?relayExample(event.stroke,event.distance,pool):raceFromHeat({
      event,pool,laneCount:8,lanes:[{...score,lane:1,swimmers:[p]}]})
    assert.equal(race.code,pool+'-'+eventCode(event))
    for(const lane of race.swimmers){
      const tr=laneTrack(lane)
      assert.equal(tr.distance,race.distance)
      assert.equal(tr.splits.at(-1).t,lane.finish)
      assert.deepEqual(tr.splits.filter(s=>s.wall).map(s=>s.t),lane.marks)
      for(const [i,s] of tr.splits.entries()){
        near(metersAt(tr,s.t),s.d)
        if(i)assert.ok(s.t>tr.splits[i-1].t)
      }
      for(const leg of lane.legs||[lane]){
        for(let i=0;i<leg.marks.length;i++){
          const plan=sectionPlan(leg,i)
          const base=((leg.number||1)-1)*event.distance+pool*i
          near(timeAt(tr,base+15),leg.start+plan.outFifteen)
          near(timeAt(tr,base+pool-5),leg.start+plan.inFive)
        }
      }
      for(let i=1;i<tr.points.length;i++){
        assert.ok(tr.points[i].t>tr.points[i-1].t)
        assert.ok(tr.points[i].d>=tr.points[i-1].d)
      }
      near(metersAt(tr,-2),0)
      near(metersAt(tr,lane.finish+1),race.distance)
    }
  }
})

test('places compare total distance, including swimmers returning from opposite walls, ties and the finish',()=>{
  const tracks=duel.swimmers.map(laneTrack)
  const {field}=telemetry(duel,tracks,duel.finish+1)
  near(field[1].gap,(field[1].p.total-field[0].p.total)/100)
  near(margin(field[0],field[1]),-field[1].gap)
  assert.ok(field.every(row=>!row.speed&&!row.pulse&&row.done))
  const tied=telemetry(duel,[tracks[0],tracks[0]],duel.finish).field
  assert.deepEqual(tied.map(r=>r.rank),[1,1])
  const first=duel.swimmers[0]
  const slow=laneTrack({...first,marks:[14.5,29],finish:29,total:2900})
  const turning=telemetry(duel,[slow,tracks[0]],13.5).field
  assert.equal(turning[0].p,first)
  assert.ok(turning[0].d>25&&turning[1].d<25)
  near(turning[1].gap,13.5-timeAt(tracks[0],turning[1].d))
  assert.deepEqual([0,24,25,26,50,51,100].map(d=>poolX(d,25)),[0,24,25,24,0,1,0])
  const touch=first.split
  const later=laneTrack({...first,lane:1,marks:[touch+.1,first.finish]})
  const wait=telemetry(duel,[later,tracks[0]],touch+.2).field
  near(wait[0].d,25)
  near(wait[1].d,25)
  assert.equal(wait[0].p,first)
  near(wait[1].gap,.1)
  const before=telemetry(duel,tracks,5)
  telemetry(duel,tracks,duel.end)
  assert.deepEqual(telemetry(duel,tracks,5),before)
})

test('synced PB clips move the line with the ghost but never count it as another competitor',()=>{
  const [a,b]=duel.swimmers
  const tracks=[laneTrack(a),laneTrack({...b,ghost:true})]
  const race={...duel,clip:{offset:b.split-a.split}}
  const {field,rows}=telemetry(race,tracks,a.split)
  const line=referenceLines(race,tracks,a,null,'Dam')[0]
  assert.equal(field.length,1)
  near(rows[1].t,b.split)
  near(referenceDistance(line,a.split,race.distance),25)
  near(referenceTime(line,25,50),a.split)
  near(referenceDistance({total:2500},12.5,50),25)
  near(referenceTime({total:2500},25,50),12.5)
  assert.equal(referenceLines(duel,[tracks[0]],a,null,'Dam')[0].total,undefined)
})

test('relay changes reveal places gained only on release and never double-charge the leg',()=>{
  const race=relayExample('freestyle',50,25)
  const [a,b]=race.swimmers
  const rows=[a,b].map(p=>({p:structuredClone(p),t:25}))
  rows[0].p.legs[1]={start:25,reaction:.42}
  rows[1].p.legs[1]={start:25.1,reaction:.15}
  assert.deepEqual(exchanges(rows,rows[0]),[null,null,null])
  rows[0].t=rows[1].t=25.42
  assert.equal(exchanges(rows,rows[1])[0].gained,1)
  assert.equal(exchanges(rows,rows[0])[0].gained,-1)
  const tracks=[a,b].map(laneTrack)
  const at=t=>telemetry(race,tracks,t).rows[0]
  for(const leg of a.legs.slice(1)){
    assert.equal(at(leg.start).leg,leg)
    assert.equal(at(leg.start-.01).leg.number,leg.number-1)
    near(at(leg.start+leg.reaction).d,50*(leg.number-1))
  }
})

test('relay bests require a prior official result, exact course and the same four in swimming order',()=>{
  const ids=['a','b','c','d']
  const event={distance:50,stroke:'medley',teams:[{ids}]}
  const heat={event,pool:25,meetId:'cup',heatIndex:2,lanes:[{id:0,lane:4}]}
  const entry={kind:'km',meetId:'older',team:{ids},pool:25,distance:50,stroke:'medley',total:11303}
  const results=[entry,{...entry,pool:50,total:10300},{...entry,kind:'sim',total:10100},
    {...entry,team:{ids:[...ids].reverse()},total:11111},{...entry,meetId:'cup',heat:2,total:11001},{...entry,total:10999}]
  assert.deepEqual(relayBests(results,heat),{bests:{4:11303},club:11111})
})

test('reference tables never substitute a class, a missing event or a different pool',()=>{
  assert.equal(recordsFor('25-50-freestyle','Herr').VR,1990)
  assert.equal(recordsFor('50-50-freestyle','Herr').VR,2088)
  assert.equal(recordsFor('50-50-freestyle','Dam').SR,2361)
  assert.deepEqual(recordsFor('25-4x25-medley','Dam'),{})
  assert.deepEqual(recordsFor('25-50-freestyle',''),{})
  assert.equal(recordsFor('50-4x50-freestyle','Dam').VR,null)
  for(const pool of [25,50])for(const event of eventChoices(pool).filter(e=>!e.relay)){
    for(const category of ['Dam','Herr']){
      const {SR,VR}=recordsFor(pool+'-'+eventCode(event),category)
      assert.ok(SR>=VR&&VR>0)
    }
  }
})
