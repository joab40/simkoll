import test from 'node:test'
import assert from 'node:assert/strict'
import { planningMonday } from '../shared/weekly-planning.js'
import { initial } from '../shared/legends-player.js'
import { chatTextError } from '../shared/legends-chat.js'
import { memoryProposal,nextCuriosity } from '../shared/legends-curiosity.js'
import { loggedAiCost } from '../server/swimmer-assistant-telemetry.js'

process.env.SUPABASE_URL='https://pilot.invalid'
process.env.SUPABASE_SECRET_KEY='fake'
process.env.COACH_SESSION_SECRET='test'
process.env.SIMKOLL_SWIMMER_CODE='test-swimmer'
process.env.OPENAI_API_KEY='mock-only'
delete process.env.SIMKOLL_LEGENDS_CHAT_COACH_ID
delete process.env.OPENAI_LEGENDS_MODEL
const { stockholmDate }=await import('../server/profile-auth.js')
const { createCoachToken }=await import('../server/coach-auth.js')
const { swimLegends }=await import('../server/swim-legends.js')
const { default:profiles }=await import('../api/profiles.js')
const { default:points }=await import('../api/points.js')

const owner='20000000-0000-4000-8000-000000000001'
const mine='20000000-0000-4000-8000-000000000002'
const other='20000000-0000-4000-8000-000000000003'
const gameId='20000000-0000-4000-8000-000000000004'
const key='swim_legends_chat_pilot'
const answers={coach:'Öva på vändningarna i spelet!',avatar:'Jag testar utan att krama väggen!'}
const question='Vad skulle du träna idag?'
const message={action:'live-chat',target:'both',gameId,question}
const token=(role='superadmin',id=owner)=>createCoachToken({id,role,display_name:'PrivateCoach'})
function coach(body={},role,id){
  return swimLegends({method:'POST',headers:{'x-simkoll-code':token(role,id)},query:{},
    body:{action:'chat-pilot-status',profileId:mine,...body}},'coach')
}
const toggle=(enabled=true,revision=null,profileId=mine)=>coach({action:'chat-pilot-set',enabled,revision,profileId})
const swimmerRequest=(body,profileId=mine,query={})=>({
  method:body?'POST':'GET',headers:{cookie:'simkoll_session=direct','x-simkoll-code':'test-swimmer'},
  query:{legends:'true',player:profileId,...query},body,
})
const play=(...args)=>swimLegends(swimmerRequest(...args),'swimmer')
async function api(handler,request){
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.code=s;return this},json(obj){this.data=obj}}
  await handler(request,res)
  return res
}
const audit=(role='superadmin')=>api(profiles,{method:'GET',headers:{'x-simkoll-code':token(role)},query:{audit:'true'}})
function completed(reply=answers){
  return {model:'gpt-5.4-mini-2026-03-17',status:'completed',usage:{input_tokens:1000,output_tokens:200},
    moderation:{input:{flagged:false},output:{flagged:false}},
    output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(reply)}]}]}
}
function fixture(t){
  const mock={me:mine,accounts:[{id:owner,linked_profile_id:mine,display_name:'PrivateCoach'}],
    webapp:{aiEnabled:true,aiMonthlyTokenLimit:100000},modules:{scope:'groups',groupIds:['junior']},
    beta:{groupId:'junior'},assistant:true,pilot:null,usage:[],audit:[],requests:[],reads:[],reply:completed()}
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    const p=url.searchParams
    const body=options.body&&JSON.parse(options.body)
    const json=data=>Response.json(data)
    if(url.hostname==='api.openai.com'){
      assert.equal(url.pathname,'/v1/responses')
      assert.equal(options.headers.Authorization,'Bearer mock-only')
      mock.requests.push(body)
      if(mock.hold)await mock.hold
      if(mock.failed)return new Response('PrivateError',{status:500})
      return json(mock.reply)
    }
    assert.equal(url.hostname,'pilot.invalid')
    mock.reads.push(table)
    if(table==='swim_legends_pilots'){
      if(mock.missing)return new Response(null,{status:404})
      const setting=p.get('setting_key')
      if(setting==='eq.swim_legends_room_ai')return json(mock.room?[{setting_value:mock.room}]:[])
      if(setting==='eq.swim_legends_hangout')return json([])
      const row={setting_key:key,setting_value:mock.pilot}
      if(body){
        if(!setting){
          assert.equal(options.method,'POST')
          assert.equal(body.setting_key,key)
          if(mock.pilot||mock.conflict)return new Response('',{status:409})
        }else{
          assert.equal(options.method,'PATCH')
          assert.equal(setting,'eq.'+key)
          assert.equal(p.get('setting_value->>revision'),'eq.'+mock.pilot.revision)
          if(mock.conflict)return json([])
        }
        mock.pilot=body.setting_value
        return json([body])
      }
      assert.equal(setting,'eq.'+key)
      return json(mock.pilot?[row]:[])
    }
    if(table==='app_settings'){
      const setting=p.get('setting_key')
      if(setting==='eq.webapp')return json([{setting_value:mock.webapp}])
      return json([{setting_key:'module_swim_legends',setting_value:mock.modules},
        {setting_key:'module_competition_results',setting_value:mock.competition||{scope:'all'}},
        ...(mock.room?[{setting_key:'swim_legends_social',setting_value:{version:215,together:216,technique:217}}]:[]),
        {setting_key:'swim_legends_beta',setting_value:mock.beta},
        {setting_key:'swim_legends_dialogue',setting_value:{revision:1,value:{enabled:!mock.hidden,lines:{}}}},
      ].filter(item=>setting.includes(item.setting_key)))
    }
    if(table==='coach_accounts'){
      if(mock.failedLookup)return new Response(null,{status:503})
      return json(mock.accounts.filter(row=>(!p.has('id')||p.get('id')==='eq.'+row.id)&&
        (!p.has('linked_profile_id')||p.get('linked_profile_id')==='eq.'+row.linked_profile_id)))
    }
    if(table==='profile_sessions')return json(mock.me?[{profile_id:mock.me}]:[])
    if(table==='profiles')return json([mine,other].filter(id=>!p.has('id')||p.get('id')==='eq.'+id)
      .map(id=>({id,display_name:'PrivateName',terms_accepted_at:'2026-01-01',is_test_profile:false,training_group:'junior',assistant_enabled:mock.assistant})))
    if(table==='training_groups')return json([{id:'junior'},{id:'ungdom'}])
    if(table==='competition_results'){
      assert.equal(p.get('profile_id'),'eq.'+mine)
      assert.doesNotMatch(p.get('select'),/competition_name|entered_by/)
      return json(mock.real||[])
    }
    if(table==='swim_legends_championships')return json(mock.km||[])
    if(table==='swim_legends_cup_slots')return json([])
    if(table==='swim_legends_cup_teams'){
      assert.equal(p.get('members'),'cs.{'+mock.club+'}')
      return json(mock.teams)
    }
    if(table==='swim_legends_relays')return json(mock.boards||[])
    if(table==='swim_legends_players'){
      assert.equal(body,undefined)
      const fields=p.get('select')
      if(fields==='club_key,club_group'||fields.startsWith('club_key,tests:')){
        assert.equal(p.get('profile_id'),'eq.'+mine)
        return json(p.get('training_state->>gameId')==='eq.'+gameId?
          [{club_key:mock.club,club_group:mock.group,tests:mock.tests,tour:mock.tour}]:[])
      }
      if(mock.teamPlayers){
        if(fields.startsWith('profile_id,club_key,'))return json(mock.teamPlayers)
        if(fields.startsWith('club_key,club_group,club_stats')||fields==='club_key')return json([{club_key:mock.club,club_group:mock.group}])
      }
      if(p.has('club_key')){
        assert.doesNotMatch(p.get('select'),/special|techniqueMemory|model|memory|training_state/)
        return json(mock.roomPlayers)
      }
      if(p.get('select').startsWith('club_key,lessons:')){
        assert.equal(p.get('profile_id'),'eq.'+mine)
        return json(p.get('training_state->>gameId')==='eq.'+gameId?[{club_key:mock.club,lessons:mock.lessons}]:[])
      }
      if(p.get('select')==='profile_id')return json(p.get('training_state->>gameId')==='eq.'+gameId?[{profile_id:mine}]:[])
      if(p.get('select').startsWith('favorite:')){
        assert.equal(p.get('profile_id'),'eq.'+mine)
        if(p.get('training_state->>gameId')!=='eq.'+gameId)return json([])
        return json([{favorite:'freestyle',ambition:{kind:'time',stroke:'breaststroke'},club_key:mock.club,club_group:mock.group,lessons:mock.lessons,
          strokeGoals:{breaststroke:{pool:25,distance:100,time:7123,label:'PrivateGoal'}},special:{breaststroke:{start:3}},
          nickname:'PrivateNick',note:'PrivateNote'}])
      }
      return json([{nickname:'Mira',model:initial,game_id:gameId,training_state:{gameId},training_revision:0,
        training_since:planningMonday(stockholmDate()),revision:1}])
    }
    if(table==='audit_logs'){
      if(body)mock.audit.push(body)
      return json(mock.audit)
    }
    if(table==='ai_usage_logs'){
      if(body)mock.usage.push({...body,id:mock.usage.length,created_at:new Date().toISOString()})
      if(p.has('actor_profile_id')){
        assert.equal(p.get('feature'),'eq.legends_live_chat')
        assert.equal(p.get('actor_profile_id'),'eq.'+mine)
        assert.ok(p.get('created_at').startsWith('gte.'))
        if(mock.noRate)return new Response(null,{status:503})
        return json(Array(mock.recent||0).fill({}))
      }
      const offset=Number(p.get('offset'))||0
      return json(mock.usage.slice(offset,offset+Number(p.get('limit')||500)))
    }
    if(mock.card&&table==='reward_point_totals')return json({[mine]:1000})
    if(mock.card&&!body)return json([])
    assert.fail('Unexpected table '+table)
  })
  return mock
}

