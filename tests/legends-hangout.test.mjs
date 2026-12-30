import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { newTeam } from '../shared/legends-club.js'
import { initial,presets } from '../shared/legends-player.js'
import { dayStories } from '../src/legends-day.js'
import { hangoutRounds } from '../shared/legends-hangout.js'
import { planningAddDays,planningMonday } from '../shared/weekly-planning.js'

process.env.SUPABASE_URL='https://hangout.invalid'
process.env.SUPABASE_SECRET_KEY='fake'
process.env.COACH_SESSION_SECRET='test'
process.env.SIMKOLL_SWIMMER_CODE='test-swimmer'
const { stockholmDate }=await import('../server/profile-auth.js')
const { createCoachToken }=await import('../server/coach-auth.js')
const { bestTrick,roomDay,roomMemories,runOfflineRoom,visitRoom }=await import('../server/legends-room.js')
const { swimLegends }=await import('../server/swim-legends.js')
const { legendsPlayer }=await import('../server/legends-player.js')
const owner=randomUUID(),key='swim_legends_hangout'
const person=(nickname,avatar,group='junior')=>({
  profile_id:randomUUID(),club_key:randomUUID(),club_group:group,gameId:randomUUID(),
  nickname,model:{...initial,...presets[avatar]},profiles:{training_group:group},
})
function fixture(t){
  const a=person('Mira',1),b=person('Ludde',2),c=person('Isa',3),d=person('Neo',4,'ungdom_svart'),e=person('Lea',0,'ungdom_svart')
  const rows=[a,b,c,d,e]
  const pair=[a.club_key,b.club_key]
  const data={a,b,c,d,e,rows,boards:[],seasons:[],pair,me:a,audit:[],invited:rows.map(p=>p.profile_id),writes:0}
  const coach=(body={},role='superadmin',query={})=>swimLegends({method:'POST',query,
    headers:{'x-simkoll-code':createCoachToken({id:owner,role,display_name:'Test'})},
    body:{action:'hangout-options',...body}},'coach')
  const set=(enabled=true,selection=pair,config=data.state?.config??null)=>coach({action:'hangout-set',enabled,pair:selection,config})
  function play(p,body={},player=p.profile_id){
    data.me=p
    return swimLegends({method:'POST',query:{player},headers:{cookie:'simkoll_session=direct','x-simkoll-code':'test-swimmer'},
      body:{action:'world-open',gameId:p.gameId,...body}},'swimmer')
  }
  const action=(p,move,extra={})=>({action:'world-hangout',move,config:data.state?.config,sessionId:data.state?.session?.id,
    recipient:p===a?b.club_key:a.club_key,...extra})
  const move=async(p,id,extra)=>(await play(p,action(p,id,extra))).hangout
  const room=async p=>(await play(p)).hangout
  Object.assign(data,{coach,set,play,room,move,action})
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource),q=url.searchParams
    if(url.hostname==='api.openai.com'&&data.calls){
      const params=JSON.parse(options.body)
      data.calls.push(params)
      await data.beforeReply?.()
      if(data.failure)return new Response(null,{status:500})
      return Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:300,output_tokens:100,total_tokens:400},
        moderation:{input:{flagged:false},output:{flagged:!!data.blocked}},
        output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data.reply)}]}]})
    }
    assert.equal(url.hostname,'hangout.invalid')
    const table=url.pathname.split('/').at(-1)
    const body=options.body&&JSON.parse(options.body),json=Response.json
    if(table==='swim_legends_pilots'){
      const setting=q.get('setting_key')
      if(setting==='eq.swim_legends_room_ai'||body?.setting_key==='swim_legends_room_ai'){
        if(!body)return json(data.roomAI?[{setting_value:data.roomAI}]:[])
        if(!setting&&data.roomAI)return new Response(null,{status:409})
        if(setting&&q.get('setting_value->>revision')!=='eq.'+data.roomAI?.revision)return json([])
        data.roomAI=body.setting_value
        return json([body])
      }
      if(setting==='eq.swim_legends_chat_pilot')return json([])
      if(body){
        if(!setting){
          assert.equal(body.setting_key,key)
          if(data.state)return new Response(null,{status:409})
        }else{
          assert.equal(options.method,'PATCH')
          assert.equal(setting,'eq.'+key)
          if(q.get('setting_value->>revision')!=='eq.'+data.state?.revision)return json([])
        }
        data.state=body.setting_value
        data.writes++
        return json([body])
      }
      const state=data.state?[{setting_key:key,setting_value:data.state}]:[]
      assert.equal(setting,'eq.'+key)
      return json(state)
    }
    if(table==='ai_usage_logs'){
      if(!body)return json([])
      data.costs.push(body)
      return json([])
    }
    if(table==='app_settings'){
      const setting=q.get('setting_key')
      if(setting==='eq.webapp')return json([{setting_value:data.webapp||{}}])
      return json([{setting_key:'module_swim_legends',setting_value:data.module||{scope:'all'}},
        {setting_key:'swim_legends_social',setting_value:{version:215,together:data.legacy?undefined:216,technique:data.learning?217:undefined}},
        {setting_key:'swim_legends_beta',setting_value:{groupId:null,profileIds:data.invited}}].filter(item=>setting.includes(item.setting_key)))
    }
    if(table==='profile_sessions')return json([{profile_id:data.me.profile_id}])
    if(table==='profiles')return json(rows.filter(p=>q.get('id').includes(p.profile_id)).map(p=>({
      id:p.profile_id,terms_accepted_at:'2026-01-01',is_test_profile:false,...p.profiles})))
    if(table==='training_groups')return json([{id:'junior',name:'Junior'},{id:'ungdom_svart',name:'Ungdom Svart'}].filter(g=>!q.has('id')||q.get('id')==='eq.'+g.id))
    if(table==='swim_legends_players'){
      if(q.has('profile_id')){
        if(!body&&q.get('select')?.includes('tour_ledger:')&&!q.has('training_state->>gameId')){
          assert.equal(q.get('profile_id'),'eq.'+data.me.profile_id)
          assert.match(q.get('select'),/club_key,club_group/)
          return json([{...data.me,training_state:{gameId:data.me.gameId,techniqueMemory:data.me.lessons},training_revision:0,
            training_since:planningMonday(stockholmDate()),revision:1}])
        }
        const mine=rows.filter(p=>q.get('profile_id')==='eq.'+p.profile_id&&q.get('training_state->>gameId')==='eq.'+p.gameId)
        if(body)Object.assign(mine[0],body)
        return json(mine)
      }
      assert.ok(!body)
      if(q.has('club_key')&&q.get('club_key').startsWith('in.('))return json(rows.filter(p=>q.get('club_key').includes(p.club_key)))
      return json(rows.filter(p=>q.get('club_group')==='eq.'+p.club_group||
        q.get('club_group')?.startsWith('in.(')&&q.get('club_group').includes(p.club_group)))
    }
    if(table==='swim_legends_cup_slots')return data.cupSlots?json(data.cupSlots):json({code:'42P01'},{status:404})
    if(table==='swim_legends_cup_teams')return json([])
    if(table==='swim_legends_championships')return json(data.meets||[])
    if(table==='swim_legends_relay_seasons'){
      const season=data.seasons.find(s=>q.get('id')==='eq.'+s.id)
      if(body){
        if(!season){const fresh={...body,id:randomUUID()};data.seasons.push(fresh);return json([fresh])}
        Object.assign(season,body)
      }
      if(q.has('id'))return json(season?[season]:[])
      data.seasonQuery=q
      return json(data.seasons.filter(s=>(!q.has('club_wide')||!s.club_wide)&&q.get('group_id').includes(s.group_id)))
    }
    if(['personal_training_sessions','season_swim_goals','cross_training_goals','planning_week_types'].includes(table))return json([])
    if(table==='swim_legends_relays'){
      if(options.method==='POST'){data.boards.push(body);return json([body])}
      const selected=data.boards.filter(row=>q.get('group_id')==='eq.'+row.group_id||
        q.get('group_id').startsWith('in.(')&&q.get('group_id').includes(row.group_id)&&
        (!q.has('teams')||row.teams.some(team=>team.ids.includes(JSON.parse(q.get('teams').slice(3))[0].ids[0]))))
      if(body){
        assert.equal(q.get('revision'),'eq.'+selected[0].revision)
        Object.assign(selected[0],body)
      }
      return json(selected)
    }
    if(table==='swim_legends_waves'){
      if(body){data.wave={...body,id:randomUUID()};return json([data.wave])}
      const wave=data.wave
      return json(wave&&q.get('recipient')==='eq.'+wave.recipient&&q.get('club_group').includes(wave.club_group)?[wave]:[])
    }
    if(table==='swim_legends_challenges'){
      if(options.method==='POST'){
        data.challenge={...body,id:randomUUID(),status:'pending',total:body.clock.total,expires_at:'2100-01-01'}
        return json([data.challenge])
      }
      const row=data.challenge
      if(!row||!q.get('club_group').includes(row.club_group)||['sender','recipient','id'].some(k=>q.has(k)&&!q.get(k).includes(row[k])))return json([])
      if(q.has('or')&&!q.get('or').includes(row.sender)&&!q.get('or').includes(row.recipient))return json([])
      if(body)Object.assign(row,body)
      return json([row])
    }
    assert.equal(table,'audit_logs')
    data.audit.push(body)
    return json([])
  })
  return data
}

