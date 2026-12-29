import test from 'node:test'
import assert from 'node:assert/strict'
import { strToU8,zipSync } from 'fflate'
import { appleReplay,shortcutSwim,swimReader } from '../src/apple-swim.js'
import { readAppleFile } from '../src/apple-health-file.js'

const xml=`<?xml version="1.0"?>
<!DOCTYPE HealthData [<!ELEMENT Workout ANY>]>
<HealthData locale="sv_SE">
  <Record type="HKQuantityTypeIdentifierHeartRate" value="121" sourceName="Private"/>
  <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="21" durationUnit="min"
    startDate="2026-12-27 18:20:00 +0100" totalDistance="3.2" totalDistanceUnit="km"/>
  <Workout workoutActivityType="HKWorkoutActivityTypeSwimming" duration="2100" durationUnit="s"
    startDate="2026-12-26 20:10:01 +0100" totalDistance="1.5" totalDistanceUnit="km"/>
  <Workout workoutActivityType="HKWorkoutActivityTypeSwimming" sourceName="Private" duration="33.5" durationUnit="min"
    startDate="2026-12-28 00:01:00 +0100" totalDistance="1600" totalDistanceUnit="m">
    <MetadataEntry key="HKLapLength" value="25 m"/>
    <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" sum="500" unit="count"/>
    <WorkoutStatistics unit="m" type="HKQuantityTypeIdentifierDistanceSwimming" sum="1650"/>
  </Workout>
</HealthData>`
const expected=[
  {date:'2026-12-28',time:'00:01',distance:1650,seconds:2010,pool:25},
  {date:'2026-12-26',time:'20:10',distance:1500,seconds:2100,pool:null},
]
test('Apple XML retains only swimming summaries in watch-local time even across tag boundaries',async()=>{
  for(const size of [1,9,67,50000]){
    const parser=swimReader()
    for(let i=0;i<xml.length;i+=size)parser.push(xml.slice(i,i+size))
    assert.deepEqual(parser.finish(),expected)
  }
  assert.deepEqual(await readAppleFile(new File([xml],'export.xml')),expected)
})
test('zip reads only the native XML, skipping other attachments including the CDA',async()=>{
  const text=xml.replace('<Record',('<Record value="ÅÄÖ"/>'.repeat(22000))+'<Record')
  for(const level of [0,6]){
    const zip=zipSync({
      'apple_health_export/export_cda.xml':strToU8('irrelevant'.repeat(4500)),
      'apple_health_export/workout-routes/a.gpx':strToU8('route'.repeat(8000)),
      'apple_health_export/export.xml':strToU8(text),
    },{level})
    assert.deepEqual(await readAppleFile(new File([zip],'export.zip')),expected)
  }
})
test('invalid, incomplete and oversized exports do not show results',async()=>{
  for(const text of ['<foo/>',xml.slice(0,-12),'<HealthData></HealthData>']){
    await assert.rejects(readAppleFile(new File([text],'export.xml')))
  }
  await assert.rejects(readAppleFile({name:'large.zip',size:1024**3}),/för stor/)
  await assert.rejects(readAppleFile(new File([zipSync({'other.txt':strToU8(xml)})],'other.zip')))
})
test('shortcut accepts decimal minutes, rejects impossible or missing data and keeps only one summary',()=>{
  assert.deepEqual(shortcutSwim('2026-12-28;1500;32,5'),{date:'2026-12-28',time:'',distance:1500,seconds:1950,pool:null})
  for(const text of ['2026-02-30;1500;20','2026-12-28;0;32','2026-12-28;25;-20','2026-12-28;25;20;name','yesterday']){
    assert.throws(()=>shortcutSwim(text))
  }
})
test('a summary is always marked as estimated and its clock is exact even across many lengths',()=>{
  const session=expected[0]
  assert.equal(appleReplay(session,0,0),null)
  assert.equal(appleReplay({...session,distance:1625},50,0),null)
  const workout=appleReplay(session,25,2)
  assert.equal(workout.estimated,true)
  assert.equal(workout.total,session.seconds*100)
  assert.equal(workout.lengths.length,66)
  assert.equal(workout.sets[0].stroke,'breaststroke')
  assert.equal(workout.distance,1650)
})