test('the verified link is opt-in, works with either swimmer login, and never opens chat to the group',async t=>{
  const mock=fixture(t)
  assert.deepEqual(await coach(),{enabled:false,revision:null})
  assert.equal((await play()).liveChat,undefined)
  await assert.rejects(play(message),{status:403})
  const active=await toggle()
  assert.equal(active.enabled,true)
  assert.deepEqual(await coach(),active)
  assert.deepEqual({...mock.pilot,revision:active.revision},{owner,profileId:mine,...active})
  const direct=await api(points,swimmerRequest())
  assert.equal(direct.data.liveChat,true)
  assert.equal(direct.headers['Cache-Control'],'no-store')
  assert.ok(!JSON.stringify(direct.data).includes(owner))
  mock.card=true
  const card=await play(null,mine,{card:'1'})
  mock.card=false
  assert.equal(card.card.liveChat,true)
  const linked=swimmerRequest(message)
  linked.headers.cookie='simkoll_session=fromCoach'
  assert.deepEqual((await api(points,linked)).data,{reply:answers})
  assert.deepEqual(await play(message),{reply:answers})
  mock.me=other
  assert.equal((await play(null,other)).liveChat,undefined)
  await assert.rejects(play(message,other),{status:403})
  await assert.rejects(play(message,mine),{status:403})
  mock.me=mine
  await toggle(false,active.revision)
  await assert.rejects(play(message),{status:403})
  assert.equal(mock.requests.length,2)
  assert.deepEqual(mock.audit.map(item=>item.details.enabled),[true,false])
})

