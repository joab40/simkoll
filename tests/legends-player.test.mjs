import { defaultGym } from '../shared/legends-gym.js'
import { defaultLevels,levelAt } from '../shared/legends-levels.js'
import { coachPlan } from '../shared/legends-coach-plan.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { stations } from '../shared/legends-training.js'
import { acceptSnack,machineOffer } from '../server/legends-card-actions.js'
import { defaultSpecial,parts,strokeTotals } from '../shared/legends-special.js'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { defaultShop,product } from '../shared/legends-shop.js'
import { defaultTechniques } from '../shared/legends-technique.js'
import { customize, designFor, kitChoice, wearProduct } from '../shared/legends-outfit.js'
import { swimClub,swimClubs } from '../shared/legends-swim-clubs.js'
import { capName,capColor } from '../src/legends-graphics/caps.js'
import { appearanceKeys, playerCategory, avatarCategory, avatarOrder, relayTeam, favoriteStrokes, saveOutfit, wearOutfit, initial, options, presets, validPlayerModel, nicknameForPlayer } from '../shared/legends-player.js'
import { characterTraits } from '../src/legends-graphics/identity.js'
import { wearsJammers } from '../src/legends-graphics/portrait.js'

const a = '10000000-0000-4000-8000-111111111111'
const b = '20000000-0000-4000-8000-111111111111'
const create = { action:'save-avatar', nickname:' Nami ', model:{...initial,...presets[2], style:3, cap:12, face:{v:1,jaw:3,mole:true}}, revision:0 }

test('Snack prices cover the exact gap to five, including weekly earnings. The limit lasts 168 hours across a week change',()=>{
  const now=Date.parse('2026-03-22T22:59:00Z')
  const quick={day:'2026-03-22',feed:0,revision:8}
  const wallet={points:25,revision:8,week:Object.fromEntries(stations.map(({id})=>[id,{earned:0}]))}
  for(const energy of [0,1,2,3,4,5,50]){
    wallet.week[stations[0].id].earned=Math.min(energy,2)
    wallet.state={reserve:{shared:Math.max(0,energy-2)}}
    const offer={quick,wallet}
    const quote=machineOffer(offer,now)
    assert.equal(quote.energy,energy)
    assert.equal(quote.refill,Math.max(0,5-energy))
    assert.equal(quote.price,Math.max(0,5-energy)*5)
    assert.equal(quote.reason,energy>=5?'full':null)
    if(energy>=5)continue
    const {next}=acceptSnack(offer,{...quick,action:'snack-buy',item:'banana',price:quote.price,energy:quote.refill},now)
    assert.equal(machineOffer({quick,wallet:{...wallet,state:next}},now).energy,5)
    const spent={quick:{...quick,day:'2026-03-30'},wallet:{...wallet,state:{...next,reserve:{shared:0},spent:{shared:2}}}}
    assert.equal(machineOffer(spent,now+168*3600000-1).reason,'wait')
    assert.equal(machineOffer(spent,now+168*3600000).nextPurchase,undefined)
  }
})

test('Each original figure keeps its category and swimwear through styling',()=>{
  for(const [avatar,category] of ['Dam','Herr','Dam','Herr','Herr'].entries()){
    assert.equal(avatarCategory(avatar),category)
    assert.equal(playerCategory({avatar}),category)
    for(const suffix of ['','-junior','-senior'])assert.equal(playerCategory({avatar,raceClass:category+suffix}),category)
    assert.equal(characterTraits(avatar).onePiece,category==='Dam')
    for(const suit of options.suit.keys()){
      assert.equal(wearsJammers({...initial,avatar,suit,hair:2}),category==='Herr')
    }
  }
})

test('All five base swimmers preserve existing IDs and lead a four-leg relay',()=>{
  assert.deepEqual(options.avatar,['Nova','Jon','Lisa','Max','Dave'])
  const members=presets.map(preset=>({...initial,...preset}))
  assert.deepEqual(avatarOrder.map(id=>options.avatar[id]),['Nova','Max','Lisa','Jon','Dave'])
  for (const swimmer of members) {
    for(const hair of options.hair.keys()){
      const player={...swimmer,hair,cap:0}
      assert.ok(validPlayerModel(player))
      const lineup=relayTeam(members,player)
      assert.equal(lineup.length,4)
      assert.equal(lineup[0],player)
      assert.equal(new Set(lineup.map(m=>m.avatar)).size,4)
    }
  }
})

test('Legacy players start at M and changing outfits keeps the selected size and body type',()=>{
  assert.ok(validPlayerModel(initial))
  assert.equal(options.size[kitChoice(initial,'size')],'M')
  const saved=saveOutfit(initial,0)
  for(const size of options.size.keys()){
    const player=wearOutfit({...saved,size,build:1},0)
    assert.ok(validPlayerModel(player))
    assert.equal(kitChoice(player,'size'),size)
    assert.equal(player.build,1)
  }
  for(const size of [-1,5,0.5,'1',null,undefined,false])assert.equal(validPlayerModel({...initial,size}),false)
})

test('Avatar affiliation is optional, validated and independent of saved clothing and game groups',()=>{
  assert.equal(swimClub(initial.swimClub),swimClubs.sss)
  assert.equal(capName(14),'Sundsvall 1871')
  const saved=saveOutfit({...initial,cap:14,swimClub:'sss'},2)
  for(const [id,club] of Object.entries(swimClubs)){
    const updated=wearOutfit({...saved,swimClub:id,cap:5},2)
    assert.ok(validPlayerModel(updated))
    assert.equal(updated.swimClub,id)
    assert.equal(capColor(updated.cap,id),club.ink)
    assert.equal(capColor(5,id),capColor(5))
    assert.equal(capName(5,id),capName(5))
    assert.equal(swimClub(id),club)
  }
  for(const swimClub of ['constructor','__proto__','junior','',null,false,1,['sss'],{club_group:'other'}]){
    assert.equal(validPlayerModel({...initial,swimClub}),false)
  }
})

test('Personal details survive every outfit and fit inside the account model limit',()=>{
  assert.deepEqual(options.hair.slice(0,4),['Knut','Kort','Lockigt','Långt'])
  const details={size:4,hands:0,arms:1,thighs:3,belly:4,beard:5,hair:9}
  for(const preset of presets){
    const model={...initial,...preset,...details,cap:14,favoriteStroke:'breaststroke',
      design:{...designFor(preset),print:'graphite'}}
    let saved=model
    for(const slot of [0,1,2])saved=saveOutfit(saved,slot)
    assert.ok(validPlayerModel(saved))
    const jsonb=JSON.stringify(saved).replaceAll(',',', ').replaceAll(':',': ')
    assert.ok(Buffer.byteLength(jsonb)<2048)
    for(const slot of [0,1,2]){
      const worn=wearOutfit({...saved,cap:0,belly:0,hair:8,beard:1},slot)
      assert.deepEqual(worn,{...saved,belly:0,hair:8,beard:1})
    }
  }
})

test('Only known drawable swimmer choices and short nicknames can be saved', () => {
  for (const preset of presets) assert.ok(validPlayerModel({...initial,...preset}))
  for (const key of [...Object.keys(initial),...appearanceKeys]) {
    assert.ok(validPlayerModel({...initial,[key]:options[key].length - 1}))
    for (const value of [-1,options[key].length,0.5,'1',undefined,null]) {
      assert.equal(validPlayerModel({...initial,[key]:value}),false)
    }
  }
  assert.equal(validPlayerModel({...initial,credits:300}),false)
  assert.equal(validPlayerModel({avatar:1}),false)
  for(const favoriteStroke of favoriteStrokes) assert.ok(validPlayerModel({...initial,favoriteStroke}))
  for(const favoriteStroke of ['__proto__','invalid',-1,null,false,[],{},'']) {
    assert.equal(validPlayerModel({...initial,favoriteStroke}),false)
  }
  assert.equal(validPlayerModel({...initial,favoriteStroke:'medley',bonus:99}),false)
  assert.equal(nicknameForPlayer('  Åska-7 '),'Åska-7')
  for (const value of [null, 8, '', '   ', '<img>', 'a'.repeat(17), 'Nami\nHej']) assert.equal(nicknameForPlayer(value),null)
})

