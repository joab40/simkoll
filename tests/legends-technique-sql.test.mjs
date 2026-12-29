import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { trainingAction } from '../shared/legends-training.js'
import { defaultSpecial } from '../shared/legends-special.js'

test('SQL 217 teaches both careers once, keeps receipts, and expands only the selected beta',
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
  for(const name of ['187_swim_legends_training','188_swim_legends_club','191_swim_legends_relay_seasons',
    '203_swim_legends_challenges','206_swim_legends_himlabadet','215_swim_legends_private_pilots','216_swim_legends_beta_together'])await migrate(name)
  const sql='217_swim_legends_technique_memory'
  const [a,b,c,d,e]=Array.from({length:5},()=>randomUUID())
  const read=async (q,params)=>(await db.query(q,params)).rows[0]
  const player=id=>read('select training_state, training_revision from swim_legends_players where club_key=$1',[id])
  const pair=async (a,b)=>(await read('select legends_beta_pair($1,$2) ok',[a,b])).ok
  await db.query("insert into swim_legends_players(club_key,club_group) values ($1,'junior'),($2,'ungdom_svart'),($3,'junior'),($4,'ungdom_svart'),($5,'junior')",[a,b,c,d,e])
  const config=randomUUID(),at=Date.now()
  const kick={stroke:'breaststroke',part:'kick'},turn={stroke:'backstroke',part:'turn'}
  const scene={id:randomUUID(),pair:[a,b],automatic:config,status:'ready',at,lines:['a','b','c','d'],skills:[null,kick]}
  const {day}=await read("select (now() at time zone 'Europe/Stockholm')::date::text as day")
  const room={day,enabled:true,offline:true,betaAutomatic:true,betaTogether:true,betaAcross:true,allowed:[a,b,c],config,revision:randomUUID(),
    previous:[scene],events:[{...scene,id:randomUUID(),pair:[a,c],status:'failed',skills:[kick,turn]}]}
  const save=()=>db.query('update swim_legends_pilots set setting_value=$1',[room])
  await db.query("insert into swim_legends_pilots(setting_key,setting_value) values ('swim_legends_room_ai',$1)",[room])
  await migrate(sql)
  assert.deepEqual((await read('select setting_value from app_settings')).setting_value,{version:215,together:216,technique:217})
  const learned={at,from:b,automatic:true,uses:[]}
  assert.deepEqual(await player(a),{training_state:{techniqueMemory:{'breaststroke/kick':learned}},training_revision:1})
  for(const id of [b,c,d,e])assert.equal((await player(id)).training_revision,0)
  // Use the real server transition on what PostgreSQL actually granted.
  const ctx={state:(await player(a)).training_state,revision:1,points:0,
    week:{swim:{earned:20},dryland:{earned:0},strength:{earned:0}}}
  const open=trainingAction(ctx,{action:'special-start',...kick,price:defaultSpecial.kick,revision:1},at+1,'round')
  const paid=trainingAction({...ctx,state:open.next,revision:2},
    {action:'special-end',roundId:'round',revision:2,moves:[100,200,300]},at+2000)
  assert.equal(paid.next.special.breaststroke.kick,11)
  learned.uses.push({at:at+2000,kind:'special',base:10,extra:1})
  await db.query('update swim_legends_players set training_state=$1,training_revision=$2 where club_key=$3',
    [paid.next,paid.center.revision,a])
  await migrate(sql)
  assert.deepEqual((await player(a)).training_state.techniqueMemory['breaststroke/kick'],learned)
  assert.equal((await player(a)).training_revision,3)
  room.allowed.push(d)
  await save()
  assert.equal(await pair(a,d),true)
  assert.equal(await pair(a,e),false)
  const extra=Array.from({length:8},()=>randomUUID())
  room.allowed.push(...extra)
  await save()
  assert.equal(await pair(a,d),true)
  room.allowed.push(e)
  await save()
  assert.equal(await pair(a,d),false)
  room.allowed=[a,b,c,d]
  await db.query('update swim_legends_players set training_state=$1 where club_key=$2',[{round:{id:'valid'}},c])
  const live={...scene,id:randomUUID(),pair:[c,d],skills:[kick,turn],status:'pending'}
  delete live.automatic
  room.events=[live]
  await save()
  assert.equal((await player(d)).training_revision,0)
  await db.exec('grant select,update on swim_legends_players to service_role; set role service_role')
  await assert.rejects(db.exec("select legends_remember_tips('{}','[]')"),/permission denied/)
  live.status='ready'
  await save()
  await db.exec('reset role')
  assert.deepEqual(await player(c),{training_revision:1,training_state:{
    round:{id:'valid',beforeGrant:0},techniqueMemory:{'backstroke/turn':{at,from:d,automatic:false,uses:[]}}}})
  assert.deepEqual((await player(d)).training_state.techniqueMemory['breaststroke/kick'],{at,from:c,automatic:false,uses:[]})
  room.grants={[c]:{until:0}}
  room.events=[{...live,id:randomUUID(),pair:[a,d],skills:[turn,kick]},
    {...scene,id:randomUUID(),pair:[a,c],skills:[kick,turn]},
    {...live,id:randomUUID(),pair:[a,c],lines:null},
    {...live,id:randomUUID(),pair:[a,c],skills:[null,{stroke:'butterfly',part:'invented'}]},
    {...live,id:randomUUID(),pair:[a,e]}, {...scene,id:randomUUID(),pair:[a,c],automatic:randomUUID()}]
  await save()
  assert.equal((await player(a)).training_revision,3)
  assert.deepEqual((await player(a)).training_state.techniqueMemory['breaststroke/kick'],learned)
  assert.equal((await player(c)).training_revision,1)
  assert.equal((await player(e)).training_revision,0)
  room.enabled=false
  room.events=[]
  await save()
  assert.equal(await pair(a,d),false)
  assert.deepEqual((await player(a)).training_state.techniqueMemory['breaststroke/kick'],learned)
})