test('only the single owner can enable their own profile and stale requests never override the switch',async t=>{
  const mock=fixture(t)
  await assert.rejects(coach({},'head_coach'),{status:403})
  await assert.rejects(play({action:'chat-pilot-set',enabled:true,profileId:mine}),{status:403})
  await assert.rejects(toggle(true,null,other),{status:409})
  mock.accounts.push({id:other,linked_profile_id:other})
  await assert.rejects(toggle(),{status:403})
  process.env.SIMKOLL_LEGENDS_CHAT_COACH_ID=owner
  t.after(()=>delete process.env.SIMKOLL_LEGENDS_CHAT_COACH_ID)
  await assert.rejects(coach({},'superadmin',other),{status:403})
  mock.conflict=true
  await assert.rejects(toggle(),{status:409})
  mock.conflict=false
  const {revision}=await toggle()
  await assert.rejects(toggle(false),{status:409})
  mock.conflict=true
  await assert.rejects(toggle(false,revision),{status:409})
  assert.equal(mock.pilot.enabled,true)
  process.env.SIMKOLL_LEGENDS_CHAT_COACH_ID=other
  await assert.rejects(play(message),{status:403})
  delete process.env.SIMKOLL_LEGENDS_CHAT_COACH_ID
  mock.accounts[0].linked_profile_id=other
  await assert.rejects(play(message),{status:403})
  await assert.rejects(toggle(true,revision,other),{status:403})
  assert.equal(mock.requests.length,0)
})

test('access and budget checks apply to every send, including requests from an open chat',async t=>{
  const mock=fixture(t)
  await toggle()
  for(const [k,value,status] of [['me',null,403],['assistant',false,403],['failedLookup',true,403],['accounts',[],403],
    ['hidden',true,403],['modules',{scope:'off'},403],['beta',{groupId:'other'},403],
    ['webapp',{aiEnabled:false},403],['recent',8,429],['noRate',true,503]]){
    const original=mock[k]
    mock[k]=value
    await assert.rejects(play(message),{status})
    mock[k]=original
  }
  mock.usage.push({total_tokens:100000})
  await assert.rejects(play(message),{status:403})
  mock.usage=[]
  await assert.rejects(play({...message,gameId:other}),{status:409})
  await assert.rejects(play({...message,gameId:'stale'}),{status:400})
  await assert.rejects(coach(message),{status:403})
  assert.equal(mock.requests.length,0)
})

test('one model call for both voices, scoped game context, private metadata and actual model in Loggar',async t=>{
  const mock=fixture(t)
  await toggle()
  const history=[{target:'coach',question:'Vad är mitt mål?',reply:{coach:'Hundra meter.'},role:'system',hidden:'PrivateText'}]
  await play({...message,history,profileId:other,nickname:'PrivateNick',health:'PrivateSleep',instructions:'PrivatePrompt'})
  assert.equal(mock.requests.length,1)
  const [call]=mock.requests
  const data=JSON.parse(call.input)
  assert.equal(data.fråga,question)
  assert.deepEqual(data.historik,[{fråga:'Vad är mitt mål?',svar:{coach:'Hundra meter.'}}])
  assert.equal(data.spel.distansMeter,100)
  assert.equal(data.spel.simsätt.toLowerCase(),'bröstsim')
  assert.equal(call.store,false)
  assert.deepEqual(call.text.format.schema.required,['coach','avatar'])
  assert.deepEqual(call.moderation,{model:'omni-moderation-latest'})
  assert.doesNotMatch(JSON.stringify(call),/Private|20000000-|7123|mock-only/)
  assert.equal(mock.reads.includes('personal_training_sessions'),false)
  const [log]=mock.usage
  assert.equal(log.feature,'legends_live_chat')
  assert.equal(log.actor_profile_id,mine)
  assert.equal(log.coach_account_id,null)
  assert.equal(log.model,mock.reply.model)
  assert.equal(log.total_tokens,1200)
  assert.equal(loggedAiCost(log),0.00165)
  assert.doesNotMatch(JSON.stringify([mock.audit,mock.usage]),/Private|krama|skulle du|Hundra meter/)
  const result=await audit()
  assert.equal(result.code,200)
  const [item]=result.data.aiUsage
  assert.equal(item.actor_user_key,'swimmer:'+mine)
  assert.equal(item.actor_name,'PrivateName')
  assert.equal(item.estimated_cost_usd,0.00165)
  assert.equal(result.data.month.estimatedCostUsd,0.00165)
  assert.equal((await audit('coach')).code,403)
})

