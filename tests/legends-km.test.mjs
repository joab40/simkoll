import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { initial,presets } from '../shared/legends-player.js'
import { distribute,newTeam } from '../shared/legends-club.js'
import { eventChoices,eventCode,kmTime,lengthsFor,placings,swimRace } from '../shared/legends-km-engine.js'
import { dressedForMeet,kmSettings,mergeRecords,personalEntry,runMeet,seedMeet } from '../shared/legends-km.js'

const ids=Array.from({length:10},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
const key=i=>ids[i].replace(/^1/,'2')
const people=ids.map((_,i)=>({id:key(i),group:'junior',level:10-i,model:{...initial,...presets[i%5]}}))
const teams=distribute(people,[newTeam(0),newTeam(1)])
const event=code=>eventChoices(25).find(e=>eventCode(e)===code)
const free={...event('50-freestyle'),ids:people.map(p=>p.id)}
const relay={...event('4x50-medley'),teams}
const settings={title:'KM',venue:'Himlabadet',meet_date:'2026-12-23',pool:25,lanes:4,
  entry_mode:'self',format:'qualify',group_ids:['junior'],events:[free,relay]}
const configure=(overrides={},publish=true)=>kmSettings({...settings,...overrides},['junior'],people,publish)
const normal=()=>.5

test('Swapping the five base illustrations within a fixed class preserves reaction, splits and finish',()=>{
  const swimmer={...people[0],skills:{power:63,start:51,technique:34,turn:40}}
  for(const pool of [25,50])for(const e of eventChoices(pool).filter(event=>!event.relay)){
    const race=preset=>swimRace(e,pool,[{...swimmer,model:{...initial,...preset,raceClass:'Dam',favoriteStroke:'freestyle'}}],normal)
    const baseline=race(presets[0])
    for(const preset of presets.slice(1))assert.deepEqual(race(preset),baseline)
  }
})

test('KM accepts only compatible events, club members and unique complete relay lineups',()=>{
  assert.equal(configure({events:[]},false).status,'draft')
  for(const bad of [{pool:20},{lanes:5},{group_ids:['youth']},{meet_date:'2026-02-29'},{events:[]},
    {events:[free,free]},{events:[{...free,ids:['bad']}]},{events:[{...free,ids:[key(0),key(0)]}]},
    {pool:50,events:[{...event('100-medley'),ids:free.ids}]},{pool:50,events:[{...event('4x25-freestyle'),teams}]},
    {events:[{...relay,teams:[newTeam(0)]}]},{events:[{...relay,teams:[teams[0],teams[0]]}]}]){
    assert.throws(()=>configure(bad),{status:400})
  }
  const open=configure({status:'finished',heats:[{done:true}],records:{cheat:1}})
  assert.equal(open.status,'open')
  assert.deepEqual(open.heats,[])
  const updated=personalEntry(open,key(0),[])
  assert.deepEqual(updated.events[0].ids,free.ids.slice(1))
  assert.deepEqual(updated.events[1].teams,teams)
  assert.throws(()=>personalEntry(open,key(0),[1]),{status:400})
  assert.throws(()=>personalEntry({...open,entry_mode:'coach'},key(0),[0]),{status:409})
  assert.throws(()=>seedMeet(open,people.slice(1)),{status:409})
})

test('KM individual and relay medley use different stroke orders, starts and splits',()=>{
  const im=event('100-medley')
  assert.deepEqual(lengthsFor(im,25),['butterfly','backstroke','breaststroke','freestyle'])
  assert.deepEqual(lengthsFor(relay,50),['backstroke','breaststroke','butterfly','freestyle'])
  for(const pool of [25,50])for(const e of eventChoices(pool)){
    const row=swimRace(e,pool,people.slice(0,e.relay?4:1),normal)
    assert.equal(row.times.length,e.distance*(e.relay?4:1)/pool)
    assert.equal(row.reactions.length,e.relay?4:1)
    assert.ok(row.times.every(t=>t>0&&Number.isInteger(t)))
    assert.equal(row.total,row.times.reduce((a,b)=>a+b))
  }
  assert.equal(kmTime(6324),'1:03,24')
  assert.equal(kmTime(2999),'29,99')
})

test('Sprint and distance favour different game skills and do not use appearance',()=>{
  const swim=(distance,skills,model={})=>swimRace(event(distance+'-freestyle'),25,[{level:1,skills,model}],normal)
  const sprinter={power:95,start:100,strength:90},distance={endurance:100,line:98,turn:90}
  assert.ok(swim(50,sprinter).total<swim(50,distance).total)
  assert.ok(swim(1500,sprinter).total>swim(1500,distance).total)
  assert.ok(swim(50,{}, {favoriteStroke:'freestyle'}).total<swim(50,{}).total)
  assert.deepEqual(swim(100,{},{size:4,skin:3}),swim(100,{},{size:1,skin:1}))
  const race=swim(800,{})
  assert.ok(race.times.at(-1)>race.times[1])
})

test('KM seeds by pool PB, locks skills, creates finals once and skips withdrawn club members',()=>{
  const history=mergeRecords([9000,8000].map(best=>({records:{'25-50-freestyle':{[key(9)]:{best,starts:1}},'50-50-freestyle':{[key(0)]:{best:1000,starts:1}}}})))
  const meet=seedMeet(configure(),people,history)
  assert.equal(meet.lineup[key(9)].experience.freestyle,2)
  assert.equal(meet.heats.length,4)
  assert.equal(meet.heats[2].entries.find(r=>r.lane===2).id,key(9))
  assert.equal(meet.heats[2].entries.find(r=>r.lane===2).seed,8000)
  assert.equal(meet.heats.flatMap(h=>h.entries).find(r=>r.id===key(0)).seed,null)
  const result=runMeet(meet,people,0,true,normal)
  assert.equal(result.status,'finished')
  assert.equal(result.heats[3].round,'final')
  assert.equal(result.heats[4].round,'direct')
  const qualified=placings(result.heats.slice(0,3)).slice(0,4)
  assert.deepEqual(result.heats[3].entries.map(r=>r.id).sort(),qualified.map(r=>r.id).sort())
  assert.equal(result.heats[2].entries.find(r=>r.id===key(9)).pb,true)
  const first=runMeet(meet,people.map(p=>({...p,skills:{power:100}})),0,false,normal)
  assert.deepEqual(first.heats[0],result.heats[0])
  assert.throws(()=>runMeet(first,people,0),{status:409})
  assert.throws(()=>runMeet(result,people,0),{status:409})
  const withdrawn=runMeet(meet,people.slice(1),0,true,normal)
  assert.equal(withdrawn.heats.flatMap(h=>h.entries).find(r=>r.id===key(0)).dns,true)
  assert.equal(withdrawn.heats.at(-1).entries.filter(r=>r.dns).length,1)
  assert.deepEqual(placings([{done:true,entries:[{total:300},{total:250},{total:250}]}]).map(r=>r.place),[1,1,3])
  const direct=seedMeet(configure({format:'direct',events:[{...free,ids:free.ids.slice(0,9)}]}),people)
  assert.deepEqual(direct.heats.map(h=>h.entries.length),[2,3,4])
})

test('KM freezes the competition look only, honours growth opt-out and handles pre-arena lineups',()=>{
  const member={...people[0],nickname:'Visible',profileId:'private',build:{arms:.3},growth:{height:1.04,width:1.08},
    model:{...people[0].model,cap:13,outfits:[null,null,null]}}
  const meet=seedMeet(configure(),[member,...people.slice(1)])
  const look=meet.lineup[member.id].look
  assert.equal(look.model.cap,13)
  assert.doesNotMatch(JSON.stringify(look),/nickname|private|profileId|outfits|level|skills/)
  const changed={...people[0],nickname:'New name'}
  const [runner]=dressedForMeet([changed],meet)
  assert.equal(runner.nickname,'New name')
  assert.equal(runner.model.cap,13)
  assert.equal(runner.growth,undefined)
  assert.equal(runner.build,undefined)
  assert.deepEqual(dressedForMeet([],meet),[])
  assert.equal(dressedForMeet([changed],{lineup:{[changed.id]:{}}})[0],changed)
})

test('KM API restricts access, hides drafts and private stats, and commits an official swim only once',async t=>{
  process.env.SUPABASE_URL='https://km.invalid'
  process.env.SUPABASE_SECRET_KEY='km-fixture'
  process.env.SIMKOLL_SWIMMER_CODE='swim'
  process.env.COACH_SESSION_SECRET='legends'
  const {default:handler}=await import('../api/points.js')
  const {createCoachToken}=await import('../server/coach-auth.js')
  const {hashToken}=await import('../server/profile-auth.js')
  const coach=createCoachToken({id:ids[1],role:'head_coach'})
  const assistant=createCoachToken({id:ids[2],role:'coach'})
  const players=people.map((p,i)=>({profile_id:ids[i],club_key:p.id,model:p.model,nickname:'Player '+i,
    club_group:i===9?'other':'junior',profiles:{training_group:i===9?'other':'junior'},
    club_stats:i?{level:p.level,skills:{power:80}}:null,gainz:{turn:15}}))
  const id='30000000-0000-4000-8000-000000000001'
  let cupTeam
  const rival={id:'30000000-0000-4000-8000-000000000002',name:'Rivaler',color:1,crest:2,category:'Mixed',
    members:[4,5,6,7].map(key),stats:{freestyle:{best:29900,wins:4},exchanges:{level:2}}}
  let stored=null,missing=false,goals=[],goalTable=true,season=null,seriesTable=true
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    const q=url.searchParams
    const body=options.body&&JSON.parse(options.body)
    const ok=Response.json
    if(table==='coach_accounts')return ok([{id:q.get('id').slice(3),navigation_assignment:{coach:{legends:false}}}])
    if(table==='app_settings')return ok([{setting_key:'module_swim_legends',setting_value:{scope:'all'}},
      {setting_key:'swim_legends_beta',setting_value:{groupId:null,profileIds:ids}}])
    if(table==='profile_sessions')return ok([{profile_id:ids.find(value=>'eq.'+hashToken(value)===q.get('token_hash'))}])
    if(table==='profiles')return ok(q.get('select')==='training_group'?players.map(p=>p.profiles):[{id:q.get('id').slice(3),training_group:'junior',terms_accepted_at:'2026-01-01'}])
    if(table==='training_groups')return ok([{id:'junior',name:'Junior'},{id:'other',name:'Other'}])
    if(table==='swim_legends_players'){
      const matching=players.filter(p=>'eq.'+p.club_group===q.get('club_group'))
      if(q.has('profile_id'))return ok(matching.filter(p=>'eq.'+p.profile_id===q.get('profile_id')&&q.get('training_state->>gameId')==='eq.'+p.profile_id))
      assert.equal(q.get('profiles.active'),'eq.true')
      assert.equal(q.get('profiles.approval_status'),'eq.approved')
      return ok(matching)
    }
    if(table==='swim_legends_cup_slots')return ok([{player:key(4),team:rival.id,mixed:true}])
    if(table==='swim_legends_cup_teams'){
      if(q.get('id')?.startsWith('in.(')){
        assert.equal(q.get('id'),'in.('+rival.id+')')
        assert.doesNotMatch(q.get('select'),/results/)
        return ok([rival])
      }
      if(options.method==='POST')cupTeam={id,stats:{},revision:1,results:[],...body}
      else{
        const member=q.get('members').slice(4,-1)
        if(!cupTeam?.members.includes(member))return ok([])
        if(options.method==='PATCH'){
          assert.equal(q.get('revision'),'eq.'+cupTeam.revision)
          cupTeam={...cupTeam,...body}
        }
      }
      return ok([cupTeam])
    }
    if(table==='swim_legends_relays')return ok([{group_id:'junior',teams}])
    if(table==='planning_week_types'){
      assert.equal(q.get('week_type'),'eq.rest')
      return ok([{group_id:'junior',week_start:'2019-12-30'}])
    }
    if(table==='swim_legends_relay_seasons'){
      if(!seriesTable)return ok({code:'42P01'},{status:404})
      if(options.method==='PATCH'||options.method==='DELETE'){
        assert.equal(q.get('id'),'eq.'+id)
        if(q.get('revision')!=='eq.'+season.revision)return ok([])
        if(options.method==='DELETE'){
          assert.equal(q.get('status'),'eq.draft')
          season=null
          return ok([{id}])
        }
      }
      if(body)season={id,...season,...body}
      else{
        assert.match(q.get('group_id'),/^in\.\(junior(,other)?\)$/)
        if(q.get('group_id')==='in.(junior)')assert.equal(q.get('status'),'neq.draft')
        if(!season||q.get('status')==='neq.draft'&&season.status==='draft')return ok([])
        if(q.has('id')&&q.get('id')!=='eq.'+id)return ok([])
        return ok([Object.fromEntries(q.get('select').split(',').map(k=>[k,season[k]]))])
      }
      return ok([season])
    }
    if(table==='swim_legends_relay_goals'){
      if(!goalTable)return ok({code:'PGRST205'},{status:404})
      if(!body)return ok(goals)
      if(options.method==='POST'){
        if(goals.length)return ok(null,{status:409})
        goals.push(body)
      }else{
        assert.equal(q.get('group_ids'),'eq.{junior}')
        assert.equal(q.get('members'),'eq.{'+goals[0].members.join(',')+'}')
        assert.equal(q.get('discipline'),'eq.km-25-50-medley')
        if(q.get('revision')!=='eq.'+goals[0].revision)return ok([])
        Object.assign(goals[0],body)
      }
      return ok(goals)
    }
    if(table==='swim_legends_championships'){
      if(missing)return ok({code:'42P01'},{status:404})
      if(!body){
        if(q.get('select')==='records'||!stored)return ok([])
        if(q.get('group_ids')==='cs.{junior}'){
          assert.equal(q.get('status'),'neq.draft')
          if(stored.status==='draft')return ok([])
        }else assert.equal(q.get('group_ids'),'cd.{junior,other}')
        return ok([stored])
      }
      if(options.method==='PATCH'&&q.get('revision')!=='eq.'+stored.revision)return ok([])
      stored={id,...stored,...body}
      return ok([stored])
    }
    throw new Error(table)
  })
  async function call(code,action,extra={},as){
    const res={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
    const query={legends:'true',...(as&&{player:as})}
    await handler({method:'POST',headers:{'x-simkoll-code':code,cookie:'simkoll_session='+as},query,
      body:{action,gameId:as,...extra}},res)
    return res
  }
  const play=(action,body={})=>call('swim',action,body,ids[0])
  assert.equal((await call(assistant,'km-list')).code,403)
  assert.equal((await play('km-race')).code,403)
  assert.equal((await play('km-list',{gameId:ids[1]})).code,403)
  const cupSelection={name:'Norr',members:[0,1,2,3].map(key),category:'Mixed',color:1,crest:2}
  assert.equal((await call(coach,'km-cup-list')).code,403)
  assert.equal((await play('km-cup-list',{gameId:ids[1]})).code,403)
  assert.equal((await play('km-cup-create',{...cupSelection,members:[...cupSelection.members,key(9)]})).code,400)
  const cupCreated=await play('km-cup-create',cupSelection)
  assert.equal(cupCreated.code,200,JSON.stringify(cupCreated.data))
  const cupStart={id,revision:1,ids:cupSelection.members,mode:'direct',opponent:'umea',stroke:'medley'}
  assert.equal((await call('swim','km-cup-edit',{...cupSelection,id,revision:1},ids[1])).code,403)
  const cupRaced=await call('swim','km-cup-race',{...cupStart,withReplay:true},ids[2])
  assert.equal(cupRaced.code,200,JSON.stringify(cupRaced.data))
  assert.equal((await play('km-cup-race',cupStart)).code,409)
  const cupReplay={id,revision:2,number:cupRaced.data.number}
  assert.equal((await call('swim','km-cup-replay',cupReplay,ids[5])).code,403)
  const cupResult=await play('km-cup-replay',cupReplay)
  assert.equal(cupResult.data.meet.heats[0].entries[1].total,25600)
  assert.deepEqual(cupRaced.data.meet,cupResult.data.meet)
  assert.deepEqual(cupRaced.data.people,cupResult.data.people)
  assert.doesNotMatch(JSON.stringify(cupRaced.data),/profile_id|skills|gainz|training_state/)
  assert.doesNotMatch(JSON.stringify(cupResult.data),/profile_id|skills|gainz|training_state/)
  const cupList=await play('km-cup-list')
  assert.equal(cupList.data.teams[0].results.length,1)
  assert.equal(cupList.data.teams[0].results[0].startedBy,key(2))
  assert.equal(cupResult.data.startedBy,'Player 2')
  assert.doesNotMatch(JSON.stringify(cupList.data),/looks|skills|profile_id|training_state/)
  {
    const board=await play('km-cup-list',{standings:true})
    assert.equal(board.data.rivals[0].name,rival.name)
    assert.doesNotMatch(JSON.stringify(board.data.rivals),/members|results|wins|exchanges/)
    const session={id,revision:2}
    assert.equal((await call('swim','km-cup-train',session,ids[5])).code,403)
    assert.equal((await play('km-cup-train',{...session,level:8})).code,200)
    assert.equal(cupTeam.stats.exchanges.level,1)
    assert.equal(cupTeam.stats.exchanges.by,key(0))
    assert.equal((await call('swim','km-cup-train',{id,revision:3},ids[1])).code,409)
    const duel={...cupStart,revision:3,stroke:'freestyle',opponent:'team-'+rival.id,target:29900}
    assert.equal((await play('km-cup-race',{...duel,target:1})).code,409)
    assert.equal((await play('km-cup-race',duel)).code,200)
    assert.equal(cupTeam.results[0].entries[1].total,29900)
    assert.equal(cupTeam.results[0].entries[0].reactions[1],55)
    rival.members[3]=key(9)
    assert.equal((await play('km-cup-race',{...duel,revision:4})).code,409)
    const hiddenBoard=await play('km-cup-list',{standings:true})
    assert.deepEqual(hiddenBoard.data.rivals,[])
    assert.doesNotMatch(JSON.stringify(hiddenBoard.data),/Rivaler/)
    const replayCup=await play('km-cup-replay',{id,revision:4,number:4})
    assert.equal(replayCup.data.ghost.name,'Avatarlag')
    assert.doesNotMatch(JSON.stringify(replayCup.data),/Rivaler/)
    assert.equal((await call('swim','km-cup-leave',{id,revision:4},ids[1])).code,200)
    assert.equal((await play('km-cup-replay',{...cupReplay,revision:5})).code,409)
  }
  const list=await call(coach,'km-list')
  assert.equal(list.code,200,JSON.stringify(list.data.error))
  assert.equal(list.data.people.length,10)
  assert.equal(list.data.teams.length,2)
  assert.equal((await call(coach,'km-save',{settings})).code,400)
  const mixed={...teams[1],ids:[...teams[1].ids.slice(0,3),key(9)]}
  const both={...settings,group_ids:['junior','other'],events:[free,{...relay,teams:[teams[0],mixed]}]}
  const draft=await call(coach,'km-save',{settings:both})
  assert.equal(draft.code,200)
  const hidden=await play('km-get',{id})
  assert.equal(hidden.code,404,hidden.data.error)
  assert.equal((await call(coach,'km-publish',{id,revision:1,settings:both})).code,200)
  const joins=await Promise.all([0,1].map(i=>call('swim','km-enter',{id,revision:2,previous:[0],choices:[],me:key(2)},ids[i])))
  assert.deepEqual(joins.map(r=>r.code),[200,200])
  assert.ok(!stored.events[0].ids.includes(key(0)))
  assert.ok(!stored.events[0].ids.includes(key(1)))
  assert.ok(stored.events[0].ids.includes(key(2)))
  assert.equal((await play('km-enter',{id,revision:2,previous:[0],choices:[0]})).code,409)
  assert.equal((await play('km-enter',{id,revision:1,previous:[],choices:[0]})).code,409)
  assert.equal((await call(coach,'km-seed',{id,revision:2})).code,409)
  players[3].model={...players[3].model,cap:13}
  assert.equal((await call(coach,'km-seed',{id,revision:4})).code,200)
  players[3].model={...players[3].model,cap:6}
  assert.equal((await play('km-enter',{id,revision:5,choices:[0]})).code,409)
  const run=()=>call(coach,'km-race',{id,revision:5,index:0,all:true,heats:[{total:1}]})
  const attempts=await Promise.all([run(),run()])
  assert.deepEqual(attempts.map(r=>r.code).sort(),[200,409])
  assert.equal(stored.status,'finished')
  assert.equal(stored.revision,6)
  assert.match(Object.values(stored.records['25-50-freestyle'])[0].played,/^\d{4}-\d{2}-\d{2}$/)
  assert.equal((await call(coach,'km-reopen',{id,revision:6})).code,409)
  const view=await play('km-get',{id})
  assert.equal(view.code,200)
  assert.equal(view.data.people.find(p=>p.id===key(3)).model.cap,13)
  assert.equal(view.data.people.some(p=>p.id===key(9)),false)
  assert.equal(view.data.meet.heats[0].entries[0].total,stored.heats[0].entries[0].total)
  assert.doesNotMatch(JSON.stringify(view.data),/profileId|10000000-|lineup|skills|gainz|records|Player 9/)
  assert.ok(!JSON.stringify(view.data).includes(key(9)))
  const history=await call(coach,'km-history')
  assert.equal(history.code,200,history.data.error)
  assert.equal(history.data.results.length,2)
  const result=history.data.results.find(r=>!r.team.ids.includes(key(9)))
  const targets={exchange:72,total:11355,spread:6}
  const goal={resultKey:result.key,revision:0,targets}
  const seeAs=k=>call('swim','km-history',{},ids[people.findIndex(p=>p.id===k)])
  assert.equal((await play('km-goal',goal)).code,403)
  assert.equal((await call(coach,'km-goal',{...goal,resultKey:'other'})).code,404)
  assert.equal((await call(coach,'km-goal',{...goal,targets:{exchange:-4}})).code,400)
  const created=await call(coach,'km-goal',{...goal,members:[key(9)],group_ids:['other']})
  assert.deepEqual(created.data,{revision:1,targets})
  assert.deepEqual(goals[0].members,result.team.ids)
  assert.equal((await call(coach,'km-goal',goal)).code,409)
  const mine=await seeAs(result.team.ids[0])
  assert.equal(mine.code,200,mine.data.error)
  assert.equal(mine.data.results.length,1)
  assert.deepEqual(Object.values(mine.data.goals),[created.data])
  assert.doesNotMatch(JSON.stringify(mine.data),/profileId|10000000-|lineup|skills|gainz|records|Player 9/)
  assert.ok(!JSON.stringify(mine.data).includes(key(9)))
  const other=people.find(p=>!result.team.ids.includes(p.id)&&p.id!==key(9))
  assert.deepEqual((await seeAs(other.id)).data.goals,{})
  const clear={...goal,targets:{},revision:1}
  assert.deepEqual((await call(coach,'km-goal',clear)).data,{revision:2,targets:{}})
  assert.equal((await call(coach,'km-goal',clear)).code,409)
  goalTable=false
  const noGoals=await call(coach,'km-history')
  assert.equal(noGoals.data.results.length,2)
  assert.match(noGoals.data.goalError,/190/)
  assert.equal((await call(coach,'km-goal',goal)).code,503)
  seriesTable=false
  assert.equal((await play('km-season-list')).code,503)
  assert.equal((await call(coach,'km-history')).data.results.length,2)
  seriesTable=true
  assert.equal((await call(assistant,'km-season-list')).code,403)
  const cup={title:'Vintercupen',group_id:'junior',teams,first_date:'2020-01-05',interval_weeks:2}
  const create={settings:cup}
  const options=await call(coach,'km-season-list')
  assert.deepEqual(options.data.breaks.junior,['2019-12-30'])
  assert.deepEqual(options.data.weekly,teams)
  assert.equal((await play('km-season-list')).data.weekly,undefined)
  assert.equal((await play('km-season-open',create)).code,403)
  assert.equal((await call(coach,'km-season-open',{settings:{...cup,teams:[teams[0],mixed]}})).code,400)
  assert.equal((await call(coach,'km-season-save',create)).code,200)
  assert.equal(season.rounds[0].date,'2020-01-12')
  assert.deepEqual((await play('km-season-list')).data.seasons,[])
  assert.equal((await play('km-season-get',{id})).code,404)
  assert.equal((await call(coach,'km-season-delete',{id,revision:1})).code,200)
  assert.equal(season,null)
  assert.equal((await call(coach,'km-season-open',create)).code,200)
  assert.equal((await call(coach,'km-season-delete',{id,revision:1})).code,409)
  assert.equal((await play('km-season-list')).data.seasons.length,1)
  const duel={id,revision:1,round:0,opponent:1,practiceTeam:1,me:key(1)}
  assert.equal((await call(coach,'km-season-challenge',duel)).code,403)
  const sent=await play('km-season-challenge',duel)
  assert.equal(sent.code,200)
  assert.equal(sent.data.season.rounds[0].pairs[0].from,0)
  const accept={id,revision:2,round:0,opponent:0}
  assert.equal((await play('km-season-accept',accept)).code,403)
  assert.equal((await call('swim','km-season-accept',accept,ids[1])).code,200)
  assert.equal((await play('km-season-run',{id,revision:3,round:0})).code,403)
  const runRound=()=>call(coach,'km-season-run',{id,revision:3,round:0,heats:[{total:1}]})
  const duelRuns=await Promise.all([runRound(),runRound()])
  assert.deepEqual(duelRuns.map(r=>r.code).sort(),[200,409])
  const waiting=await play('km-season-get',{id})
  assert.equal(waiting.data.season.rounds[0].locked,true)
  assert.doesNotMatch(JSON.stringify(waiting.data),/profileId|10000000-|looks|lineup|skills|gainz|heats|result|Player 9/)
  const replayId='season-'+id+'-0'
  assert.equal((await play('km-get',{id:replayId})).code,404)
  assert.equal((await call(coach,'km-get',{id:replayId})).code,200)
  assert.equal((await call(coach,'km-history')).data.results.length,2)
  assert.equal((await play('km-season-publish',{id,revision:4,round:0})).code,403)
  assert.equal((await call(coach,'km-season-publish',{id,revision:4,round:0})).code,200)
  const replay=await play('km-get',{id:replayId})
  assert.equal(replay.code,200)
  assert.equal(replay.data.meet.heats[0].entries[0].total,season.rounds[0].result.heats[0].entries[0].total)
  assert.equal(replay.data.people.find(p=>p.id===key(3)).model.cap,6)
  assert.doesNotMatch(JSON.stringify(replay.data),/profileId|10000000-|looks|lineup|skills|gainz|Player 9/)
  assert.equal((await call(coach,'km-history')).data.results.length,4)
  players[3].club_group=null
  assert.ok(!JSON.stringify((await play('km-get',{id:replayId})).data).includes(key(3)))
  assert.ok(!JSON.stringify((await play('km-season-get',{id})).data).includes(key(3)))
  players[0].club_group=null
  assert.equal((await play('km-season-get',{id})).code,403)
  assert.equal((await play('km-history')).code,403)
  assert.equal((await play('km-get',{id})).code,403)
  missing=true
  assert.match((await call(coach,'km-list')).data.error,/189/)
})

test('SQL 189 can be applied twice, restricts access to the service and defaults to an empty meet',{skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  const sql=await readFile(new URL('../supabase/migrations/189_swim_legends_championships.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec(sql)
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    await assert.rejects(db.exec('select * from swim_legends_championships'),/permission denied/)
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const insert=lanes=>db.query("insert into swim_legends_championships(group_ids,title,venue,meet_date,pool,lanes,format,entry_mode,status,events) values ('{junior}','Test','Hallen',current_date,25,$1,'direct','coach','draft','[]') returning *",[lanes])
  const row=(await insert(6)).rows[0]
  assert.deepEqual(row.records,{})
  assert.deepEqual(row.heats,[])
  assert.equal(row.revision,1)
  await assert.rejects(insert(5),/check constraint/)
})