test('Off by default. Only a superadmin can opt in one pair from a single eligible club roster',async t=>{
  const f=fixture(t),{a,b,c,d}=f
  assert.equal(await f.room(a),undefined)
  await assert.rejects(f.move(a,'invite'),{status:403})
  await assert.rejects(f.coach({},'head_coach'),{status:403})
  await assert.rejects(f.play(a,{action:'hangout-options'}),{status:403})
  const options=await f.coach()
  assert.equal(options.enabled,false)
  assert.equal(options.groups.length,2)
  assert.doesNotMatch(JSON.stringify(options),/profile_id|gameId|training_group|model/)
  await assert.rejects(f.set(true,[a.club_key,a.club_key]),{status:400})
  await assert.rejects(f.set(true,[a.club_key,d.club_key]),{status:403})
  await assert.rejects(f.set(true,[b.profile_id,c.profile_id]),{status:403})
  assert.equal(f.writes,0)
  const {config}=await f.set()
  assert.deepEqual(await f.room(a),{status:'ready',peer:b.club_key,config,meetings:0})
  assert.equal(await f.room(c),undefined)
  assert.equal(await f.room(d),undefined)
  await assert.rejects(f.set(false,[],null),{status:409})
  await assert.rejects(f.set(true,[a.club_key,c.club_key]),{status:409})
  assert.deepEqual(f.audit.map(r=>r.details),[{enabled:true}])
})

test('Only the recipient can consent. Both can end a meeting. No presence, messages or AI required',async t=>{
  const f=fixture(t),{a,b,c}=f
  await f.set()
  await assert.rejects(f.move(a,'invite',{recipient:c.club_key}),{status:409})
  const waiting=await f.move(a,'invite',{text:'PrivateText'})
  assert.equal(waiting.status,'waiting')
  assert.equal((await f.room(b)).status,'incoming')
  assert.equal(await f.room(c),undefined)
  await assert.rejects(f.move(c,'accept'),{status:403})
  await assert.rejects(f.play(a,f.action(a,'accept'),b.profile_id),{status:403})
  await assert.rejects(f.move(a,'accept'),{status:409})
  await assert.rejects(f.move(b,'pick',{round:0,pick:0}),{status:409})
  assert.equal((await f.move(b,'leave')).status,'cooldown')
  assert.equal(f.state.session,undefined)
  await assert.rejects(f.move(a,'invite'),{status:409})
  f.state.waitUntil=0
  await f.move(b,'invite')
  await assert.rejects(f.move(a,'accept',{sessionId:waiting.sessionId}),{status:409})
  assert.equal((await f.move(a,'accept')).status,'playing')
  assert.equal((await f.move(a,'leave')).status,'cooldown')
  assert.doesNotMatch(JSON.stringify(f.audit),/club_key|pick|PrivateText/)
})

test('Answers remain hidden until both choose, cannot be edited and never reach other members or the coach',async t=>{
  const f=fixture(t),{a,b,c}=f
  await f.set()
  await f.move(a,'invite')
  await f.move(b,'accept')
  for(const pick of [-1,3,'0',false,null,1.3])await assert.rejects(f.move(a,'pick',{round:0,pick}),{status:400})
  for(const [round] of hangoutRounds.entries()){
    const mine=await f.move(a,'pick',{round,pick:0,text:'PrivateText'})
    assert.equal(mine.theirs.length,round)
    const peer=await f.room(b)
    assert.equal(peer.theirs.length,round)
    assert.equal(peer.mine.length,round)
    await assert.rejects(f.move(a,'pick',{round,pick:2}),{status:409})
    await assert.rejects(f.move(a,'pick',{round:round+1,pick:1}),{status:409})
    const after=await f.move(b,'pick',{round,pick:round})
    assert.equal(after.theirs[round],0)
    assert.equal((await f.room(a)).theirs[round],round)
  }
  assert.equal((await f.room(b)).status,'done')
  assert.equal(await f.room(c),undefined)
  assert.doesNotMatch(JSON.stringify(await f.coach()),/session|picks|mine|theirs/)
  assert.doesNotMatch(JSON.stringify(f.state),/PrivateText|nickname|model|profile_id/)
  await assert.rejects(f.move(b,'pick',{round:3,pick:0}),{status:409})
})

test('Concurrent choices merge while disable, expiry, lost membership and a changed pilot revoke access',async t=>{
  const f=fixture(t),{a,b,c}=f
  await f.set()
  await f.move(a,'invite')
  f.state.session.until=Date.now()-1
  await assert.rejects(f.move(b,'accept'),{status:409})
  assert.equal((await f.room(b)).status,'cooldown')
  assert.equal(f.state.session,undefined)
  f.state.waitUntil=0
  await f.move(a,'invite')
  await f.move(b,'accept')
  const snapshot=structuredClone(f.state)
  const pick=(p,n)=>legendsPlayer({method:'POST',query:{player:p.profile_id},
    body:{gameId:p.gameId,...f.action(p,'pick',{round:0,pick:n,sessionId:snapshot.session.id,config:snapshot.config})}},
    p.profile_id,'Junior',null,f.invited,snapshot)
  await Promise.all([pick(a,1),pick(b,2)])
  assert.deepEqual(f.state.session.picks,[[1],[2]])
  f.invited=f.invited.filter(id=>id!==b.profile_id)
  assert.equal(await f.room(a),undefined)
  await assert.rejects(f.move(a,'leave'),{status:403})
  f.invited.push(b.profile_id)
  b.profiles.training_group='ungdom_svart'
  assert.equal(await f.room(a),undefined)
  b.profiles.training_group='junior'
  f.state.session.until=Date.now()-1
  assert.equal((await f.room(b)).status,'cooldown')
  assert.equal(f.state.session,undefined)
  await f.set(false)
  assert.equal(f.state.pair,undefined)
  await f.set(true,[a.club_key,c.club_key])
  await assert.rejects(pick(a,0),{status:409})
  assert.equal((await f.room(a)).peer,c.club_key)
  assert.equal(await f.room(b),undefined)
  assert.deepEqual(f.audit.map(r=>r.details.enabled),[true,false,true])
})
test('Only three fully played meetings with mutual consent teach the two avatars each other’s pose',async t=>{
  const f=fixture(t),{a,b,c}=f
  await f.set()
  for(let n=0;n<4;n++){
    if(n>0)f.state.waitUntil=0
    await f.move(a,'invite')
    const playing=await f.move(b,'accept')
    assert.equal(playing.edition,Math.max(0,n-1))
    await assert.rejects(f.move(a,'learn'),{status:409})
    for(let round=0;round<hangoutRounds.length;round++){
      await f.move(a,'pick',{round,pick:0})
      await f.move(b,'pick',{round,pick:1})
    }
    const choice=await f.move(b,'learn')
    assert.equal(choice.optedIn,true)
    assert.equal(choice.counted,false)
    const aView=await f.room(a)
    assert.equal(aView.optedIn,false)
    assert.equal(aView.meetings,Math.max(0,n-1))
    assert.equal(aView.learned,undefined)
    await assert.rejects(f.move(b,'learn'),{status:409})
    if(n){
      const agreed=await f.move(a,'learn')
      assert.equal(agreed.meetings,n)
      assert.equal(agreed.edition,playing.edition)
      assert.equal(agreed.counted,true)
      await assert.rejects(f.move(a,'learn'),{status:409})
    }
    await f.move(a,'leave')
    assert.doesNotMatch(JSON.stringify(f.state),/picks|session|nickname/)
  }
  assert.deepEqual((await f.room(a)).learned,['wave','flex'])
  assert.deepEqual((await f.room(b)).learned,['flex','wave'])
  assert.equal(await f.room(c),undefined)
  assert.doesNotMatch(JSON.stringify(await f.coach()),/meetings|learned|wave|flex/)
  assert.equal((await f.move(b,'forget')).meetings,0)
  assert.equal((await f.room(a)).learned,undefined)
  assert.equal(f.state.gestures,undefined)
})
const share=(f,p,friends=true,friendDuels=false)=>f.play(p,{action:'club-visibility',live:false,testPb:false,friends,friendDuels})
test('Mutual club-wide opt-in across groups covers the roster, Simhäng, practice teams and independently shared PBs',async t=>{
  const f=fixture(t),{a,d,e}=f
  const pair=[a.club_key,d.club_key]
  const duels={action:'trial-duels',pool:25,stroke:'freestyle',distance:50}
  Object.assign(d,{club_duels:true,map_until:'2100-01-01',test:{total:2560,times:[1220,1340],reactions:[65],secret:'xxx'}})
  await share(f,d)
  const visible=(data,p)=>data.people.find(x=>x.id===p.club_key)
  const practiceRoster=()=>f.play(a,{action:'club-open',offset:0})
  const ownGroup=await practiceRoster()
  assert.equal(ownGroup.sharing.friends,false)
  assert.equal(visible(ownGroup,d),undefined)
  assert.ok(visible(ownGroup,f.b))
  assert.equal(visible(await f.play(a),d),undefined)
  await assert.rejects(f.set(true,pair),{status:403})
  const club=await share(f,a)
  assert.equal(visible(club,d).otherGroup,'Ungdom Svart')
  const mixed=await practiceRoster()
  assert.equal(mixed.sharing.friends,true)
  assert.equal(visible(mixed,d).otherGroup,'Ungdom Svart')
  assert.equal(visible(mixed,e),undefined)
  assert.ok(visible(mixed,f.b))
  assert.equal(visible(club,e),undefined)
  assert.equal(visible(await f.play(d),a).otherGroup,'Junior')
  assert.equal(visible(await f.play(a),d).duels,false)
  assert.equal(visible(await f.play(a,duels),d),undefined)
  await share(f,d,true,true)
  const map=visible(await f.play(a),d)
  assert.equal(map.duels,true)
  assert.equal(map.here,undefined)
  assert.doesNotMatch(JSON.stringify(map),/profile|gameId|xxx|map_until|training_group/i)
  const pb=visible(await f.play(a,duels),d)
  assert.equal(pb.total,2560)
  assert.equal(pb.otherGroup,'Ungdom Svart')
  assert.equal(pb.score,undefined)
  await f.set(true,pair)
  assert.equal((await f.play(d,{action:'club-open'})).canHangout,true)
  assert.equal((await f.move(a,'invite',{recipient:d.club_key})).status,'waiting')
  assert.equal((await f.move(d,'accept')).status,'playing')
  f.module={scope:'groups',groupIds:['junior']}
  assert.equal(visible(await f.play(a),d),undefined)
  f.module=null
  f.invited=f.invited.filter(id=>id!==d.profile_id)
  assert.equal(visible(await f.play(a),d),undefined)
  f.invited.push(d.profile_id)
  await share(f,d,false)
  assert.equal(visible(await practiceRoster(),d),undefined)
  assert.equal(await f.room(a),undefined)
  assert.equal(visible(await f.play(a,duels),d),undefined)
  await assert.rejects(f.move(a,'pick',{recipient:d.club_key,pick:1,round:0}),{status:403})
  await assert.rejects(share(f,d,false,true),{status:400})
})

