import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { calendar,currentRound,seasonSettings,seasonChange,seasonMeet,seasonReplay,seasonTable,seasonView } from '../shared/legends-season.js'
import { distribute,newTeam } from '../shared/legends-club.js'
import { initial,presets } from '../shared/legends-player.js'
import { groupResults } from '../shared/legends-relay-history.js'
import { replayPair } from '../src/legends-arena/history.js'
import { exampleSeason } from '../src/legends-season-demo.js'

const people=Array.from({length:33},(_,i)=>({id:'club'+i,nickname:'Spelare '+i,level:12-i%8,group:'a',
  skills:{turn:20+i},model:{...initial,...presets[i%5]}}))
const teams=distribute(people,[0,1,2,3].map(newTeam))
const settings={title:'Klubbserien',group_id:'a',first_date:'2026-09-05',interval_weeks:2,teams}
const coach={coach:true,people,groups:[{id:'a'}],today:'2026-09-05',random:()=>.5}
const member=i=>({...coach,coach:false,me:teams[i].ids[0]})
const start=()=>({...seasonSettings(settings,people,[],true),revision:1,id:'a'})
const change=(s,action,options={},ctx=coach)=>({...s,...seasonChange(s,{action:'km-season-'+action,
  round:currentRound(s),revision:s.revision,...options},ctx),revision:s.revision+1})

test('All season sizes have one meeting per stroke, reversed lanes and fair byes',()=>{
  for(let n=2;n<=8;n++){
    const schedule=calendar(n)
    const half=schedule.length/2
    assert.equal(half,n-1+n%2)
    const duels=new Set()
    for(const [i,pairs] of schedule.entries()){
      assert.equal(pairs.length,Math.floor(n/2))
      assert.equal(new Set(pairs.flat()).size,2*pairs.length)
      for(const [a,b] of pairs){
        assert.ok(a>=0&&a<n&&b>=0&&b<n)
        assert.ok(!duels.has(a+'-'+b))
        duels.add(a+'-'+b)
        if(i<half)assert.ok(schedule[i+half].some(([x,y])=>x===b&&y===a))
      }
    }
    assert.equal(duels.size,n*(n-1))
    let s={...start(),...seasonSettings({...settings,teams:distribute(people,Array.from({length:n},(_,i)=>newTeam(i)))},people,[],true)}
    for(let i=0;i<schedule.length;i++){
      assert.equal(seasonMeet(s,i).events[0].stroke,i<half?'freestyle':'medley')
      s=change(s,'run',{}, {...coach,today:s.rounds[i].date})
      const {heats}=s.rounds[i].result
      assert.deepEqual(heats.map(h=>h.entries.map(e=>e.id)),schedule[i])
      assert.ok(heats.every(h=>h.done&&h.entries.every(e=>e.total>0&&e.times.length===8&&e.reactions.length===4)))
      s=change(s,'publish')
    }
    assert.equal(s.status,'finished')
    assert.equal(currentRound(s),-1)
    const table=seasonTable(s)
    assert.equal(table.reduce((sum,t)=>sum+t.points,0),2*n*(n-1))
    assert.ok(table.every(t=>t.played===2*(n-1)))
    assert.throws(()=>change(s,'publish'),{status:409})
    assert.throws(()=>change(s,'teams',{teams}),{status:409})
  }
})

test('The season editor accepts incomplete drafts but requires four distinct club members per team at launch',()=>{
  const unfinished={...settings,teams:[newTeam(0),newTeam(1)]}
  assert.equal(seasonSettings(unfinished,people,[],false).status,'draft')
  const invalid=[unfinished,{teams:[teams[0]]},{teams:[teams[0],{...teams[1],ids:teams[0].ids}]},
    {teams:[...teams,...teams,newTeam(9)]},{first_date:'2026-02-29'},{interval_weeks:0},{title:' '},{group_id:'b'}]
  for(const item of invalid)assert.throws(()=>seasonSettings({...settings,...item},people,[],true),{status:400})
  assert.throws(()=>seasonChange(null,{action:'km-season-open',settings:{...settings,group_id:'b'}},coach),{status:403})
  assert.throws(()=>change(start(),'save',{settings}),{status:409})
})

test('Optional challenges are bound to an existing fixture and its two teams in the current half',()=>{
  const s=start()
  const [a,b]=s.rounds[1].pairs[0].ids
  const offer={round:1,opponent:b}
  const sent=change(s,'challenge',offer,member(a))
  assert.equal(sent.rounds[1].pairs[0].from,a)
  assert.equal(s.rounds[1].pairs[0].from,undefined)
  assert.throws(()=>change(sent,'challenge',offer,member(a)),{status:409})
  assert.throws(()=>change(s,'challenge',offer,{...coach,coach:false,me:'club32'}),{status:403})
  assert.throws(()=>change(s,'challenge',{...offer,opponent:a},member(a)),{status:403})
  assert.throws(()=>change(s,'challenge',{...offer,round:4},member(a)),{status:400})
  assert.throws(()=>change(sent,'accept',{round:1,opponent:a,revision:1},member(b)),{status:409})
  const agreed=change(sent,'accept',{round:1,opponent:a},member(b))
  assert.ok(agreed.rounds[1].pairs[0].accepted)
  assert.throws(()=>change(agreed,'accept',{round:1,opponent:a},member(b)),{status:409})
  const moved=change(agreed,'move',{date:'2026-09-12'},{...coach,off:['2026-09-07','2026-09-14','2026-10-05']})
  assert.deepEqual(moved.rounds.slice(0,2).map(r=>r.date),['2026-09-26','2026-10-17'])
  assert.deepEqual(moved.rounds[1].pairs,agreed.rounds[1].pairs)
  assert.equal(moved.first_date,moved.rounds[0].date)
  assert.throws(()=>change(moved,'run',{practice:true}),{status:409})
  assert.throws(()=>change(s,'move',{date:settings.first_date}),{status:400})
  assert.throws(()=>change(s,'run',{}, {...coach,off:['2026-08-31']}),{status:409})
  assert.throws(()=>change(s,'run',{}, {...coach,today:'2026-09-22',off:['2026-08-31']}),{status:409})
  assert.throws(()=>change(s,'challenge',offer,{...member(a),off:['2026-08-31']}),{status:409})
  assert.throws(()=>change(s,'run',{round:1}),{status:400})
  assert.deepEqual(change(agreed,'run').rounds[0].result,change(s,'run').rounds[0].result)
})

