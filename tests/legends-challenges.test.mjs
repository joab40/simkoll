import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { initial,presets } from '../shared/legends-player.js'
import { randomUUID } from 'node:crypto'

process.env.SUPABASE_URL='https://simkoll-test.invalid'
process.env.SUPABASE_SECRET_KEY='fixture-only'
const {challenges,challengeOpponent}=await import('../server/legends-challenges.js')
const {legendsPlayer}=await import('../server/legends-player.js')
const sender=randomUUID(),recipient=randomUUID(),id=randomUUID(),a=randomUUID(),b=randomUUID()
const event={stroke:'breaststroke',distance:50,pool:25}
const race={total:3592,times:[1690,1902],reactions:[68],techniqueRevision:8,efforts:[{plan:'even',load:9}]}
const migration=new URL('../supabase/migrations/203_swim_legends_challenges.sql',import.meta.url)

test('SQL 203 freezes the race, blocks duplicates and settles only the matching committed trial',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  const sql=await readFile(migration,'utf8')
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table swim_legends_players (club_key uuid primary key, club_duels boolean default true,
      club_group text default 'junior', trial_state jsonb default '{}');
    grant all on swim_legends_players to service_role;
    insert into swim_legends_players (club_key) values ('${sender}'),('${recipient}');`)
  await db.exec(sql)
  await db.exec(sql)
  await db.exec('set role authenticated')
  await assert.rejects(db.exec('select * from swim_legends_challenges'),/permission denied/)
  await db.exec('set role service_role')
  const insert=(reverse=false,distance=50)=>db.query(`insert into swim_legends_challenges
    (sender,recipient,club_group,pool,distance,stroke,clock) values ($1,$2,'junior',25,$3,'breaststroke',$4) returning id`,
    [reverse?recipient:sender,reverse?sender:recipient,distance,JSON.stringify(race)])
  const current=async()=> (await db.query('select * from swim_legends_challenges')).rows
  const key=(await insert()).rows[0].id
  await assert.rejects(insert(true),/unique/)
  const [invitation]=await current()
  assert.equal(invitation.expires_at-invitation.created_at,7*86400000)
  assert.equal(invitation.status,'pending')
  assert.equal((await db.query('select duel_push from swim_legends_players')).rows[0].duel_push,false)
  const update=value=>db.query('update swim_legends_players set trial_state=$1 where club_key=$2',[JSON.stringify(value),recipient])
  const active={id,challengeId:key,event,pool:25}
  const finish={last:{id,result:{id,total:3500}}}
  await update({active})
  await update({last:{...finish.last,id:randomUUID()}})
  assert.equal((await current())[0].status,'pending')
  await update({active})
  await db.exec('begin')
  await update(finish)
  assert.equal((await current())[0].result,3500)
  await db.exec('rollback')
  assert.equal((await current())[0].result,null)
  await update(finish)
  await update({active})
  await update({last:{id,result:{id,total:3000}}})
  const [done]=await current()
  assert.equal(done.status,'finished')
  assert.equal(done.result,3500)
  assert.equal(done.seen,false)
  assert.deepEqual(done.clock,race)
  await insert(true)
  await db.exec("update swim_legends_challenges set status='declined' where status='pending'")
  await assert.rejects(insert(true,100),/cooldown/)
  await db.exec("update swim_legends_challenges set expires_at=now()-interval '1 minute' where status='declined'")
  await insert(true)
  await db.exec('update swim_legends_players set duel_push=true')
  await db.query('update swim_legends_players set club_duels=false where club_key=$1',[sender])
  assert.deepEqual(await current(),[])
  assert.equal((await db.query('select duel_push from swim_legends_players where club_key=$1',[sender])).rows[0].duel_push,false)
  await assert.rejects(insert(),/unavailable/)
  await db.exec('update swim_legends_players set club_duels=true')
  await insert()
  await insert(false,100)
  await insert(false,200)
  await assert.rejects(insert(false,400),/cooldown/)
  await db.exec("update swim_legends_players set club_group=null")
  assert.deepEqual(await current(),[])
})

test('invitations share one verified clock, never a private career or a client time',async t=>{
  const players=[a,b].map((profile_id,i)=>({profile_id,club_key:i?recipient:sender,club_group:'junior',
    club_duels:true,profiles:{training_group:'Junior'},nickname:i?'Leo':'Lia',club_stats:{level:7,skills:{power:92}},
    model:{...initial,...presets[i?1:2]},trial_state:{tests:{}}}))
  const [lia,leo]=players
  const best={...race,ghost:{total:3989},moves:[51,7],award:{coins:500}}
  const key='25-50-breaststroke'
  lia.trial_state.tests[key]={best}
  let row
  t.mock.method(globalThis,'fetch',async(input,init)=>{
    const url=new URL(input),q=url.searchParams
    const reply=rows=>Response.json(rows)
    if(url.pathname.endsWith('/swim_legends_players')){
      if(q.has('profile_id')){
        assert.equal(q.get('training_state->>gameId'),'is.null')
        return reply(players.filter(p=>'eq.'+p.profile_id===q.get('profile_id')))
      }
      assert.equal(q.get('club_duels'),'eq.true')
      assert.equal(q.get('profiles.active'),'eq.true')
      return reply(players)
    }
    if(url.pathname.endsWith('/swim_legends_championships'))return reply([])
    assert.ok(url.pathname.endsWith('/swim_legends_challenges'))
    if(init.method==='POST'){
      row={...JSON.parse(init.body),id,status:'pending',seen:false}
      return reply([row])
    }
    if(init.method==='PATCH'){
      assert.equal(q.get('id'),'eq.'+id)
      if(!q.get('and')?.includes('recipient.eq.'+recipient))return reply([])
      Object.assign(row,JSON.parse(init.body))
      return reply([row])
    }
    if(q.has('id')){
      assert.equal(q.get('sender'),'eq.'+sender)
      assert.ok(q.get('expires_at').startsWith('gt.'))
      assert.equal(q.get('status'),'eq.pending')
      return reply(row.status==='pending'&&q.get('recipient')==='eq.'+recipient?[row]:[])
    }
    assert.ok(q.get('or').includes('recipient.eq.'+recipient))
    assert.ok(q.get('or').includes('sender.eq.'+recipient))
    return reply([{...row,total:row.clock.total}])
  })
  const run=(profile,body,invited=[a,b])=>legendsPlayer({method:'POST',query:{player:profile},body},profile,'Junior',null,invited)
  const send={action:'challenge-send',opponentId:recipient,...event,total:3592,clock:{total:123}}
  await assert.rejects(run(a,{...send,total:100}),{status:409})
  await assert.rejects(run(a,{...send,opponentId:sender}),{status:400})
  await assert.rejects(run(a,{...send,opponentId:'invalid'}),{status:400})
  await assert.rejects(run(a,send,[a]),{status:409})
  await assert.rejects(run(a,{...send,meetId:'x'}),{status:400})
  await assert.rejects(run(b,{...send,opponentId:sender}),{status:409})
  assert.equal((await run(a,send)).sent,id)
  assert.deepEqual(row.clock,race)
  assert.equal(row.sender,sender)
  assert.equal(row.recipient,recipient)
  const open={action:'challenge-open'}
  const inbox=await run(b,open)
  assert.equal(inbox.items.length,1)
  assert.equal(inbox.items[0].total,3592)
  assert.equal(inbox.items[0].unread,true)
  assert.doesNotMatch(JSON.stringify(inbox),/profile_id|outfits|moves|times|reactions|coins|skills|ghost/)
  const start={challengeId:id,opponentId:sender,...event,opponentTotal:3592}
  const enter=patch=>challengeOpponent(leo,'Junior',[a,b],{...start,...patch})
  best.total=3420;best.times=[1610,1810]
  assert.deepEqual((await enter()).score,race)
  await assert.rejects(enter({pool:50}),{status:409})
  await assert.rejects(enter({opponentTotal:3420}),{status:409})
  await assert.rejects(enter({relay:true}),{status:400})
  await assert.rejects(enter({challengeId:'in.(xxx)'}),{status:400})
  lia.profiles.training_group='Senior'
  assert.equal((await run(b,open)).items.length,0)
  await assert.rejects(enter(),{status:409})
  lia.profiles.training_group='Junior'
  lia.club_duels=false
  await assert.rejects(enter(),{status:409})
  lia.club_duels=true
  await assert.rejects(run(a,{action:'challenge-decline',id}),{status:409})
  assert.equal((await run(b,{action:'challenge-decline',id})).id,id)
  await assert.rejects(enter(),{status:409})
})
