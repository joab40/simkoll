import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultDialogue,dialogueError,dialoguePair,drillScene,pairError,scenes } from '../shared/legends-dialogue.js'

process.env.SUPABASE_URL='https://studio.invalid'
process.env.SUPABASE_SECRET_KEY='test'
process.env.COACH_SESSION_SECRET='legends'
process.env.OPENAI_API_KEY='mock-only'
const { createCoachToken }=await import('../server/coach-auth.js')
const { swimLegends }=await import('../server/swim-legends.js')

const [first,second]=scenes.pep.pairs
const valid={enabled:true,lines:{plan:[first,second]}}
const suggest={action:'studio-suggest-dialogue',scene:'pep'}
const completed=output=>({status:'completed',output:[{type:'message',content:[output]}],usage:{input_tokens:22,output_tokens:33}})
const reply=data=>completed({type:'output_text',text:JSON.stringify(data)})

function fixture(t){
  const mock={settings:{aiEnabled:true,aiMonthlyTokenLimit:100},used:20,usage:[],calls:[],rows:[],reply:reply({first,second})}
  t.mock.method(globalThis,'fetch',async(resource,options={})=>{
    const url=new URL(resource)
    const table=url.pathname.split('/').at(-1)
    if(url.hostname==='api.openai.com'){
      assert.equal(url.pathname,'/v1/responses')
      assert.equal(options.headers.Authorization,'Bearer mock-only')
      mock.calls.push(JSON.parse(options.body))
      return Response.json(mock.reply)
    }
    assert.equal(url.hostname,'studio.invalid')
    if(table==='app_settings'){
      if(url.searchParams.get('setting_key')==='eq.webapp')return mock.settings?Response.json([{setting_value:mock.settings}]):new Response(null,{status:503})
      return Response.json([{setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior']}}])
    }
    if(table==='coach_accounts')return Response.json([{navigation_assignment:{coach:{legends:true}}}])
    if(table==='ai_usage_logs'){
      if(options.method==='POST'){
        mock.usage.push(JSON.parse(options.body))
        return new Response(null,{status:201})
      }
      return mock.used===null?new Response(null,{status:500}):Response.json([{total_tokens:mock.used}])
    }
    assert.equal(table,'swim_legends_studio')
    if(options.method==='POST'){
      const data=JSON.parse(options.body)
      mock.rows.unshift(data)
      return Response.json([data])
    }
    return Response.json(mock.rows.filter(row=>!url.searchParams.has('published')||row.published).slice(0,Number(url.searchParams.get('limit'))))
  })
  return mock
}

function call(body,role='head_coach'){
  const token=createCoachToken({id:'trainer',role,display_name:'PrivateCoach'})
  return swimLegends({method:'POST',headers:{'x-simkoll-code':token},query:{},body:{kind:'dialogue',...body}},role==='swimmer'?'swimmer':'coach')
}

test('local conversations work offline, rotate by scene, and accept only short plain dialogue',()=>{
  const all={enabled:true,lines:Object.fromEntries(Object.entries(scenes).map(([key,v])=>[key,v.pairs]))}
  assert.equal(dialogueError(all),'')
  assert.equal(dialogueError(defaultDialogue),'')
  assert.equal(dialogueError(valid),'')
  assert.equal(dialoguePair(undefined,'pep'),first)
  assert.equal(dialoguePair(valid,'plan',3),second)
  assert.equal(dialoguePair({...valid,enabled:false},'plan'),null)
  assert.deepEqual(['swim','turn','start'].map(drillScene),['plan','turn','start'])
  for(const avatar of [' ',null,'För långt '.repeat(7),'Svara här\nnu','www.test.se','http://test.se','<script>','XP','Mer Gainz!','Tio mynt','Gratis 10 poäng']){
    assert.ok(pairError({coach:'Test',avatar}))
  }
  for(const lines of [{plan:[first]},{plan:[{...first,href:'x'},second]},{constructor:[first,second]},[]]){
    assert.ok(dialogueError({enabled:true,lines}))
  }
  assert.ok(dialogueError({...valid,energy:100}))
})

test('AI sees only a fixed event, never personal fields, selections or drafts, and writes no version',async t=>{
  const mock=fixture(t)
  const data=await call({...suggest,nickname:'PrivateName',health:'PrivateSleep',goal:'PrivateGoal',input:'PrivateText',value:valid})
  assert.deepEqual(data,{scene:'pep',proposals:[first,second]})
  assert.equal(mock.calls.length,1)
  const [request]=mock.calls
  assert.equal(request.input,'Spelhändelse i simhallen · '+scenes.pep.label)
  assert.doesNotMatch(JSON.stringify(request),/Private|trainer|mock-only|glasögonen/)
  assert.equal(request.store,false)
  assert.equal(request.text.format.strict,true)
  assert.equal(mock.usage[0].feature,'legends_dialogue')
  assert.equal(mock.usage[0].coach_account_id,'trainer')
  assert.equal(mock.usage[0].actor_profile_id,null)
  assert.equal(mock.usage[0].usage_details.estimatedCostUsd,0.000165)
  assert.equal(mock.usage[0].total_tokens,55)
  assert.equal(mock.usage[0].profile_id,null)
  assert.equal(mock.usage[0].status,'success')
  assert.doesNotMatch(JSON.stringify(mock.usage),/Private|glasögonen/)
  assert.equal(mock.rows.length,0)
})

test('only lead coaches with an available AI budget can request a known event',async t=>{
  const mock=fixture(t)
  for(const role of ['coach','swimmer'])await assert.rejects(call(suggest,role),{status:403})
  for(const scene of ['prototype','__proto__','toString',null,['plan'],'free text'])await assert.rejects(call({...suggest,scene}),{status:400})
  await assert.rejects(call({...suggest,kind:'shop'}),{status:400})
  mock.settings.aiEnabled=false
  await assert.rejects(call(suggest),{status:403})
  mock.settings.aiEnabled=true
  mock.used=100
  await assert.rejects(call(suggest),{status:403})
  mock.used=null
  await assert.rejects(call(suggest),{status:503})
  mock.settings=null
  await assert.rejects(call(suggest),{status:503})
  assert.equal(mock.calls.length,0)
  assert.equal(mock.usage.length,0)
})

test('refusals, incomplete and malformed outputs never become dialogue or appear in logs',async t=>{
  const mock=fixture(t)
  const bad={coach:'PrivateText',avatar:'999 XP!'}
  for(const [response,status] of [
    [completed({type:'refusal',refusal:'PrivateText'}),502],
    [{...mock.reply,status:'incomplete'},502],
    [completed({type:'output_text',text:'PrivateText'}),502],
    [reply({first:bad,second:bad}),422],
  ]){
    mock.reply=response
    await assert.rejects(call(suggest),error=>error.status===status&&!error.message.includes('PrivateText'))
  }
  assert.deepEqual(mock.usage.map(row=>row.status),Array(4).fill('error'))
  assert.doesNotMatch(JSON.stringify(mock.usage),/PrivateText/)
  mock.reply=reply({first:bad,second})
  assert.deepEqual((await call(suggest,'superadmin')).proposals,[second])
  assert.equal(mock.rows.length,0)
})

test('drafts stay private and require explicit review, permission and the latest revision to publish',async t=>{
  const mock=fixture(t)
  mock.settings.aiEnabled=false
  const draft=await call({action:'studio-save',revision:0,value:valid},'coach')
  assert.deepEqual(draft.live,defaultDialogue)
  assert.deepEqual(draft.draft,valid)
  assert.equal(draft.canPublish,false)
  const publish={action:'studio-publish',revision:1,value:valid,reviewed:true}
  await assert.rejects(call({...publish,reviewed:false}),{status:400})
  await assert.rejects(call({...publish,reviewed:'true'}),{status:400})
  await assert.rejects(call(publish,'coach'),{status:403})
  await assert.rejects(call({...publish,value:{...valid,coins:99}}),{status:400})
  assert.deepEqual((await call(publish)).live,valid)
  await assert.rejects(call(publish),{status:409})
  const next=await call({action:'studio-save',revision:2,value:defaultDialogue})
  assert.deepEqual(next.live,valid)
  assert.equal(next.liveRevision,2)
  assert.equal(next.history.length,1)
  assert.equal(mock.calls.length,0)
})