test('Mixed weekly races run on the host board, with one shared time and no ability to enter without consent',async t=>{
  const f=fixture(t),{a,b,c,d,e}=f
  const group={club:'junior'}
  const send=body=>f.coach(body,'superadmin',group)
  const {week}=await send({action:'club-open'})
  for(const p of f.rows)Object.assign(p,{training_revision:0,training_state:{gameId:p.gameId},training_since:week})
  const ids=[a,b,c,d].map(p=>p.club_key)
  const publish={action:'club-publish',event:'freestyle',week,revision:0,teams:[{...newTeam(0),ids}],wide:true}
  for(const p of [a,b,c])await share(f,p)
  await assert.rejects(send(publish),{status:400})
  await share(f,d)
  await assert.rejects(send({...publish,wide:false}),{status:400})
  const result=await send(publish)
  assert.equal(result.board.wide,true)
  assert.equal(f.boards.length,1)
  const away=await f.play(d,{action:'club-open'})
  assert.equal(away.host,'Junior')
  assert.deepEqual(away.board.teams[0].ids,ids)
  assert.equal(away.group,'Ungdom Svart')
  assert.doesNotMatch(JSON.stringify(away),/profileId|benchmarks|skills|club_stats|training_state/)
  assert.equal((await f.play(e,{action:'club-open'})).board,null)
  const start={action:'club-start',event:'freestyle',week,team:0,leg:3,completed:0}
  const playing=await f.play(d,start)
  assert.ok(playing.round.token)
  assert.equal(f.boards[0].swims[d.club_key][0].token,playing.round.token)
  assert.equal((await f.play(d,start)).round.token,playing.round.token)
  const finish={action:'club-finish',week,event:'freestyle',team:0,leg:3,taps:[0,0,0],token:playing.round.token}
  const done=await f.play(d,finish)
  assert.ok(done.board.splits[d.club_key]>0)
  assert.equal((await f.play(a,{action:'club-open'})).board.splits[d.club_key],done.board.splits[d.club_key])
  assert.equal((await f.play(d,finish)).board.splits[d.club_key],done.board.splits[d.club_key])
  assert.equal(d.training_state.raceCredit.xp,6)
  assert.equal(a.training_state.raceCredit,undefined)
  await share(f,d,false)
  const after=await f.play(a,{action:'club-open'})
  assert.match(after.board.teams[0].ids[3],/^absent-/)
  assert.ok(after.board.splits['absent-0-3']>0)
  await assert.rejects(f.play(d,start),{status:409})
})
test('The host and the visitors share a season and replays. Old group seasons and private people stay private',async t=>{
  const f=fixture(t),{a,d,e}=f
  const rest=[person('Theo',1),person('Nina',2,'ungdom_svart'),person('Niko',1),person('Klara',0)]
  f.rows.push(...rest)
  f.invited.push(...rest.map(p=>p.profile_id))
  const members=f.rows.filter(p=>p!==e)
  const teams=[0,1].map(n=>({...newTeam(n),ids:members.slice(n*4,n*4+4).map(p=>p.club_key)}))
  const settings={title:'Klubben',group_id:'junior',club_wide:true,teams,first_date:'2025-01-03',interval_weeks:1}
  const create={action:'km-season-open',settings}
  for(const p of members)if(p!==d)await share(f,p)
  await assert.rejects(f.coach(create),{status:400})
  await share(f,d)
  await assert.rejects(f.coach({...create,settings:{...settings,club_wide:false}}),{status:400})
  const created=await f.coach(create)
  assert.equal(created.canMix,true)
  const {id,revision}=created.season
  const list={action:'km-season-list'}
  assert.equal((await f.play(d,list)).seasons[0].id,id)
  assert.equal(f.seasonQuery.get('or'),'(club_wide.eq.true,group_id.eq.ungdom_svart)')
  assert.equal((await f.play(e,list)).seasons.length,0)
  assert.equal(f.seasonQuery.get('club_wide'),'eq.false')
  const view=await f.play(d,{action:'km-season-get',id})
  assert.equal(view.season.teams[0].ids[0],a.club_key)
  assert.doesNotMatch(JSON.stringify(view),/profileId|club_stats|skills|gameId|training_state|friends/)
  const run=await f.coach({action:'km-season-run',id,revision,round:0})
  assert.equal(run.season.rounds[0].result.heats[0].done,true)
  await f.coach({action:'km-season-publish',id,revision:run.season.revision,round:0})
  const replay={action:'km-get',id:'season-'+id+'-0'}
  assert.equal((await f.play(d,replay)).meet.events[0].teams[0].ids[0],a.club_key)
  await share(f,a,false)
  const after=await f.play(d,replay)
  assert.equal(after.meet.events[0].teams[0].ids[0],null)
  assert.ok(!JSON.stringify(after).includes(a.club_key))
})
function lounge(t){
  const f=fixture(t)
  const {a,b,c,d}=f
  const allowed=[a,b,c,d].map(p=>p.club_key)
  process.env.OPENAI_API_KEY='fake'
  Object.assign(f,{calls:[],costs:[],reply:{a1:'En volt?',b1:'Jag testar!',a2:'Med badmössa?',b2:'Absolut!'}})
  const visits=new Map(f.rows.map(p=>[p,randomUUID()]))
  f.setup=(changes={})=>f.coach({action:'room-set',config:f.roomAI?.config??null,allowed,enabled:true,tokens:6000,perPlayer:3,...changes})
  f.status=()=>f.coach({action:'room-options'})
  f.grant=(p,enabled=true,revision=f.roomAI.grants?.[p.club_key]?.revision??null)=>f.play(p,{
    action:'room-permission',config:f.roomAI.config,enabled,revision})
  f.run=(role='superadmin')=>f.coach({action:'room-run',config:f.roomAI.config},role)
  f.recap=p=>roomDay(f.roomAI,p.club_key,f.module||{scope:'all'},null,f.invited)
  f.body=(p,move='stay')=>({action:'room-visit',move,config:f.roomAI?.config||randomUUID(),visit:visits.get(p)})
  f.enter=(p,move='enter')=>f.play(p,f.body(p,move))
  f.tick=p=>f.enter(p,'stay')
  f.race=p=>visitRoom({body:f.body(p),headers:{}},{id:p.profile_id},p.club_group,
    '&training_state->>gameId=eq.'+p.gameId,{scope:'all'},null,f.invited)
  return f
}

function roomChoices(f,p,values,revision=null){
  return f.play(p,{action:'room-favorites',config:f.roomAI.config,revision,values})
}

test('Offline friends learn one selected favorite at a time, recall it later and never expose the pair to a third player',async t=>{
  const f=lounge(t),{a,b,c,d}=f
  const config={allowed:[a,b,d].map(p=>p.club_key),offline:true,betaAutomatic:true,betaAcross:true}
  await f.setup(config)
  const saved=await roomChoices(f,a,{food:'pannkakor',hobby:'spela gitarr'})
  await roomChoices(f,d,{food:'tacos'})
  assert.deepEqual((await f.play(a,{action:'club-open',offset:0})).roomAI.favorites,saved)
  assert.doesNotMatch(JSON.stringify(await f.play(b,{action:'club-open',offset:0})),/pannkakor|gitarr|tacos/)
  assert.deepEqual(await f.recap(d),{})
  const meet=()=>runOfflineRoom(f.roomAI.config,[a.club_key,d.club_key])
  assert.equal((await meet()).ready,1)
  assert.deepEqual(f.roomAI.events[0].lines,Object.values(f.reply))
  const day=await f.recap(d)
  assert.deepEqual(day.conversation.lines,(await f.recap(a)).conversation.lines)
  assert.equal(day.conversation.lines.length,6)
  assert.match(day.conversation.lines[day.conversation.first?5:4],/pannkakor/)
  assert.deepEqual(day.friends[0].likes,{food:'pannkakor'})
  assert.deepEqual(day.friends[0].sharedLikes,{food:'tacos'})
  f.me=d
  const {card}=await swimLegends({method:'GET',query:{player:d.profile_id,card:'1'},
    headers:{cookie:'simkoll_session=direct','x-simkoll-code':'test-swimmer'}},'swimmer')
  assert.deepEqual(card.myDay.friends,day.friends)
  assert.doesNotMatch(JSON.stringify(day),/gitarr|[a-f0-9]{8}-/)
  assert.match(dayStories(day)[0].text,/Mira älskar pannkakor/)
  assert.match(dayStories(day)[0].detail,/tacos/)
  assert.deepEqual(await f.recap(b),{})
  assert.deepEqual(await f.recap(c),{})
  assert.equal((await meet()).attempts,0)
  assert.equal(f.calls.length,1)
  await f.setup({...config,allowed:[...config.allowed,c.club_key]})
  assert.deepEqual(await f.recap(c),{})
  f.roomAI.day='2000-01-01'
  const later=await f.recap(d)
  assert.equal(later.conversation,undefined)
  assert.deepEqual(later.friends[0].likes,{food:'pannkakor'})
  assert.equal((await meet()).ready,1)
  assert.deepEqual((await f.recap(d)).friends[0].likes,{food:'pannkakor',hobby:'spela gitarr'})
  f.roomAI.day='2000-01-01'
  assert.equal((await meet()).ready,1)
  const third=await f.recap(d)
  assert.equal(third.friends[0].visits,3)
  assert.match(third.conversation.lines[third.conversation.first?4:5],/minns.*pannkakor/)
  assert.match(dayStories(third)[0].text,/kom ihåg.*pannkakor/)
  assert.match(dayStories(third)[0].detail,/kom också ihåg.*tacos/)
  assert.equal(f.calls.length,3)
  assert.equal(f.costs.length,3)
  assert.doesNotMatch(JSON.stringify([f.calls,f.costs,f.audit,await f.status()]),/pannkakor|gitarr|tacos/)
  const changed=await roomChoices(f,a,{food:'pizza',hobby:'spela gitarr'},saved.revision)
  assert.doesNotMatch(JSON.stringify(await f.recap(d)),/pannkakor|pizza/)
  assert.deepEqual((await f.recap(d)).friends[0].likes,{hobby:'spela gitarr'})
  await roomChoices(f,a,{},changed.revision)
  assert.doesNotMatch(JSON.stringify(await f.recap(d)),/gitarr|pannkakor|pizza/)
  await f.setup({...config,allowed:[a.club_key,b.club_key]})
  assert.deepEqual(await f.recap(a),{})
  assert.doesNotMatch(JSON.stringify(f.roomAI),/tacos/)
})