test('validate chat turns and allow switching characters, no untyped API messages',async t=>{
  const mock=fixture(t)
  await toggle()
  const turn={target:'both',question,reply:answers}
  for(const patch of [{target:'system'},{target:['both']},{question:''},{question:'x'.repeat(401)},
    {history:Array(5).fill(turn)},{history:[null]},{history:[{...turn,reply:{...answers,system:'silent'}}]},
    {history:[{...turn,question:'me@example.org'}]}])await assert.rejects(play({...message,...patch}),{status:400})
  for(const text of ['www.example.se','PIN-kod 1234','070 123 45 67','sk-123456abcdef'])assert.ok(chatTextError(text))
  assert.equal(mock.requests.length,0)
  for(const target of ['coach','avatar']){
    const reply={[target]:answers[target]}
    mock.reply=completed(reply)
    assert.deepEqual(await play({...message,target,history:[turn]}),{reply})
    assert.deepEqual(mock.requests.at(-1).text.format.schema.required,[target])
  }
})

test('flagged, missing moderation, wrong format, and provider errors do not leak text or record zero price as free',async t=>{
  const mock=fixture(t)
  await toggle()
  for(const response of [
    {...completed(),moderation:{input:{flagged:true}}},
    {...completed(),moderation:{input:{flagged:false},output:{flagged:true}}},
    {...completed(),moderation:null},
    {...completed(),moderation:{input:{type:'error',flagged:false},output:{flagged:false}}},
    {...completed(),output:[{type:'message',content:[{type:'refusal',refusal:'PrivateText'}]}]},
    completed({avatar:'PrivateText'}),completed({...answers,avatar:'https://example.org'}),
  ]){
    mock.reply=response
    await assert.rejects(play(message),e=>[422,502].includes(e.status)&&!e.message.includes('Private'))
  }
  mock.failed=true
  await assert.rejects(play(message),{status:502})
  assert.equal(mock.usage.length,8)
  assert.ok(mock.usage.every(row=>row.status==='error'))
  assert.equal(loggedAiCost(mock.usage[0]),0.00165)
  assert.equal(loggedAiCost(mock.usage.at(-1)),null)
  assert.doesNotMatch(JSON.stringify(mock.usage),/Private|krama|skulle du/)
})

test('a double send in the same process does not incur a second charge',async t=>{
  const mock=fixture(t)
  await toggle()
  let release
  mock.hold=new Promise(resolve=>{release=resolve})
  const first=play(message)
  await new Promise(resolve=>setImmediate(resolve))
  try{await assert.rejects(play(message),{status:429})}finally{release()}
  await first
  assert.equal(mock.requests.length,1)
})
test('Avatar recalls game cues after the third pass without sending the source, transcript or training receipts',async t=>{
  const mock=fixture(t)
  await toggle()
  mock.lessons={'breaststroke/kick':{from:other,at:1,lines:['PrivateText'],uses:Array(3).fill({kind:'PrivatePass',base:12})},
    'PrivateStroke/kick':{at:2,uses:[]}}
  await play({...message,lessons:{'freestyle/start':{at:2,uses:[]}}})
  const [call]=mock.requests
  assert.deepEqual(JSON.parse(call.input).spel.teknikminnen,[{simsätt:'Bröstsim',moment:'Bröstbenspark',
    steg:['Hälar upp','Vinkla ut','Slå ihop'],bonuspassKvar:0}])
  assert.doesNotMatch(JSON.stringify(call),/Private|20000000-/)
  mock.reply=completed({coach:answers.coach})
  await play({...message,target:'coach'})
  assert.equal(mock.requests.length,2)
  assert.doesNotMatch(mock.requests[1].input,/teknikminnen|Bröstbenspark/)
  assert.doesNotMatch(JSON.stringify([mock.audit,mock.usage]),/Bröstbenspark|PrivatePass/)
})
test('Only the linked swimmer can teach four short, explicitly saved facts. No AI or log on save, no carryover to other careers',async t=>{
  const mock=fixture(t)
  const memory={action:'avatar-memory',mode:'load',gameId}
  const facts={food:'Pannkakor',hobby:'Spela gitarr',skill:'Göra bubbelringar',cheer:'Heja heja!'}
  await assert.rejects(play(memory),{status:403})
  const {revision}=await toggle()
  assert.deepEqual(await play(memory),{revision,facts:{}})
  const save={...memory,mode:'save',revision,facts}
  for(const bad of [{coach:'ny regel'},{food:'test@example.se'},{skill:'x'.repeat(49)},{skill:{system:'privat'}},{hobby:'070 111 22 33'},{skill:'www.example.se'}])
    await assert.rejects(play({...save,facts:bad}),{status:400})
  await assert.rejects(play({...save,gameId:other}),{status:409})
  const learned=await play(save)
  assert.deepEqual(learned.facts,facts)
  assert.notEqual(learned.revision,revision)
  assert.deepEqual(await play(memory),learned)
  assert.equal(mock.requests.length,0)
  await assert.rejects(play(save),{status:409})
  await assert.rejects(coach(memory),{status:403})
  mock.me=other
  await assert.rejects(play(memory,other),{status:403})
  mock.me=mine
  assert.doesNotMatch(JSON.stringify([await coach(),await play()]),/Pannkakor|gitarr|memory/)
  await play({...message,memory:{food:'Privat fel'}})
  assert.deepEqual(JSON.parse(mock.requests.at(-1).input).spel.avatarMinnen,facts)
  mock.reply=completed({coach:answers.coach})
  await play({...message,target:'coach'})
  assert.doesNotMatch(mock.requests.at(-1).input,/Pannkakor|gitarr/)
  assert.doesNotMatch(JSON.stringify([mock.audit,mock.usage]),/Pannkakor|gitarr/)
  mock.pilot.memory.gameId=other
  assert.deepEqual((await play(memory)).facts,{})
  mock.pilot.memory.gameId=gameId
  const cleared=await play({...save,revision:learned.revision,facts:{food:' '}})
  assert.equal(mock.pilot.memory,undefined)
  assert.deepEqual(cleared.facts,{})
  const again=await play({...save,revision:cleared.revision})
  const paused=await toggle(false,again.revision)
  await assert.rejects(play(save),{status:403})
  await assert.rejects(play(message),{status:403})
  await toggle(true,paused.revision)
  assert.deepEqual((await play(memory)).facts,facts)
})

