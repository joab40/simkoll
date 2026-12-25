import test from 'node:test'
import assert from 'node:assert/strict'
import { utils,write } from 'xlsx'
import { classes,editFields,recordEvents,recordSlot,recordBookError,rowError,parseRecordTime } from '../shared/legends-record-book.js'
import { trialEvents,trialKey } from '../shared/legends-trials.js'
import { lookupRecord,recordLine,referenceLines } from '../src/legends-arena/records.js'
import snapshot from '../src/legends-arena/record-snapshot.json' with {type:'json'}
import { referenceDistance,referenceTime } from '../src/legends-arena/telemetry.js'
import { clubTemplate,importRows,readRecords } from '../src/legends-record-import.js'

const code='25-100-freestyle'
const row={time:'1:01,25',holder:'Åsa',meet:'KM',date:'2025-11-18',splits:'14,20 | 29,40 | 45,50'}
const key=code+'|Dam|KR'
const changes={[key]:row}

test('every snapshot entry has a valid course, source and time and no installation-specific club times',()=>{
  for(const id of Object.keys(snapshot)){
    const {event,category,level}=recordSlot(id)
    assert.ok(!['KJR','KR'].includes(level))
    const result=lookupRecord(event.code,category,level)
    assert.match(result.url,/^https:\/\//)
    assert.equal(rowError(event,editFields(result)),'',id)
  }
  for(const pool of [25,50])for(const category of classes){
    for(const ev of trialEvents(pool)){
      const id=trialKey(pool,ev)
      for(const level of ['SR','SJR','NR','ER','VR'])assert.ok(lookupRecord(id,category,level),[id,category,level].join(' '))
    }
    assert.ok(lookupRecord(pool+'-4x200-freestyle',category,'VR'))
  }
  assert.ok(lookupRecord('25-100-medley','Herr','SR'))
  assert.equal(lookupRecord('50-100-medley','Herr','SR'),null)
})

test('published times replace only the requested event, class and category. Null hides and removal restores a reference',()=>{
  assert.equal(recordBookError(changes),'')
  const record=lookupRecord(code,'Dam','KR',changes)
  assert.equal(record.total,6125)
  assert.deepEqual(editFields(record),row)
  for(const id of ['50-100-freestyle|Dam|KR',code+'|Herr|KR',code+'|Dam|KJR','25-100-medley|Dam|KR'])
    assert.equal(lookupRecord(...id.split('|'),changes),null)
  const sr=code+'|Dam|SR'
  assert.equal(lookupRecord(code,'Dam','SR',{[sr]:null}),null)
  assert.equal(lookupRecord(code,'Dam','SR',{[sr]:row}).total,6125)
  assert.equal(lookupRecord(code,'Dam','SR',{}).total,snapshot[sr][0])
})

test('the record clock uses cumulative walls, stays at the finish and keeps real, PB and game times distinct',()=>{
  const race={code,distance:100}
  const lines=referenceLines(race,[],{lane:4},{club:5921,bests:{4:6330}},'Dam',changes)
  const byId=id=>lines.find(l=>l.id===id)
  assert.equal(byId('SPEL').total,5921)
  assert.equal(byId('PB').total,6330)
  assert.equal(referenceTime(byId('KR'),50,100),29.40)
  assert.equal(referenceDistance(byId('KR'),14.20,100),25)
  assert.ok(Math.abs(referenceTime(byId('KR'),37.5,100)-21.8)<1e-8)
  assert.equal(referenceDistance(byId('KR'),100,100),100)
  assert.equal(referenceDistance(byId('KR'),-2,100),0)
  const avg=recordLine({total:6000,splits:[]},100)
  assert.equal(referenceDistance(avg,30,100),50)
  assert.equal(referenceTime(avg,25,100),15)
  const relay=recordLine({total:22000,splits:[5200,10700,16300]},400)
  assert.equal(referenceDistance(relay,107,400),200)
})

test('bad times, dates, split counts, duplicate keys and unknown fields cannot be published',()=>{
  assert.equal(parseRecordTime('1:02.5'),6250)
  for(const time of ['1:60,20','0:00,00','12,123','',-1,null])assert.equal(parseRecordTime(time),null)
  for(const bad of [{time:'2,34'},{date:'2024-02-31'},{date:'2099-01-01'},{holder:5},{url:'x'},
    {splits:'30 21 55'},{splits:'29,90 45'},{splits:'25|37|62'},{splits:'21||45'}]){
    assert.ok(recordBookError({[key]:{...row,...bad}}))
  }
  assert.ok(recordBookError({'50-100-freestyle|Dam|KR':row}))
  for(const value of [null,[],{[key+'|extra']:row},{'constructor|Dam|SR':null},{'25-100-medley|Mix|NR':null}])
    assert.ok(recordBookError(value))
  const rows=clubTemplate(changes)
  assert.equal(rows.length,1+Object.keys(recordEvents).length*4)
  assert.deepEqual(importRows(rows),changes)
  assert.throws(()=>importRows([...rows,rows.find(r=>r[4]===row.time)]),/Dubblett/)
  assert.throws(()=>importRows([rows[0],[25,'Herr','100 m frisim','KR','','Namn']]),/Rad 2/)
})

test('CSV preserves Swedish characters, Excel clock and calendar cells round-trip',async()=>{
  const header=clubTemplate({})[0]
  const csv=[header,[25,'Dam','100 m frisim','KR',row.time,row.holder,row.date,row.meet,row.splits]].map(r=>r.join(';')).join('\n')
  assert.deepEqual(await readRecords(new File([csv],'tider.csv')),changes)
  const sheet=utils.aoa_to_sheet([header,[25,'Damer','100 m frisim','KR',61.25/86400,'Åsa',45658,'KM',row.splits]])
  const book=utils.book_new()
  utils.book_append_sheet(book,sheet,'Rekord')
  const records=await readRecords(new File([write(book,{bookType:'xlsx',type:'buffer'})],'tider.xlsx'))
  assert.deepEqual(records[key],{...row,date:'2025-01-01'})
  await assert.rejects(readRecords(new File(['x'],'tider.exe')),/Excel/)
})