test('Review locks times and lineups, publication scores ties, substitutions keep team points and original replays',()=>{
  const s=start()
  assert.throws(()=>change(s,'publish'),{status:409})
  const locked=change(s,'run')
  const view=seasonView(locked,people,false)
  assert.equal(view.rounds[0].locked,true)
  assert.ok(!view.rounds[0].result&&!view.looks)
  assert.ok(seasonTable(locked).every(t=>!t.points&&!t.played))
  for(const action of ['run','move','teams','save','delete'])assert.throws(()=>change(locked,action),{status:409})
  assert.throws(()=>change(locked,'challenge',{round:1,opponent:2},member(0)),{status:409})
  const [first,second]=locked.rounds[0].result.heats
  first.entries[1].total=first.entries[0].total
  second.entries[1].total=second.entries[0].total+1
  const published=change(locked,'publish')
  const rows=seasonTable(published)
  assert.deepEqual(rows.map(t=>[t.points,t.place]),[[2,1],[1,2],[1,2],[0,4]])
  const replacement=structuredClone(teams)
  const old=replacement[0].ids[0]
  replacement[0].ids[0]='club32'
  const updated=change(published,'teams',{teams:replacement})
  assert.deepEqual(seasonTable(updated).map(t=>t.points),rows.map(t=>t.points))
  assert.equal(seasonMeet(updated,0).events[0].teams[0].ids[0],old)
  assert.equal(seasonMeet(updated,1).events[0].teams[0].ids[0],'club32')
  replacement[0].name='Nytt namn'
  assert.throws(()=>change(updated,'teams',{teams:replacement}),{status:400})
  const missing=people.filter(p=>p.id!==old)
  const masked=seasonReplay(updated,0,missing)
  assert.equal(masked.meet.events[0].teams[0].ids[0],null)
  const starter=heats=>heats.flatMap(h=>h.entries).find(e=>e.id===0).startLevel
  assert.ok(Number.isInteger(starter(published.rounds[0].result.heats)))
  assert.equal(starter(masked.meet.heats),undefined)
  assert.equal(starter(seasonView(updated,missing,false).rounds[0].result.heats),undefined)
  assert.ok(masked.people.every(p=>!p.skills&&p.id!==old))
  assert.equal(seasonView(updated,missing,false).rounds[0].result.teams[0].ids[0],null)
  const delayed=change(updated,'move',{date:'2026-10-01'})
  assert.deepEqual(delayed.rounds[0],published.rounds[0])
})

test('A practice season can be replayed and compared in 3D without leaking into a new session',async()=>{
  const request=exampleSeason()
  const id='demo'
  let revision=1
  for(let round=0;round<6;round++){
    request({action:'km-season-run',id,revision:revision++,round})
    assert.equal(request({action:'km-history'}).results.length,round*4)
    request({action:'km-season-publish',id,revision:revision++,round})
  }
  const {results}=request({action:'km-history'})
  assert.equal(results.length,24)
  const groups=groupResults(results)
  assert.equal(groups.length,8)
  const [a,b]=groups[0]
  const pair=await replayPair(request,a,b)
  assert.equal(pair.length,2)
  assert.equal(pair[0].team.legs.length,4)
  assert.equal(pair[0].team.total,a.total)
  assert.equal(exampleSeason()({action:'km-history'}).results.length,0)
})

test('SQL 191 is repeatable, grants only the service access and stores a full season',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table training_groups(id text primary key); insert into training_groups values ('a');")
  const sql=await readFile(new URL('../supabase/migrations/191_swim_legends_relay_seasons.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec(sql)
  const table='swim_legends_relay_seasons'
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    await assert.rejects(db.query('select * from '+table),{code:'42501'})
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const s=change(change(start(),'run'),'publish')
  await db.query('insert into '+table+'(group_id,title,first_date,interval_weeks,status,teams,rounds,looks) values ($1,$2,$3,$4,$5,$6,$7,$8)',
    [s.group_id,s.title,s.first_date,s.interval_weeks,s.status,JSON.stringify(s.teams),JSON.stringify(s.rounds),JSON.stringify(s.looks)])
  const result=await db.query('select * from '+table)
  assert.deepEqual(result.rows[0].rounds,s.rounds)
  assert.deepEqual(result.rows[0].looks,s.looks)
  await assert.rejects(db.query('update '+table+' set rounds=\'[]\''),{code:'23514'})
})