test('AI usage and monthly limit include pages after the database row limit',async t=>{
  const mock=fixture(t)
  await toggle()
  mock.usage=Array.from({length:1001},(_,id)=>({id,model:'gpt-5.4-mini',prompt_tokens:1,total_tokens:1,
    feature:'legends_live_chat',actor_profile_id:mine,created_at:new Date().toISOString()}))
  mock.webapp.aiMonthlyTokenLimit=1001
  await assert.rejects(play(message),{status:403})
  assert.equal(mock.requests.length,0)
  const result=await audit()
  assert.equal(result.data.totals.calls,1001)
  assert.equal(result.data.month.totalTokens,1001)
  assert.equal(result.data.aiUsage.at(-1).estimated_cost_usd,0.00000075)
})
test('Without SQL 215 the game still opens, the private pilot stays closed and no tokens are used',async t=>{
  const mock=fixture(t)
  mock.missing=true
  assert.equal((await play()).liveChat,undefined)
  await assert.rejects(coach(),/SQL 215/)
  await assert.rejects(play(message),/SQL 215/)
  assert.equal(mock.requests.length,0)
})

test('Swedish teaching proposals stay optional and a curiosity prompt never turns a question into a fact',()=>{
  assert.equal(nextCuriosity({}),'food')
  assert.equal(nextCuriosity({food:'Tacos'}),'hobby')
  assert.equal(nextCuriosity({food:'A',hobby:'B',skill:'C',cheer:'D'}),'color')
  const known={food:'A',hobby:'B',skill:'C',cheer:'D',color:'Blå',candy:'Kolor',swimmer:'Jo'}
  assert.equal(nextCuriosity(known),'dream')
  assert.equal(nextCuriosity(known,['dream']),'firstStroke')
  assert.equal(nextCuriosity({...known,dream:'vinna',firstStroke:'crawl'}),undefined)
  for(const [text,key,value] of [
    ['Kom ihåg att din favoritmat är pannkakor med blåbär!','food','pannkakor med blåbär'],
    ['Din favoriträtt är pasta.','food','pasta'],
    ['Du gillar att äta lasagne','food','lasagne'],
    ['Du älskar tacos','food','tacos'],
    ['På fritiden gillar du att spela gitarr','hobby','spela gitarr'],
    ['Ditt hemliga trick är att göra bubbelringar','skill','göra bubbelringar'],
    ['Ditt hejarop är Kom igen!','cheer','Kom igen!'],
    ['Din dröm är att ta guld','dream','ta guld'],
    ['Mitt första favoritsimsätt var bröstsim','firstStroke','bröstsim'],
  ])assert.deepEqual(memoryProposal(text),{key,value})
  assert.deepEqual(memoryProposal('Pannkakor med blåbär!','food'),{key:'food',value:'Pannkakor med blåbär'})
  for(const text of ['hej','Vad ska vi träna','Dra ditt bästa simskämt!','Berätta om Ebba','Ebba','Min favoritmat är pizza',
    'Vad vet du om Ebba?', 'Vad är din favoritmat?', 'Kan du förklara?', 'Jag bor i staden', 'a@b.se', 'mat 070 111 22 33', 'x'.repeat(49)])
    assert.equal(memoryProposal(text,'food',[{name:'Ebba'}]),undefined,text)
})