test('Live visit, replay, revoked sharing and privacy checks use only the correct pair and career',async t=>{
  const f=lounge(t),{a,b,c}=f
  const {config}=await f.setup({allowed:f.pair,offline:true,betaAutomatic:true})
  const save={action:'room-favorites',config,revision:null,values:{food:'pannkakor'}}
  for(const values of [null,[],{food:'hemma hos mig'},{food:['pannkakor']},{hobby:'pannkakor'},{note:'hej'}])
    await assert.rejects(f.play(a,{...save,values}),{status:400})
  await assert.rejects(f.play(a,save,b.profile_id),{status:403})
  await assert.rejects(f.play(a,{...save,gameId:b.gameId}),{status:403})
  await assert.rejects(f.play(c,save),{status:403})
  await assert.rejects(f.coach(save),{status:403})
  await f.play(a,save)
  await assert.rejects(f.play(a,save),{status:409})
  await f.enter(b)
  await f.enter(a)
  const {scene}=await f.tick(b)
  assert.equal(scene.lines.length,6)
  assert.match(scene.lines[5],/pannkakor/)
  assert.deepEqual((await f.tick(a)).scene.lines,scene.lines)
  assert.equal((await f.recap(a)).friends[0].visits,1)
  assert.equal(f.calls.length,1)
  await f.grant(b,false)
  assert.equal((await f.recap(a)).friends,undefined)
  assert.equal((await f.tick(b)).scene.lines.length,4)
  await f.setup({enabled:false})
  assert.equal(f.roomAI.social,undefined)
})

test('A swimmer can still stop sharing favorites when the assistant is disabled',async t=>{
  const f=lounge(t),{a}=f
  await f.setup({allowed:f.pair,offline:false})
  const saved=await roomChoices(f,a,{food:'pannkakor'})
  a.profiles.assistant_enabled=false
  const offer=(await f.play(a,{action:'club-open',offset:0})).roomAI
  assert.equal(offer.pauseOnly,true)
  assert.deepEqual(offer.favorites,saved)
  await assert.rejects(roomChoices(f,a,{food:'pizza'},saved.revision),{status:403})
  await roomChoices(f,a,{},saved.revision)
  assert.equal((await f.play(a,{action:'club-open',offset:0})).roomAI,undefined)
})

test('A real chat offers a legal mixed team across beta groups, without charging again or signing up',async t=>{
  const f=lounge(t),{a,b,c,d}=f
  f.learning=true
  f.cupSlots=[]
  await f.setup({offline:true,betaAutomatic:true,betaTogether:true,betaAcross:true})
  const run=await f.run()
  assert.ok(run.ready)
  const member=[a,b,c,d].find(p=>f.roomAI.events.some(e=>e.pair.includes(p.club_key)&&e.lines))
  const day=await f.recap(member)
  assert.ok(day.cupFriend)
  const list=await f.play(member,{action:'km-cup-list',gameId:member.gameId})
  assert.equal(list.people.length,4)
  assert.ok(list.people.some(p=>p.nickname===day.cupFriend&&p.talks>0))
  assert.deepEqual(list.teams,[])
  f.cupSlots=[{player:member.club_key,mixed:true}]
  assert.equal((await f.recap(member)).cupFriend,undefined)
  f.cupSlots=[{player:b.club_key,mixed:true}]
  assert.equal((await f.recap(member)).cupFriend,undefined)
  assert.equal(f.calls.length,run.ready)
})

test('Moderation failure and withdrawal while generating never teach a favorite',async t=>{
  const f=lounge(t),{a,b}=f
  await f.setup({allowed:f.pair,offline:true,betaAutomatic:true})
  const saved=await roomChoices(f,a,{food:'pannkakor'})
  f.blocked=true
  assert.equal((await f.run()).ready,0)
  assert.deepEqual(await f.recap(b),{})
  f.roomAI.day='2000-01-01'
  f.blocked=false
  f.beforeReply=()=>roomChoices(f,a,{},saved.revision)
  assert.equal((await f.run()).ready,1)
  assert.equal((await f.recap(b)).conversation.lines.length,4)
  assert.equal((await f.recap(b)).friends,undefined)
})

test('Room AI is a separate, closed, bounded pilot. Consent and visible membership are required',async t=>{
  const f=lounge(t),{a,b,c,d,e}=f
  const initial=await f.status()
  assert.equal(initial.enabled,false)
  assert.equal(initial.tokens,6000)
  assert.equal(initial.perPlayer,3)
  await assert.rejects(f.enter(a),{status:409})
  await assert.rejects(f.coach({action:'room-set'},'coach'),{status:403})
  await assert.rejects(f.play(a,{action:'room-options'}),{status:403})
  for(const changes of [{allowed:[a.club_key,a.club_key]},{allowed:[a.club_key,b.profile_id]},{allowed:[]},
    {perPlayer:5},{perPlayer:0},{tokens:1000},{tokens:50001}])await assert.rejects(f.setup(changes),{status:400})
  const active=await f.setup()
  assert.equal(active.enabled,true)
  const offer=await f.play(a,{action:'club-open',offset:0})
  assert.deepEqual(offer.roomAI,{config:active.config,perPlayer:3})
  assert.equal(offer.canHangout,undefined)
  await assert.rejects(f.play(a,f.body(a,'enter'),b.profile_id),{status:403})
  await assert.rejects(f.play(a,{...f.body(a,'enter'),gameId:b.gameId}),{status:403})
  await assert.rejects(f.enter(e),{status:403})
  await assert.rejects(f.tick(a),{status:409})
  await f.enter(a)
  await f.enter(d)
  await f.tick(a)
  await f.enter(b)
  await f.enter(b,'leave')
  await f.tick(a)
  await f.enter(c)
  c.profiles.assistant_enabled=false
  await f.tick(a)
  await assert.rejects(f.tick(c),{status:403})
  assert.equal(f.calls.length,0)
  await f.setup({enabled:false})
  await assert.rejects(f.tick(a),{status:409})
})

test('One charged exchange for both avatars across groups. Only approved skills are shared. Replays are free',async t=>{
  const f=lounge(t),{a,d,b}=f
  a.special={freestyle:{turn:20,start:8,xxx:50},privateText:'secret'}
  d.special={butterfly:{start:10}}
  assert.equal(bestTrick({freestyle:{turn:0}}),null)
  await share(f,a)
  await share(f,d)
  await f.setup()
  await f.enter(a)
  await f.enter(d)
  await Promise.all([f.race(a),f.race(d),f.race(d)])
  const mine=await f.tick(a),theirs=await f.tick(d)
  assert.deepEqual(mine.scene.lines,Object.values(f.reply))
  assert.equal(mine.scene.id,theirs.scene.id)
  assert.equal(mine.scene.starts,theirs.scene.starts)
  assert.equal(f.calls.length,1)
  assert.equal(f.costs.length,1)
  assert.equal(f.costs[0].feature,'legends_club_scene')
  assert.equal(f.costs[0].total_tokens,400)
  assert.ok([a.profile_id,d.profile_id].includes(f.costs[0].actor_profile_id))
  assert.equal(f.calls[0].store,false)
  assert.match(f.calls[0].input,/Voltvändning/)
  assert.match(f.calls[0].input,/Fjärilsstart/)
  for(const text of ['secret','Mira','Neo',a.club_key,a.profile_id,a.gameId])assert.equal(JSON.stringify(f.calls).includes(text),false)
  assert.doesNotMatch(JSON.stringify(f.costs),/badmössa|Voltvändning/)
  const stats=(await f.status()).today
  assert.equal(stats.used,400)
  assert.equal(stats.reserved,0)
  assert.ok(Math.abs(stats.usd-.000675)<1e-10)
  assert.equal(stats.counts[a.club_key],1)
  assert.equal(stats.counts[d.club_key],1)
  assert.equal((await f.enter(b)).scene,undefined)
  const memories=roomMemories(f.roomAI,a.club_key)
  assert.deepEqual(memories.tips,[{stroke:'butterfly',part:'start'}])
  assert.deepEqual(dayStories(memories)[0].drill,{screen:'special',options:{stroke:'butterfly',part:'start',free:true}})
  assert.doesNotMatch(JSON.stringify(memories),/badmössa|Neo/)
  d.club_friends=false
  assert.equal((await f.tick(a)).scene,undefined)
  assert.equal(f.calls.length,1)
})

