import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { initial,presets,saveOutfit } from '../shared/legends-player.js'
import { planningMonday,planningAddDays } from '../shared/weekly-planning.js'
import { assign,clubSplit,distribute,individualHeat,simulateRelay,lineupProblem,newTeam,placement,relayBonus,relayClock,replayAt,standings } from '../shared/legends-club.js'
import { defaultTour } from '../shared/legends-tour-season.js'
import { strokeForLeg } from '../src/legends-relay.js'

const ids=Array.from({length:11},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
const key=i=>ids[i].replace(/^1/,'2')
const people=ids.map((_,i)=>({id:key(i),level:11-i}))
const two=[newTeam(0),newTeam(1)]
const teams=distribute(people,two)

test('Seed by level, exchange two legs or a reserve, reject incomplete and duplicate lineups',()=>{
  assert.deepEqual(teams[0].ids,[0,3,4,7].map(key))
  assert.equal(placement(teams,key(8)),null)
  assert.equal(lineupProblem(teams,people,true),'')
  assert.equal(lineupProblem(two,people,false),'')
  assert.ok(lineupProblem(two,people,true))
  const reserve=assign(teams,{team:0,leg:0,id:key(0)},{id:key(8)})
  assert.deepEqual(placement(reserve,key(8)),{team:0,leg:0})
  assert.equal(teams[0].ids[0],key(0))
  const rotated=assign(teams,{team:0,leg:0,id:key(0)},{team:1,leg:2,id:key(5)})
  assert.equal(rotated[1].ids[2],key(0))
  for(const changes of [{name:''},{name:'  BLIXTARNA '},{color:-1},{crest:19},{ids:[key(0)]},{ids:teams[1].ids}]){
    assert.ok(lineupProblem([{...teams[0],...changes},teams[1]],people,true))
  }
})

test('Bounded gameplay bonuses and a replay using actual best splits, including ties',()=>{
  assert.deepEqual([0,1,2,3].map(leg=>strokeForLeg('medley',leg)),['backstroke','breaststroke','butterfly','freestyle'])
  assert.equal(relayBonus(500,'breaststroke','medley',1),50)
  assert.equal(relayBonus(1,'breaststroke','medley',0),0)
  assert.equal(clubSplit([600,555,510],{pace:1200,bonus:50}),1250)
  assert.equal(clubSplit([0,0,0],{pace:1200,bonus:0}),1800)
  assert.deepEqual(relayClock({level:15,model:{favoriteStroke:'backstroke'}},'medley',0,true),{bonus:34})
  const splits=Object.fromEntries(people.map(({id})=>[id,1350]))
  const tied=standings(teams,splits)
  assert.deepEqual(tied.map(r=>r.total),[5400,5400])
  assert.deepEqual(replayAt(tied[0].times,1350),{leg:1,progress:0})
  assert.deepEqual(replayAt(tied[0].times,5500),{leg:3,progress:1})
  delete splits[key(0)]
  assert.deepEqual(standings(teams,splits).map(r=>r.total),[5400,null])
})

test('Rotate reserves, preserve game times by athlete and distinguish medley orders',()=>{
  const first=distribute(people,two,'2026-12-21')
  const second=distribute(people,two,'2026-12-28')
  assert.notDeepEqual(first.flatMap(t=>t.ids).sort(),second.flatMap(t=>t.ids).sort())
  const athletes=people.map(p=>({...p,model:{favoriteStroke:'backstroke'}}))
  const preview=simulateRelay(first,'medley',athletes,'2026-12-21')
  assert.deepEqual(simulateRelay([...first].reverse(),'medley',athletes,'2026-12-21'),preview)
  const race={distance:200,stroke:'medley',id:'a'}
  const heat=individualHeat(athletes,race)
  assert.deepEqual(heat[0].strokes,['butterfly','butterfly','backstroke','backstroke','breaststroke','breaststroke','freestyle','freestyle'])
  assert.deepEqual(individualHeat([heat[0].person],race)[0],heat[0])
  assert.deepEqual(replayAt(heat[0].times,heat[0].total),{leg:7,progress:1})
})

test('Club API scopes the roster, protects drafts and merges concurrent starts without trusting client times',async t=>{
  process.env.SUPABASE_URL='https://club.invalid'
  process.env.SUPABASE_SECRET_KEY='club-fixture'
  process.env.SIMKOLL_SWIMMER_CODE='swim'
  process.env.COACH_SESSION_SECRET='legends'
  const {default:handler}=await import('../api/points.js')
  const {createCoachToken}=await import('../server/coach-auth.js')
  const {stockholmDate}=await import('../server/profile-auth.js')
  const week=planningMonday(stockholmDate())
  const coach=createCoachToken({id:ids[1],role:'head_coach'})
  const assistant=createCoachToken({id:ids[2],role:'coach'})
  const model=saveOutfit({...initial,...presets[4]},2)
  const players=ids.map((id,i)=>({profile_id:id,club_key:key(i),club_group:i===0?null:'junior',
    nickname:'Avatar '+i,model:{...model,cap:5},profiles:{training_group:i===10?'other':'Junior'},training_revision:0,
    training_state:{giftCoins:999,gameId:id},training_since:week}))
  const boards=new Map()
  let allowed=ids.slice(0,9),active=true,missing=false,assigned=false
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    const q=url.searchParams
    const body=options.body&&JSON.parse(options.body)
    const id=q.get('id')?.slice(3)
    const ok=Response.json
    if(table==='coach_accounts')return ok([{id,navigation_assignment:{coach:{legends:assigned}}}])
    if(table==='competition_entries'){
      assert.equal(q.get('status'),'in.(submitted,approved)')
      assert.equal(q.get('competition_calendar.end_date'),'gte.'+stockholmDate())
      assert.ok(!body)
      const base={competition_id:'cup',profile_id:ids[1],status:'submitted',
        competition_calendar:{title:'Cup',start_date:week,end_date:planningAddDays(week,6),target_groups:[],participant_overrides:{[ids[2]]:false}},
        competition_events:{competition_id:'cup',item_type:'race',id:'sprint',distance_meters:50,stroke:'Frisim',label:'50 Frisim'}}
      return ok([base,{...base,status:'approved',profile_id:ids[3]},{...base,profile_id:ids[2]},{...base,profile_id:ids[9]},
        {...base,status:'draft'},{...base,competition_calendar:{...base.competition_calendar,end_date:'2000-01-01'}},
        {...base,competition_events:{...base.competition_events,id:'relay',label:'4x50 m frisim'}},
        {...base,competition_events:{...base.competition_events,competition_id:'other'}}])
    }
    if(table==='app_settings')return ok([
      ...(q.get('setting_key').includes('swim_legends_records')?[{setting_key:'swim_legends_records',
        setting_value:{revision:1,value:{'25-50-freestyle|Dam|KJR':{time:'30,30',holder:'Private holder',date:'',meet:'',splits:''}}}}]:[]),
      {setting_key:'swim_legends_technique',setting_value:{revision:7,value:{freestyle:{entry:10}}}},
      {setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior']}},
      {setting_key:'swim_legends_beta',setting_value:allowed?{groupId:null,profileIds:allowed}:{groupId:'junior'}}])
    if(table==='profile_sessions'){
      const {hashToken}=await import('../server/profile-auth.js')
      return ok([{profile_id:ids.find(value=>'eq.'+hashToken(value)===q.get('token_hash'))}])
    }
    if(table==='profiles')return ok([{id,training_group:'junior',terms_accepted_at:'2026-01-01'}])
    if(table==='training_groups')return ok(active?[{id:'junior',name:'Junior'}]:[])
    if(['personal_training_sessions','season_swim_goals','cross_training_goals','planning_week_types'].includes(table))return ok([])
    if(table==='swim_legends_championships'){
      if(q.get('select').includes('title')){
        assert.equal(q.get('status'),'in.(open,seeded,racing,finished)')
        assert.equal(q.get('group_ids'),'ov.{junior}')
        const race={stage:'junior',raceClass:'Dam',best:3022}
        return ok([
          {status:'finished',title:'Vinter-KM',meet_date:stockholmDate(),records:{
            '25-50-freestyle':{[key(0)]:race,[key(9)]:race,[key(10)]:race},
            '25-4x50-medley':{[key(0)]:race},
          }},
          {status:'open',title:'Nästa KM',id:'next',meet_date:planningAddDays(week,7),entry_mode:'self',pool:25},
        ])
      }
      assert.equal(q.get('status'),'in.(racing,finished)')
      assert.equal(q.get('group_ids'),'ov.{junior}')
      return ok([{meet_date:'2026-01-03',records:{
        '25-50-freestyle':{[key(0)]:{best:3022},[key(1)]:{best:3022},[key(9)]:{best:2400}},
        '50-50-freestyle':{[key(1)]:{best:3215}},'50-4x50-medley':{[key(2)]:{best:2201}},
      }}])
    }
    if(table==='swim_legends_players'){
      if(missing)return ok({code:'42703'},{status:400})
      if(q.has('club_group')&&!q.has('profile_id')){
        assert.equal(q.get('club_group'),'eq.junior')
        assert.equal(q.get('profiles.active'),'eq.true')
        assert.equal(q.get('profiles.approval_status'),'eq.approved')
        assert.equal(q.get('profiles.is_test_profile'),'eq.false')
        assert.equal(q.get('profiles.terms_accepted_at'),'not.is.null')
        assert.ok(!q.get('select').includes('training_state'))
        return ok(players.filter(row=>row.club_group==='junior'))
      }
      const row=players.find(p=>q.get('profile_id')==='eq.'+p.profile_id)
      if(!row||q.get('training_state->>gameId')!=='eq.'+row.training_state.gameId)return ok([])
      if(body?.club_activity){
        assert.equal(q.get('club_group'),'eq.junior')
        assert.equal(q.get('club_live'),'eq.true')
        if(row.club_live&&row.club_group==='junior')row.club_activity=body.club_activity
      }else if(body){
        assert.equal(q.get('club_key'),'eq.'+row.club_key)
        if(body.training_state&&q.get('training_revision')!=='eq.'+row.training_revision)return ok([])
        Object.assign(row,body)
      }
      return ok([row])
    }
    if(table==='swim_legends_relays'){
      const date=body?.week_start||q.get('week_start').slice(3)
      const board=boards.get(date)
      if(!body)return ok(board?[board]:[])
      if(options.method==='PATCH'&&q.get('revision')!=='eq.'+board.revision)return ok([])
      const next={swims:{},...board,...body}
      boards.set(date,next)
      return ok([next])
    }
    throw new Error(table)
  })
  async function call(code,query,body,id){
    const res={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
    await handler({method:body?'POST':'GET',headers:{'x-simkoll-code':code,cookie:'simkoll_session='+id},
      query:{legends:'true',...query},body},res)
    return res
  }
  const manage=(body,code=coach,club='junior')=>call(code,{club},body)
  const play=(i,action='club-open',extra={})=>call('swim',{player:ids[i]},{gameId:ids[i],action,offset:0,...extra},ids[i])
  assert.equal((await manage(null,assistant)).code,403)
  assigned=true
  assert.equal((await manage({action:'club-calendar'},assistant)).code,403)
  assigned=false
  const mine=await play(1,'club-calendar')
  assert.equal(mine.code,200)
  assert.deepEqual(mine.data.heats.map(h=>h.ids),[['me']])
  assert.doesNotMatch(JSON.stringify(mine.data),/profile_id|participant_overrides|10000000-/)
  assert.deepEqual((await play(2,'club-calendar')).data.heats,[])
  assert.deepEqual((await manage({action:'club-calendar'})).data.heats.map(h=>h.ids),[[key(1),key(3)]])
  assert.equal((await manage(null,coach,'other')).code,403)
  assert.equal((await manage(null,'swim')).code,403)
  assert.equal((await play(0,'club-draft')).code,403)
  assert.equal((await play(0,'club-monitor')).code,403)
  assert.equal((await play(0,'club-records')).code,403)
  assert.equal((await play(0,'club-news')).code,403)
  players[0].model.swimClub='timra'
  assert.equal((await play(0,'club-news',{preview:true})).code,403)
  assert.equal((await manage({action:'club-monitor'},assistant)).code,403)
  assert.equal((await play(0,'club-open',{gameId:ids[1]})).code,409)
  assert.equal((await play(0)).data.people,undefined)
  assert.equal((await play(0,'club-join',{groupId:'other'})).code,409)
  const joined=await play(0,'club-join',{groupId:'junior'})
  assert.equal(joined.code,200,JSON.stringify(joined.data.error))
  assert.equal(joined.data.people.length,9)
  assert.equal(joined.data.me,key(0))
  assert.deepEqual(joined.data.sharing,{live:false,testPb:false,practice:false,duels:false})
  assert.deepEqual((await play(0)).data.sharing,joined.data.sharing)
  assert.equal(joined.data.people[0].model.cap,14)
  assert.doesNotMatch(JSON.stringify(joined.data),/profileId|giftCoins|gameId|outfits|training_state|10000000-/)
  assert.equal((await manage()).data.people[0].profileId,ids[0])
  assert.equal((await play(0,'club-visibility',{live:true,testPb:'yes'})).code,400)
  const shared=await play(0,'club-visibility',{live:true,testPb:false})
  assert.deepEqual(shared.data.sharing,{live:true,testPb:false,practice:false,duels:false})
  assert.equal((await play(0,'club-visibility',{live:true,testPb:false,duels:'true'})).code,400)
  assert.equal((await play(0,'club-visibility',{live:true,testPb:false,duels:true})).data.sharing.duels,true)
  assert.equal((await play(0,'club-visibility',{live:true,testPb:false,practice:'no'})).code,400)
  const optIn=await play(0,'club-visibility',{live:true,testPb:false,practice:true})
  assert.equal(optIn.data.sharing.practice,true)
  assert.equal(optIn.data.sharing.duels,true)
  // Reopening, or joining again from a stale screen, must not reset preferences.
  assert.deepEqual((await play(0)).data.sharing,optIn.data.sharing)
  assert.deepEqual((await play(0,'club-join',{groupId:'junior'})).data.sharing,optIn.data.sharing)
  assert.equal((await play(0,'club-visibility',{live:true,testPb:false})).data.sharing.practice,true)
  assert.equal((await play(0,'club-pulse',{screen:'diary'})).code,400)
  assert.equal((await play(0,'club-pulse',{screen:'tour',at:10,coins:999})).code,200)
  assert.ok(players[0].club_activity.at>10)
  players[1].club_activity={screen:'home',at:Date.now()-76000}
  players[1].club_live=true
  const report=await manage({action:'club-monitor'})
  assert.equal(report.code,200,JSON.stringify(report.data))
  assert.equal(report.data.people.length,9)
  assert.equal(report.data.people[0].sharesPractice,true)
  assert.equal(report.data.people[0].activity,'tour')
  assert.equal(report.data.people[1].activity,null)
  assert.equal(report.data.people[0].results[0].total,3022)
  assert.doesNotMatch(JSON.stringify(report.data),/giftCoins|gameId|training_state|outfits|club_activity/)
  const news=await play(0,'club-news',{group:'other',line:2500,scope:['other'],full:true})
  assert.equal(news.code,200,JSON.stringify(news.data))
  assert.equal(news.data.stories.length,1)
  assert.deepEqual(news.data.stories[0].line,{level:'KJR',time:3030,gap:-8})
  assert.equal(news.data.stories[0].nickname,'Avatar 0')
  assert.equal(news.data.events.find(m=>m.kind==='km').title,'Nästa KM')
  assert.doesNotMatch(JSON.stringify(news.data),/profile|giftCoins|gameId|model|activity|testPb|Private holder|10000000-/)
  assert.deepEqual((await manage({action:'club-news'})).data,news.data)
  const preview=await play(0,'club-news',{preview:true,group:'other',scope:['other']})
  assert.equal(preview.code,200)
  const lead=preview.data.items[0]
  assert.equal(lead.mine,true)
  assert.equal(lead.model.cap,14)
  assert.equal(lead.model.swimClub,'timra')
  assert.deepEqual(lead.story.line,news.data.stories[0].line)
  assert.equal(lead.story.id,undefined)
  assert.doesNotMatch(JSON.stringify(preview.data),/profile|giftCoins|gameId|outfits|club_key|activity|testPb|Private holder|10000000-/)
  const list=await play(0,'club-records')
  assert.equal(list.code,200,JSON.stringify(list.data))
  assert.deepEqual(list.data.records.map(r=>[r.key,r.total,r.holders.length]),[['25-50-freestyle',3022,2],['50-50-freestyle',3215,1]])
  assert.doesNotMatch(JSON.stringify(list.data),/profileId|giftCoins|gameId|club_key|model|activity|testPb|sharesPractice|10000000-|20000000-/)
  await play(0,'club-visibility',{live:false,testPb:false,practice:false})
  assert.equal((await manage({action:'club-monitor'})).data.people[0].sharesPractice,false)
  await play(0,'club-pulse',{screen:'home'})
  assert.equal(players[0].club_activity,null)
  allowed=null
  assert.equal((await play(0)).data.people.length,10)
  allowed=ids.slice(0,9)
  const draft={action:'club-draft',revision:0,week,teams,event:'medley'}
  assert.equal((await manage({...draft,offset:-1,week:planningAddDays(week,-7)})).code,409)
  assert.equal((await manage({...draft,teams:[{...teams[0],ids:ids.slice(0,4)}]})).code,400)
  assert.equal((await manage(draft)).code,200)
  assert.equal((await play(0)).data.board,null)
  assert.equal((await manage(draft)).code,409)
  assert.equal((await manage({...draft,action:'club-publish',revision:1})).code,200)
  const future={...draft,week:planningAddDays(week,7),offset:1}
  const next=await manage({...future,simulated:true})
  assert.equal(next.data.board.simulated,true)
  assert.deepEqual(next.data.board.splits,{})
  const simulated=await manage({...future,action:'club-publish',revision:1,simulated:true,splits:{[key(0)]:1}})
  assert.equal(simulated.data.board.simulated,true)
  assert.equal(simulated.data.board.locked,true)
  assert.equal(simulated.data.board.started.length,8)
  assert.equal(simulated.data.board.techniqueRevisions[key(0)],7)
  assert.equal(simulated.data.board.techniqueVersions[7].freestyle.entry,10)
  assert.ok(simulated.data.board.splits[key(0)]>1200)
  assert.equal((await manage({...future,action:'club-publish',revision:2})).code,409)
  const current=boards.get(week)
  boards.set(week,boards.get(future.week))
  assert.equal((await play(0,'club-start',{week,team:0,leg:0,event:'medley',completed:0})).code,409)
  boards.set(week,current)
  assert.equal((await play(0,'club-open',{offset:1})).code,400)
  const start=(i,completed=0)=>play(i,'club-start',{...placement(teams,key(i)),event:'medley',week,completed})
  assert.equal((await start(8)).code,409)
  const [a,b]=await Promise.all([start(0),start(1)])
  assert.equal(a.code,200)
  assert.equal(b.code,200)
  assert.equal((await start(0)).data.round.token,a.data.round.token)
  const benchmark=a.data.round.benchmark
  assert.ok(benchmark>1480&&benchmark<1550)
  assert.equal(a.data.round.bonus,0)
  assert.ok(a.data.people.every(p=>!p.benchmarks&&!p.skills))
  assert.equal(a.data.round.techniqueRevision,7)
  assert.equal(a.data.round.techniques.freestyle.entry,10)
  const after=(await manage()).data.board
  assert.equal(after.started.length,2)
  assert.doesNotMatch(JSON.stringify(after),/token|pace/)
  assert.equal((await manage({...draft,action:'club-publish',revision:after.revision})).code,409)
  const sub={action:'club-substitute',week,revision:after.revision,team:0,leg:0,id:key(8)}
  assert.equal((await manage(sub)).code,409)
  assert.equal((await manage({...sub,leg:2})).code,200)
  const finish=(token,taps=[0,0,0])=>play(0,'club-finish',{event:'medley',team:0,leg:0,week,token,taps,time:1})
  assert.equal((await finish(b.data.round.token)).code,409)
  assert.equal((await finish(a.data.round.token,[0,0,-1])).code,400)
  assert.equal((await finish(a.data.round.token,[50000,50000,50000])).code,400)
  const beforeSplit=players[0].training_state
  const result=await finish(a.data.round.token)
  assert.equal(result.data.board.splits[key(0)],benchmark+500)
  assert.equal(result.data.award.stroke,'backstroke')
  assert.equal(result.data.award.energy,0)
  assert.equal(result.data.raceWeek.left,5)
  // Simulate a committed team result with an interrupted wallet write.
  players[0].training_state=beforeSplit
  const reopened=await Promise.all([play(0),play(0)])
  assert.deepEqual(reopened.map(r=>r.data.raceWeek.left),[5,5])
  const retried=await finish(a.data.round.token)
  assert.equal(retried.data.board.attempts.length,1)
  assert.deepEqual(retried.data.award,result.data.award)
  assert.equal(players[0].training_state.raceCredit.xp,6)
  assert.equal(players[0].training_state.raceCredit.gainz,10)
  assert.equal(players[1].training_state.raceCredit,undefined)
  assert.doesNotMatch(JSON.stringify((await play(1)).data),/clubReceipts|socialStarts|token|raceCredit/)
  for(const completed of [1,2]){
    const active=await start(0,completed)
    assert.equal(active.code,200)
    const {token}=active.data.round
    // At odd speeds the centre falls between two integer milliseconds.
    // Use an exactly hittable centre to verify the swimmer's own benchmark.
    const round=boards.get(week).swims[key(0)].at(-1)
    const pace=1200
    round.pace=pace
    round.start-=3000
    const taps=completed===1?[0,1,2].map(n=>Math.round((pace-n*90)/2)):[0,0,0]
    assert.equal((await finish(token,taps)).data.board.splits[key(0)],benchmark)
  }
  assert.equal((await start(0,3)).code,409)
  assert.equal(players[0].training_state.raceCredit.xp,18)
  assert.equal(players[0].training_state.raceCredit.gainz,30)
  assert.equal((await play(0)).data.raceWeek.left,3)
  await play(0,'club-visibility',{live:false,testPb:false,practice:true})
  const left=await play(0,'club-leave')
  assert.equal(players[0].club_practice,false)
  assert.equal(players[0].club_duels,false)
  assert.equal(left.data.me,null)
  const anonymous=await play(1)
  assert.ok(!JSON.stringify(anonymous.data).includes(key(0)))
  assert.equal(anonymous.data.board.splits['absent-0-0'],benchmark)
  assert.equal((await start(0)).code,403)
  // A pending leg doesn't strand the team when its owner leaves the room.
  assert.equal((await play(1,'club-leave')).code,200)
  const open=(await manage()).data.board
  const empty=placement(teams,key(1))
  assert.equal((await manage({...sub,...empty,id:key(4),revision:open.revision})).code,200)
  assert.equal(boards.get(week).swims[key(1)],undefined)
  allowed=[]
  assert.equal((await play(1)).code,403)
  allowed=ids
  active=false
  assert.equal((await play(1)).code,403)
  active=true
  missing=true
  assert.match((await play(1)).data.error,/188/)
})

test('188 is repeatable and private, separates weeks and regenerates the club key on reset',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table profiles(id uuid primary key); create table training_groups(id text primary key); insert into training_groups values ('junior');")
  await db.query('insert into profiles values ($1)',[ids[0]])
  for(const name of ['186_swim_legends_players','187_swim_legends_training','188_swim_legends_club','188_swim_legends_club']){
    await db.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'))
  }
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    await assert.rejects(db.exec('select * from swim_legends_relays'),/permission denied/)
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const create=async()=> (await db.query("insert into swim_legends_players(profile_id,nickname,model) values ($1,'Test','{}') returning club_key,club_group",[ids[0]])).rows[0]
  const first=await create()
  assert.equal(first.club_group,null)
  const add=day=>db.query("insert into swim_legends_relays(group_id,week_start,event,teams) values ('junior',$1,'freestyle',$2)",[day,JSON.stringify(teams)])
  await add('2026-12-21')
  await assert.rejects(add('2026-12-21'),/duplicate key/)
  await assert.rejects(add('2026-12-22'),/check constraint/)
  await add('2026-12-28')
  await db.exec('delete from swim_legends_players')
  assert.notEqual((await create()).club_key,first.club_key)
})

