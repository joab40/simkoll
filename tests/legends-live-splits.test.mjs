import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../shared/legends-player.js'
import { relayExample } from '../src/legends-arena/race.js'
import { laneTrack,timeAt } from '../src/legends-arena/telemetry.js'
import { lastSplit,resultTrack,splitRows,trainingTrack } from '../src/legends-arena/splits.js'

function example(distance,pool){
  const times=Array.from({length:distance/pool},(_,i)=>pool*61+i)
  const score={times,reactions:[71],total:times.reduce((a,b)=>a+b)}
  const track=resultTrack({distance,stroke:'freestyle'},pool,score,[{model:initial,nickname:'Nova'}])
  return {times,track,rows:splitRows(track)}
}
test('25 and 50 splits reconcile with every saved wall and never reveal the next passage',()=>{
  for(const distance of [50,100,200])for(const pool of [25,50]){
    const {rows,times,track}=example(distance,pool)
    assert.equal(rows.length,distance/25)
    for(const [i,row] of rows.entries()){
      assert.equal(lastSplit(rows,row.t-.0001),rows[i-1])
      assert.equal(lastSplit(rows,row.t),row)
      assert.equal(row.d,25*(i+1))
      assert.equal(row.wall,row.d%pool===0)
      assert.equal(row.lap25,row.total-(rows[i-1]?.total||0))
      assert.equal(row.lap50,i%2?row.lap25+rows[i-1].lap25:null)
      if(row.wall)assert.equal(row.total,times.slice(0,row.d/pool).reduce((a,b)=>a+b))
      else assert.equal(row.total,Math.round(timeAt(track,row.d)*100))
    }
    assert.equal(rows.at(-1).total,track.p.total)
    if(pool===50)assert.notEqual(rows[0].lap25,times[0]/2)
  }
})
test('2D club heats use saved lengths in hundredths and the same live clock',()=>{
  const rows=splitRows(trainingTrack({times:[1574,1603,1611,1664]},1))
  assert.equal(lastSplit(rows,31.76).d,25)
  assert.equal(lastSplit(rows,31.77).lap50,3177)
  assert.equal(lastSplit(rows,64.52).total,6452)
})
test('distance events report complete fifties including the finish',()=>{
  for(const distance of [400,800,1500])for(const pool of [25,50]){
    const {rows,track}=example(distance,pool)
    assert.equal(rows.length,distance/50)
    assert.ok(rows.every(r=>r.lap25===null&&r.wall))
    assert.equal(rows.reduce((n,r)=>n+r.lap50,0),track.p.total)
  }
})
test('relay changes belong to the incoming touch and outgoing splits restart on that clock',()=>{
  for(const pool of [25,50])for(const distance of [25,50,100,200]){
    if(distance<pool)continue
    for(const p of relayExample('freestyle',distance,pool).swimmers){
      const rows=splitRows(laneTrack(p))
      let total=0
      for(const leg of p.legs){
        const own=rows.filter(r=>r.leg===leg)
        assert.equal(own.length,distance/25)
        assert.equal(own[0].lap25,own[0].total-total)
        assert.equal(own[0].lap50,null)
        assert.equal(own.at(-1).legTime,leg.total)
        total+=leg.total
        assert.equal(lastSplit(rows,total/100),own.at(-1))
        assert.equal(own.at(-1).total,total)
        assert.equal(own.at(-1).end,true)
        if(distance>=50)assert.equal(own.reduce((n,r)=>n+r.lap50,0),leg.total)
      }
      assert.equal(total,p.total)
    }
  }
})