test('A two-player room stops polling after both participants have their one shared scene',async t=>{
  const f=lounge(t),{a,b}=f
  await f.setup({allowed:[a.club_key,b.club_key]})
  assert.equal((await f.enter(a)).limit,false)
  await f.enter(b)
  const mine=await f.tick(a),theirs=await f.tick(b)
  assert.equal(mine.limit,true)
  assert.equal(theirs.limit,true)
  assert.equal(mine.scene.id,theirs.scene.id)
  assert.equal(f.calls.length,1)
  await f.setup({enabled:false})
  assert.equal(f.roomAI.events[0].skills,undefined)
  assert.equal(f.roomAI.events[0].tokens,400)
})

test('Costs are reserved before a request. Per-player cap, rotation, revocation and Stockholm rollover',async t=>{
  const f=lounge(t),{a,b,c,d}=f
  await f.setup({tokens:2000})
  for(const p of [a,b,c])await f.enter(p)
  await f.tick(a)
  assert.equal((await f.tick(b)).limit,true)
  f.roomAI.events[0].at-=150000
  await f.tick(a)
  assert.equal(f.calls.length,1)
  await f.setup({tokens:6000,perPlayer:2})
  for(const p of [a,b,c])await f.enter(p)
  const next=await f.tick(a)
  assert.ok(next.scene.pair.includes(c.club_key))
  assert.equal(next.limit,true)
  f.roomAI.events[1].at-=150000
  a.club_friends=d.club_friends=true
  await f.enter(d)
  await f.tick(a)
  assert.equal(f.calls.length,2)
  await f.setup({enabled:false})
  assert.doesNotMatch(JSON.stringify(f.roomAI),/badmössa/)
  assert.equal((await f.status()).today.used,800)
  await f.setup({perPlayer:2})
  assert.equal((await f.enter(a)).limit,true)
  f.roomAI.day='2000-01-01'
  assert.equal((await f.status()).today.calls,0)
  await f.enter(b)
  await f.tick(a)
  assert.equal(f.calls.length,3)
})

test('Blocked, disabled, stale and failed room requests cannot loop, reveal text or reset paid attempts',async t=>{
  const f=lounge(t),{a,b,c}=f
  await f.setup()
  await f.enter(a)
  await f.enter(b)
  f.roomAI.present[b.club_key].until=0
  await f.tick(a)
  await assert.rejects(f.tick(b),{status:409})
  await f.enter(b)
  for(const webapp of [{aiEnabled:false},{aiMonthlyTokenLimit:100}]){
    f.webapp=webapp
    await assert.rejects(f.tick(a),{status:403})
  }
  assert.equal(f.calls.length,0)
  f.webapp={}
  f.blocked=true
  assert.equal((await f.tick(a)).scene,undefined)
  await f.tick(b)
  assert.equal(f.costs[0].status,'error')
  assert.doesNotMatch(JSON.stringify(f.roomAI),/badmössa/)
  f.roomAI.events[0].at-=150000
  f.failure=true
  await f.enter(c)
  assert.equal((await f.tick(a)).scene,undefined)
  await f.tick(a)
  assert.equal(f.calls.length,2)
  const usage=(await f.status()).today
  assert.equal(usage.used,400)
  assert.equal(usage.reserved,2000)
  assert.equal(usage.usd,null)
})

test('An in-flight response cannot resurrect an AI conversation after the coach turns it off',async t=>{
  const f=lounge(t)
  await f.setup()
  await f.enter(f.a)
  await f.enter(f.b)
  f.beforeReply=()=>f.setup({enabled:false})
  await assert.rejects(f.tick(f.a),{status:409})
  assert.equal(f.roomAI.enabled,false)
  assert.doesNotMatch(JSON.stringify(f.roomAI),/badmössa/)
  assert.equal((await f.status()).today.used,400)
})
test('Offline conversations require a separate room setting and two independent, current permissions',async t=>{
  const f=lounge(t),{a,b,c}=f
  const allowed=[a.club_key,b.club_key]
  const none={attempts:0,ready:0}
  assert.deepEqual(await runOfflineRoom(),none)
  await f.setup({allowed})
  await assert.rejects(f.grant(a),{status:409})
  await assert.rejects(f.run(),{status:409})
  await assert.rejects(f.setup({offline:'yes'}),{status:400})
  const {config}=await f.setup({allowed,offline:true})
  await assert.rejects(f.run('head_coach'),{status:403})
  await assert.rejects(f.play(a,{action:'room-run',config}),{status:403})
  await assert.rejects(f.coach({action:'room-run'}),{status:409})
  await assert.rejects(f.grant(c),{status:403})
  await assert.rejects(f.play(a,{action:'room-permission',config,enabled:true,revision:null},b.profile_id),{status:403})
  await f.enter(b)
  const {until,revision}=await f.grant(a)
  assert.ok(Math.abs(until-Date.now()-7*86400000)<5000)
  assert.deepEqual((await f.play(a,{action:'club-open',offset:0})).roomAI.offline,{until,revision})
  assert.deepEqual((await f.play(b,{action:'club-open',offset:0})).roomAI.offline,{until:0,revision:null})
  assert.equal((await f.status()).opted,1)
  assert.deepEqual(await f.run(),none)
  await f.grant(a,false)
  await assert.rejects(f.grant(a,true,revision),{status:409})
  await f.grant(b)
  assert.deepEqual(await runOfflineRoom(),none)
  await f.grant(a)
  f.roomAI.grants[a.club_key].until=Date.now()-1
  assert.deepEqual(await runOfflineRoom(),none)
  await f.grant(a)
  assert.equal((await f.status()).opted,2)
  await f.setup({allowed,offline:true,tokens:3000})
  assert.equal((await f.status()).opted,0)
  await assert.rejects(f.coach({action:'room-run',config}),{status:409})
  assert.deepEqual(await runOfflineRoom(),none)
  assert.equal(f.calls.length,0)
})

test('SQL 217 extends a managed group, preserves the existing pair and budget, and isolates the learning log',async t=>{
  const f=lounge(t),{a,b,c,d,e}=f
  f.learning=true
  const card=async p=>{
    f.me=p
    const data=await swimLegends({method:'GET',query:{player:p.profile_id,card:'1'},
      headers:{cookie:'simkoll_session=direct','x-simkoll-code':'test-swimmer'}},'swimmer')
    return data.card.myDay
  }
  d.special={breaststroke:{kick:28}}
  const managed={betaAutomatic:true,betaTogether:true,betaAcross:true,offline:true,tokens:4000,perPlayer:2}
  const before=await f.setup({...managed,allowed:[a,b,d].map(p=>p.club_key)})
  assert.equal(before.learning,true)
  assert.deepEqual(before.learningLog,[])
  assert.equal((await runOfflineRoom(before.config,[a.club_key,d.club_key])).ready,1)
  const scene=await f.recap(a)
  assert.deepEqual(scene.conversation.tip,{stroke:'breaststroke',part:'kick'})
  const [event]=f.roomAI.events
  a.lessons={'breaststroke/kick':{from:d.club_key,at:event.at,automatic:true,
    uses:[{kind:'special',base:5,extra:.5,at:event.at}]}}
  e.lessons={'breaststroke/kick':{from:a.club_key,at:event.at,uses:[]}}
  const expanded=await f.setup(managed)
  assert.equal(expanded.allowed.length,4)
  assert.equal(expanded.tokens,4000)
  assert.equal(expanded.today.used,400)
  assert.equal(expanded.today.counts[d.club_key],1)
  assert.equal(expanded.opted,4)
  assert.deepEqual(await f.recap(a),scene)
  assert.deepEqual(await f.recap(c),{})
  assert.equal((await f.play(c)).people.some(p=>p.id===d.club_key),true)
  assert.equal((await f.play(c)).people.some(p=>p.id===e.club_key),false)
  const log=(await f.status()).learningLog
  assert.equal(log.length,1)
  assert.equal(log[0].learner,a.nickname)
  assert.equal(log[0].peer,d.nickname)
  assert.equal(log[0].remaining,2)
  assert.doesNotMatch(JSON.stringify(log),/badmössa|[a-f0-9]{8}-|Lea/)
  await assert.rejects(f.coach({action:'room-options'},'coach'),{status:403})
  const mine=await card(a)
  assert.equal(mine.lessons[0].peer,d.nickname)
  assert.equal(mine.lessons[0].earnedToday,.5)
  assert.match(dayStories(mine)[0].text,/bröstbenspark från Neo.*\+0,5 Gainz/)
  assert.doesNotMatch(JSON.stringify(mine),/[a-f0-9]{8}-/)
  assert.equal((await card(c))?.lessons,undefined)
  assert.equal(f.calls.length,1)
  await f.setup({...managed,allowed:[a,b,c].map(p=>p.club_key)})
  assert.equal((await f.status()).learningLog[0].peer,undefined)
  const after=await card(a)
  assert.equal(after.conversation,undefined)
  assert.equal(after.lessons[0].peer,undefined)
  assert.equal(after.lessons[0].remaining,2)
  await f.setup({enabled:false})
  assert.equal((await card(a)).lessons[0].remaining,2)
  assert.equal(f.calls.length,1)
})

