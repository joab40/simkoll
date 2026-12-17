import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewProposal, reviewWindows } from '../src/jump-review.js'

process.env.SUPABASE_URL = 'https://jump-review.invalid'
process.env.SUPABASE_SECRET_KEY = 'test'
process.env.COACH_SESSION_SECRET = 'fixture'
process.env.OPENAI_API_KEY = 'test'
delete process.env.OPENAI_JUMP_MODEL
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/analytics.js')
const image = 'data:image/jpeg;base64,'+Buffer.from([255,216,255,...Array(150).fill(10),255,217]).toString('base64')
const clear = {takeoff:4,landing:5,issue:'clear'}

test('AI image numbers map to the original timestamps, including near clip boundaries',()=>{
  const frames = Array.from({length:35},(_,i)=>({time:i/60+43}))
  const starts = reviewWindows(frames,[2,32])
  assert.deepEqual(starts,[0,27])
  const proposal = reviewProposal(frames,starts,clear)
  assert.deepEqual(proposal.marks,[3,31])
  assert.equal(proposal.ms,467)
  for(const reply of [{...clear,issue:'blur'},{...clear,landing:9},{...clear,takeoff:1}]) {
    assert.equal(reviewProposal(frames,starts,reply),null)
  }
  assert.equal(reviewProposal(frames,[20,0],clear),null)
  assert.equal(reviewWindows(frames,[null,null]),null)
})

async function run(t,{role='coach',grant=true,enabled=true,status='approved',group='junior',settings={},body={},reply=clear,fail=false}={}) {
  const calls=[], logs=[]
  const token=createCoachToken({id:'trainer',role})
  const mock=t.mock.method(globalThis,'fetch',async (url,options)=>{
    const {hostname,pathname,searchParams} = new URL(url)
    if(hostname==='api.openai.com'){
      calls.push(JSON.parse(options.body))
      if(fail==='timeout') throw new DOMException('private','TimeoutError')
      if(fail==='limit' || (fail==='long' && calls[0].max_output_tokens<700)) {
        return Response.json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},
          usage:{input_tokens:588,output_tokens:500,total_tokens:1088},output:[]})
      }
      if(fail==='long') return Response.json({status:'completed',output:[{type:'reasoning'},
        {content:[{type:'output_text',text:JSON.stringify(reply)}]}],usage:{input_tokens:588,output_tokens:700,total_tokens:1288}})
      if(fail) return Response.json({error:{message:'private',code:fail}},{status:fail==='access'?403:429})
      return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(reply)}]}],usage:{total_tokens:120}})
    }
    if(pathname.endsWith('/coach_accounts')) return Response.json([{id:'trainer',navigation_assignment:{coach:{jump:grant}}}])
    if(pathname.endsWith('/app_settings')) return Response.json(searchParams.get('setting_key')==='eq.webapp'
      ? [{setting_value:settings}] : [{setting_key:'module_jump',setting_value:enabled?{scope:'groups',groupIds:['junior']}:{scope:'off'}}])
    if(pathname.endsWith('/profiles')) return Response.json([{training_group:group,ai_analysis_status:status}])
    if(pathname.endsWith('/ai_usage_logs')){
      if(options.method==='POST') logs.push(JSON.parse(options.body))
      return Response.json([{total_tokens:200}])
    }
    throw Error('Unexpected request')
  })
  const res={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}}
  try {
    await handler({method:'POST',headers:{'x-simkoll-code':token},body:{
      action:'jump-review',profileId:'swimmer123',confirmed:true,sheets:[image,image],...body,
    }},res)
  } finally { mock.mock.restore() }
  return {...res,calls,logs}
}

test('only approved clips reach the model and no identifiers or pictures enter the wrong payload',async t=>{
  const {code,data,calls,logs}=await run(t)
  assert.equal(code,200)
  assert.deepEqual(data,clear)
  assert.equal(calls.length,1)
  assert.equal(calls[0].model,'gpt-5.4-mini')
  assert.equal(calls[0].store,false)
  assert.equal(calls[0].input[0].content.length,2)
  assert.doesNotMatch(JSON.stringify(calls),/swimmer123|trainer|junior/)
  assert.equal(logs[0].total_tokens,120)
  assert.doesNotMatch(JSON.stringify(logs),/swimmer123|data:image/)
  assert.equal((await run(t,{role:'superadmin',body:{profileId:null,selfTest:true}})).code,200)
})

test('no forwarding when module, assignment, consent, budget, or images are invalid',async t=>{
  for (const options of [{grant:false},{enabled:false},{status:'pending'},{group:'another'},
    {settings:{aiEnabled:false}},{settings:{aiMonthlyTokenLimit:100}},{body:{profileId:null}},
    {body:{confirmed:false}},{body:{sheets:[image,'https://example.invalid']}},{body:{sheets:[image]}}]){
    const {code,calls}=await run(t,options)
    assert.ok([403,400].includes(code),JSON.stringify([options,code]))
    assert.equal(calls.length,0)
  }
})
test('unusable answers and provider errors are safely rejected',async t=>{
  for (const options of [{reply:{...clear,landing:0}},{reply:{...clear,takeoff:90}},{fail:true}]) {
    const {code,data,logs}=await run(t,options)
    assert.equal(code,503)
    assert.doesNotMatch(data.error,/private/)
    assert.equal(logs[0].status,'failure')
  }
})

test('Jump allows more than 500 tokens for reasoning and records usage on incomplete output',async t=>{
  const ok=await run(t,{fail:'long'})
  assert.equal(ok.code,200)
  assert.deepEqual(ok.data,clear)
  assert.equal(ok.logs[0].completion_tokens,700)
  const limited=await run(t,{fail:'limit'})
  assert.equal(limited.code,503)
  assert.match(limited.data.error,/längdgränsen/)
  assert.equal(limited.logs[0].error_message,'jump_review/output_limit')
  assert.equal(limited.logs[0].completion_tokens,500)
  assert.equal(limited.calls.length,1)
})

test('Jump separates timeout, model access, rate and quota errors without logging raw provider data',async t=>{
  for (const [fail,message] of [['timeout',/för lång tid/],['access',/åtkomst/],['rate',/begränsar/],['insufficient_quota',/kvot/]]) {
    const {code,data,logs}=await run(t,{fail})
    assert.equal(code,503)
    assert.match(data.error,message)
    assert.doesNotMatch(JSON.stringify([data,logs]),/private|data:image/)
  }
})