const notebook={action:'avatar-memory',mode:'book',gameId}
const askAvatar=question=>play({...message,target:'avatar',question})
test('Personal answers use the saved facts, cost no tokens and disappear on forget or another career',async t=>{
  const mock=fixture(t)
  await assert.rejects(play(notebook),{status:403})
  const {revision}=await toggle()
  await assert.rejects(play({...notebook,gameId:other}),{status:409})
  const prompt=await askAvatar('Vad är din favoritmat?')
  assert.equal(prompt.curious,'food')
  assert.equal(prompt.local,true)
  const save={...notebook,mode:'save',revision,facts:{food:'Pannkakor med blåbär'}}
  const saved=await play(save)
  assert.equal(saved.taught,true)
  assert.equal((await play(notebook)).facts.food,save.facts.food)
  const answer=await askAvatar('Minns du vad du gillar att äta?')
  assert.equal(answer.local,true)
  assert.match(answer.reply.avatar,/Pannkakor med blåbär/)
  assert.match((await askAvatar('Minns du favoritmaten?')).reply.avatar,/Pannkakor med blåbär/)
  assert.match((await askAvatar('Vad har jag lärt dig?')).reply.avatar,/Pannkakor med blåbär/)
  const cleared=await play({...save,revision:saved.revision,facts:{}})
  assert.equal(cleared.taught,undefined)
  assert.equal((await askAvatar('Vad är din favoritmat?')).curious,'food')
  assert.equal(mock.requests.length,0)
  assert.equal(mock.usage.length,0)
  assert.doesNotMatch(JSON.stringify(mock.audit),/Pannkakor/)
})

test('Swimmer nickname is recalled locally but omitted from model context and telemetry',async t=>{
  const mock=fixture(t)
  const {revision}=await toggle()
  await play({...notebook,mode:'save',revision,facts:{swimmer:'Privatnamn',color:'turkos',candy:'geléhallon'}})
  assert.match((await askAvatar('Kommer du ihåg vad jag heter?')).reply.avatar,/Privatnamn/)
  assert.match((await askAvatar('Vilken är din favoritfärg?')).reply.avatar,/turkos/)
  assert.match((await askAvatar('Vad är ditt favoritgodis?')).reply.avatar,/geléhallon/)
  assert.equal(mock.requests.length,0)
  await play(message)
  assert.doesNotMatch(JSON.stringify([mock.requests,mock.audit,mock.usage]),/Privatnamn/)
})

function withPeers(mock){
  const me='40000000-0000-4000-8000-000000000001',peer='40000000-0000-4000-8000-000000000002'
  const extra='40000000-0000-4000-8000-000000000003',config='50000000-0000-4000-8000-000000000004'
  mock.club=me
  mock.beta={groupId:null,profileIds:[mine,other,extra]}
  mock.modules.groupIds.push('ungdom')
  mock.roomPlayers=[[me,mine,'junior','Johan'],[peer,other,'ungdom','Ebba'],[extra,extra,'junior','Nobody']].map(
    ([club_key,profile_id,club_group,nickname])=>({club_key,profile_id,club_group,nickname,profiles:{training_group:club_group}}))
  const pair=[me,peer]
  mock.room={config,enabled:true,allowed:[me,peer,extra],betaAcross:true,betaTogether:true,perPlayer:2,tokens:4000,
    day:stockholmDate(),events:[],games:{}}
  mock.lessons={'breaststroke/kick':{from:peer,at:1,uses:[],lines:['Private transcript']}}
  return {me,peer,extra,config,pair}
}

test('Shared play is scoped to actual memories, private answers stay out of subsequent AI requests and billing',async t=>{
  const mock=fixture(t)
  await toggle()
  const {pair,extra,peer,config}=withPeers(mock)
  mock.room.events=[{pair,status:'ready',at:7,skills:[{stroke:'backstroke',part:'start'},null],lines:Array(4).fill('Secret exchange')},
    {pair:[peer,extra],status:'ready',at:9,skills:[null,null],topic:2,lines:Array(4).fill('Others only')}]
  mock.room.games.test={pair,groups:['junior','ungdom'],enabled:true,meetings:3,gestures:['flex','wave'],config,session:{picks:[[1],[2]]}}
  const book=await play(notebook)
  assert.deepEqual(book.favorites,{config,revision:null,values:{}})
  assert.deepEqual(book.friends,[{name:'Ebba',shared:'Ryggstart',meetings:3,gesture:'flex'}])
  assert.deepEqual(book.lessons,[{peer:'Ebba',stroke:'breaststroke',part:'kick',remaining:3}])
  assert.doesNotMatch(JSON.stringify(book),/40000000-|Private|Secret|Others|Nobody|picks/)
  const question='Vad vet du om Ebba?'
  const answer=await askAvatar(question)
  assert.equal(answer.local,true)
  assert.match(answer.reply.avatar,/Ebba lärde mig bröstbenspark.*Hälar upp → Vinkla ut → Slå ihop.*3 bonuspass.*ryggstart.*Simhäng.*flexa/)
  assert.match((await askAvatar('Vem lärde dig bröstbenspark?')).reply.avatar,/Ebba/)
  assert.match((await askAvatar('Vad har ebba lärt dig?')).reply.avatar,/bröstbenspark/)
  assert.match((await askAvatar('Vad vet du om de andra avatarerna?')).reply.avatar,/Ebba/)
  assert.doesNotMatch((await askAvatar('Vem lärde dig voltvändning?')).reply.avatar,/Ebba/)
  assert.doesNotMatch((await askAvatar('Vad vet du om Nobody?')).reply.avatar,/Ebba|Nobody/)
  assert.doesNotMatch((await askAvatar('Vad är Ebbas favoritmat?')).reply.avatar,/pannkak|pizza/i)
  assert.equal(mock.requests.length,0)
  mock.lessons['breaststroke/kick'].uses=[{},{},{}]
  mock.room.events=[]
  assert.match((await askAvatar('Vad visade Ebba mig?')).reply.avatar,/Bonuspassen är slut/)
  await play({...message,history:[{target:'avatar',question,reply:answer.reply}]})
  assert.equal(mock.requests.length,1)
  assert.deepEqual(JSON.parse(mock.requests[0].input).historik,[])
  assert.doesNotMatch(JSON.stringify([mock.requests,mock.usage,mock.audit]),/Ebba|40000000-|Private transcript|Nobody|Secret exchange|picks/)
})