test('Two absent avatars in different groups share one exchange, one bill and two private recaps',async t=>{
  const f=lounge(t),{a,d,c}=f
  a.special={freestyle:{turn:20}}
  await f.setup({offline:true,allowed:[a.club_key,d.club_key]})
  await f.grant(a)
  await f.grant(d)
  await share(f,a)
  assert.equal((await f.run()).attempts,0)
  await share(f,d)
  assert.deepEqual(f.roomAI.present,{})
  const results=await Promise.all([f.run(),runOfflineRoom(),runOfflineRoom()])
  assert.equal(results.reduce((sum,r)=>sum+r.ready,0),1)
  assert.equal(f.calls.length,1)
  assert.equal(f.costs.length,1)
  assert.equal(f.costs[0].feature,'legends_club_offline')
  assert.equal(f.costs[0].total_tokens,400)
  const [event]=f.roomAI.events
  assert.equal(f.costs[0].actor_profile_id,event.pair[0]===a.club_key?a.profile_id:d.profile_id)
  assert.doesNotMatch(JSON.stringify(f.costs),/badmössa|Voltvändning/)
  assert.doesNotMatch(JSON.stringify(f.calls),/Mira|Neo|gameId/)
  const stats=(await f.status()).today
  assert.equal(stats.automatic,1)
  assert.equal(stats.used,400)
  assert.equal(stats.ready,1)
  assert.equal(stats.counts[a.club_key],1)
  assert.equal(stats.counts[d.club_key],1)
  const mine=await f.recap(a),theirs=await f.recap(d)
  f.me=d
  const {card}=await swimLegends({method:'GET',query:{player:d.profile_id,card:'1'},
    headers:{cookie:'simkoll_session=direct','x-simkoll-code':'test-swimmer'}},'swimmer')
  assert.deepEqual(card.myDay.conversation,theirs.conversation)
  assert.equal(f.calls.length,1)
  assert.equal(mine.talks,1)
  assert.equal(mine.conversation.yesterday,false)
  assert.equal(mine.conversation.peer,d.nickname)
  assert.equal(theirs.conversation.peer,a.nickname)
  assert.equal(mine.conversation.first,!theirs.conversation.first)
  assert.deepEqual(mine.conversation.lines,Object.values(f.reply))
  assert.deepEqual(theirs.conversation.lines,mine.conversation.lines)
  assert.deepEqual(await f.recap(c),{})
  assert.doesNotMatch(JSON.stringify(mine),/club_key|gameId|profile_id|[a-f0-9]{8}-/)
  assert.match(dayStories(mine)[0].detail,/visade.*voltvändning/)
  const stories=dayStories({...theirs,tips:[theirs.conversation.tip]})
  assert.equal(stories.length,1)
  assert.match(stories[0].text,/Mira/)
  assert.deepEqual(stories[0].drill,{screen:'special',options:{stroke:'freestyle',part:'turn',free:true}})
  event.at-=150000
  await f.enter(a)
  await f.enter(d)
  await f.tick(a)
  assert.equal((await f.run()).attempts,0)
  assert.equal(f.calls.length,1)
  d.club_friends=false
  assert.deepEqual(await f.recap(a),{})
  assert.deepEqual(await f.recap(d),{})
})

test('A morning visitor sees yesterday’s latest automatic story without a new charge or a new conversation',async t=>{
  const f=lounge(t),{a,b}=f
  await f.setup({offline:true})
  await f.grant(a)
  await f.grant(b)
  assert.equal((await f.run()).ready,1)
  const day=f.roomAI.day
  f.roomAI.day=planningAddDays(day,-1)
  const story=await f.recap(b)
  assert.equal(story.talks,0)
  assert.equal(story.conversation.yesterday,true)
  assert.match(dayStories(story)[0].text,/igår/)
  assert.ok(dayStories(story)[0].pose)
  assert.equal((await f.status()).today.used,0)
  await f.enter(b)
  assert.deepEqual(await f.recap(b),story)
  assert.equal(f.calls.length,1)
  f.roomAI.day=planningAddDays(day,-1)
  assert.deepEqual(await f.recap(b),{})
  assert.equal((await runOfflineRoom()).ready,1)
  assert.equal((await f.recap(b)).conversation.yesterday,false)
  const revoked=await f.grant(a,false)
  assert.equal(revoked.until,0)
  assert.deepEqual(await f.recap(b),{})
  assert.doesNotMatch(JSON.stringify(f.roomAI),/badmössa/)
  assert.equal((await f.status()).today.used,400)
})

test('A withdrawn grant beats an in-flight reply. Failed attempts retain their cost and cannot be retried today',async t=>{
  const f=lounge(t),{a,b}=f
  await f.setup({offline:true})
  await f.grant(a)
  await f.grant(b)
  f.beforeReply=()=>f.grant(b,false)
  assert.deepEqual(await f.run(),{attempts:1,ready:0})
  await f.grant(b)
  assert.equal((await f.status()).today.ready,0)
  assert.equal((await f.status()).today.used,400)
  assert.doesNotMatch(JSON.stringify(f.roomAI),/badmössa/)
  assert.deepEqual(await f.recap(a),{})
  f.roomAI.events[0].at-=150000
  assert.equal((await runOfflineRoom()).attempts,0)
  assert.equal(f.calls.length,1)
})

test('Scheduled pairs recheck beta access, module, assistant and global AI before spending tokens',async t=>{
  const f=lounge(t),{a,b}=f
  await f.setup({offline:true})
  await f.grant(a)
  await f.grant(b)
  const invited=f.invited
  f.invited=[a.profile_id]
  assert.equal((await runOfflineRoom()).attempts,0)
  f.invited=invited
  f.module={scope:'groups',groupIds:['ungdom_svart']}
  assert.equal((await runOfflineRoom()).attempts,0)
  f.module={scope:'all'}
  a.profiles.assistant_enabled=false
  assert.equal((await runOfflineRoom()).attempts,0)
  assert.equal((await f.play(a,{action:'club-open',offset:0})).roomAI.pauseOnly,true)
  await f.grant(a,false)
  await assert.rejects(f.grant(a),{status:403})
  a.profiles.assistant_enabled=true
  await f.grant(a)
  for(const webapp of [{aiEnabled:false},{aiMonthlyTokenLimit:100}]){
    f.webapp=webapp
    await assert.rejects(runOfflineRoom(),{status:403})
  }
  assert.equal(f.calls.length,0)
  f.webapp={}
  f.blocked=true
  assert.deepEqual(await runOfflineRoom(),{attempts:1,ready:0})
  assert.deepEqual(await f.recap(a),{})
  assert.equal(f.costs[0].status,'error')
})

test('The scheduler pairs each avatar at most once and respects the same daily budget as live and manual use',async t=>{
  const f=lounge(t),{a,b,c,d}=f
  const all=[a,b,c,d]
  for(const p of all)await share(f,p)
  await f.setup({offline:true})
  for(const p of all)await f.grant(p)
  assert.deepEqual(await f.run(),{attempts:1,ready:1})
  assert.deepEqual(await runOfflineRoom(),{attempts:1,ready:1})
  for(const event of f.roomAI.events)event.at-=150000
  assert.deepEqual(await runOfflineRoom(),{attempts:0,ready:0})
  assert.equal(new Set(f.roomAI.events.flatMap(e=>e.pair)).size,4)
  f.roomAI.day='2000-01-01'
  await f.setup({tokens:2000,offline:true})
  for(const p of all)await f.grant(p)
  await f.enter(a)
  await f.enter(b)
  await f.tick(b)
  assert.deepEqual(await runOfflineRoom(),{attempts:0,ready:0})
  f.roomAI.day='2000-01-01'
  assert.deepEqual(await runOfflineRoom(),{attempts:1,ready:1})
  assert.equal((await f.status()).today.used,400)
})