test('club records use the official start date across eligible groups, without outing the other group or erasing an earlier PB',async t=>{
  process.env.SUPABASE_URL='https://club.invalid'
  process.env.SUPABASE_SECRET_KEY='club-fixture'
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-28T10:00:00Z')})
  const {legendsClub}=await import('../server/legends-club.js')
  const rows=['junior','senior','senior'].map((group,i)=>({
    profile_id:ids[i],club_key:key(i),club_group:group,profiles:{training_group:group},nickname:'Avatar '+i,model:initial,
    ledger:{'v27-013':[{stroke:'freestyle',distance:50,total:3010-10*i,played:'2027-01-23'},
      {stroke:'backstroke',distance:50,total:3200-10*i},
      {stroke:'freestyle',distance:100,total:6200-10*i,played:'2026-12-30'}]},
  }))
  const options={scope:['junior','senior'],group:'junior',invited:ids.slice(0,2),
    studio:{tour:{value:{...defaultTour,recordsFrom:'2027-01-01'}}}}
  t.mock.method(globalThis,'fetch',async resource=>{
    const url=new URL(resource),q=url.searchParams
    switch(url.pathname.split('/').at(-1)){
      case 'training_groups':return Response.json([{id:'junior',name:'Junior'}])
      case 'swim_legends_players':return Response.json(q.has('profile_id')?[rows[0]]:rows.filter(r=>q.get('club_group')==='eq.'+r.club_group))
      case 'swim_legends_relays':
        assert.equal(q.get('group_id'),'eq.junior')
        assert.equal(q.get('published'),'eq.true')
        return Response.json([])
      case 'swim_legends_championships':
        if(q.get('select').includes('title')){
          assert.equal(q.get('group_ids'),'ov.{junior}')
          return Response.json([{status:'finished',meet_date:'2027-01-22',records:{'25-50-freestyle':{
            [key(0)]:{best:2850,played:'2026-12-30',raceClass:'Dam-junior'},
          }}}])
        }
        assert.equal(q.get('group_ids'),'ov.{junior,senior}')
        return Response.json([{meet_date:'2026-12-27',records:{'25-50-freestyle':{[key(0)]:{best:2790}}}},
          {meet_date:'2027-01-22',records:{'25-50-freestyle':{[key(0)]:{best:2850,played:'2026-12-30'}}}}])
      default:throw new Error('Unexpected request')
    }
  })
  const guest=await legendsClub({...options,profile:{id:ids[0]},filter:'',body:{action:'club-records'}})
  assert.deepEqual(guest.aquaSwimmers,[])
  assert.equal(guest.records.length,1)
  assert.equal(guest.records[0].total,3000)
  assert.deepEqual(guest.records[0].holders,[{nickname:'Simmare i en annan grupp',date:'2027-01-23',source:'Sundsvall Cup'}])
  assert.doesNotMatch(JSON.stringify(guest),/Avatar|senior|profile|people|2790/)
  rows[0].ledger['v27-013'][0].raceClass='Dam-junior'
  rows[1].ledger['v27-013'][0].raceClass='Herr-senior'
  const grouped=await legendsClub({...options,profile:{id:ids[0]},filter:'',body:{action:'club-records'}})
  assert.equal(grouped.classRecords.Dam[0].total,3010)
  assert.equal(grouped.classRecords.Herr[0].total,3000)
  assert.equal(grouped.classRecords.Herr[0].holders[0].nickname,'Simmare i en annan grupp')
  assert.equal(grouped.aquaSwimmers.length,1)
  assert.equal(grouped.aquaSwimmers[0].mine,true)
  assert.equal(grouped.aquaSwimmers[0].nickname,'Avatar 0')
  assert.equal(grouped.aquaSwimmers[0].aqua[0].total,3010)
  assert.doesNotMatch(JSON.stringify(grouped.aquaSwimmers),/Avatar 1|profile|club_key|10000000-|20000000-/)
  const news=await legendsClub({...options,profile:{id:ids[0]},filter:'',body:{action:'club-news'}})
  assert.deepEqual(news.stories.map(s=>[s.nickname,s.total,s.source]),[['Avatar 0',3010,'Sundsvall Cup']])
  assert.equal(news.stories[0].improvement,undefined)
  assert.equal(news.stories[0].line,undefined)
  const groupBoard=await legendsClub({...options,body:{action:'club-records'}})
  assert.equal(groupBoard.aquaSwimmers.length,1)
  assert.equal(groupBoard.aquaSwimmers[0].mine,undefined)
  assert.equal(groupBoard.people,undefined)
  assert.deepEqual(grouped.records,guest.records)
  rows[1].ledger['v27-013'][0].raceClass='Dam-senior'
  const merged=await legendsClub({...options,profile:{id:ids[0]},filter:'',body:{action:'club-records'}})
  assert.deepEqual(Object.keys(merged.classRecords),['Dam'])
  assert.deepEqual(merged.classRecords.Dam,guest.records)
  rows[1].ledger['v27-013'][0].raceClass='Herr-senior'
  const body={action:'club-records',arena:{key:'25-50-freestyle',before:'2027-01-24',coach:true}}
  const personal=await legendsClub({...options,profile:{id:ids[0]},filter:'',body})
  assert.deepEqual(personal,{bests:{[key(0)]:2790},club:3000,recordsFrom:'2027-01-01'})
  const field=await legendsClub({...options,body})
  assert.deepEqual(field.bests,{[key(0)]:2790,[key(1)]:3000})
  const earlier=await legendsClub({...options,body:{...body,arena:{...body.arena,before:'2026-12-27'}}})
  assert.deepEqual(earlier.bests,{})
  const coach=await legendsClub({...options,body:{action:'club-monitor'}})
  assert.equal(coach.records[0].holders[0].nickname,'Avatar 1')
  assert.equal(coach.people.length,2)
  assert.equal(coach.people[0].results[0].total,2790)
  rows[1].ledger['v27-013'][0].simulated=true
  const updated=await legendsClub({...options,body:{action:'club-monitor'}})
  assert.equal(updated.people[1].aqua[0].simulated,true)
  assert.equal(updated.records[0].holders[0].simulated,true)
  assert.equal(updated.people[1].results[0].simulated,true)
  const preview=await legendsClub({...options,studio:null,body:{action:'club-monitor'}})
  assert.equal(preview.records[0].total,2790)
  assert.equal(preview.records.length,3)
})