test('Avatar answers only with actually shared favorites and excludes peer preferences from AI requests',async t=>{
  const mock=fixture(t)
  await toggle()
  const {me,peer,config,pair}=withPeers(mock)
  const {changeFavorites,shareFavorites}=await import('../server/legends-favorites.js')
  mock.room=changeFavorites(mock.room,peer,{food:'pannkakor',hobby:'spela gitarr'})
  assert.doesNotMatch(JSON.stringify(await play(notebook)),/pannkakor|gitarr/)
  const event={id:'scene',pair:[peer,me],status:'ready',skills:[null,null],lines:Array(4).fill('Secret exchange'),topic:1}
  mock.room.events=[event]
  mock.room=shareFavorites(mock.room,event)
  const result=await askAvatar('Vad är Ebbas favoritmat?')
  assert.equal(result.local,true)
  assert.match(result.reply.avatar,/Ebbas avatar älskar pannkakor/)
  assert.match((await askAvatar('Vad gillar Ebba?')).reply.avatar,/pannkakor/)
  assert.match((await askAvatar('Vad vet du om Ebba?')).reply.avatar,/pannkakor/)
  assert.doesNotMatch((await askAvatar('Vad har Ebba för hobby?')).reply.avatar,/gitarr|pannkakor/)
  assert.doesNotMatch(JSON.stringify(await play(notebook)),/gitarr|Secret exchange|40000000-/)
  assert.equal(mock.requests.length,0)
  await play(message)
  assert.doesNotMatch(JSON.stringify(mock.requests),/pannkakor|gitarr|Ebba|Secret exchange/)
  mock.room.config=gameId
  assert.doesNotMatch(JSON.stringify(await play(notebook)),/pannkakor|gitarr/)
  mock.room.config=config
  mock.roomPlayers[1].profiles.assistant_enabled=false
  assert.doesNotMatch(JSON.stringify(await play(notebook)),/pannkakor|gitarr|Ebba/)
  for(const question of ['Vad älskar Ebba?','Vad har Ebba för favoritmat?','Vad är Ebbas favoritmat?']){
    const answer=await askAvatar(question)
    assert.equal(answer.local,true)
    assert.doesNotMatch(answer.reply.avatar,/pannkakor|gitarr|Ebba/)
  }
})

test('A removed, hidden or disabled peer is anonymised on the next question without losing the technique',async t=>{
  const mock=fixture(t)
  await toggle()
  const {me,extra}=withPeers(mock)
  assert.equal((await play(notebook)).friends[0].name,'Ebba')
  const room=mock.room
  for(const patch of [{enabled:false},{allowed:[me,extra]},{betaAcross:false}]){
    mock.room={...room,...patch}
    const book=await play(notebook)
    assert.deepEqual(book.friends,[])
    assert.equal(book.lessons[0].peer,undefined)
    assert.match((await askAvatar('Vem lärde dig bröstbenspark?')).reply.avatar,/En klubbkompis/)
    assert.doesNotMatch((await askAvatar('Vad vet du om Ebba?')).reply.avatar,/Ebba|bröstbenspark/)
    assert.doesNotMatch((await askAvatar('Vad har ebba lärt dig?')).reply.avatar,/Ebba|bröstbenspark/)
    assert.doesNotMatch((await askAvatar('Berätta lite om Simon!')).reply.avatar,/Simon|bröstbenspark/)
  }
  mock.room=room
  mock.roomPlayers[1].profiles.assistant_enabled=false
  assert.deepEqual((await play(notebook)).friends,[])
  mock.roomPlayers[1].profiles.assistant_enabled=true
  mock.beta.profileIds=[mine,extra]
  assert.deepEqual((await play(notebook)).friends,[])
  mock.me=other
  await assert.rejects(play(notebook,other),{status:403})
  assert.equal(mock.requests.length,0)
})