test('Only the configured GET scheduler can run without a coach or swimmer session and it receives no dialogue',async t=>{
  const f=lounge(t)
  const {default:handler}=await import('../api/points.js')
  const original=process.env.CRON_SECRET
  t.after(()=>{if(original===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=original})
  const cron=async (authorization,method='GET')=>{
    const res={setHeader(){},status(s){this.code=s;return this},json(obj){this.data=obj}}
    await handler({method,query:{cron:'legends-room'},headers:{authorization}},res)
    return res
  }
  await f.setup({offline:true})
  await f.grant(f.a)
  await f.grant(f.b)
  delete process.env.CRON_SECRET
  assert.equal((await cron('Bearer undefined')).code,401)
  process.env.CRON_SECRET='fake-cron'
  assert.equal((await cron('Bearer nope')).code,401)
  assert.equal((await cron('Bearer fake-cron','POST')).code,405)
  assert.equal(f.calls.length,0)
  const summary=await cron('Bearer fake-cron')
  assert.equal(summary.code,200)
  assert.deepEqual(summary.data,{attempts:1,ready:1})
  assert.equal(f.calls.length,1)
})
test('Managed beta visibility is off by default and limited to the selected club keys on the map and in 4 × 25 practice',async t=>{
  const f=lounge(t),{a,b,c,d,e}=f
  const allowed=[a.club_key,b.club_key,d.club_key]
  const roster=p=>f.play(p,{action:'club-open',offset:0})
  const peer=(list,p)=>list.people.find(x=>x.id===p.club_key)
  const initial=await f.status()
  assert.equal(initial.betaAcross,false)
  assert.equal(initial.betaAutomatic,false)
  await f.setup({allowed,offline:true})
  assert.equal(peer(await roster(a),d),undefined)
  await assert.rejects(f.setup({allowed,betaAcross:'true'}),{status:400})
  await assert.rejects(f.setup({allowed,betaAutomatic:true}),{status:400})
  await assert.rejects(f.setup({allowed,offline:true,betaAutomatic:'yes'}),{status:400})
  // Even within the pilot a general opt-in by one person must not
  // open the others to someone who is outside the selected roster.
  await share(f,e)
  await f.setup({allowed,betaAcross:true})
  const list=await roster(a)
  assert.equal(list.betaAcross,true)
  assert.equal(list.sharing.friends,false)
  assert.equal(list.roomAI.offline,undefined)
  assert.equal(peer(list,d).otherGroup,'Ungdom Svart')
  assert.equal(peer(list,e),undefined)
  assert.equal(peer(await roster(c),d),undefined)
  assert.equal(peer(await roster(e),a),undefined)
  assert.equal(peer(await roster(d),a).otherGroup,'Junior')
  assert.equal(peer(await roster(d),c),undefined)
  assert.equal(peer(await f.play(b),d).duels,false)
  assert.equal(peer(await f.play(a),d).here,undefined)
  assert.doesNotMatch(JSON.stringify(peer(list,d)),/profile|club_key|gameId|training|benchmarks|special|map_until|assistant/)
  assert.equal(peer(await f.play(a,{action:'trial-duels',pool:25,stroke:'freestyle',distance:50}),d),undefined)
  assert.equal(a.club_friends,undefined)
  assert.equal(d.club_friends,undefined)
  await assert.rejects(f.run(),{status:409})
  await f.set(true,[a.club_key,d.club_key])
  assert.equal((await roster(a)).canHangout,true)
  assert.equal((await f.room(a)).peer,d.club_key)
  await f.setup({allowed:[a.club_key,b.club_key],betaAcross:true})
  assert.equal(peer(await f.play(a),d),undefined)
  assert.equal(peer(await roster(d),a),undefined)
  assert.equal(await f.room(a),undefined)
  await f.setup({allowed,betaAcross:true})
  f.module={scope:'groups',groupIds:['junior']}
  assert.equal(peer(await roster(a),d),undefined)
  f.module=null
  f.invited=f.invited.filter(id=>id!==d.profile_id)
  assert.equal(peer(await roster(a),d),undefined)
  f.invited.push(d.profile_id)
  await f.setup({enabled:false})
  assert.equal(peer(await roster(a),d),undefined)
  assert.equal(f.calls.length,0)
})

test('Coach-managed conversations need no grants and respect membership, privacy, the daily limit and cost across edits',async t=>{
  const f=lounge(t),{a,d,e}=f
  const allowed=[a.club_key,d.club_key]
  const managed={allowed,offline:true,betaAutomatic:true,betaAcross:true,tokens:4000,perPlayer:2}
  const none={ready:0,attempts:0}
  await f.setup({...managed,betaAcross:false})
  assert.deepEqual(await runOfflineRoom(),none)
  const options=await f.setup(managed)
  assert.equal(options.opted,2)
  assert.equal(f.roomAI.grants,undefined)
  const list=await f.play(d,{action:'club-open',offset:0})
  assert.deepEqual(list.roomAI.offline,{managed:true,paused:false,revision:null})
  assert.equal((await f.play(e,{action:'club-open',offset:0})).roomAI,undefined)
  assert.equal(f.calls.length,0)
  d.profiles.assistant_enabled=false
  assert.deepEqual(await runOfflineRoom(),none)
  d.profiles.assistant_enabled=true
  f.invited=f.invited.filter(id=>id!==a.profile_id)
  assert.deepEqual(await runOfflineRoom(),none)
  f.invited.push(a.profile_id)
  assert.deepEqual(await runOfflineRoom(),{attempts:1,ready:1})
  assert.deepEqual(await f.run(),none)
  assert.equal(f.calls.length,1)
  assert.equal(f.costs.length,1)
  assert.equal((await f.recap(a)).conversation.peer,d.nickname)
  assert.equal((await f.recap(d)).conversation.peer,a.nickname)
  assert.deepEqual(await f.recap(e),{})
  assert.equal((await f.status()).today.used,400)
  await f.setup({...managed,allowed:[a.club_key,e.club_key]})
  assert.deepEqual(await f.recap(a),{})
  assert.deepEqual(await f.recap(d),{})
  assert.equal((await f.status()).today.used,400)
  assert.deepEqual(await f.run(),none)
  assert.equal(f.calls.length,1)
})

test('A coach can target two of three avatars for a single automatic story without editing the pilot',async t=>{
  const f=lounge(t),{a,b,d}=f
  const allowed=[a.club_key,b.club_key,d.club_key]
  const {config}=await f.setup({allowed,offline:true,betaAutomatic:true,betaAcross:true,betaTogether:true,tokens:4000})
  const pair=[a.club_key,d.club_key]
  const request={action:'room-run-pair',config,pair}
  const runs=await Promise.all([f.coach(request),f.coach({...request,pair:[...pair].reverse()})])
  assert.equal(runs.reduce((n,r)=>n+r.ready,0),1)
  assert.equal(f.calls.length,1)
  assert.deepEqual(new Set(f.roomAI.events[0].pair),new Set(pair))
  assert.equal(f.costs.length,1)
  assert.equal(f.costs[0].feature,'legends_club_offline')
  assert.equal(f.roomAI.config,config)
  assert.deepEqual(f.roomAI.allowed,allowed)
  assert.equal((await f.status()).today.counts[b.club_key],0)
  assert.equal((await f.recap(a)).conversation.peer,d.nickname)
  assert.equal((await f.recap(d)).conversation.peer,a.nickname)
  assert.deepEqual(await f.recap(b),{})
  f.roomAI.events[0].at-=150000
  assert.deepEqual(await f.coach({...request,pair:[a.club_key,b.club_key]}),{attempts:0,ready:0})
  assert.equal((await runOfflineRoom()).attempts,0)
  assert.equal(f.calls.length,1)
})

test('Targeted conversations reject invalid requests and never fall back to another available pair',async t=>{
  const f=lounge(t),{a,b,c,d}=f
  const allowed=[a.club_key,b.club_key,d.club_key]
  const pair=[a.club_key,d.club_key]
  const options={allowed,offline:true,betaAutomatic:true}
  const {config}=await f.setup(options)
  const request={action:'room-run-pair',config,pair}
  const none={attempts:0,ready:0}
  await assert.rejects(f.coach(request,'head_coach'),{status:403})
  await assert.rejects(f.play(a,request),{status:403})
  for(const invalid of [undefined,null,'',[],[a.club_key],[a.club_key,a.club_key],allowed,[a.club_key,c.club_key]]){
    await assert.rejects(f.coach({...request,pair:invalid}),{status:400})
  }
  assert.deepEqual(await f.coach(request),none)
  request.config=(await f.setup({...options,betaAcross:true})).config
  await assert.rejects(f.coach({...request,config}),{status:409})
  await f.grant(d,false)
  assert.deepEqual(await f.coach(request),none)
  await f.grant(d)
  d.profiles.assistant_enabled=false
  assert.deepEqual(await f.coach(request),none)
  d.profiles.assistant_enabled=true
  f.invited=f.invited.filter(id=>id!==d.profile_id)
  assert.deepEqual(await f.coach(request),none)
  assert.equal(f.calls.length,0)
  assert.equal(f.roomAI.events.length,0)
  assert.deepEqual(await f.run(),{attempts:1,ready:1})
})

test('Three beta avatars meet in three different pairs across consecutive days, one charge per day',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-03-28T10:00:00Z')})
  const f=lounge(t)
  const allowed=[...f.pair,f.d.club_key]
  await f.setup({allowed,offline:true,betaAutomatic:true,betaAcross:true,tokens:4000,perPlayer:2})
  const pairs=new Set()
  for(let day=0;day<3;day++){
    assert.deepEqual(await runOfflineRoom(),{attempts:1,ready:1})
    assert.equal((await f.run()).attempts,0)
    const [event]=f.roomAI.events
    assert.ok(event.pair.every(id=>allowed.includes(id)))
    pairs.add([...event.pair].sort().join('/'))
    assert.equal((await f.status()).today.used,400)
    t.mock.timers.tick(86400000)
  }
  assert.equal(pairs.size,3)
  assert.equal(f.costs.length,3)
})

test('A managed pause survives the config rotation when another member leaves the club',async t=>{
  const f=lounge(t),{a,c}=f
  await f.setup({allowed:[...f.pair,c.club_key],betaAutomatic:true,offline:true})
  const paused=await f.grant(a,false)
  // SQL 215 removes the departing player and rotates the room configuration.
  Object.assign(f.roomAI,{allowed:f.pair,config:randomUUID(),revision:randomUUID(),present:{}})
  assert.equal((await f.status()).opted,1)
  assert.equal((await runOfflineRoom()).attempts,0)
  const roster=await f.play(a,{action:'club-open',offset:0})
  assert.deepEqual(roster.roomAI.offline,paused)
  assert.equal((await f.grant(a,true,paused.revision)).paused,false)
  assert.equal((await f.run()).ready,1)
})

