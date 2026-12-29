import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'

test('SQL 215 is repeatable, isolates pilot data, clears revoked consent and prevents two weekly teams',
  {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  const migration=async name=>readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8')
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table training_groups(id text primary key);
    insert into training_groups values ('junior'),('ungdom_svart');
    create table swim_legends_players(profile_id uuid primary key);
    create table coach_accounts(id uuid primary key,linked_profile_id uuid,status text,role text);
    create table app_settings(setting_key text primary key,setting_value jsonb);
  `)
  await db.exec(await migration('188_swim_legends_club'))
  await db.exec(await migration('191_swim_legends_relay_seasons'))
  const a=randomUUID(),b=randomUUID(),profile=randomUUID(),owner=randomUUID()
  await db.query("insert into swim_legends_players(profile_id,club_key,club_group) values ($1,$2,'junior'),(gen_random_uuid(),$3,'ungdom_svart')",[profile,a,b])
  await db.query("insert into coach_accounts values ($1,$2,'active','superadmin')",[owner,profile])
  const sql=await migration('215_swim_legends_private_pilots')
  await db.exec(sql)
  const read=async q=>(await db.query(q)).rows[0]
  assert.deepEqual(await read('select club_friends,club_friend_duels from swim_legends_players limit 1'),{club_friends:false,club_friend_duels:false})
  assert.equal((await read('select count(*) from swim_legends_pilots')).count,0)
  assert.deepEqual((await read('select setting_value from app_settings')).setting_value,{version:215})
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    await assert.rejects(db.exec('select * from swim_legends_pilots'),/permission denied/)
    await db.exec('reset role')
  }
  const memory={profileId:profile,owner,enabled:true,revision:randomUUID(),memory:{food:'test'}}
  const meeting={pair:[a,b],enabled:true,revision:randomUUID(),groups:['junior','ungdom_svart']}
  await db.exec('set role service_role')
  await db.query("insert into swim_legends_pilots(setting_key,setting_value) values ('swim_legends_chat_pilot',$1),('swim_legends_hangout',$2)",[memory,meeting])
  const room={allowed:[a,b],config:randomUUID(),present:{[b]:123},enabled:true,revision:randomUUID(),
    events:[{pair:[a,b],tokens:500,lines:['kort samtal'],skills:[null,{stroke:'butterfly',part:'start'}],topic:2,starts:100}]}
  await db.query("insert into swim_legends_pilots(setting_key,setting_value) values ('swim_legends_room_ai',$1)",[room])
  await db.exec('reset role')
  await db.exec(sql)
  const pilot=async key=>(await read("select setting_value from swim_legends_pilots where setting_key='swim_legends_"+key+"'")).setting_value
  assert.deepEqual(await pilot('chat_pilot'),memory)
  const publish=(group,week,wide)=>db.query('insert into swim_legends_relays(group_id,week_start,published,club_wide,event,teams) values ($1,$2,true,$3,\'freestyle\',$4)',[group,week,wide,JSON.stringify([{ids:[a,b,randomUUID(),randomUUID()]}])])
  await db.exec('update swim_legends_players set club_friends=true,club_friend_duels=true')
  await publish('junior','2026-12-28',true)
  await assert.rejects(publish('ungdom_svart','2026-12-28',false),/legends_week_taken/)
  await publish('ungdom_svart','2027-01-04',true)
  await db.query('update swim_legends_players set club_friends=false where club_key=$1',[a])
  const disabled=await pilot('hangout')
  const left=await pilot('room_ai')
  assert.deepEqual(left.allowed,[b])
  assert.equal(left.enabled,false)
  assert.deepEqual(left.present,{})
  assert.notEqual(left.config,room.config)
  assert.deepEqual(left.events,[{pair:[a,b],tokens:500}])
  assert.equal(disabled.enabled,false)
  assert.equal(disabled.pair,undefined)
  assert.notEqual(disabled.revision,meeting.revision)
  assert.equal((await read("select club_friend_duels from swim_legends_players where club_group='junior'")).club_friend_duels,false)
  await db.query("update swim_legends_players set club_group='junior' where club_key=$1",[b])
  assert.equal((await read('select bool_or(club_friends) as shared from swim_legends_players')).shared,false)
  await db.query('delete from swim_legends_players where club_key=$1',[a])
  assert.equal((await pilot('chat_pilot')).memory,undefined)
  await db.query("update swim_legends_pilots set setting_value=$1 where setting_key='swim_legends_chat_pilot'",[memory])
  await db.exec('update coach_accounts set linked_profile_id=null')
  const unlinked=await pilot('chat_pilot')
  assert.equal(unlinked.memory,undefined)
  assert.equal(unlinked.enabled,false)
  assert.notEqual(unlinked.revision,memory.revision)
})
test('SQL 216 confines waves and verified PB challenges to the active beta selection without changing groups',
  {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  const migrate=async name=>db.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'))
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table training_groups(id text primary key);
    insert into training_groups values ('junior'),('ungdom_svart');
    create table swim_legends_players(profile_id uuid primary key default gen_random_uuid(),club_duels boolean default false,trial_state jsonb default '{}');
    create table coach_accounts(id uuid primary key,linked_profile_id uuid,status text,role text);
    create table app_settings(setting_key text primary key,setting_value jsonb);
  `)
  for(const sql of ['188_swim_legends_club','191_swim_legends_relay_seasons','203_swim_legends_challenges',
    '206_swim_legends_himlabadet','215_swim_legends_private_pilots','216_swim_legends_beta_together','216_swim_legends_beta_together'])await migrate(sql)
  const [a,b,c,d]=Array.from({length:4},()=>randomUUID())
  const read=async q=>(await db.query(q)).rows[0]
  assert.deepEqual((await read('select setting_value from app_settings')).setting_value,{version:215,together:216})
  await db.query("insert into swim_legends_players(club_key,club_group) values ($1,'junior'),($2,'junior'),($3,'ungdom_svart'),($4,'ungdom_svart')",[a,b,c,d])
  const room={enabled:true,betaAcross:true,allowed:[a,b,c],config:randomUUID(),revision:randomUUID(),events:[],tokens:4000,perPlayer:2}
  await db.query("insert into swim_legends_pilots(setting_key,setting_value) values ('swim_legends_room_ai',$1)",[room])
  await db.exec('set role authenticated')
  await assert.rejects(db.query('select legends_beta_pair($1,$2)',[a,c]),/permission denied/)
  await db.exec('reset role; grant select,update on swim_legends_players to service_role; set role service_role')
  const wave=(from,to,g='~beta')=>db.query("insert into swim_legends_waves(sender,recipient,club_group) values ($1,$2,$3)",[from,to,g])
  const invite=(from,to,g='~beta')=>db.query("insert into swim_legends_challenges(sender,recipient,club_group,pool,distance,stroke,clock) values ($1,$2,$3,25,50,'freestyle','{}') returning id",[from,to,g])
  const set=fields=>db.query('update swim_legends_pilots set setting_value=$1',[{...room,betaTogether:true,...fields}])
  await assert.rejects(wave(a,c),/unavailable/)
  await assert.rejects(invite(c,b),/unavailable/)
  await set({})
  await assert.rejects(wave(a,d),/unavailable/)
  await assert.rejects(invite(d,b),/unavailable/)
  await assert.rejects(invite(a,c,'junior'),/unavailable/)
  await assert.rejects(invite(a,b,'junior'),/unavailable/)
  await wave(a,c)
  await assert.rejects(wave(a,b,'junior'),/cooldown/)
  await wave(b,a,'junior')
  const challengeId=(await invite(c,b)).rows[0].id
  const id=randomUUID()
  const save=value=>db.query('update swim_legends_players set trial_state=$1 where club_key=$2',[value,b])
  await save({active:{id,challengeId,pool:25,event:{distance:50,stroke:'freestyle'}}})
  await save({last:{id,result:{id,total:3400}}})
  assert.deepEqual(await read('select status,result from swim_legends_challenges'),{status:'finished',result:3400})
  await invite(a,c)
  await db.query('update swim_legends_players set club_friends=true,club_duels=true where club_key=$1',[a])
  await db.query('update swim_legends_players set club_friends=false,club_duels=false where club_key=$1',[a])
  assert.equal((await read('select count(*) from swim_legends_challenges')).count,2)
  await set({allowed:[b,c]})
  await assert.rejects(invite(a,c),/unavailable/)
  assert.equal((await read('select count(*) from swim_legends_challenges')).count,1)
  await set({betaTogether:false})
  assert.equal((await read('select count(*) from swim_legends_challenges')).count,0)
  assert.deepEqual(await read('select club_group from swim_legends_waves'),{club_group:'junior'})
  assert.equal((await read('select bool_or(club_duels or club_friends) as shared from swim_legends_players')).shared,false)
  await db.exec("update swim_legends_players set club_duels=true where club_group='junior'")
  await invite(a,b,'junior')
  await assert.rejects(invite(a,c,'junior'),/unavailable/)
  await set({games:{private:{pair:[a,c]}}})
  await invite(a,c)
  await db.query('update swim_legends_players set club_group=null where club_key=$1',[c])
  const after=(await read("select setting_value from swim_legends_pilots where setting_key='swim_legends_room_ai'")).setting_value
  assert.deepEqual(after.allowed,[a,b])
  assert.equal(after.games,undefined)
  assert.deepEqual(await read('select club_group from swim_legends_challenges'),{club_group:'junior'})
  assert.equal((await read('select count(*) from swim_legends_challenges')).count,1)
})