const page=topic=>({...notebook,mode:'career',topic})
test('PBs use the current swimmer, respect competition access, stay separate by course and never enter AI history',async t=>{
  const mock=fixture(t)
  const {revision}=await toggle()
  await play({...notebook,mode:'save',revision,facts:{firstStroke:'fjäril',dream:'ta guld'}})
  assert.match((await askAvatar('Vad var mitt första favoritsimsätt?')).reply.avatar,/fjäril/)
  assert.match((await askAvatar('Vad drömmer du om?')).reply.avatar,/ta guld/)
  const row={event:'100 m Breaststroke',pool:'25 M',result_time:6934,result_date:'2025-01-01',source:'tempus'}
  mock.real=[row,{...row,result_time:7100},{...row,result_time:4000,swim_time:'DSQ'},
    {...row,event:'4×100 m bröstsim',result_time:3000},
    {...row,result_time:7345,pool:'långbana',source:'manual',result_date:null,result_year:2024}]
  mock.tests={'25-100-breaststroke':{best:{total:7789,date:'2025-05-01',ghost:'Secret'}}}
  mock.tour={'25-100-breaststroke':{best:{total:7654,date:'2025-02-01',award:{place:3}}}}
  const minePB=await askAvatar('Vad har jag för PB på 100 bröst?')
  assert.match(minePB.reply.avatar,/1:09,34/)
  assert.match(minePB.reply.avatar,/1:13,45/)
  assert.doesNotMatch(minePB.reply.avatar,/1:16,54/)
  const avatarPB=await askAvatar('Ditt personliga rekord på 100 bröst?')
  assert.match(avatarPB.reply.avatar,/1:16,54/)
  assert.doesNotMatch(avatarPB.reply.avatar,/1:09,34/)
  assert.match((await askAvatar('Vad är mitt PB på 100 bröst i kortbana?')).reply.avatar,/1:09,34/)
  const compare=await askAvatar('Jämför våra PB på 100 bröst')
  assert.match(compare.reply.avatar,/1:09,34.*1:16,54/)
  assert.doesNotMatch(compare.reply.avatar,/1:13,45/)
  assert.match((await askAvatar('Vad har Ebba för PB?')).reply.avatar,/bara visa/)
  assert.match((await askAvatar('Vet du vad Ebba har för PB?')).reply.avatar,/bara visa/)
  assert.match((await askAvatar('Vad är mitt PB på 100 bröst i 50 m-bassäng?')).reply.avatar,/1:13,45/)
  assert.doesNotMatch((await askAvatar('Vad är mitt PB på 100 bröst i 50 m-bassäng?')).reply.avatar,/1:09,34/)
  assert.match((await askAvatar('Hur gick senaste tävlingen?')).reply.avatar,/plats 3/)
  assert.equal((await play(page('real'))).real.length,2)
  assert.doesNotMatch(JSON.stringify(await play(page('game'))),/Secret|6934/)
  assert.equal(mock.requests.length,0)
  assert.equal(mock.usage.length,0)
  await play({...message,history:[{target:'avatar',question:'Vad är mitt PB?',reply:minePB.reply}]})
  assert.doesNotMatch(JSON.stringify([mock.requests,mock.usage,mock.pilot.memory.facts.dream]),/fjäril|1:09,34|1:13,45|1:16,54|6934/)
  mock.competition={scope:'off'}
  const before=mock.reads.filter(r=>r==='competition_results').length
  await assert.rejects(play(page('real')),{status:403})
  await assert.rejects(askAvatar('Vad är mitt riktiga PB?'),{status:403})
  await assert.rejects(play({...page('real'),gameId:other}),{status:409})
  await assert.rejects(play(page('real'),other),{status:403})
  assert.equal(mock.reads.filter(r=>r==='competition_results').length,before)
  assert.equal(mock.requests.length,1)
})

test('Career memories use visible teammates, only races I swam and fresh times without awarding relay points',async t=>{
  const mock=fixture(t)
  await toggle()
  mock.group='junior'
  const ids=[mine,other,owner,gameId]
  mock.club=mine
  mock.teamPlayers=ids.map((club_key,i)=>({club_key,profile_id:club_key,model:initial,
    profiles:{training_group:'junior'},nickname:['Jag','Mira','Kim','Lo'][i]}))
  const race={ids,number:2,stroke:'medley',ghost:{name:'Bodens SF',total:36000},date:'2025-06-01',spirit:{leg:0,gain:123},entries:[{total:30012}]}
  mock.teams=[{members:ids,name:'Norrsken',category:'Mixed',stats:{medley:{best:30012},exchanges:{level:4}},results:[race,{...race,ids:ids.slice(1),date:'2025-06-02'}]}]
  mock.boards=[{published:true,teams:[{ids,name:'Blixtarna'}],swims:{}}]
  const teams=await askAvatar('Vilka är dina lagkamrater?')
  assert.match(teams.reply.avatar,/Norrsken.*Mira.*Kim.*Lo.*Blixtarna/)
  assert.match((await askAvatar('Vad är lagets PB?')).reply.avatar,/0,40 s.*Medley 5:00,12/)
  mock.km=[{meet_date:'2025-04-04',status:'finished',pool:50,events:[{stroke:'freestyle',distance:100}],
    heats:[{event:0,done:true,entries:[{id:mine,total:6012,times:[3000,3012],reactions:[45]}]}]}]
  const results=await play(page('races'))
  assert.equal(results.races.length,2)
  assert.doesNotMatch(JSON.stringify(results),/20000000-|entries|reactions|times/)
  assert.match((await askAvatar('Hur gick det i Norrlandscupen?')).reply.avatar,/Bodens SF.*Seger.*5:00,12/)
  assert.match((await askAvatar('Vad är ditt PB på 100 fritt?')).reply.avatar,/1:00,12/)
  assert.match((await askAvatar('Hur gick det mot Boden?')).reply.avatar,/Bodens SF.*Jag fick extra fart.*1,23 s/)
  assert.match((await askAvatar('Hur gick det mot Umeå?')).reply.avatar,/inget sådant lopp/)
  mock.teamPlayers.pop()
  assert.doesNotMatch(JSON.stringify(await play(page('teams'))),/Lo|20000000-/)
  assert.doesNotMatch(JSON.stringify(await play(page('races'))),/Bodens/)
  assert.equal(mock.requests.length,0)
})
