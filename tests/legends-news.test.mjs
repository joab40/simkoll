import test from 'node:test'
import assert from 'node:assert/strict'
import { clubAgenda,clubHighlights,newsPreview } from '../shared/legends-news.js'
import { initial } from '../shared/legends-player.js'
import { defaultTour } from '../shared/legends-tour-season.js'

const today='2027-01-26'
const swim={key:'25-50-breaststroke',raceClass:'Dam',stage:'youth',source:'KM',date:today,total:3119}
const stories=(rows,line=()=>undefined)=>clubHighlights([{id:'a',nickname:'Nova',results:rows}],today,line)

test('Home shows highlights in feed order and reserves one spot for a game event',()=>{
  const events=[{kind:'km'},{kind:'tour'},{kind:'relay'}]
  const results=stories([0,1,2,3].map(i=>({...swim,date:'2027-01-2'+(6-i),place:1,total:3119+i})))
  const preview=(stories,events)=>newsPreview({today,stories,events},'other',()=>initial).items
  assert.deepEqual(preview(results,events).map(i=>i.story?.total||i.event.kind),[3119,3120,'km'])
  assert.deepEqual(preview(results,[]).map(i=>i.story.total),[3119,3120,3121])
  assert.equal(preview(results,[])[0].mine,false)
  assert.deepEqual(preview([],events),events.map(event=>({event})))
  assert.deepEqual(preview([],[]),[])
})

test('Club News compares the fastest swim each day across KM and tour with the entire earlier history',()=>{
  const rows=[
    {...swim,source:'Sundsvall Cup',place:1,simulated:true},
    {...swim,total:3140},{...swim,total:3151,date:'2026-11-10'},
    {...swim,total:3100,date:'2026-11-11',key:'50-50-breaststroke'},
    {...swim,total:3000,date:'2026-11-12',raceClass:'Herr'},
    {...swim,total:3100,date:'2027-01-27'},
    {...swim,total:3100,date:'2027-01-22',source:'Testlopp'},
    {...swim,key:'25-4x50-medley',place:1},{...swim,total:0,place:2},
  ]
  const feed=stories(rows)
  assert.deepEqual(stories(rows.reverse()),feed)
  assert.equal(feed.length,1)
  assert.equal(feed[0].improvement,32)
  assert.equal(feed[0].place,1)
  assert.equal(feed[0].simulated,true)
  assert.equal(feed[0].bestAqua,true)
  assert.equal(feed[0].points,752)
  assert.equal(stories([swim])[0].improvement,undefined)
  assert.equal(stories([swim,{...swim,date:'2026-12-27'}])[0].improvement,undefined)
})

test('News distinguishes beaten, tied and near club lines with an exact one percent boundary',()=>{
  for(const gap of [-1,0,31,32]){
    const [item]=stories([{...swim,total:3119+gap}],(key,category,level)=>{
      assert.deepEqual([key,category,level],[swim.key,'Dam','KJR'])
      return 3119
    })
    assert.deepEqual(item.line,gap>31?undefined:{level:'KJR',time:3119,gap})
  }
  const line=(_key,_category,id)=>id==='KJR'?3200:3100
  assert.equal(stories([{...swim,stage:'senior'}],line)[0].line.gap,19)
  assert.equal(stories([{...swim,raceClass:'Herr-junior',stage:undefined}],line)[0].line.level,'KJR')
  const junior={...swim,stage:'junior',seniorStart:true}
  assert.equal(stories([junior],line)[0].line.level,'KJR')
  assert.equal(stories([{...junior,total:3099}],line)[0].line.level,'KR')
  assert.equal(stories([{...swim,raceClass:undefined,place:1}],()=>assert.fail('unknown class'))[0].line,undefined)
  assert.equal(stories([swim],()=>null)[0].line,undefined)
})

test('News uses 30 Stockholm dates and leaves repeated slower swims out of the record chase',()=>{
  const rows=[{...swim,date:'2026-12-28',total:3100},{...swim,total:3133,place:3}]
  const feed=stories(rows,()=>3119)
  assert.equal(feed.length,2)
  assert.equal(feed[0].line,undefined)
  assert.equal(feed[0].improvement,undefined)
  assert.equal(feed[1].line.gap,-19)
  assert.equal(feed[1].bestAqua,true)
  assert.deepEqual(stories([{...swim,date:'2026-12-27',place:1}]),[])
  assert.deepEqual(stories([]),[])
})

test('Agenda follows season and publication settings and omits completed, private and out-of-week events',()=>{
  const config=structuredClone(defaultTour)
  config.seasons['2027-1'].paused=['v27-016']
  const meets=['racing','open','seeded','draft','finished'].map(status=>({id:status,title:status,
    status,entry_mode:'self',meet_date:today,records:{private:true}}))
  const relay={event:'medley',published:true,week_start:'2027-01-25',teams:['secret']}
  const events=clubAgenda(today,meets,relay,config)
  assert.deepEqual(events.filter(e=>e.kind==='km').map(e=>e.id),['racing','open','seeded'])
  assert.equal(events.find(e=>e.id==='open').status,'Anmälan öppen')
  assert.equal(events.find(e=>e.kind==='relay').date,'2027-01-31')
  assert.equal(events.some(e=>e.id==='v27-016'||e.id==='v27-001'),false)
  assert.ok(events.some(e=>e.kind==='tour'&&e.closes>=today))
  assert.ok(events.some(e=>e.kind==='tour'&&!e.closes))
  assert.equal(events.every((e,i)=>!i||events[i-1].date<=e.date),true)
  assert.doesNotMatch(JSON.stringify(events),/secret|private|draft|finished/)
  config.seasons['2027-1'].enabled=false
  for(const change of [{published:false},{simulated:true},{week_start:'2027-02-01'}])
    assert.deepEqual(clubAgenda(today,[],{...relay,...change},config),[])
})