test('A swimmer can pause the managed test, including in flight, and the pause survives coach edits',async t=>{
  const f=lounge(t),{a,b}=f
  const managed={allowed:f.pair,betaAutomatic:true,offline:true}
  await f.setup({...managed,betaAutomatic:false})
  await f.grant(b,false)
  await f.setup(managed)
  assert.equal((await f.status()).opted,1)
  assert.equal((await f.run()).attempts,0)
  const resumed=await f.grant(b,true)
  assert.equal(resumed.managed,true)
  assert.equal(resumed.paused,false)
  f.beforeReply=()=>f.grant(a,false)
  assert.deepEqual(await f.run(),{attempts:1,ready:0})
  assert.equal((await f.status()).today.used,400)
  assert.deepEqual(await f.recap(b),{})
  assert.equal((await f.play(a,{action:'club-open',offset:0})).roomAI.offline.paused,true)
  await f.setup({...managed,tokens:3000})
  assert.equal((await f.status()).opted,1)
  f.roomAI.day='2000-01-01'
  assert.equal((await f.run()).attempts,0)
  assert.equal(f.calls.length,1)
  await f.setup({enabled:false})
  assert.equal((await f.status()).betaAutomatic,false)
  assert.equal((await runOfflineRoom()).attempts,0)
})
test('The three selected careers can play across groups while unrelated swimmers and the old visibility mode stay separate',async t=>{
  const f=lounge(t),{a,b,c,d,e}=f
  const allowed=[a,b,d].map(p=>p.club_key)
  const options={allowed,betaAcross:true,betaTogether:true}
  const peer=(list,p)=>list.people.find(x=>x.id===p.club_key)
  const club=p=>f.play(p,{action:'club-open'})
  const duels={action:'trial-duels',pool:25,stroke:'freestyle',distance:50,includeInvites:true}
  f.legacy=true
  assert.equal((await f.status()).togetherAvailable,false)
  await assert.rejects(f.setup(options),{status:503})
  f.legacy=false
  assert.equal((await f.status()).betaTogether,false)
  await assert.rejects(f.setup({...options,allowed:[...allowed,c.club_key]}),{status:400})
  await assert.rejects(f.setup({...options,betaAcross:false}),{status:400})
  await assert.rejects(f.setup({...options,betaTogether:'true'}),{status:400})
  Object.assign(d,{map_until:'2100-01-01',test:{total:2560,times:[1220,1340],reactions:[65],secret:'xxx'}})
  const saved=await f.setup(options)
  assert.equal(saved.betaTogether,true)
  assert.equal(saved.betaAutomatic,false)
  assert.deepEqual(new Set((await f.coach()).together),new Set(allowed))
  for(const p of [a,b]){
    const all=await club(p)
    assert.equal(all.betaTogether,true)
    assert.equal(all.sharing.friends,false)
    assert.equal(all.sharing.duels,false)
    assert.equal(peer(all,d).otherGroup,'Ungdom Svart')
    assert.equal(peer(all,e),undefined)
    assert.equal(all.people.filter(x=>x.id===d.club_key).length,1)
    assert.equal(peer(await f.play(p),d).here,true)
    assert.equal(peer(await f.play(p),d).duels,true)
    const list=await f.play(p,duels)
    assert.equal(peer(list,d).total,2560)
    assert.equal(peer(list,d).together,true)
    assert.equal(peer(list,c),undefined)
    assert.doesNotMatch(JSON.stringify(list),/profile_id|club_key|gameId|xxx|times|training_group|map_until/)
    assert.equal(peer(await f.play(p,{action:'km-list'}),d).group,'ungdom_svart')
  }
  assert.equal(peer(await f.play(d,duels),a).total,null)
  assert.equal(peer(await f.play(d,duels),b).total,null)
  assert.equal(peer(await f.play(d,duels),c),undefined)
  assert.equal(peer(await club(e),a),undefined)
  assert.equal(peer(await f.play(c,{action:'km-list'}),d),undefined)
  assert.equal(peer(await f.play(c,{...duels,betaTogether:true}),d),undefined)
  assert.equal((await f.play(e,{action:'challenge-open'})).sharing,false)
  const coach=await f.coach({action:'club-open'},'superadmin',{club:'junior'})
  assert.equal(peer(coach,d).friends,true)
  assert.equal(peer(coach,c).friends,false)
  assert.equal(peer(coach,e),undefined)
  const series=await f.coach({action:'km-season-list'})
  assert.deepEqual(new Set(series.people.filter(p=>p.friends).map(p=>p.id)),new Set(allowed))
  assert.equal((await f.play(a,{action:'world-wave',recipient:d.club_key})).sent,true)
  assert.equal(f.wave.club_group,'~beta')
  assert.equal(peer(await f.play(d),a).wave,f.wave.id)
  await assert.rejects(f.play(b,{action:'world-wave',recipient:e.club_key}),{status:409})
  const send=to=>f.play(d,{...duels,action:'challenge-send',opponentId:to.club_key,total:2560})
  d.trial_state={tests:{'25-50-freestyle':{best:d.test}}}
  await assert.rejects(send(e),{status:409})
  await assert.rejects(send(c),{status:409})
  const {sent}=await send(b)
  assert.equal(f.challenge.club_group,'~beta')
  assert.equal(f.challenge.clock.secret,undefined)
  const inbox=await f.play(b,{action:'challenge-open'})
  assert.equal(inbox.betaOnly,true)
  assert.equal(inbox.items[0].peer,d.club_key)
  assert.equal(inbox.people[d.club_key].together,true)
  assert.deepEqual((await f.play(a,{action:'challenge-open'})).items,[])
  assert.deepEqual(await f.play(b,{action:'challenge-badge'}),{count:1})
  assert.equal((await f.play(b,{action:'challenge-decline',id:sent})).id,sent)
  assert.equal(f.challenge.status,'declined')
  await f.setup({...options,allowed:allowed.slice(0,2)})
  assert.equal(peer(await f.play(b),d),undefined)
  assert.equal(peer(await f.play(b,duels),d),undefined)
  assert.deepEqual((await f.play(b,{action:'challenge-open'})).items,[])
  await f.setup({enabled:false})
  assert.equal((await club(a)).betaTogether,undefined)
  assert.equal((await f.play(b,{action:'challenge-open'})).sharing,false)
  for(const p of [a,b,d])assert.ok(!p.club_friends&&!p.club_duels&&!p.club_friend_duels)
  assert.equal(f.calls.length,0)
})

test('All three pairings are available in Simhäng with independent sessions, masked replies and no model calls',async t=>{
  const f=lounge(t),{a,b,c,d}=f
  const options={allowed:[a,b,d].map(p=>p.club_key),betaAcross:true,betaTogether:true}
  await f.setup(options)
  const view=async(p,q)=>(await f.play(p)).hangouts?.find(h=>h.peer===q.club_key)
  const move=async(p,q,action,extra={})=>{
    const {config,sessionId}=await view(p,q)
    return (await f.play(p,{action:'world-hangout',move:action,recipient:q.club_key,config,sessionId,...extra})).hangout
  }
  assert.equal((await f.play(d,{action:'club-open'})).canHangout,true)
  assert.equal((await view(a,b)).status,'ready')
  assert.equal((await view(d,a)).status,'ready')
  assert.equal((await view(d,b)).status,'ready')
  assert.equal((await f.play(c)).hangouts,undefined)
  await assert.rejects(f.set(true,[a.club_key,d.club_key]),{status:400})
  await assert.rejects(f.play(a,{action:'world-hangout',move:'invite',recipient:c.club_key,config:f.roomAI.config}),{status:403})
  const invitation=await move(d,a,'invite')
  assert.equal((await view(a,d)).status,'incoming')
  assert.equal((await view(b,d)).status,'ready')
  await move(a,d,'accept')
  await move(a,d,'pick',{round:0,pick:1})
  assert.deepEqual((await view(d,a)).theirs,[])
  assert.doesNotMatch(JSON.stringify(await f.play(b)),new RegExp(invitation.sessionId+'|picks|theirs'))
  assert.deepEqual((await move(d,a,'pick',{round:0,pick:0})).theirs,[1])
  await move(a,d,'leave')
  assert.equal((await view(d,a)).status,'cooldown')
  assert.equal((await move(b,d,'invite')).status,'waiting')
  assert.equal((await view(d,b)).status,'incoming')
  assert.equal((await view(a,b)).status,'ready')
  assert.equal(f.calls.length,0)
  await f.setup({...options,allowed:[a.club_key,b.club_key]})
  assert.equal(await view(d,b),undefined)
  assert.equal(f.roomAI.games,undefined)
  assert.equal(f.calls.length,0)
})
test('Starting a cross-group race verifies the game PB or the frozen challenge again, including after a roster edit',async t=>{
  const f=lounge(t),{a,b,d}=f
  const allowed=[...f.pair,d.club_key]
  await f.setup({allowed,betaAcross:true,betaTogether:true})
  const best={total:2690,times:[1260,1430],reactions:[68]}
  d.test=best
  d.trial_state={tests:{'25-50-freestyle':{best}}}
  for(const p of [a,b])Object.assign(p,{revision:1,training_state:{gameId:p.gameId},training_revision:0,
    training_since:planningMonday(stockholmDate()),trial_revision:0,trial_state:{tests:{}}})
  const course={pool:25,stroke:'freestyle',distance:50}
  const {sent}=await f.play(d,{...course,action:'challenge-send',opponentId:b.club_key,total:best.total})
  const start={...course,action:'trial-start',avatarRevision:1,revision:0,opponentId:d.club_key,opponentTotal:best.total}
  const invited={...start,challengeId:sent}
  await assert.rejects(f.play(b,{...invited,opponentTotal:2000}),{status:409})
  const direct=await f.play(a,start)
  assert.deepEqual(direct.opponent.score,best)
  assert.equal(direct.opponent.otherGroup,'Ungdom Svart')
  const result=await f.play(b,invited)
  assert.equal(result.active.challengeId,sent)
  assert.equal(result.opponent.together,true)
  assert.deepEqual(result.opponent.score,best)
  await f.setup({allowed:f.pair,betaAcross:true,betaTogether:true})
  await assert.rejects(f.play(b,{...invited,revision:result.revision}),{status:409})
  await assert.rejects(f.play(a,{...start,revision:direct.revision}),{status:409})
})

test('A mixed beta lineup keeps the fourth official leg compulsory and does not expand unrelated players’ visibility',async t=>{
  const f=lounge(t),{a,b,c,d,e}=f
  const allowed=[...f.pair,d.club_key]
  await f.setup({allowed,betaAcross:true,betaTogether:true})
  const send=body=>f.coach(body,'superadmin',{club:'junior'})
  const {week}=await send({action:'club-open'})
  for(const p of f.rows)Object.assign(p,{training_revision:0,training_state:{gameId:p.gameId},training_since:week})
  const publish={action:'club-publish',event:'freestyle',week,revision:0,teams:[{...newTeam(0),ids:[...allowed,null]}],wide:true}
  await assert.rejects(send(publish),{status:400})
  publish.teams[0].ids[3]=c.club_key
  await assert.rejects(send(publish),{status:400})
  await share(f,c)
  assert.equal((await send(publish)).board.wide,true)
  const guest=await f.play(d,{action:'club-open'})
  assert.equal(guest.host,'Junior')
  assert.deepEqual(guest.board.teams[0].ids.slice(0,3),[a.club_key,b.club_key,d.club_key])
  assert.match(guest.board.teams[0].ids[3],/^absent-/)
  assert.equal((await f.play(e,{action:'club-open'})).board,null)
  assert.doesNotMatch(JSON.stringify(await f.play(c,{action:'club-open'})),new RegExp(d.club_key))
})