test('Swimmer API isolates accounts, checks invitations on every write and protects newer saves',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-16T10:00:00Z')})
  process.env.SUPABASE_URL='https://player.invalid'
  process.env.SUPABASE_SECRET_KEY='player-fixture'
  process.env.COACH_SESSION_SECRET='legends'
  process.env.SIMKOLL_SWIMMER_CODE='swim'
  const {default:handler}=await import('../api/points.js')
  const {createCoachToken}=await import('../server/coach-auth.js')
  const coach=createCoachToken({id:a,role:'head_coach'})
  const assistant=createCoachToken({id:b,role:'coach'})
  let granted=false, currentGameId, group='junior'
  let enabled=true,active=true,invites=[a,b],betaGroup=null,unavailable=false,accesses=0
  const playerReads=[],published=[],goalEvents=[],personalGoals=[]
  const bonusRules={...defaultEnergyRules,daily:6,planning:12}
  let energyDown=false,logged=false
  const bonusQueries=[]
  let profile=a,testProfile=false,terms=true
  const {stockholmDate}=await import('../server/profile-auth.js')
  const {planningMonday}=await import('../shared/weekly-planning.js')
  const today=stockholmDate(),monday=planningMonday(today)
  const rows=new Map(), audits=[]
  const peers=[],duelMeets=[]
  const challengeId=crypto.randomUUID()
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    if(table==='audit_logs'){
      audits.push(JSON.parse(options.body))
      return new Response(null,{status:201})
    }
    if(table==='app_settings')return Response.json(enabled?[
      {setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior']}},
      {setting_key:'swim_legends_beta',setting_value:{groupId:betaGroup,profileIds:invites}},
      ...published.filter(row=>row.setting_key!=='swim_legends_records'||url.searchParams.get('setting_key').includes(row.setting_key)),
    ]:[])
    if(table==='coach_accounts')return Response.json([{id:url.searchParams.get('id').slice(3),navigation_assignment:{coach:{legends:granted}}}])
    if(table==='profiles' && url.searchParams.get('id')?.startsWith('in.')){
      for (const [key,value] of Object.entries({active:'eq.true',approval_status:'eq.approved',is_test_profile:'eq.false',terms_accepted_at:'not.is.null'})){
        assert.equal(url.searchParams.get(key),value)
      }
      const id=url.searchParams.get('id').slice(4,-1)
      return Response.json(terms && !testProfile && [a,b].includes(id)?[{id,training_group:group}]:[])
    }
    if(table==='profile_sessions')return Response.json([{profile_id:profile}])
    if(table==='profiles')return Response.json([{id:profile,training_group:'junior',is_test_profile:testProfile,terms_accepted_at:terms?'2026-01-01':null}])
    if(table==='training_groups')return Response.json(active?[{id:'junior'}]:[])
    if(table==='swim_legends_goal_events'||table==='development_goals'){
      assert.equal(url.searchParams.get('profile_id'),'eq.'+profile)
      assert.doesNotMatch(url.searchParams.get('select'),/description|media|content|\*/)
      if(table==='development_goals')assert.equal(url.searchParams.get('archived_at'),'is.null')
      return Response.json(table==='development_goals'?personalGoals:goalEvents)
    }
    if(table==='swim_legends_energy_weeks'){
      const input=JSON.parse(options.body)
      bonusQueries.push(input)
      if(energyDown)return new Response(null,{status:503})
      return Response.json([{week_start:monday,rules:bonusRules,planning:true,diary:logged,reflection:false,quiz:false,
        recovery:false,daily_energy:input.p_daily_from<=today?6:0}])
    }
    if(table==='reward_point_totals'){
      assert.deepEqual(JSON.parse(options.body),{p_profile_ids:[profile]})
      return Response.json({[profile]:1000})
    }
    if(['responses','daily_workouts','training_plans'].includes(table)){
      const date={responses:'activity_date',daily_workouts:'workout_date',training_plans:'plan_date'}[table]
      assert.equal(url.searchParams.get(date),'in.('+today+')')
      assert.doesNotMatch(url.searchParams.get('select'),/comment|feeling|body|note/)
      if(table==='responses')assert.equal(url.searchParams.get('profile_id'),'eq.'+profile)
      return Response.json(table==='daily_workouts'?[{id:'one',focus:'sprint',workout_date:today,target_groups:['junior']}]:[])
    }
    if(table==='planning_week_types'){
      assert.equal(url.searchParams.get('group_id'),'eq.junior')
      assert.equal(url.searchParams.get('week_type'),'eq.rest')
      return Response.json([])
    }
    if(['season_swim_goals','personal_training_sessions','cross_training_goals'].includes(table)){
      assert.equal(url.searchParams.get('profile_id'),'eq.'+profile)
      if(table==='personal_training_sessions'){
        assert.deepEqual(url.searchParams.getAll('session_date'),['gte.'+monday,'lte.'+today])
        return Response.json(['swim','strength','dryland'].map(activity_type=>({id:activity_type,
          source:activity_type==='strength'?'program':'manual',activity_type,session_date:today})))
      }
      return Response.json([{start_date:monday,active:true,target_sessions_per_week:4,strength_sessions_per_week:3,dryland_sessions_per_week:2}])
    }
    if(table==='swim_legends_championships'){
      if(url.searchParams.has('events')){
        assert.equal(url.searchParams.get('pool'),'eq.25')
        assert.equal(url.searchParams.get('group_ids'),'ov.{junior}')
        assert.equal(url.searchParams.get('events'),'cs.[{"distance":50,"stroke":"freestyle"}]')
        return Response.json(duelMeets)
      }
      const owner=rows.get(profile).club_key
      assert.equal(url.searchParams.get('heats'),'cs.'+JSON.stringify([{done:true,entries:[{id:owner}]}]))
      const entry={id:owner,total:3150,times:[1530,1620],reactions:[83]}
      return Response.json([{status:'finished',pool:25,meet_date:today,events:[{stroke:'freestyle',distance:50,relay:false}],
        heats:[{event:0,done:true,entries:[{...entry,id:'another-swimmer'},entry]}]}])
    }
    if(table==='swim_legends_challenges'){
      const q=url.searchParams
      assert.equal(q.get('id'),'eq.'+challengeId)
      assert.equal(q.get('sender'),'eq.'+peers[0].club_key)
      assert.equal(q.get('recipient'),'eq.'+rows.get(profile).club_key)
      assert.equal(q.get('status'),'eq.pending')
      return Response.json([{stroke:'freestyle',distance:50,pool:25,
        clock:{times:[1400,1500],reactions:[68],total:2900}}])
    }
    assert.equal(table,'swim_legends_players')
    if(url.searchParams.get('select')?.includes('stars:training_state->huntTeam')){
      assert.equal(url.searchParams.get('club_group'),'eq.junior')
      return Response.json([
        {profile_id:a,profiles:{training_group:'junior'},stars:rows.get(a).training_state.huntTeam},
        {profile_id:b,profiles:{training_group:'junior'},stars:[{group:'junior',week:monday,stars:3}]},
      ])
    }
    if(url.searchParams.has('club_duels')&&!url.searchParams.has('profile_id')){
      assert.equal(url.searchParams.get('club_group'),'eq.junior')
      assert.equal(url.searchParams.get('club_duels'),'eq.true')
      assert.equal(url.searchParams.get('profiles.active'),'eq.true')
      assert.equal(url.searchParams.get('profiles.approval_status'),'eq.approved')
      assert.equal(url.searchParams.get('profiles.is_test_profile'),'eq.false')
      assert.equal(url.searchParams.get('profiles.terms_accepted_at'),'not.is.null')
      const projection=url.searchParams.get('select')
      if(url.searchParams.get('club_key')?.startsWith('in.(')){
        assert.doesNotMatch(projection,/trial_state|training_state/)
        return Response.json(peers)
      }
      assert.ok(projection.includes('test:trial_state->tests->"25-50-freestyle"->best'))
      assert.ok(projection.includes('tour:trial_state->tourBook->"25-50-freestyle"->best'))
      assert.doesNotMatch(projection,/training_state|recent|ledger/)
      return Response.json(peers)
    }
    accesses++
    if(!options.method||options.method==='GET')playerReads.push(url.searchParams.get('select'))
    if(unavailable)return Response.json({code:'42P01'},{status:404})
    const data=options.body && JSON.parse(options.body)
    const current=rows.get(profile)
    const gameFilter=url.searchParams.get('training_state->>gameId')
    if(options.method==='POST') {
      assert.equal(data.profile_id,profile)
      if(current)return Response.json({code:'23505'},{status:409})
      rows.set(profile,{...data,first_start:false,first_relay:false,training_since:monday,training_revision:0,
        trial_revision:0,trial_state:{},club_key:crypto.randomUUID()})
    } else {
      assert.equal(url.searchParams.get('profile_id'),'eq.'+profile)
      if(url.searchParams.has('club_group')){
        if(url.searchParams.get('club_group')!=='eq.'+current?.club_group||
          url.searchParams.get('club_key')!=='eq.'+current?.club_key)return Response.json([])
        if(options.method==='PATCH'){
          if(url.searchParams.get('revision')!=='eq.'+current.revision)return Response.json([])
          if(data.club_stats&&url.searchParams.get('club_stats')!==(current.club_stats?'eq.'+JSON.stringify(current.club_stats):'is.null'))return Response.json([])
        }
      }
      if(gameFilter || ['PATCH','DELETE'].includes(options.method)){
        const key=current?.training_state.gameId
        if(gameFilter!==(key?'eq.'+key:'is.null'))return Response.json([])
      }
      if(options.method==='DELETE'){
        assert.equal(options.headers.Prefer,'return=representation')
        assert.equal(url.searchParams.get('select'),'profile_id')
        if(!current || ['revision','training_revision','first_start','first_relay'].some(k=>url.searchParams.get(k)!=='eq.'+current[k]))return Response.json([])
        rows.delete(profile)
        return Response.json([{profile_id:profile}])
      }
      if(options.method==='PATCH') {
        if(!current || (data.model && url.searchParams.get('revision')!=='eq.'+current.revision))return Response.json([])
        if(data.trial_state){
          assert.equal(url.searchParams.get('club_key'),'eq.'+current.club_key)
          if(url.searchParams.get('trial_revision')!=='eq.'+current.trial_revision)return Response.json([])
          if(data.trial_state.active){
            if(data.trial_state.active.challengeId)assert.equal(url.searchParams.get('club_duels'),'eq.true')
            if(peers.length)assert.equal(url.searchParams.get('club_group'),'eq.'+current.club_group)
            assert.equal(url.searchParams.get('training_revision'),'eq.'+current.training_revision)
            assert.equal(url.searchParams.get('revision'),'eq.'+current.revision)
          }
        }
        if(data.training_state && url.searchParams.get('training_revision')!=='eq.'+current.training_revision)return Response.json([])
        if(url.searchParams.has('first_relay') && ['revision','first_start','first_relay'].some(k=>url.searchParams.get(k)!=='eq.'+current[k]))return Response.json([])
        rows.set(profile,{...current,...data})
      }
    }
    const row=rows.get(profile)
    const select=url.searchParams.get('select')
    return Response.json(row?[{...row,
      tour_ledger:select?.includes('tour_ledger:trial_state->ledger')?row.trial_state.ledger:undefined,
      social:select?.includes('social:training_state->socialStarts')?row.training_state.socialStarts:undefined,
      goal_count:select?.includes('goal_count:training_state->goalBonus->>count')?row.training_state.goalBonus?.count:undefined,
      hunt_caps:select?.includes('hunt_caps:training_state->huntCaps')?row.training_state.huntCaps:undefined,
      tests:select?.includes('tests:trial_state->tests')?row.trial_state.tests:undefined,
      practice:select?.includes('practice:training_state->practice')?row.training_state.practice:undefined,
      gymHistory:select?.includes('gymHistory:training_state->gymHistory')?row.training_state.gymHistory:undefined,
      bests:select?.includes('bests:training_state->bests')?row.training_state.bests:undefined,
      owned:select?.includes('owned:training_state->owned')?row.training_state.owned:undefined,
      turn_bonus:select?.includes('turn_bonus:training_state->extras->>turn')?row.training_state.extras?.turn:undefined,
      tech_stats:select?.includes('tech_stats:training_state->techStats')?row.training_state.techStats:undefined,
      gainz:select?.includes('gainz:training_state->gainz')?row.training_state.gainz:undefined,
      gift_coins:row.training_state.giftCoins,gift_energy:row.training_state.giftEnergy,game_id:row.training_state.gameId??null}]:[])
  })
  async function call(body,player=profile,code='swim',cookie='simkoll_session=test',query={}){
    const result={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
    await handler({method:body?'POST':'GET',headers:{cookie,'x-simkoll-code':code},query:{legends:'true',player,...query},body:body && {gameId:currentGameId,...body}},result)
    return result
  }
  const card=(id=profile)=>call(undefined,id,undefined,undefined,{card:'1'})
  assert.equal((await card(b)).code,403)
  assert.equal((await call(create,a,coach)).code,403)
  assert.equal((await call(create,a,'swim','')).code,403)
  assert.equal((await call(create,b)).code,403)
  assert.equal((await call(undefined,b)).code,403)
  terms=false
  assert.equal((await call(create)).code,403)
  terms=true
  testProfile=true
  assert.equal((await call(create)).code,403)
  testProfile=false
  for(const payload of [{revision:-1},{nickname:' '},{model:{...initial,cap:99}},{model:{...initial,xp:100}},
    {model:{...initial,swimClub:'junior'}},{model:{...initial,swimClub:'sss',club_group:'other'}},
    {model:{...initial,face:{v:1,jaw:6}}},{model:{...initial,face:{v:1,coins:900}}},{action:'finish',event:'coins'}]) {
    assert.equal((await call({...create,...payload})).code,400)
  }
  assert.equal(accesses,0)
  assert.deepEqual((await call()).data,{player:null})
  assert.deepEqual((await card()).data,{card:null})
  assert.equal((await call({...create,model:{...create.model,raceClass:'Herr-junior'}})).code,400)
  const saved=(await call({...create,profileId:b,first_start:true})).data.player
  currentGameId=saved.gameId
  assert.match(currentGameId,/^[a-f0-9-]{36}$/)
  assert.deepEqual(saved,{nickname:'Nami',model:{...create.model,raceClass:'Dam'},revision:1,firstStart:false,firstRelay:false,gameId:currentGameId})
  assert.deepEqual((await call()).data.player,saved)
  assert.equal((await call(create)).code,409)
  profile=b
  assert.deepEqual((await call()).data,{player:null})
  assert.equal((await call(create,a)).code,403)
  profile=a
  for(const event of ['start','start','relay']) assert.equal((await call({action:'finish',event})).code,200)
  const update={...create,revision:1,nickname:'Mira',model:{...create.model,swimClub:'agir',size:4,eyes:1,face:{v:1,chin:-4,space:3,dimple:true}}}
  for(const {avatar} of presets){
    if(avatar===saved.model.avatar)continue
    const switched=await call({...update,model:{...update.model,avatar}})
    assert.equal(switched.code,409)
    assert.match(switched.data.error,/Grundfiguren är låst/)
  }
  assert.equal((await call({...update,model:{...update.model,raceClass:'Herr-senior'}})).code,403)
  assert.deepEqual((await call()).data.player.model,saved.model)
  assert.equal((await call(update)).code,200)
  assert.equal((await call(update)).code,409)
  const expected={...saved,model:{...update.model,raceClass:'Dam'},firstStart:true,firstRelay:true,nickname:'Mira',revision:2}
  assert.deepEqual((await call()).data.player,expected)
  const originalPlayer=structuredClone(rows.get(a))
  delete rows.get(a).model.raceClass
  assert.equal((await call({...update,revision:2,model:{...update.model,raceClass:'Herr'}})).code,400)
  rows.get(a).model.raceClass='Herr-senior'
  const legacyEdit=await call({...update,revision:2,model:{...update.model,hair:2}})
  assert.equal(legacyEdit.code,200)
  assert.deepEqual(legacyEdit.data.player.model,{...update.model,hair:2,raceClass:'Herr-senior'})
  rows.set(a,originalPlayer)
  const center=await call({action:'center',profileId:b})
  assert.equal(center.code,200)
  const {areas,coins}=center.data.center
  assert.deepEqual([areas.swim.earned,areas.strength.earned,areas.dryland.earned,coins],[8,11,17,1000])
  const development={action:'development',profileId:b,real:{gym:700},gainz:{rope:800},xp:9000}
  assert.equal((await call(development,b)).code,403)
  assert.equal((await call({...development,gameId:b})).code,409)
  const beforeRead=structuredClone(rows.get(a))
  const progress=(await call(development)).data.development
  assert.deepEqual(progress.now,{real:{gym:11,land:17,sprint:8,distance:0,technique:0},played:{},gearBonus:0})
  assert.equal(progress.areas.swim.earned,8)
  assert.equal(progress.month,null)
  assert.equal(progress.balances,undefined)
  const home=async()=> (await call({...development,home:true,points:8000,coins:9000})).data.development.balances
  assert.deepEqual(await home(),{points:1000,coins:1000,gifts:0,energy:36,earned:36,reserve:0})
  assert.deepEqual(rows.get(a),beforeRead)
  const buy={action:'gear',mode:'rope',tier:1,revision:0,coins:9000}
  assert.equal((await call({...buy,tier:2})).code,400)
  assert.equal((await call({...buy,product:'dryland-4',gainz:{rope:800},points:9000})).code,400)
  assert.equal((await call(buy,b)).code,403)
  const both=await Promise.all([call(buy),call(buy)])
  assert.deepEqual(both.map(r=>r.code).sort(),[200,409])
  assert.equal((await call({action:'center'})).data.center.coins,925)
  const started=await call({action:'round-start',mode:'rope',tier:1,revision:1})
  assert.equal(started.code,200)
  const finish={action:'round-end',roundId:started.data.roundId,moves:Array(10).fill(952),revision:2}
  assert.equal((await call(finish)).code,400)
  rows.get(a).training_state.round.start-=20000
  assert.equal((await call(finish)).data.center.gainz.rope,40)
  assert.equal((await call(finish)).data.center.gainz.rope,40)
  const afterReplay=(await call(development)).data.development
  assert.deepEqual(afterReplay.now.played,{rope:40})
  assert.equal(afterReplay.now.gearBonus,4)
  assert.equal(afterReplay.week.gearBonus,0)
  assert.deepEqual(afterReplay.week.played,{rope:0})
  assert.deepEqual(await home(),{points:1000,coins:940,gifts:0,energy:5,earned:36,reserve:5,levelRewards:{through:2,coins:15,energy:5}})
  assert.deepEqual(rows.get(a).training_state.history.recent,{[monday]:{rope:40}})
  expected.gainz={rope:40}
  assert.deepEqual((await call()).data.player,expected)
  const shoes=await call({action:'gear',product:'shoes-1',revision:3,cost:0})
  assert.equal(shoes.data.center.coins,885)
  assert.equal(shoes.data.center.extras.squat,'shoes-1')
  const remove={action:'equip',product:'shoes-1',remove:true,revision:4}
  assert.equal((await call(remove,b)).code,403)
  assert.deepEqual((await call(remove)).data.center.extras,{})
  assert.equal((await call({...remove,remove:false,revision:5})).data.center.coins,885)
  assert.equal((await call({action:'center'})).data.center.extras.squat,'shoes-1')
  await t.test('a live curve is projected without a write, credits the owner only once and ignores client overrides',async()=>{
    const initial=structuredClone(rows.get(a))
    const custom={...defaultLevels,steps:defaultLevels.steps.map((row,i)=>({...row,xp:(i+1)*10,coins:7,energy:3}))}
    published.push({setting_key:'swim_legends_levels',setting_value:{revision:1,value:custom}})
    try{
      const preview=(await card()).data.card
      assert.deepEqual([preview.xp,preview.level,preview.coins,preview.energy],[36,4,899,11])
      assert.deepEqual(rows.get(a),initial)
      const [first,other]=await Promise.all([home(),call({action:'center',levels:defaultLevels,xp:9000})])
      assert.deepEqual(first.levelRewards,{through:4,coins:29,energy:11})
      assert.deepEqual(other.data.center.levelRewards,first.levelRewards)
      assert.equal(rows.get(a).training_revision,initial.training_revision+1)
      assert.deepEqual(await home(),first)
      published.at(-1).setting_value={revision:2,value:defaultLevels}
      assert.deepEqual(await home(),first)
      published.at(-1).setting_value={revision:3,value:custom}
      assert.deepEqual(await home(),first)
      assert.equal(rows.get(a).training_revision,initial.training_revision+1)
    }finally{
      published.pop()
      rows.set(a,initial)
    }
  })
  await t.test('card training charges only complete exercises and returns actual level awards exactly once',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      rows.get(a).training_state.reserve={shared:82}
      const before=(await card()).data.card
      const {revision,day,coach}=before.quick
      assert.equal(coach.half.energy,40)
      assert.equal(coach.all.energy,80)
      const tap={action:'card-train',size:'half',revision,day,...coach.half}
      assert.equal((await call(tap,b)).code,403)
      for(const invalid of [{energy:1},{gainz:900},{day:'2001-01-01'},{size:'all'},{size:'bad'}]){
        assert.equal((await call({...tap,...invalid})).code,409)
      }
      const attempts=await Promise.all([call(tap),call(tap)])
      assert.deepEqual(attempts.map(r=>r.code).sort(),[200,409])
      const {card:after,result}=attempts.find(r=>r.code===200).data
      assert.equal(result.gainz,coach.half.gainz)
      assert.equal(result.xp,after.xp-before.xp)
      assert.ok(result.xp>0)
      assert.equal(after.level,result.level)
      assert.equal(after.energy,before.energy-result.energy+result.bonusEnergy)
      assert.equal(after.coins,before.coins+result.coins)
      assert.equal(after.quick.revision,revision+1)
      assert.deepEqual((await card()).data.card,after)
      const hold={...tap,size:'all',revision:revision+1,...after.quick.coach.all}
      const full=await call(hold)
      assert.equal(full.code,200)
      assert.equal(full.data.card.energy,after.energy-hold.energy+full.data.result.bonusEnergy)
      assert.deepEqual(full.data.card,(await card()).data.card)
    }finally{rows.set(a,account)}
  })
  await t.test('only published game dialogue reaches the swimmer and it never changes the cost of a card action',async()=>{
    const account=structuredClone(rows.get(a))
    const {quick}=(await card()).data.card
    const value={enabled:true,lines:{snack:[{coach:'Smaklig måltid!',avatar:'Mums!'},{coach:'Klart!',avatar:'Jag sparar en bit.'}]}}
    published.push({setting_key:'swim_legends_dialogue',setting_value:{revision:2,value}})
    try{
      const before=(await card()).data.card
      assert.deepEqual(before.dialogue,value)
      assert.deepEqual(before.quick,quick)
      assert.ok(before.quick.hint.label)
      const {day,revision,feed}=quick
      const {data}=await call({action:'card-feed',day,revision,energy:feed,dialogue:{enabled:false,lines:{}}})
      assert.deepEqual(data.card.dialogue,value)
      assert.equal(data.card.energy,before.energy+feed)
      const train=await call({action:'card-train',size:'all',day,revision:revision+1,...data.card.quick.coach.all})
      assert.deepEqual(train.data.card.dialogue,value)
      published.at(-1).setting_value.value={enabled:false,lines:{}}
      assert.equal((await card()).data.card.dialogue.enabled,false)
      published.at(-1).setting_value.value={enabled:true,lines:{unknown:[]}}
      assert.equal((await card()).data.card.dialogue,undefined)
    }finally{
      published.pop()
      rows.set(a,account)
    }
  })
  await t.test('a daily snack is a private, server-priced grant that survives training and reloads',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      rows.get(a).training_state.reserve={shared:2}
      const before=(await card()).data.card
      const {revision,day,feed,coach}=before.quick
      assert.equal(feed,5)
      assert.deepEqual(coach,{half:null,all:null})
      const body={action:'card-feed',revision,day,energy:feed}
      assert.equal((await call(body,b)).code,403)
      assert.equal((await call({...body,energy:50})).code,409)
      const attempts=await Promise.all([call(body),call(body)])
      assert.deepEqual(attempts.map(r=>r.code).sort(),[200,409])
      const {card:after,result}=attempts.find(r=>r.code===200).data
      assert.equal(after.energy,before.energy+result.energy)
      assert.equal(after.xp,before.xp)
      assert.equal(after.quick.feed,0)
      assert.equal(after.quick.coach.half,null)
      assert.equal(after.quick.coach.all.energy,5)
      assert.equal((await call({...body,revision:after.quick.revision})).code,409)
      assert.deepEqual((await card()).data.card,after)
      const full=await call({action:'card-train',size:'all',day,revision:after.quick.revision,...after.quick.coach.all})
      assert.equal(full.data.card.quick.feed,0)
      assert.equal(full.data.card.myDay.snack,true)
      assert.equal(full.data.card.myDay.coach,1)
      assert.equal(full.data.card.myDay.gainz,(before.myDay?.gainz||0)+full.data.result.gainz)
      assert.deepEqual((await card()).data.card.myDay,full.data.card.myDay)
      rows.get(a).training_state.dayPractice.day='2000-01-01'
      rows.get(a).training_state.snackDay='2000-01-01'
      assert.equal((await card()).data.card.quick.feed,5)
      assert.equal((await card()).data.card.myDay,undefined)
    }finally{rows.set(a,account)}
  })
  await t.test('The club machine uses the same apple, fills only the missing energy and guards every flavour together',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      const open=()=>call({action:'snack-open'})
      rows.get(a).training_state.reserve={shared:2}
      rows.get(a).club_group=null
      assert.equal((await open()).code,403)
      rows.get(a).club_group='junior'
      const initial=(await open()).data.machine
      assert.equal(initial.reason,'apple')
      const free={action:'snack-apple',day:initial.day,revision:initial.revision,energy:5}
      const paid={action:'snack-buy',item:'banana',day:initial.day,revision:initial.revision,energy:3,price:15}
      assert.equal((await call(paid)).code,409)
      const apple=await call(free)
      assert.equal(apple.data.machine.energy,7)
      assert.equal(apple.data.machine.reason,'full')
      assert.equal(apple.data.machine.coins,initial.coins)
      assert.equal((await card()).data.card.quick.feed,0)
      assert.equal((await call(free)).code,409)
      assert.equal((await call({...paid,revision:apple.data.machine.revision})).code,409)
      rows.get(a).training_state.reserve={shared:2}
      const before=(await card()).data.card
      const quote=(await open()).data.machine
      assert.equal(quote.refill,3)
      assert.equal(quote.price,15)
      paid.revision=quote.revision
      for(const change of [{item:'constructor'},{price:0},{energy:6},{day:'2001-01-01'},{revision:0}])
        assert.equal((await call({...paid,...change})).code,409)
      const outcomes=await Promise.all([call(paid),call({...paid,item:'sandwich'})])
      assert.deepEqual(outcomes.map(x=>x.code).sort(),[200,409])
      const {machine,receipt}=outcomes.find(x=>x.code===200).data
      assert.equal(machine.coins,before.coins-15)
      assert.equal(machine.energy,5)
      const after=(await card()).data.card
      assert.equal(after.myDay.purchase,receipt.item)
      assert.deepEqual([after.xp,after.gainz,after.energy,after.coins],[before.xp,before.gainz,5,machine.coins])
      const state=rows.get(a).training_state
      state.reserve={shared:0}
      const cooldown=(await open()).data.machine
      assert.equal(cooldown.reason,'wait')
      const more={...paid,item:'smoothie',price:25,energy:5,revision:machine.revision}
      assert.equal((await call(more)).code,409)
      state.machine.at-=7*86400000-60000
      assert.equal((await call(more)).code,409)
      state.machine.at-=120000
      const cost=state.cost
      state.cost=cost+machine.coins-24
      assert.equal((await open()).data.machine.reason,'coins')
      assert.equal((await call(more)).code,409)
      state.cost=cost
      assert.equal((await call(more)).data.machine.coins,machine.coins-25)
    }finally{rows.set(a,account)}
  })

  await t.test('switching off simulation in the studio cancels outstanding coach offers without disabling food',async()=>{
    const account=structuredClone(rows.get(a))
    rows.get(a).training_state.reserve={shared:30}
    const {day,revision,coach}=(await card()).data.card.quick
    const custom={...defaultGym,progression:{...defaultGym.progression,simulation:false}}
    published.push({setting_key:'swim_legends_gym',setting_value:{revision:1,value:custom}})
    try{
      const {quick}=(await card()).data.card
      assert.equal(quick.coach,undefined)
      assert.equal((await call({action:'card-train',size:'all',day,revision,...coach.all})).code,409)
      assert.equal((await call({action:'card-feed',energy:5,day,revision})).code,200)
    }finally{
      published.pop()
      rows.set(a,account)
    }
  })
  await t.test('a simulated plan charges once and the stored class decides the lift',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      rows.get(a).model.raceClass='Dam-senior'
      rows.get(a).training_state.reserve={shared:50}
      const {center}=(await call({action:'center'})).data
      assert.equal(center.gymProfile,'Dam')
      const body={action:'coach-train',revision:center.revision,focus:'gym',budget:20,stroke:'freestyle',raceClass:'Herr-senior'}
      body.quote=coachPlan(center,body).quote
      assert.equal((await call(body,b)).code,403)
      assert.equal((await call({...body,quote:'changed'})).code,409)
      const responses=await Promise.all([call(body),call(body)])
      assert.deepEqual(responses.map(r=>r.code).sort(),[200,409])
      const saved=responses.find(r=>r.code===200).data
      assert.equal(saved.center.energy,center.energy-20)
      assert.equal(saved.center.strength.deadlift.floor,20)
      assert.equal(saved.center.strength.deadlift.points,65)
      assert.equal(saved.center.gainz.deadlift,5)
      assert.equal((await call({action:'center'})).data.center.energy,saved.center.energy)
      assert.equal(rows.get(a).training_state.gymHistory,undefined)
    }finally{rows.set(a,account)}
  })
  await t.test('a gym PB is private, can be attempted at zero energy and survives a reload',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      rows.get(a).training_state.reserve={shared:0}
      rows.get(a).training_state.strength={squat:{points:600}}
      const start={action:'round-start',mode:'squat',tier:0,limit:0,revision:account.training_revision,squat:{kg:25,pb:true}}
      assert.equal((await call(start,b)).code,403)
      assert.equal((await call({...start,squat:{kg:35,pb:true}})).code,400)
      const {roundId}= (await call(start)).data
      const end={action:'round-end',roundId,revision:start.revision+1,moves:[1540,1540,1540]}
      assert.equal((await call(end)).code,400)
      rows.get(a).training_state.round.start-=9000
      const saved=await call(end)
      assert.equal(saved.data.result.record,true)
      assert.deepEqual((await call(end)).data.result,saved.data.result)
      const {center}= (await call({action:'center'})).data
      assert.equal(center.bests.squat.value,25)
      assert.equal(center.energy,0)
      assert.deepEqual(center.gainz,account.training_state.gainz)
      assert.deepEqual(center.records,account.training_state.records)
    }finally{rows.set(a,account)}
  })
  await t.test('club gym settings apply to the player, with owner-only curves and a stable PB clock',async()=>{
    const account=structuredClone(rows.get(a))
    const custom={...defaultGym,bench:{step:1.25,window:60,gainz:150}}
    rows.get(a).training_state.strength={bench:{points:450}}
    published.push({setting_key:'swim_legends_gym',setting_value:{revision:4,value:custom}})
    try{
      const {center}=(await call({action:'center'})).data
      assert.deepEqual(center.gym,custom)
      const start={action:'round-start',mode:'bench',tier:0,limit:5,revision:center.revision,gym:{kg:11.25,pb:true}}
      const {roundId}=(await call(start)).data
      assert.ok(roundId)
      rows.get(a).training_state.round.start-=9000
      published.at(-1).setting_value={revision:5,value:defaultGym}
      const finish={action:'round-end',roundId,revision:start.revision+1,moves:[1600,1904,1904]}
      const saved=await call(finish)
      assert.equal(saved.data.result.record,false)
      assert.equal(saved.data.result.hits,2)
      const ask={action:'practice-open',gym:true}
      assert.equal((await call(ask,b)).code,403)
      assert.equal((await call({...ask,gameId:b})).code,409)
      const {gym}= (await call(ask)).data
      assert.equal(gym.bench.best,0)
      assert.deepEqual(gym.bench.recent[0].slice(1),[11.25,2,3,true,false])
      assert.equal((await call({action:'practice-open'})).data.gym,undefined)
    }finally{published.pop();rows.set(a,account)}
  })
  await t.test('a game goal is private, revision guarded and costs no energy',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      const {center}=(await call({action:'center'})).data
      const goal={kind:'record',record:'VR',stroke:'breaststroke',distance:50,pool:25}
      const edit={action:'special-direction',revision:center.revision,...goal}
      assert.equal((await call({...edit,distance:1500})).code,400)
      const saved=(await call(edit)).data.center
      assert.equal(saved.energy,center.energy)
      assert.deepEqual(saved.ambition,goal)
      assert.equal((await call(edit)).code,409)
      assert.deepEqual((await call(development)).data.development.now.ambition,goal)
      const {data}=await call({action:'special-direction',revision:saved.revision,kind:'friends'})
      assert.deepEqual(data.center.ambition,{kind:'friends'})
      assert.equal((await card()).data.card.advice.screen,'club')
    }finally{rows.set(a,account)}
  })
  await t.test('a published stroke curve agrees on the avatar card, in training and on the server race clock',async()=>{
    const account=structuredClone(rows.get(a))
    rows.get(a).training_state.special={breaststroke:Object.fromEntries(parts.map(id=>[id,180]))}
    const curve={...defaultSpecial.curve,breaststroke:50}
    published.push({setting_key:'swim_legends_special',setting_value:{revision:1,value:{...defaultSpecial,curve}}})
    try{
      const start=async()=>{
        const {revision}=(await call({action:'trial-open'})).data
        const {active}=(await call({action:'trial-start',stroke:'breaststroke',distance:50,pool:25,
          revision,avatarRevision:account.revision,strokeCurve:defaultSpecial.curve})).data
        return active.base.total
      }
      assert.deepEqual((await call(development)).data.development.strokeCurve,curve)
      assert.deepEqual((await call({action:'center'})).data.center.specialPrices.curve,curve)
      const saving=(await card()).data.card.strokeSavings.breaststroke
      assert.equal(saving,424)
      const trained=await start()
      published.at(-1).setting_value={revision:2,value:{...defaultSpecial,curve:{...curve,breaststroke:0}}}
      assert.equal((await card()).data.card.strokeSavings.breaststroke,0)
      assert.equal(await start()-trained,saving)
    }finally{published.pop();rows.set(a,account)}
  })
  await t.test('abandoning a race and retrying a finish only consume one race of compression',async()=>{
    const account=structuredClone(rows.get(a))
    try {
      const owner=rows.get(a)
      const suit=product('tech-veloce')
      owner.training_state={...owner.training_state,owned:[suit.id]}
      owner.model=wearProduct(owner.model,suit)
      const start={action:'trial-start',stroke:'freestyle',distance:50,pool:25,avatarRevision:owner.revision}
      const abort=await call({...start,revision:owner.trial_revision})
      assert.equal(abort.code,200)
      assert.equal(abort.data.active.tech.left,20)
      const {active,revision}=(await call({...start,revision:abort.data.revision})).data
      assert.equal(active.tech.left,20)
      assert.equal(rows.get(a).training_state.techStats,undefined)
      const finish={action:'trial-finish',revision,id:active.id,simulate:true}
      const [first,retry]=await Promise.all([call(finish),call(finish)])
      assert.equal(first.code,200)
      assert.equal(retry.code,200)
      assert.equal(first.data.result.tech.left,19)
      assert.deepEqual(retry.data.result,first.data.result)
      assert.deepEqual((await call(finish)).data.result,first.data.result)
      assert.equal(rows.get(a).training_state.techStats[suit.id].races,1)
      assert.equal((await call()).data.player.techStats[suit.id].used,1)
      assert.equal(rows.get(a).training_revision,account.training_revision+1)
    } finally {rows.set(a,account)}
  })
  await t.test('test swims are career-private, server timed and saved once even with two devices',async()=>{
    const account=structuredClone(rows.get(a))
    const open={action:'trial-open'}
    const key='25-50-freestyle'
    assert.equal((await call(open,b)).code,403)
    assert.equal((await call({...open,gameId:b})).code,409)
    const page=(await call(open)).data
    assert.equal(playerReads.at(-1),'club_key,trial_revision,trial_state,social:training_state->socialStarts')
    assert.equal(page.book.km[key].best.total,3150)
    assert.doesNotMatch(JSON.stringify(page),/another-swimmer|club_key|profile_id/)
    const start={action:'trial-start',revision:page.revision,avatarRevision:expected.revision,
      stroke:'freestyle',distance:50,pool:25}
    assert.equal((await call({...start,avatarRevision:1})).code,409)
    const before=playerReads.length
    const attempts=await Promise.all([call(start),call(start)])
    assert.equal(playerReads.length-before,2)
    for(const fields of playerReads.slice(before))assert.match(fields,/\btraining_state\b/)
    assert.deepEqual(attempts.map(r=>r.code).sort(),[200,409])
    const {active,revision}=attempts.find(r=>r.code===200).data
    assert.equal(active.ghost.total,3150)
    const send={action:'trial-finish',revision,id:active.id,moves:[140,0],total:1,ghost:{total:1}}
    assert.equal((await call(send)).code,400)
    rows.get(a).trial_state.active.started-=60000
    assert.equal((await call({...send,id:'wrong'})).code,409)
    const saved=await call(send)
    assert.equal(saved.code,200)
    assert.equal(saved.data.result.total,active.base.total-19)
    assert.deepEqual(saved.data.result.moves,[140,0])
    assert.deepEqual(saved.data.result.ghost,page.book.km[key].best)
    assert.deepEqual((await call({...send,moves:[null,null]})).data.result,saved.data.result)
    const updated=(await call(open)).data
    assert.equal(updated.revision,2)
    assert.deepEqual(updated.book.tests[key].recent,[saved.data.result])
    assert.deepEqual(rows.get(a).training_state,account.training_state)
    assert.equal(rows.get(a).training_revision,account.training_revision)
    assert.equal(rows.get(a).revision,account.revision)
  })
  await t.test('a test race locks the published club record for the owner and ignores finish-time edits',async()=>{
    const old=structuredClone(rows.get(a))
    const key='25-50-freestyle',slot=key+'|Dam|KJR'
    const entry={time:'25,68',splits:'12,01',holder:'Private fixture',meet:'',date:''}
    published.push({setting_key:'swim_legends_records',setting_value:{revision:7,value:{[slot]:entry}}})
    try{
      const chase={id:'KJR',category:'Dam',total:2568}
      const start={action:'trial-start',stroke:'freestyle',distance:50,pool:25,
        avatarRevision:old.revision,revision:old.trial_revision}
      assert.equal((await call({...start,chase:{...chase,total:2500}})).code,409)
      const issued=await call({...start,chase:{...chase,times:[1,2567],reactions:[0]}})
      assert.equal(issued.code,200)
      const {active,revision}=issued.data
      assert.deepEqual(active.chase.times,[1201,1367])
      assert.doesNotMatch(JSON.stringify(active),/Private fixture/)
      entry.time='25,12'
      const save={action:'trial-finish',simulate:true,revision,id:active.id,chase:{total:1}}
      const result=(await call(save)).data.result
      assert.deepEqual(result.chase,active.chase)
      assert.deepEqual((await call(save)).data.result,result)
      const {book}= (await call({action:'trial-open'})).data
      assert.deepEqual(book.tests[key].recent[0].chase,active.chase)
      assert.deepEqual(rows.get(a).training_state,old.training_state)
      assert.equal(rows.get(a).training_revision,old.training_revision)
    }finally{published.pop();rows.set(a,old)}
  })
  await t.test('a duel authorizes the opponent twice, shares one game clock and only saves the challenger',async()=>{
    const old=structuredClone(rows.get(a))
    const list={action:'trial-duels',pool:25,stroke:'freestyle',distance:50}
    const id=crypto.randomUUID()
    const race=total=>({times:[1450,total-1450],reactions:[71],total})
    const peer={club_group:'junior',club_key:id,profile_id:b,club_duels:true,profiles:{training_group:'Junior'},
      model:{...saveOutfit({...initial,...presets[4],cap:3},1),cap:5},nickname:'David',
      club_stats:{level:9,skills:{power:93}},test:{...race(2980),moves:[10,99],award:{coins:999},ghost:race(3250)},
      tour:race(3030)}
    try{
      assert.deepEqual((await call(list)).data,{joined:false,people:[]})
      rows.get(a).club_group='junior'
      assert.equal((await call({...list,pool:40})).code,400)
      assert.equal((await call({...list,relay:true})).code,400)
      peers.push(peer,...[{club_duels:false},{club_group:'other'},{profiles:{training_group:'Senior'}},
        {profile_id:crypto.randomUUID()},{club_key:old.club_key},{test:null,tour:null}].map(changes=>
          ({...peer,club_key:crypto.randomUUID(),...changes})))
      const {people}= (await call(list)).data
      assert.equal(people.length,1)
      assert.equal(people[0].id,id)
      assert.equal(people[0].model.cap,3)
      assert.equal(people[0].total,2980)
      assert.doesNotMatch(JSON.stringify(people),/profile_id|outfits|moves|times|reactions|coins|skills|ghost/)
      peer.tour=race(2920)
      assert.equal((await call(list)).data.people[0].total,2920)
      duelMeets.push({pool:25,status:'finished',meet_date:today,events:[list],
        heats:[{event:0,done:true,entries:[{...race(2840),id}]}]})
      assert.equal((await call(list)).data.people[0].total,2840)
      const start={...list,action:'trial-start',avatarRevision:old.revision,revision:old.trial_revision,
        opponentId:id,opponentTotal:2840,opponent:{score:race(100)}}
      assert.equal((await call({...start,opponentId:old.club_key})).code,400)
      assert.equal((await call({...start,opponentId:'bad&filter'})).code,400)
      assert.equal((await call({...start,opponentId:crypto.randomUUID()})).code,409)
      assert.equal((await call({...start,opponentTotal:2980})).code,409)
      peer.club_duels=false
      assert.equal((await call(start)).code,409)
      peer.club_duels=true
      assert.equal(rows.get(a).trial_revision,old.trial_revision)
      const response=await call(start)
      assert.equal(response.code,200)
      const {opponent,active,revision}=response.data
      assert.deepEqual(opponent.score,race(2840))
      assert.notEqual(active.ghost.total,2840)
      assert.doesNotMatch(JSON.stringify(rows.get(a).trial_state),new RegExp(id+'|David|opponent'))
      rows.get(a).trial_state.active.started-=60000
      const result=await call({action:'trial-finish',revision,id:active.id,moves:[140,0],opponent})
      assert.equal(result.code,200)
      assert.equal(result.data.result.total,active.base.total-19)
      assert.deepEqual(result.data.result.ghost,active.ghost)
      assert.deepEqual([result.data.result.duel.energy,result.data.result.duel.xp,result.data.result.duel.gainz],[0,6,10])
      assert.equal(result.data.raceWeek.left,5)
      assert.equal(rows.get(a).training_state.raceCredit.xp,6)
      assert.doesNotMatch(JSON.stringify(rows.get(a).trial_state),new RegExp(id+'|David|opponent'))
      // Invited races use the original PB even when a later KM was faster.
      const invite={...start,challengeId,opponentTotal:2900,revision:result.data.revision}
      assert.equal((await call(invite)).code,409)
      rows.get(a).club_duels=true
      const roster=(await call({...list,includeInvites:true})).data.people
      assert.equal(roster.length,2)
      assert.equal(roster.filter(p=>p.total===null).length,1)
      const invited=await call(invite)
      assert.equal(invited.code,200)
      assert.equal(invited.data.opponent.score.total,2900)
      assert.equal(rows.get(a).trial_state.active.challengeId,challengeId)
      rows.get(a).trial_state.active.started-=60000
      const finish={action:'trial-finish',revision:invited.data.revision,id:invited.data.active.id,moves:[140,0]}
      const saved=await call(finish)
      assert.equal(saved.code,200)
      assert.deepEqual((await call(finish)).data.result,saved.data.result)
      assert.doesNotMatch(JSON.stringify(rows.get(a).trial_state),new RegExp(id+'|David|opponent|challengeId'))
      assert.equal(saved.data.raceWeek.left,4)
      assert.equal(rows.get(a).training_state.raceCredit.xp,12)
      assert.equal(rows.get(a).training_state.raceCredit.gainz,20)
      assert.equal((await call({action:'trial-open'})).data.raceWeek.left,4)
      const afterDuels=rows.get(a).training_state
      let revisionNow=saved.data.revision
      for(let number=3;number<=7;number++){
        const duel=await call({...start,revision:revisionNow,price:{energy:5,gainz:5}})
        assert.equal(duel.code,200)
        assert.equal(duel.data.active.price,undefined)
        const payload={action:'trial-finish',revision:duel.data.revision,id:duel.data.active.id,simulate:true}
        const finish=await call(payload)
        assert.equal(finish.code,200)
        const {result,raceWeek,revision}=finish.data
        assert.equal(result.duel.energy,0)
        assert.equal(result.duel.xp,number<=6?6:0)
        assert.equal(result.duel.gainz,number<=6?10:0)
        assert.equal(raceWeek.left,Math.max(0,6-number))
        assert.deepEqual((await call(payload)).data.result,result)
        revisionNow=revision
      }
      const trained=rows.get(a).training_state
      assert.deepEqual(trained.spent,afterDuels.spent)
      assert.equal(trained.raceCredit.xp,36)
      assert.equal(trained.raceCredit.gainz,60)
      assert.equal((await call({action:'center'})).data.center.raceWeek.left,0)
    }finally{
      peers.length=duelMeets.length=0
      rows.set(a,old)
    }
  })
  await t.test('simulated training charges once on immediate finish and replaying the response cannot earn more',async()=>{
    const old=structuredClone(rows.get(a))
    try{
      rows.get(a).training_state.reserve={shared:20}
      const before=(await call({action:'center'})).data.center
      const {active,revision}=(await call({action:'trial-start',price:{energy:5,gainz:5},avatarRevision:old.revision,
        stroke:'backstroke',distance:50,pool:25,revision:old.trial_revision})).data
      const finish={action:'trial-finish',revision,id:active.id,simulate:true}
      assert.equal((await call({...finish,moves:[120,0]})).code,400)
      const saved=await call(finish)
      assert.equal(saved.code,200)
      assert.ok(saved.data.result.simulated)
      assert.equal(saved.data.center.energy,before.energy-5)
      assert.equal(saved.data.center.special.backstroke.timing,5)
      assert.deepEqual((await call(finish)).data.result,saved.data.result)
      const {book}=(await call({action:'trial-open'})).data
      assert.deepEqual(book.tests[active.key].recent[0],saved.data.result)
      assert.equal(rows.get(a).training_revision,old.training_revision+1)
    }finally{rows.set(a,old)}
  })
  await t.test('optional trial and solo training apply the agreed price once with their results',async()=>{
    const old=structuredClone(rows.get(a))
    try{
      assert.equal((await call({action:'center'})).data.center.energy,5)
      rows.get(a).training_state.reserve={shared:20}
      const before=(await call({action:'center'})).data.center
      const start={action:'trial-start',price:{energy:5,gainz:5},avatarRevision:old.revision,
        stroke:'backstroke',distance:50,pool:25,revision:old.trial_revision}
      assert.equal((await call({...start,price:{energy:1,gainz:25}})).code,409)
      const {active,revision}=(await call(start)).data
      const finish={action:'trial-finish',revision,id:active.id,moves:[230,125]}
      rows.get(a).trial_state.active.started-=60000
      const saved=await call(finish)
      assert.equal(saved.code,200)
      assert.equal(saved.data.center.energy,before.energy-5)
      assert.equal(saved.data.center.special.backstroke.timing,5)
      assert.deepEqual((await call(finish)).data.result,saved.data.result)
      const round={action:'special-start',part:'start',sprint:true,stroke:'backstroke',
        price:start.price,revision:saved.data.center.revision}
      const {roundId}=(await call(round)).data
      assert.ok(roundId)
      rows.get(a).training_state.specialRound.start-=5000
      const attempt={marker:.5,clock:2,id:roundId,training:true,stroke:'backstroke',calm:false,score:1}
      const body={action:'practice-finish',attempt,avatarRevision:old.revision}
      const [once,twice]=await Promise.all([call(body),call(body)])
      for(const response of [once,twice]){
        assert.equal(response.code,200)
        assert.equal(response.data.center.energy,before.energy-10)
        assert.deepEqual(response.data.center.special,{backstroke:{timing:5,start:5}})
      }
      const series=(await call({action:'practice-open'})).data.practice['sprint-backstroke-normal']
      assert.equal(series.count,1)
      assert.ok(Math.abs(series.best-active.base.times[0])<50)
      const failed=(await call({...start,revision:saved.data.revision})).data
      rows.get(a).trial_state.active.started-=60000
      const skipped=await call({...finish,revision:failed.revision,id:failed.active.id,moves:[null,null]})
      assert.ok(skipped.data.result.training.skipped)
      assert.equal((await call({action:'center'})).data.center.energy,before.energy-10)
    }finally{rows.set(a,old)}
  })
  await t.test('a tour race commits the result, prize and Gainz once under both revisions',async()=>{
    const old=structuredClone(rows.get(a))
    try{
      const start={action:'trial-start',meetId:'v27-005',pool:25,stroke:'freestyle',
        distance:50,revision:old.trial_revision,avatarRevision:old.revision}
      assert.equal((await call({...start,pool:50})).code,400)
      assert.equal((await call({...start,today:'2027-01-16',plans:{}})).code,409)
      const plan={action:'trial-plan',revision:start.revision,meetId:start.meetId,events:['50-freestyle']}
      assert.equal((await call({...plan,meetId:'v27-013',today:'2027-01-23'})).code,200)
      plan.revision++
      assert.equal((await call({...start,meetId:'v27-013',revision:plan.revision,today:'2027-01-23'})).code,409)
      assert.equal((await call({...plan,meetId:'v27-098',today:'2027-03-29'})).code,409)
      const registered=await call(plan)
      assert.equal(registered.code,200)
      assert.deepEqual(registered.data.tour.plans[start.meetId].events,plan.events)
      assert.equal((await call(plan)).code,409)
      start.revision=registered.data.revision
      rows.get(a).training_state.reserve={shared:0}
      const before=(await call({action:'center'})).data.center
      assert.equal(before.energy,0)
      const {active,revision}=(await call({...start,rivals:[],award:{coins:1000}})).data
      assert.equal(active.tour.rivals.length,3)
      rows.get(a).trial_state.active.started-=60000
      const payload={action:'trial-finish',revision,id:active.id,moves:[120,0],coins:1000,place:1}
      const responses=await Promise.all([call(payload),call(payload)])
      const saved=responses.find(r=>r.code===200).data
      const award=saved.result.award
      assert.equal(award.place,1+active.tour.rivals.filter(r=>r.total<saved.result.total).length)
      assert.equal(award.coins,[20,10,5,0][award.place-1]+({first:5,pb:10}[award.personal]||0))
      assert.equal(award.xp,6+award.bonus)
      assert.equal((await call(payload)).data.result.id,active.id)
      assert.equal((await call({...start,revision:saved.revision})).code,409)
      const after=(await call({action:'center'})).data.center
      const levelUp=36+award.xp>=60
      assert.equal(after.levelRewards.through,levelUp?3:2)
      assert.equal(after.coins,before.coins+award.coins+(levelUp?25:0))
      assert.equal(after.gainz.launch,(before.gainz.launch||0)+2)
      assert.equal(after.raceXp,award.xp)
      assert.equal(after.raceGainz,10)
      assert.equal(after.energy,before.energy+(levelUp?5:0))
      assert.equal(award.energy,0)
      assert.equal(saved.raceWeek.left,5)
      assert.equal(after.raceWeek.left,5)
      assert.equal(rows.get(a).training_revision,old.training_revision+1)
      const {book}=(await call({action:'trial-open'})).data
      assert.deepEqual(book.ledger[start.meetId],[award])
      const review=(await call({action:'trial-open',tour:true})).data.tour
      assert.equal(review.plans[start.meetId],undefined)
      assert.deepEqual(review.log['v27-005/50-freestyle'].times,saved.result.times)
      assert.equal((await call({action:'trial-goal',revision:saved.revision,season:'2027-1',target:5})).data.tour.targets['2027-1'],5)
      assert.ok(book.km[active.key].recent.some(r=>r.id===active.id))
      assert.deepEqual(book.tests,old.trial_state.tests)
    }finally{rows.set(a,old)}
  })
  const before=accesses
  invites=[]
  for(const payload of [{action:'center'},{action:'trial-open'},buy,finish,remove])assert.equal((await call(payload)).code,403)
  assert.equal((await call()).code,403)
  assert.equal((await call(update)).code,403)
  assert.equal((await call({action:'finish',event:'relay'})).code,403)
  betaGroup='junior'
  active=false
  assert.equal((await call(update)).code,403)
  active=true
  enabled=false
  assert.equal((await call(development)).code,403)
  assert.equal((await call()).code,403)
  assert.equal(accesses,before)
  enabled=true
  unavailable=true
  assert.equal((await call()).code,503)
  unavailable=false
  assert.deepEqual((await call()).data.player,expected)

  async function manage(tester,body,code=coach){
    const result={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
    await handler({method:body?'POST':'GET',headers:{'x-simkoll-code':code},query:{legends:'true',tester},body},result)
    return result
  }

  await t.test('Only assigned coaches can inspect and confirm the current beta game',async()=>{
    const snapshot=(await manage(a)).data.tester
    assert.deepEqual(snapshot,{profileId:a,nickname:'Mira',gameId:currentGameId,revision:2,trainingRevision:6,giftCoins:0,firstStart:true,firstRelay:true})
    const reset={action:'reset-player',confirmed:true,snapshot}
    assert.equal((await call(reset)).code,403)
    assert.equal((await manage(a,undefined,'swim')).code,403)
    assert.equal((await manage(a,reset,'swim')).code,403)
    assert.equal((await manage(a,reset,assistant)).code,403)
    assert.equal((await manage(a,undefined,assistant)).code,403)
    assert.equal((await manage(a,create)).code,400)
    assert.equal((await manage(a,{...reset,confirmed:false})).code,400)
    assert.equal((await manage(b,reset)).code,400)
    assert.equal((await manage(a+'&x',reset)).code,400)
    assert.equal((await manage(a,{...reset,snapshot:{...snapshot,gameId:'bad'}})).code,400)
    for(const delta of [{revision:1},{trainingRevision:5},{firstStart:false},{firstRelay:false},{gameId:null}]){
      assert.equal((await manage(a,{...reset,snapshot:{...snapshot,...delta}})).code,409)
    }
    group='senior'
    assert.equal((await manage(a,reset)).code,400)
    group='junior'
    terms=false
    assert.equal((await manage(a,reset)).code,400)
    terms=true
    active=false
    assert.equal((await manage(a,reset)).code,400)
    active=true
    betaGroup=null
    assert.equal((await manage(a,reset)).code,403)
    invites=[b]
    assert.equal((await manage(a,reset)).code,403)
    invites=[a]
    enabled=false
    assert.equal((await manage(a,reset)).code,403)
    enabled=true
    assert.deepEqual((await call()).data.player,expected)
    rows.set(b,{...rows.get(a),profile_id:b})
    const other=structuredClone(rows.get(b))
    granted=true
    assert.deepEqual((await manage(a,reset,assistant)).data,{reset:true,profileId:a})
    assert.deepEqual(rows.get(b),other)
    assert.equal((await manage(a,reset)).code,409)
    assert.deepEqual(audits,[{event_type:'swim_legends_reset',role:'coach',profile_id:a,status:'success',ip_hash:null,details:{coachAccountId:b}}])
    assert.deepEqual((await manage(a)).data,{tester:null})
    assert.deepEqual((await call()).data,{player:null})
  })

  await t.test('A beta coach can grant spendable coins once per snapshot, without changing points or interrupting a round',async()=>{
    currentGameId=undefined
    const player=(await call(create)).data.player
    currentGameId=player.gameId
    const started=await call({action:'round-start',mode:'rope',tier:0,limit:25,revision:0})
    const snapshot=(await manage(a)).data.tester
    const grant={action:'add-coins',confirmed:true,amount:500,snapshot}
    assert.equal((await manage(a,grant,'swim')).code,403)
    assert.equal((await call(grant)).code,403)
    assert.equal((await manage(a,{...grant,confirmed:false})).code,400)
    assert.equal((await manage(a,{...grant,snapshot:{...snapshot,profileId:b}})).code,400)
    for(const amount of [0,-5,1.5,10001,'500',null]){
      assert.equal((await manage(a,{...grant,amount})).code,400)
    }
    invites=[]
    assert.equal((await manage(a,grant)).code,403)
    invites=[a]
    const results=await Promise.all([manage(a,grant),manage(a,grant)])
    assert.deepEqual(results.map(r=>r.code).sort(),[200,409])
    assert.equal((await manage(a,grant)).code,409)
    assert.equal((await manage(a)).data.tester.giftCoins,500)
    assert.equal(audits.at(-1).event_type,'swim_legends_coins')
    assert.equal(audits.at(-1).details.amount,500)
    const second=await manage(a,{...grant,snapshot:(await manage(a)).data.tester,amount:100})
    assert.equal(second.data.giftCoins,600)
    rows.get(a).training_state.round.start-=20000
    const finish={action:'round-end',roundId:started.data.roundId,moves:Array(10).fill(1094),revision:1}
    const result=await call(finish)
    assert.equal(result.code,200)
    assert.equal(result.data.center.coins,1615)
    assert.equal(result.data.center.points,1000)
    assert.deepEqual(await home(),{points:1000,coins:1615,gifts:600,energy:16,earned:36,reserve:5,levelRewards:{through:2,coins:15,energy:5}})
    const shop=await call({action:'gear',mode:'rope',tier:1,revision:result.data.center.revision,giftCoins:5000})
    assert.equal(shop.data.center.coins,1540)
    assert.deepEqual((await call()).data.player,{...player,gainz:{rope:25}})
    assert.equal((await manage(a,{action:'reset-player',confirmed:true,snapshot})).code,409)
    const updated=(await manage(a)).data.tester
    assert.equal((await manage(a,{action:'reset-player',confirmed:true,snapshot:updated})).code,200)
    assert.equal((await manage(a,grant)).code,409)
  })

  await t.test('Coach credits energy to one invited player outside the club, once per snapshot',async()=>{
    currentGameId=undefined
    const player=(await call(create)).data.player
    currentGameId=player.gameId
    const other=structuredClone(rows.get(b))
    const started=await call({action:'round-start',mode:'rope',tier:0,limit:25,revision:0})
    const snapshot=(await manage(a)).data.tester
    const grant={action:'add-energy',confirmed:true,amount:20,snapshot}
    for(const amount of [0,-5,1.5,1001,'20',null]){
      assert.equal((await manage(a,{...grant,amount})).code,400)
    }
    assert.equal((await manage(a,grant,'swim')).code,403)
    assert.equal((await call(grant)).code,403)
    assert.equal((await manage(a,{...grant,confirmed:false})).code,400)
    assert.equal((await manage(a,{...grant,snapshot:{...snapshot,profileId:b}})).code,400)
    invites=[]
    assert.equal((await manage(a,grant)).code,403)
    invites=[a]
    const responses=await Promise.all([manage(a,grant),manage(a,grant)])
    assert.deepEqual(responses.map(r=>r.code).sort(),[200,409])
    assert.equal(audits.at(-1).event_type,'swim_legends_energy')
    assert.equal(audits.at(-1).details.amount,20)
    const next=(await manage(a)).data.tester
    assert.equal(next.giftEnergy,20)
    assert.equal((await manage(a,{...grant,amount:100,snapshot:next})).data.giftEnergy,120)
    assert.deepEqual(await home(),{points:1000,coins:1000,gifts:0,energy:156,earned:36,reserve:120,giftEnergy:120})
    assert.deepEqual((await call()).data.player,player)
    assert.deepEqual(rows.get(b),other)
    rows.get(a).training_state.round.start-=20000
    const result=await call({action:'round-end',roundId:started.data.roundId,moves:Array(10).fill(1094),revision:1})
    assert.equal(result.code,200)
    assert.equal(result.data.center.energy,136)
    assert.equal(result.data.center.reserve,100)
    const full=await manage(a,{...grant,amount:1000,snapshot:(await manage(a)).data.tester})
    assert.equal(full.data.giftEnergy,1120)
    assert.equal((await home()).energy,1136)
    assert.equal(audits.at(-1).details.amount,1000)
    const updated=(await manage(a)).data.tester
    assert.equal((await manage(a,{action:'reset-player',confirmed:true,snapshot:updated})).code,200)
    assert.equal((await manage(a,grant)).code,409)
  })

  await t.test('Coach player cards require a current membership, guard changes and preserve organic progress',async()=>{
    currentGameId=undefined
    const player=(await call(create)).data.player
    currentGameId=player.gameId
    const row=rows.get(a)
    const member=row.club_key
    const card=async(body,code=coach,extra={})=>{
      const result={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
      await handler({method:body?'POST':'GET',headers:{'x-simkoll-code':code},query:{legends:'true',tester:a,member,group:'junior',...extra},body},result)
      return result
    }
    assert.equal((await card()).code,403)
    row.club_group='junior'
    row.club_stats={level:1,skills:{start:0}}
    granted=false
    assert.equal((await card(null,assistant)).code,403)
    assert.equal((await card(null,'swim')).code,403)
    assert.equal((await card(null,coach,{member:b})).code,403)
    assert.equal((await card(null,coach,{group:'other'})).code,400)
    assert.equal((await card(null,coach,{member:'x&role=admin'})).code,400)
    invites=[b]
    assert.equal((await card()).code,403)
    invites=[a]
    granted=true
    const original=structuredClone(row)
    const priv=await card(null,assistant,{pb:'true'})
    assert.equal((await card(null,assistant,{practice:'true'})).code,403)
    row.club_practice=true
    row.training_state.practice={series:{reaction:{recent:[[1800000000,221,'launch','secret']],count:1,best:221},
      block:{recent:[[1800000000,75,'launch','secret']],count:1,best:75},hidden:{best:10}},receipts:['secret']}
    const practice=await card(null,assistant,{practice:'true'})
    assert.deepEqual(practice.data.practice.results,{reaction:{recent:[[1800000000,221,'launch']],count:1,best:221},
      block:{recent:[[1800000000,75,'launch']],count:1,best:75}})
    assert.equal(practice.data.tests,undefined)
    assert.doesNotMatch(JSON.stringify(practice.data),/secret|training_state|receipts|card|hidden|gameId/)
    assert.equal((await card(null,assistant,{practice:'true',member:b})).code,403)
    assert.equal((await card(null,assistant)).data.practice,undefined)
    assert.equal((await card(null,'swim',{practice:'true'})).code,403)
    delete row.club_practice
    assert.equal((await card(null,assistant,{practice:'true'})).code,403)
    assert.deepEqual(priv.data.tests,[])
    row.club_test_pb=true
    row.trial_state.tests={'25-100-medley':{best:{total:6400,date:'2027-01-18',moves:[189,90,20,88]},recent:[]}}
    const shared=await card(null,assistant,{pb:'true'})
    assert.deepEqual(shared.data.tests,[{key:'25-100-medley',total:6400,date:'2027-01-18',source:'Testlopp'}])
    row.trial_state.tests['25-100-medley'].best.simulated=true
    assert.deepEqual((await card(null,assistant,{pb:'true'})).data.tests,[{...shared.data.tests[0],simulated:true}])
    Object.assign(row,structuredClone(original))
    delete row.club_test_pb
    const opened=await card(null,assistant)
    assert.equal(opened.code,200,JSON.stringify(opened.data))
    const first=opened.data.card
    assert.deepEqual(rows.get(a),original)
    assert.deepEqual([first.coins,first.energy,first.gainz],[1000,36,0])
    assert.equal(Object.keys(first.skills).length,6)
    assert.doesNotMatch(JSON.stringify(first),/training_state|gameId|trial_state|personal_details|sessions|areas|points|outfits|played|real|week/)
    const started=await call({action:'round-start',mode:'rope',tier:0,limit:25,revision:0})
    const snapshot=(await card()).data.card
    const apply={action:'adjust-player',confirmed:true,snapshot,changes:{coins:150,energy:50,skills:{start:86,power:59}}}
    assert.equal((await card({...apply,snapshot:first})).code,409)
    assert.equal((await card({...apply,confirmed:false})).code,400)
    assert.equal((await card({...apply,snapshot:{...snapshot,coins:42}})).code,409)
    assert.equal((await card(apply,'swim')).code,403)
    assert.equal((await call(apply)).code,403)
    for(const bad of [{raceClass:'Herr-junior'},{coins:10001},{energy:-5},{coins:'10'},{energy:0.5},{energy:1001},{skills:{xp:10}},
      {skills:{start:101}},{skills:{power:-1}},{skills:{start:'0'}},{skills:{constructor:1}},{model:initial},{favoriteStroke:'crawl'},{favoriteStroke:null},
      {coins:0,energy:0,skills:{}}]){
      assert.equal((await card({...apply,changes:{...apply.changes,...bad}})).code,400)
    }
    const results=await Promise.all([card(apply),card(apply)])
    assert.deepEqual(results.map(r=>r.code).sort(),[200,409])
    const saved=results.find(r=>r.code===200).data.card
    assert.deepEqual((await card()).data.card,saved)
    assert.deepEqual([saved.energy,saved.coins,saved.xp,saved.gainz],[86,1150,first.xp,0])
    const changed=rows.get(a)
    assert.deepEqual(changed.model,player.model)
    assert.equal(changed.club_stats.skills.start,86)
    assert.equal(changed.club_stats.skills.power,59)
    assert.equal(changed.club_stats.growth,undefined)
    assert.equal(audits.at(-1).event_type,'swim_legends_adjustment')
    assert.equal(audits.at(-1).details.energy,50)
    const balances=await home()
    assert.deepEqual(balances,{points:1000,coins:1150,gifts:150,energy:86,earned:36,reserve:50,giftEnergy:50})
    changed.training_state.round.start-=20000
    const finished=await call({action:'round-end',roundId:started.data.roundId,moves:Array(10).fill(1094),revision:1})
    assert.equal(finished.code,200)
    const after=(await card()).data.card
    assert.deepEqual([after.energy,after.gainz,after.xp],[66,25,first.xp+15])
    const remove={...apply,snapshot:after,changes:{coins:0,energy:0,skills:{start:null,power:null}}}
    rows.get(a).club_group=null
    assert.equal((await card(remove)).code,403)
    rows.get(a).club_group='junior'
    const restored=(await card(remove)).data.card
    assert.equal(restored.skills.start.offset,0)
    assert.equal(rows.get(a).club_stats.skills.start,restored.skills.start.trained)
    assert.equal(rows.get(a).training_state.skillAdjustments,undefined)
    assert.equal(restored.gainz,after.gainz)
    assert.deepEqual((await card()).data.card,restored)
    const specialize={...apply,snapshot:restored,changes:{coins:0,energy:0,skills:{},favoriteStroke:'backstroke'}}
    assert.equal((await card(specialize,'swim')).code,403)
    const changedStroke=(await card(specialize,assistant)).data.card
    assert.equal(changedStroke.revision,restored.revision+1)
    assert.equal((await card(specialize)).code,409)
    assert.deepEqual(rows.get(a).model,{...player.model,favoriteStroke:'backstroke'})
    assert.equal(audits.at(-1).details.favoriteStroke,'backstroke')
    const grant=await card({...apply,snapshot:changedStroke,changes:{coins:0,energy:1000,skills:{}}})
    assert.equal(grant.code,200)
    assert.equal(grant.data.card.energy,changedStroke.energy+1000)
    assert.equal(audits.at(-1).details.energy,1000)
    const reset={action:'reset-player',confirmed:true,snapshot:(await manage(a)).data.tester}
    assert.equal((await manage(a,reset)).code,200)
  })

  await t.test('Legacy saves keep the club and specialty, which can only change through special training',async t=>{
    currentGameId=undefined
    const model={...initial,...presets[4],raceClass:'Herr',swimClub:'njurunda',favoriteStroke:'butterfly',hair:7,beard:1,hands:0,arms:1,thighs:3,belly:4}
    const saved=(await call({...create,model})).data.player
    currentGameId=saved.gameId
    assert.deepEqual((await call()).data.player.model,model)
    await call({action:'finish',event:'start'})
    const change=favoriteStroke=>call({...create,model:{...model,favoriteStroke},revision:1})
    assert.equal((await change('invalid')).code,400)
    assert.equal((await change('medley')).code,403)
    assert.equal((await change('freestyle')).code,403)
    assert.equal((await call({...create,model:{...model,raceClass:'Herr-senior'},revision:1})).code,403)
    const {favoriteStroke,raceClass,swimClub,...legacy}=model
    assert.equal((await call({...create,model:{...legacy,hair:2},revision:1})).code,200)
    assert.equal((await change(favoriteStroke)).code,409)
    const player=(await call()).data.player
    assert.equal(player.model.swimClub,swimClub)
    assert.deepEqual(player.model,{...model,hair:2})
    assert.equal(player.firstStart,true)
    assert.equal(player.gameId,currentGameId)
    const start=await call({action:'round-start',mode:'fifteen',tier:0,limit:25,revision:0})
    const race={action:'round-end',roundId:start.data.roundId,moves:[235,990,2010],revision:1,score:1}
    assert.equal((await call(race)).code,400)
    rows.get(a).training_state.round.start-=10000
    const savedRace=(await call(race)).data
    assert.ok(savedRace.result.score>500)
    const refreshed=(await call({action:'center'})).data.center
    assert.equal(refreshed.bests.fifteen.value,savedRace.result.score)
    assert.equal(refreshed.gainz.fifteen,25)
    assert.equal(refreshed.energy,16)
    assert.deepEqual((await call()).data.player,{...player,gainz:{fifteen:25}})

    await t.test('the specialty and allowance are saved atomically, alongside the existing training and avatar',async t=>{
      const before=structuredClone(rows.get(a))
      t.after(()=>rows.set(a,before))
      const change={action:'special-change',stroke:'backstroke',revision:refreshed.revision,avatarRevision:player.revision}
      assert.equal((await call({...change,avatarRevision:player.revision-1})).code,409)
      assert.equal((await call({...change,revision:0})).code,409)
      assert.equal((await call({...change,stroke:'invalid'})).code,400)
      assert.equal((await call(change,b)).code,403)
      const {code,data}=await call({...change,model:initial,energy:9999,changes:5})
      assert.equal(code,200)
      assert.deepEqual(data.outfit,{model:{...player.model,favoriteStroke:'backstroke'},revision:player.revision+1})
      assert.equal(data.center.favoriteStatus.left,0)
      assert.equal(data.center.energy,refreshed.energy)
      assert.deepEqual(data.center.gainz,refreshed.gainz)
      assert.deepEqual(data.center.bests,refreshed.bests)
      assert.equal((await call()).data.player.model.favoriteStroke,'backstroke')
      assert.equal((await call(change)).code,409)
      assert.equal((await call({...change,stroke:'medley',revision:data.center.revision,avatarRevision:data.outfit.revision})).code,409)
      const open=await call({action:'special-start',part:'start',stroke:'backstroke',price:{energy:5,gainz:5,rate:99},revision:data.center.revision})
      rows.get(a).training_state.specialRound.start-=10000
      const done=await call({action:'special-end',roundId:open.data.roundId,moves:[600,600,600],revision:open.data.center.revision})
      assert.equal(done.data.center.special.backstroke.start,6)
      assert.equal(done.data.result.strokeBonus,1)
      assert.equal(done.data.center.energy,refreshed.energy-5)
      const cardAfter=(await card()).data.card
      assert.equal(cardAfter.strokeGainz.backstroke,6)
      assert.equal(cardAfter.strokeBonusPercent,20)
    })

    await t.test('Private training history includes solo finishes after the first milestone, without awarding currency',async()=>{
      const open={action:'practice-open'}
      const attempt={marker:.5,stroke:'butterfly',calm:false,id:'372e60bb-2450-4451-b0d7-549427d0608c'}
      const finish={action:'practice-finish',attempt,avatarRevision:player.revision,score:1}
      const before=structuredClone(rows.get(a))
      assert.equal((await call(open,b)).code,403)
      assert.equal((await call(finish,b)).code,403)
      assert.equal((await call({...finish,attempt:{...attempt,marker:2}})).code,400)
      assert.equal((await call({...finish,avatarRevision:0})).code,409)
      assert.deepEqual(rows.get(a),before)
      const first=await Promise.all([call(finish),call(finish)])
      for(const saved of first)assert.equal(saved.data.savedAttempt,attempt.id)
      assert.equal(rows.get(a).training_revision,before.training_revision+1)
      const slower={...attempt,marker:.8,id:'901fb975-4050-4734-9f31-cc888ca73ed1'}
      assert.equal((await call({...finish,attempt:slower})).code,200)
      assert.equal((await call(finish)).code,200)
      const {practice}=(await call(open)).data
      assert.deepEqual(Object.keys(practice).sort(),['block','fifteen','reaction','sprint-butterfly-normal'])
      assert.equal(practice.block.best,77)
      assert.equal(practice.fifteen.best,savedRace.result.score)
      assert.equal(practice.reaction.best,235)
      const solo=practice['sprint-butterfly-normal']
      assert.equal(solo.best,1280)
      assert.deepEqual(solo.recent.map(p=>p[1]),[1580,1280])
      assert.equal(rows.get(a).training_revision,before.training_revision+2)
      const {practice:stored,...training}=rows.get(a).training_state
      assert.equal(stored.receipts.length,2)
      assert.equal(training.dayPractice.rounds,before.training_state.dayPractice.rounds+2)
      assert.deepEqual({...training,dayPractice:before.training_state.dayPractice,practice:before.training_state.practice},before.training_state)
      assert.deepEqual(rows.get(a).trial_state,before.trial_state)
      assert.deepEqual((await call()).data.player,{...player,gainz:{fifteen:25}})
    })
    const snapshot=(await manage(a)).data.tester
    assert.equal((await manage(a,{action:'reset-player',confirmed:true,snapshot})).code,200)
  })

  await t.test('A first 25 m finish completes onboarding and keeps a concurrent Academy attempt playable',async()=>{
    currentGameId=undefined
    const swimmer=(await call(create)).data.player
    currentGameId=swimmer.gameId
    const start=(await call({action:'round-start',mode:'glide',tier:0,limit:0,revision:0})).data
    const attempt={marker:.7,stroke:'freestyle',calm:true,id:crypto.randomUUID()}
    const finish={action:'practice-finish',attempt,avatarRevision:swimmer.revision}
    assert.equal((await call(finish)).data.savedAttempt,attempt.id)
    assert.equal((await call()).data.player.firstStart,true)
    rows.get(a).training_state.round.start-=10000
    const glide=await call({action:'round-end',roundId:start.roundId,revision:start.center.revision,moves:[1675]})
    assert.equal(glide.code,200)
    assert.equal(glide.data.result.energy,0)
    const {practice}=(await call({action:'practice-open'})).data
    assert.equal(practice.glide.count,1)
    assert.equal(practice['sprint-freestyle-easy'].count,1)
    const snapshot=(await manage(a)).data.tester
    assert.equal((await manage(a,{action:'reset-player',confirmed:true,snapshot})).code,200)
  })

  await t.test('A fresh game restarts onboarding with the same Simkoll totals and rejects old tabs',async()=>{
    const previous=currentGameId
    currentGameId=undefined
    const fresh=(await call(create)).data.player
    currentGameId=fresh.gameId
    assert.notEqual(currentGameId,previous)
    assert.deepEqual(fresh,{...saved,gameId:currentGameId})
    const {center}=(await call({action:'center'})).data
    assert.equal(center.coins,1000)
    assert.equal(center.energy,36)
    assert.deepEqual(center.owned,[])
    assert.deepEqual(center.gainz,{})
    assert.deepEqual(center.bests,{})
    const snapshot=(await manage(a)).data.tester
    assert.deepEqual((await call({action:'practice-open'})).data.practice,{})
    for(const gameId of [previous,null]){
      assert.equal((await call({action:'practice-open',gameId})).code,409)
      assert.equal((await call({action:'practice-finish',gameId,avatarRevision:1,
        attempt:{id:previous,stroke:'freestyle',calm:false,marker:.5}})).code,409)
      for(const payload of [update,buy,{action:'finish',event:'start'},{action:'center'},development]){
        assert.equal((await call({...payload,gameId})).code,409)
      }
      assert.equal((await manage(a,{action:'reset-player',confirmed:true,snapshot:{...snapshot,gameId}})).code,409)
    }
    assert.deepEqual((await call()).data.player,fresh)
    // Saves from before this feature have no game ID.
    delete rows.get(a).training_state.gameId
    currentGameId=undefined
    assert.equal((await call(update)).code,200)
    betaGroup='junior'
    invites=[]
    const legacy=(await manage(a)).data.tester
    assert.equal(legacy.gameId,null)
    assert.equal((await manage(a,{action:'reset-player',confirmed:true,snapshot:legacy})).code,200)
    assert.deepEqual((await call()).data,{player:null})
  })

  await t.test('A fitting updates the wardrobe and balance together, and a stale fitting charges nothing',async()=>{
    const fresh=(await call(create)).data.player
    currentGameId=fresh.gameId
    const order={action:'gear',product:'swim-1',revision:0,wearRevision:fresh.revision}
    const bought=await call(order)
    assert.equal(bought.code,200)
    assert.equal(bought.data.center.coins,925)
    const {outfit}=bought.data
    assert.equal(outfit.revision,2)
    assert.equal(outfit.model.goggles,4)
    assert.deepEqual((await call()).data.player,{...fresh,...outfit,collection:['swim-1']})
    const cap={...order,product:'cap-1',revision:1}
    assert.equal((await call(cap)).code,409)
    assert.equal((await call({action:'center'})).data.center.coins,925)
    const saved=saveOutfit(customize(outfit.model,{trim:'#124abc',band:1}),2)
    assert.equal((await call({...create,revision:2,model:saved})).code,200)
    const simultaneous=await Promise.all([call({...cap,wearRevision:3}),call({...cap,wearRevision:3})])
    assert.deepEqual(simultaneous.map(result=>result.code).sort(),[200,409])
    const loaded=(await call()).data.player
    assert.equal(loaded.model.cap,9)
    assert.deepEqual(loaded.model.outfits,saved.outfits)
    assert.deepEqual(loaded.collection,['swim-1','cap-1'])
    assert.equal((await call({action:'center'})).data.center.coins,905)
    const editCap={...cap,action:'equip',revision:2,wearRevision:loaded.revision,capPrint:19}
    for(const bad of [{capPrint:9999},{product:'swim-1'},{remove:true},{wearRevision:undefined}]){
      assert.equal((await call({...editCap,...bad})).code,400)
    }
    const restyled=await call(editCap)
    assert.equal(restyled.code,200)
    assert.equal(restyled.data.center.coins,905)
    assert.equal(restyled.data.outfit.model.cap,19)
    assert.deepEqual(restyled.data.center.extras,simultaneous.find(r=>r.code===200).data.center.extras)
    assert.deepEqual((await call()).data.player.model,{...loaded.model,cap:19})
  })

  await t.test('The shop can activate Plus without dressing the swimmer, charging for a switch or stacking bonuses',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      const row=rows.get(a)
      row.model=customize(row.model,{clubTop:'hood',clubBottom:'loose'})
      row.training_state={gameId:currentGameId,shopVersion:2,owned:['watch-2'],extras:{turn:'watch-2'},gainz:{turn:200}}
      const before=(await call()).data.player
      assert.equal(before.turnBonus,'watch-2')
      const order={action:'gear',product:'suit-2',revision:row.training_revision,quotedPrice:product('suit-2').cost}
      const bought=await call(order)
      assert.equal(bought.code,200)
      assert.equal(bought.data.outfit,undefined)
      assert.deepEqual(bought.data.center.extras,{turn:'suit-2'})
      assert.equal(product('suit-2').value,4)
      const loaded=(await call()).data.player
      assert.equal(loaded.turnBonus,'suit-2')
      assert.deepEqual(loaded.collection,['watch-2','suit-2'])
      assert.deepEqual(loaded.model,before.model)
      assert.equal(loaded.revision,before.revision)
      const switched=await call({action:'equip',product:'watch-2',revision:bought.data.center.revision})
      assert.equal(switched.data.center.coins,bought.data.center.coins)
      assert.equal((await call()).data.player.turnBonus,'watch-2')
      assert.deepEqual((await call()).data.player.model,before.model)
    }finally{rows.set(a,account)}
  })

  await t.test('Buying, selecting and removing a race suit keeps Plus, goggles and the everyday hoodie',async()=>{
    const account=structuredClone(rows.get(a))
    try{
      const row=rows.get(a)
      row.model=saveOutfit(customize(row.model,{clubTop:'hood'}),1)
      row.training_state={gameId:currentGameId,shopVersion:2,owned:['suit-2','swim-1'],kits:{swim:1},extras:{turn:'suit-2'}}
      const {revision,model}=(await call()).data.player
      const buy={action:'gear',product:'tech-glide',revision:row.training_revision,quotedPrice:12}
      assert.equal((await call({...buy,avatarLevel:80,xp:9000,training:10000})).code,400)
      row.training_state.gainz={rope:100}
      const bought=await call(buy)
      assert.equal(bought.code,200)
      assert.equal(bought.data.outfit,undefined)
      assert.deepEqual(bought.data.center.extras,{turn:'suit-2'})
      assert.deepEqual(bought.data.center.kits,{swim:1})
      const equip={action:'equip',product:buy.product,wearRevision:revision,revision:bought.data.center.revision}
      assert.equal((await call({...equip,wearRevision:revision+1})).code,409)
      assert.equal((await call({...equip,product:'tech-primo'})).code,400)
      const selected=await call(equip)
      assert.equal(selected.code,200)
      const saved=(await call()).data.player
      assert.equal(saved.turnBonus,'suit-2')
      assert.equal(wearOutfit(saved.model,1).design.print,buy.product)
      assert.equal(validPlayerModel(saved.model),true)
      assert.deepEqual({...saved.model,outfits:model.outfits},model)
      const removed=await call({...equip,remove:true,wearRevision:saved.revision,revision:selected.data.center.revision})
      assert.equal(removed.code,200)
      assert.notEqual(wearOutfit(removed.data.outfit.model,1).design.print,buy.product)
      assert.equal(removed.data.center.coins,bought.data.center.coins)
      assert.deepEqual(removed.data.center.extras,{turn:'suit-2'})
      assert.deepEqual(removed.data.center.kits,{swim:1})
    }finally{rows.set(a,account)}
  })

  await t.test('simultaneous beta logins refund once, then an upgrade and its fitting spend only the difference',async()=>{
    const row=rows.get(a)
    const revision=row.training_revision
    const legacy={gameId:currentGameId,owned:['swim-1','swim-2','cap-1','cap-2'],cost:455,
      giftCoins:50,gainz:{turn:425},kits:{swim:1},extras:{turn:'cap-2'}}
    row.training_state=legacy
    await call(development)
    assert.equal(rows.get(a).training_revision,revision)
    assert.equal((await call({...development,home:true,gameId:b})).code,409)
    const [opening,other]=await Promise.all([home(),call({action:'center'})])
    assert.equal(opening.shopRefund,145)
    assert.equal(opening.coins,825)
    assert.equal(opening.gifts,50)
    assert.equal(other.data.center.coins,825)
    assert.equal(other.data.center.revision,revision+1)
    assert.equal(rows.get(a).training_revision,revision+1)
    assert.deepEqual(rows.get(a).training_state,{...legacy,cost:310,shopVersion:2,shopRefund:145,reserve:{shared:25},levelRewards:{through:5,coins:85,energy:25}})
    assert.deepEqual(await home(),opening)
    const order={action:'gear',product:'swim-3',revision:revision+1,wearRevision:row.revision,quotedPrice:200}
    const results=await Promise.all([call(order),call(order)])
    assert.deepEqual(results.map(r=>r.code).sort(),[200,409])
    assert.equal((await home()).coins,625)
    assert.equal(rows.get(a).training_state.cost,510)
    assert.equal(rows.get(a).training_revision,revision+2)
    assert.equal(rows.get(a).training_state.shopRefund,145)
    assert.equal(rows.get(a).revision,row.revision+1)
  })

  await t.test('opening, fitting and racing use the published club versions, never a request override',async()=>{
    const shop={revision:21,value:structuredClone(defaultShop)}
    shop.value.items['cap-3']={level:6,cost:425}
    const technique={revision:4,value:defaultTechniques}
    published.push({setting_key:'swim_legends_shop',setting_value:shop},{setting_key:'swim_legends_technique',setting_value:technique})
    const {player,studio}=(await call()).data
    assert.deepEqual(studio,{shop,technique})
    const {center}=(await call({action:'center'})).data
    assert.deepEqual(center.shop,shop)
    const order={action:'gear',product:'cap-3',revision:center.revision,wearRevision:player.revision,
      shopRevision:21,quotedPrice:315,shop:defaultShop}
    assert.equal((await call(order)).code,400)
    shop.value.items['cap-3'].level=5
    shop.revision=22
    assert.equal((await call(order)).code,409)
    const {center:next,outfit}=(await call({...order,shopRevision:22})).data
    assert.equal(next.coins,center.coins-315)
    assert.equal(outfit.model.cap,5)
    assert.equal(rows.get(a).training_state.shop,undefined)
    const {revision}=(await call({action:'trial-open'})).data
    const {active,techniqueVersions}=(await call({action:'trial-start',stroke:'freestyle',distance:50,pool:25,
      revision,avatarRevision:outfit.revision,techniqueRevision:28})).data
    assert.equal(active.techniqueRevision,4)
    assert.deepEqual(techniqueVersions,{4:defaultTechniques})
    assert.equal(rows.get(a).trial_state.active.techniques,undefined)
  })

  await t.test('a private home sync grants a verified goal exactly once across two devices and unlocks only the earned gear',async()=>{
    const {player}= (await call()).data
    const cap={...create,revision:player.revision,model:{...player.model,cap:23},goalCount:100}
    assert.equal((await call(cap)).code,400)
    assert.equal((await call({...cap,revision:0})).code,400)
    const previous=await home()
    const before=rows.get(a).training_revision
    personalGoals.push({id:'mine',profile_id:a,title:'Mitt första mål',status:'complete',description:'Dold'},
      {id:'theirs',profile_id:b,title:'Hemlig rubrik',status:'complete'})
    goalEvents.push({profile_id:a,goal_id:'mine',day:today,kind:'goal_complete',bonus:{xp:68,energy:12}},
      {profile_id:b,goal_id:'theirs',day:today,kind:'goal_complete'})
    assert.equal((await call(development)).data.development.goals,undefined)
    const sync=async()=> (await call({...development,home:true,goalBonus:{xp:900}})).data.development
    const [one,two]=await Promise.all([sync(),sync()])
    assert.deepEqual(one.goals,two.goals)
    assert.equal(one.goals.count,1)
    assert.equal(one.goals.items[0].title,'Mitt första mål')
    assert.doesNotMatch(JSON.stringify(one),/Dold|Hemlig rubrik|theirs/)
    assert.equal(one.now.goalXp,68)
    assert.equal(one.balances.coins,previous.coins)
    assert.equal(one.balances.energy,previous.energy+12)
    assert.equal(rows.get(a).training_revision,before+1)
    assert.doesNotMatch(JSON.stringify(rows.get(a)),/Mitt första mål/)
    assert.equal((await call({...cap,model:{...cap.model,goggles:13}})).code,400)
    const saved=await call(cap)
    assert.equal(saved.code,200)
    assert.equal(saved.data.player.goalCount,1)
    personalGoals.length=0
    const archived=await sync()
    assert.equal(archived.goals.items.length,0)
    assert.equal(archived.goals.count,1)
    assert.deepEqual(archived.balances,one.balances)
    assert.equal(rows.get(a).training_revision,before+1)
  })
  await t.test('energy is settled only by the owner, once across devices, including after an outage',async()=>{
    const initial=await home()
    const before=rows.get(a).training_revision
    published.push({setting_key:'swim_legends_energy',setting_value:{revision:1,value:bonusRules}})
    rows.get(a).energy_since=today
    assert.deepEqual((await call()).data.studio.energy.value,bonusRules)
    await call(development)
    assert.equal(bonusQueries.length,0)
    const snapshot=structuredClone(rows.get(a))
    const preview=(await card()).data
    assert.deepEqual(Object.keys(preview),['card'])
    assert.deepEqual(preview.card.model,snapshot.model)
    assert.equal(preview.card.nickname,snapshot.nickname)
    assert.equal(preview.card.scores.length,6)
    assert.equal(preview.card.energy,initial.energy+68)
    const marked=async id=>(await call(undefined,a,undefined,undefined,{card:'1',addedSessionId:id})).data
    const {card:updated,receipt}=await marked('swim')
    assert.deepEqual(updated,preview.card)
    assert.deepEqual(receipt,{energy:8,total:3,done:1,target:4,rest:false,activity:'swim',alreadyLogged:false})
    assert.equal((await marked('strength')).receipt,null,'no manual credit for a program log')
    assert.equal((await marked('missing')).receipt,null)
    assert.equal(preview.card.dailyRate,bonusRules.daily)
    assert.equal(preview.card.weekEnergy.earned,initial.earned)
    assert.deepEqual(preview.card.weekEnergy.bonuses.slice(0,2),[
      {id:'planning',amount:12,earned:true},{id:'diary',amount:5,earned:false},
    ])
    assert.deepEqual(preview.card.strokeGainz,strokeTotals(snapshot.training_state.special))
    assert.deepEqual(preview.card.costs,{start:5,trial:5,relay:0})
    assert.equal(preview.card.firstStart,snapshot.first_start)
    assert.equal(preview.card.firstRelay,snapshot.first_relay)
    assert.equal(preview.card.coins,initial.coins)
    assert.equal(preview.card.level,levelAt(preview.card.xp).level)
    assert.ok(!('training_state' in preview.card)&&!('goal_rewards' in preview.card))
    assert.deepEqual(rows.get(a),snapshot,'opening the avatar slide cannot claim a bonus or invalidate a running game')
    const [opening,second]=await Promise.all([home(),call({action:'center',profileId:b,daily:1000,energyBonus:{welcome:9000}})])
    assert.equal(opening.energy,initial.energy+68)
    assert.equal(second.data.center.energy,opening.energy)
    assert.deepEqual(second.data.center.energyBonus.awards,{planning:12})
    assert.equal(rows.get(a).training_revision,before+1)
    assert.deepEqual(bonusQueries[0],{p_profile_id:a,p_group_id:'junior',p_defaults:{...defaultEnergyRules,daily:10},
      p_from:monday,p_daily_from:today,p_today:today})
    assert.deepEqual(await home(),opening)
    logged=true
    energyDown=true
    const unavailable=(await card()).data.card
    assert.equal(unavailable.energy,null)
    assert.equal(unavailable.dailyRate,null)
    assert.equal(unavailable.weekEnergy.bonuses,null)
    const outage=(await call({action:'center'})).data.center
    assert.ok(outage.energyUnavailable)
    assert.equal(outage.energy,opening.energy)
    energyDown=false
    const next=await home()
    assert.equal(next.energy,opening.energy+5)
    assert.equal(next.weeklyEnergy,17)
    bonusRules.planning=20
    bonusRules.quiz=0
    const latest=(await card()).data.card
    assert.deepEqual(latest.weekEnergy.bonuses.slice(0,2),[
      {id:'planning',amount:12,earned:true},{id:'diary',amount:5,earned:true},
    ])
    assert.ok(!latest.weekEnergy.bonuses.some(b=>b.id==='quiz'))
    assert.equal(rows.get(a).training_revision,before+2)
    assert.deepEqual(next,await home())
  })

  await t.test('Veckans teknikjakt awards a wearable cap once for six group stars without spending energy',async()=>{
    invites=[a,b]
    rows.get(a).club_group='junior'
    const {breakoutRules}=await import('../shared/legends-rhythm.js')
    const open={action:'center',hunt:true}
    let {center}=(await call(open)).data
    assert.deepEqual(center.teamHunt,{total:3,own:0,unlocked:[]})
    const {stroke,week,cap}=center.hunt
    const energy=center.energy
    const player=(await call()).data.player
    const equip={...create,revision:player.revision,model:{...player.model,cap},huntCaps:[cap]}
    assert.equal((await call(equip)).code,400)
    for(let i=1;i<=3;i++){
      const start=await call({action:'round-start',mode:'fifteen',tier:0,limit:0,
        breakout:{week,stroke,calm:false},revision:center.revision})
      assert.equal(start.code,200)
      t.mock.timers.tick(5000)
      const end={action:'round-end',roundId:start.data.roundId,revision:start.data.center.revision,
        moves:breakoutRules(stroke,false).targets}
      const saved=await call(end)
      assert.equal(saved.code,200)
      center=saved.data.center
      assert.equal(saved.data.result.score,400)
      assert.equal(center.energy,energy)
      assert.equal(center.hunt.rounds,i)
      assert.deepEqual(center.hunt.last.normal,end.moves)
      assert.deepEqual(center.teamHunt,{total:3+i,own:i,unlocked:i===3?[cap]:[]})
      assert.deepEqual(center.huntCaps,i===3?[cap]:[])
      const retry=await call(end)
      assert.deepEqual(retry.data.center.teamHunt,{total:3+i,own:i,unlocked:[]})
      assert.equal(rows.get(a).training_state.huntTeam[0].stars,i)
    }
    assert.equal((await call(equip)).code,200)
    assert.equal((await call()).data.player.model.cap,cap)
    const again=(await call(open)).data.center
    assert.deepEqual(again.huntCaps,[cap])
    assert.deepEqual(again.teamHunt,{total:6,own:3,unlocked:[]})
    const home=await call({action:'development',home:true})
    assert.deepEqual(home.data.development.hunt,{week,stroke,cap,medals:again.hunt.medals,rounds:3})
  })
})

