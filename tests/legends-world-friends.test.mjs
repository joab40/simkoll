import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { initial,presets,saveOutfit } from '../shared/legends-player.js'
import { guestPose,guestLimit,mapVisitors,practiceSquads,pickTeammate } from '../src/legends-world.js'

process.env.SUPABASE_URL='https://simkoll-test.invalid'
process.env.SUPABASE_SECRET_KEY='fixture-only'
const {legendsPlayer}=await import('../server/legends-player.js')

test('Visitors turn around on land, stop to wave and respect reduced motion',()=>{
  for(let i=0;i<guestLimit;i++){
    const directions=new Set()
    let last,waved=false
    for(let n=0;n<1500;n++){
      const p=guestPose(i,n/100)
      directions.add(p.direction)
      assert.ok(p.x>0&&p.x<1672&&p.y>0&&p.y<800)
      if(p.x>=510&&p.x<=800)assert.ok(p.y>452||p.y<264)
      if(p.x>=1000&&p.x<1380)assert.ok(p.y>600)
      if(last)assert.ok(Math.hypot(p.x-last.x,p.y-last.y)<1)
      if(p.wave>0){assert.equal(p.stride,0);waved=true}
      last=p
    }
    assert.ok(waved)
    assert.equal(directions.size,2)
    assert.deepEqual(guestPose(i,19,true),guestPose(i,0,true))
    assert.equal(guestPose(i,19,true).stride,0)
    assert.equal(guestPose(i,19,true).wave,0)
  }
})

test('Challenges, short greetings and online avatars fit on a crowded map without changing the original roster',()=>{
  const roster=Array.from({length:14},(_,id)=>({id,here:id===9,wave:id===12}))
  const items=[{peer:8,incoming:true,result:3592},{peer:7,incoming:false},{peer:11,incoming:true}]
  const picked=mapVisitors(roster,items,13)
  assert.equal(picked[0].id,11)
  assert.equal(picked[1].id,9)
  assert.ok(picked.includes(roster[12])&&picked.includes(roster[13]))
  assert.equal(new Set(picked).size,6)
  assert.equal(roster[0].id,0)
  assert.deepEqual(mapVisitors([],items),[])
})

test('Session teams keep relay order, move teammates without duplication and forget unavailable swimmers',()=>{
  const roster=Array.from({length:6},(_,id)=>({id}))
  const start=practiceSquads([[1,2,3],[2,4,0]],roster)
  assert.deepEqual(start[1],[roster[4],roster[0]])
  assert.deepEqual(pickTeammate(start,0,4),[[1,2,3],[4,0]])
  const move=pickTeammate(start,1,1)
  assert.deepEqual(move,[[2,3],[4,0,1]])
  const active=practiceSquads(move,roster.slice(1))
  assert.deepEqual(pickTeammate(active,1,4),[[2,3],[1]])
  assert.deepEqual(practiceSquads(move,[]),[[],[]])
})

