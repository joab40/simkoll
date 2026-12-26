import test from 'node:test'
import assert from 'node:assert/strict'
import { aquaBests, aquaPoints, aquaRanking } from '../shared/legends-aqua.js'
import { eventsByKey } from '../shared/legends-monitor.js'

const swim={key:'25-50-breaststroke',raceClass:'Dam',total:3200,source:'KM',date:'2027-01-03',stage:'youth'}

test('AQUA uses both 2026 tables and truncates by class and course, even for long swims',()=>{
  for(const key of Object.keys(eventsByKey)){
    for(const raceClass of ['Dam','Herr'])assert.ok(aquaPoints({...swim,key,raceClass})>0,key)
  }
  assert.equal(aquaPoints(swim),696)
  assert.equal(aquaPoints({...swim,total:3855}),398)
  assert.equal(aquaPoints({...swim,raceClass:'Herr-junior'}),473)
  assert.equal(aquaPoints({...swim,total:2837}),1000)
  assert.equal(aquaPoints({...swim,key:'50-50-breaststroke',total:2916}),1000)
  assert.equal(aquaPoints({...swim,key:'25-1500-freestyle',total:90824}),1000)
  assert.equal(aquaPoints({...swim,key:'50-1500-freestyle',raceClass:'Herr',total:87067}),1000)
  assert.ok(aquaPoints({...swim,total:2836})>1000)
  for(const invalid of [{raceClass:null},{raceClass:'mixed'},{total:0},{total:'3200'},{total:1.5},
    {key:'50-100-medley'},{key:'25-4x50-freestyle'},{key:'toString'}])
    assert.equal(aquaPoints({...swim,...invalid}),null)
})

test('one place per avatar, ties share rank and filtering finds the best eligible swim in the selection',()=>{
  const first=aquaBests([swim,{...swim,total:3400},{...swim,total:2500,source:'Testlopp'},
    {...swim,key:'50-100-freestyle',stage:'junior',total:5171,simulated:true}])
  assert.equal(first.length,2)
  assert.equal(first[0].simulated,true)
  const people=[{nickname:'Ren',mine:true,aqua:first},{nickname:'Lia',aqua:aquaBests([{...swim,total:2837}])},
    {nickname:'Ren',aqua:aquaBests([{...swim,total:3300,raceClass:'Herr'}])},{nickname:'Leo',aqua:[]}]
  const rank=filters=>aquaRanking(people,filters)
  assert.deepEqual(rank().map(r=>[r.nickname,r.rank]),[['Lia',1],['Ren',1],['Ren',3]])
  assert.equal(rank({pool:'50'})[0].mine,true)
  assert.deepEqual(rank({stroke:'breaststroke'}).map(r=>r.rank),[1,2,3])
  assert.equal(rank({stage:'youth'}).find(r=>r.mine).points,696)
  assert.equal(rank({category:'Herr'})[0].rank,1)
  assert.deepEqual(rank({pool:25,stage:'junior'}),[])
  assert.equal(first[0].rank,undefined)
})