test('SQL 186, 187 and 192 protect avatars, training and PBs, preserve existing accounts and cascade deletions', {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table profiles(id uuid primary key);")
  await db.query('insert into profiles values ($1)',[a])
  const sql=await readFile(new URL('../supabase/migrations/186_swim_legends_players.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec(sql)
  await db.exec('set role service_role')
  const insert=(id,name)=>db.query('insert into swim_legends_players(profile_id,nickname,model) values ($1,$2,$3)',[id,name,JSON.stringify(initial)])
  await assert.rejects(insert(a,' '),/check constraint/)
  await assert.rejects(insert(b,'Nami'),/foreign key/)
  await insert(a,'Nami')
  await assert.rejects(insert(a,'Nami'),/duplicate key/)
  await db.exec('reset role')
  const training=await readFile(new URL('../supabase/migrations/187_swim_legends_training.sql',import.meta.url),'utf8')
  await db.exec(training)
  await db.exec(training)
  const trials=await readFile(new URL('../supabase/migrations/192_swim_legends_trials.sql',import.meta.url),'utf8')
  await db.exec(trials)
  const readTrial=async()=> (await db.query('select balance_cutover,trial_state,trial_revision from swim_legends_players')).rows[0]
  const old=await readTrial()
  assert.ok(old.balance_cutover)
  const finish=()=>db.query("update swim_legends_players set trial_state='{\"tests\":{}}',trial_revision=1 where trial_revision=0 returning trial_revision")
  assert.deepEqual((await finish()).rows,[{trial_revision:1}])
  assert.deepEqual((await finish()).rows,[])
  await db.exec(trials)
  assert.deepEqual(await readTrial(),{...old,trial_state:{tests:{}},trial_revision:1})
  await assert.rejects(db.exec("update swim_legends_players set trial_state='[]'"),/check constraint/)
  await assert.rejects(db.exec("update swim_legends_players set trial_state=jsonb_build_object('key',repeat('x',262144))"),/check constraint/)
  await db.exec('set role service_role')
  let model=customize({...initial,...presets[4],favoriteStroke:'breaststroke'},{pattern:'graphite',watch:2,band:2})
  for(let i=0;i<3;i++)model=saveOutfit(model,i)
  const stored=await db.query('update swim_legends_players set model=$1 returning model',[JSON.stringify(model)])
  assert.deepEqual(stored.rows[0].model,model)
  const progress=await db.query('select training_state, training_revision, extract(isodow from training_since)::int as weekday from swim_legends_players')
  assert.deepEqual(progress.rows,[{training_state:{},training_revision:0,weekday:1}])
  await assert.rejects(db.exec("update swim_legends_players set training_state='[]'"),/check constraint/)
  const buy=()=>db.query("update swim_legends_players set training_state='{\"cost\":75}', training_revision=1 where profile_id=$1 and training_revision=0 returning training_revision",[a])
  assert.deepEqual((await buy()).rows,[{training_revision:1}])
  assert.deepEqual((await buy()).rows,[])
  const update=()=>db.query('update swim_legends_players set revision=2 where profile_id=$1 and revision=1 returning first_start',[a])
  assert.deepEqual((await update()).rows,[{first_start:false}])
  assert.deepEqual((await update()).rows,[])
  for(const role of ['anon','authenticated']){
    await db.exec('reset role; set role '+role)
    await assert.rejects(db.exec('select * from swim_legends_players'),/permission denied/)
    await assert.rejects(update(),/permission denied/)
    await assert.rejects(db.exec('delete from swim_legends_players'),/permission denied/)
  }
  await db.exec('reset role; set role service_role')
  const reset=()=>db.query("delete from swim_legends_players where profile_id=$1 and training_state->>'gameId' is null and revision=2 and training_revision=1 and not first_start and not first_relay returning profile_id",[a])
  assert.deepEqual((await reset()).rows,[{profile_id:a}])
  await insert(a,'Ny')
  assert.deepEqual(await readTrial(),{balance_cutover:null,trial_state:{},trial_revision:0})
  assert.deepEqual((await reset()).rows,[])
  assert.deepEqual((await db.query('select nickname,training_state,revision,training_revision from swim_legends_players')).rows,[{nickname:'Ny',training_state:{},revision:1,training_revision:0}])
  await db.exec('reset role; delete from profiles')
  assert.deepEqual((await db.query('select * from swim_legends_players')).rows,[])
})