test('Only eligible club peers see a map portrait, opted-in presence and their own waves',async t=>{
  const gameId=randomUUID(),wave=randomUUID()
  const row=(nickname,avatar,group='Junior')=>({
    nickname,profile_id:randomUUID(),club_key:randomUUID(),club_group:'junior',
    profiles:{training_group:group},model:saveOutfit({...initial,...presets[avatar]},2),
    club_stats:{level:17,skills:{power:82}},club_live:true,club_duels:false,
    club_activity:{screen:'home'},trial_state:{tests:{private:true}},
  })
  const me=row('Leo',1),peer=row('Lia',2),other=row('Ren',3),moved=row('Nova',0,'Senior'),out=row('David',4)
  peer.map_until=new Date(Date.now()+30000).toISOString()
  other.map_until=new Date(Date.now()-1000).toISOString()
  other.club_duels=true
  const players=[me,peer,other,moved,out]
  const invited=players.slice(0,4).map(p=>p.profile_id)
  const call=(action,args={})=>legendsPlayer({method:'POST',query:{player:me.profile_id},body:{action,gameId,...args}},
    me.profile_id,'Junior',null,invited)
  let written,requestCount=0
  t.mock.method(globalThis,'fetch',async(input,init)=>{
    requestCount++
    const url=new URL(input),q=url.searchParams
    if(url.pathname.endsWith('/swim_legends_waves')){
      if(init.method==='POST'){
        written=JSON.parse(init.body)
        return Response.json([{id:wave}])
      }
      assert.equal(q.get('recipient'),'eq.'+me.club_key)
      assert.equal(q.get('club_group'),'eq.junior')
      assert.match(q.get('expires_at'),/^gt\./)
      return Response.json([{sender:peer.club_key,id:wave},{sender:moved.club_key,id:randomUUID()}])
    }
    assert.ok(url.pathname.endsWith('/swim_legends_players'))
    if(q.has('profile_id')){
      assert.equal(q.get('profile_id'),'eq.'+me.profile_id)
      assert.equal(q.get('training_state->>gameId'),'eq.'+gameId)
      if(init.method==='PATCH'){
        assert.equal(q.get('club_group'),'eq.junior')
        assert.equal(q.get('club_key'),'eq.'+me.club_key)
        written=JSON.parse(init.body)
      }
      return Response.json([me])
    }
    assert.equal(q.get('club_group'),'eq.junior')
    assert.equal(q.get('profiles.active'),'eq.true')
    assert.doesNotMatch(q.get('select'),/trial_state|club_live|club_activity|training_state/)
    return Response.json(players)
  })
  const data=await call('world-open')
  assert.deepEqual(data.people.map(p=>p.nickname),['Lia','Ren'])
  const [a,b]=data.people
  assert.equal(a.here,true)
  assert.equal(a.duels,false)
  assert.equal(a.wave,wave)
  assert.equal(b.wave,undefined)
  assert.equal(b.here,false)
  assert.equal(b.duels,true)
  assert.equal(a.level,17)
  assert.doesNotMatch(JSON.stringify(data),/profile_id|outfits|trial_state|skills|club_live|club_activity|map_until|training_group/)
  await call('world-presence',{visible:true})
  const lease=Date.parse(written.map_until)-Date.now()
  assert.ok(lease>40000&&lease<=45000)
  await call('world-presence',{visible:false})
  assert.deepEqual(written,{map_until:null})
  await assert.rejects(call('world-presence',{visible:'true'}),{status:400})
  await call('world-wave',{recipient:peer.club_key,sender:out.club_key})
  assert.deepEqual(written,{sender:me.club_key,recipient:peer.club_key,club_group:'junior'})
  for(const recipient of [moved.club_key,out.club_key,randomUUID()])
    await assert.rejects(call('world-wave',{recipient}),{status:409})
  for(const recipient of [me.club_key,'bad',null])
    await assert.rejects(call('world-wave',{recipient}),{status:400})
  me.club_group=null
  requestCount=0
  assert.deepEqual(await call('world-open'),{joined:false,people:[]})
  assert.equal(requestCount,1)
  await assert.rejects(call('world-wave',{recipient:peer.club_key}),{status:409})
  await assert.rejects(call('world-presence',{visible:true}),{status:409})
})

test('SQL 206 enforces a single temporary greeting per sender and clears the map on group changes',
  {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  const sql=await readFile(new URL('../supabase/migrations/206_swim_legends_himlabadet.sql',import.meta.url),'utf8')
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table swim_legends_players(club_key uuid primary key,club_group text); grant all on swim_legends_players to service_role;")
  await db.exec(sql)
  await db.exec(sql)
  await db.exec('set role authenticated')
  await assert.rejects(db.exec('select * from swim_legends_waves'),/permission denied/)
  await db.exec('set role service_role')
  const a=randomUUID(),b=randomUUID(),c=randomUUID()
  await db.query("insert into swim_legends_players values ($1,'junior',now()),($2,'junior',null),($3,'senior',null)",[a,b,c])
  const send=(sender,recipient)=>db.query("insert into swim_legends_waves (sender,recipient,club_group) values ($1,$2,'junior')",[sender,recipient])
  await send(a,b)
  await assert.rejects(send(a,b),/cooldown/)
  await assert.rejects(send(a,c),/unavailable/)
  await send(b,a)
  await db.exec("reset role; update swim_legends_waves set expires_at=now()-interval '1 minute'; set role service_role;")
  await send(a,b)
  assert.equal((await db.query('select * from swim_legends_waves')).rows.length,1)
  await db.query('update swim_legends_players set club_group=null where club_key=$1',[a])
  assert.equal((await db.query('select * from swim_legends_waves')).rows.length,0)
  assert.equal((await db.query('select map_until from swim_legends_players where club_key=$1',[a])).rows[0].map_until,null)
})
