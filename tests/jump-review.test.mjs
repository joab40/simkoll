import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { reviewProposal, reviewWindows, videoProposal } from '../src/jump-review.js'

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

async function run(t,{role='coach',grant=true,enabled=true,status='approved',group='junior',settings={},body={},reply=clear,fail=false,readTimes=[.5]}={}) {
  const calls=[], logs=[]
  const token=createCoachToken({id:'trainer',role})
  const mock=t.mock.method(globalThis,'fetch',async (url,options)=>{
    const {hostname,pathname,searchParams} = new URL(url)
    if(hostname==='api.openai.com'){
      if (pathname==='/v1/files') {
        calls.push({file:options.body})
        return Response.json({id:'file-jump'})
      }
      if (pathname==='/v1/files/file-jump') {
        calls.push({method:options.method})
        return Response.json({deleted:true})
      }
      calls.push(JSON.parse(options.body))
      if (calls.at(-1).model==='gpt-6.3-astra' && !fail) return Response.json({
        status:'completed',output:[{type:'video_read_call_output',output:{frames:readTimes.map(timestamp_seconds=>({timestamp_seconds}))}},
          {content:[{type:'output_text',text:JSON.stringify(reply)}]}],usage:{input_tokens:5000,output_tokens:1000},
      })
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

// Two animated bars on a plain background, encoded by makeJumpClip in Chrome.
const clip = readFileSync(new URL('./fixtures/jump-bars.mp4',import.meta.url)).toString('base64')
const videoBody = {action:'jump-video-review',video:clip,videoConfirmed:true,sheets:undefined}
test('Astra requires separate approval and a valid short video, with the same account and profile gates',async t=>{
  for (const options of [{body:{...videoBody,videoConfirmed:false}},{body:{...videoBody,video:image}},
    {grant:false},{enabled:false},{status:'pending'},{group:'another'},{settings:{aiEnabled:false}}]) {
    const {calls,code} = await run(t,{body:videoBody,...options})
    assert.ok([400,403].includes(code))
    assert.equal(calls.length,0)
  }
})
test('Astra sends the preview without identifiers, calculates usage and deletes the upload',async t=>{
  const reply={takeoff:'Frånskjut',landing:'Landning',tip:'Tips'}
  const {code,data,calls,logs}=await run(t,{body:videoBody,reply})
  assert.equal(code,200)
  const [{file},request,cleanup]=calls
  assert.equal(file.get('purpose'),'user_data')
  assert.equal(file.get('expires_after[seconds]'),'3600')
  assert.equal(Buffer.from(await file.get('file').arrayBuffer()).toString('base64'),clip)
  assert.equal(request.model,'gpt-6.3-astra')
  assert.deepEqual(request.tools,[{type:'video_read',execution:'server'}])
  assert.equal(request.store,false)
  assert.equal(request.input[0].content[0].file_id,'file-jump')
  assert.deepEqual(data,{...reply,costUsd:.08})
  assert.equal(cleanup.method,'DELETE')
  assert.equal(logs[0].feature,'jump_video')
  assert.doesNotMatch(JSON.stringify(request),/trainer|swimmer123/)
  assert.equal(logs[0].coach_account_id,'trainer')
  assert.doesNotMatch(JSON.stringify(logs),/swimmer123/)
  assert.ok(!JSON.stringify(logs).includes(clip))
})
test('Astra deletes temporary files on timeout, rejected access and unusable output',async t=>{
  for(const fail of ['timeout','access',false]){
    const {code,calls,logs}=await run(t,{body:videoBody,fail})
    assert.equal(code,503)
    assert.equal(calls.at(-1).method,'DELETE')
    assert.equal(logs[0].status,'failure')
  }
})

test('Astra only suggests transitions supported by adjacent video reads',async t=>{
  const reply={takeoff:'Frånskjut',landing:'Landning',tip:'Tips',airSeconds:.633,contactSeconds:.933}
  const readTimes=[.6,19/30,.9,28/30]
  const {data}=await run(t,{body:videoBody,reply,readTimes})
  assert.deepEqual(data.clipFrames,[19,28])
  for (const options of [{readTimes:readTimes.slice(1)},{readTimes:[.6,.9,28/30]},
    {reply:{...reply,contactSeconds:null}},{reply:{...reply,airSeconds:.933}},{reply:{...reply,airSeconds:.62}}]) {
    const {data,code}=await run(t,{body:videoBody,reply,readTimes,...options})
    assert.equal(code,200)
    assert.equal(data.clipFrames,undefined)
    assert.equal(data.tip,reply.tip)
  }
})

test('numbered Astra images give a measurement even when the video tool skips the transitions',async t=>{
  const body={...videoBody,frameSheets:[image,image,image]}
  const reply={takeoff:'Frånskjut',landing:'Landning',tip:'Tips',airFrame:31,contactFrame:46}
  const frames=Array.from({length:89},(_,i)=>({time:i/30}))
  const indices=frames.map((_,i)=>i)
  for (const readTimes of [[0,.5,2],[]]) {
    const {code,data,calls,logs}=await run(t,{body,reply,readTimes})
    assert.equal(code,200)
    assert.deepEqual(data.clipFrames,[30,45])
    const proposal=videoProposal(frames,indices,data.clipFrames)
    assert.equal(proposal.ms,500)
    assert.equal(proposal.cm.toFixed(1),'30.7')
    assert.deepEqual(calls[1].input[0].content.filter(x=>x.type==='input_image').map(x=>x.image_url),body.frameSheets)
    assert.ok(calls[1].text.format.schema.required.includes('airFrame'))
    assert.equal(calls.at(-1).method,'DELETE')
    assert.doesNotMatch(JSON.stringify(logs),/data:image/)
  }
  for (const [airFrame,contactFrame] of [[1,20],[31,90],[30.5,46],[null,null],[46,31]]) {
    const {data}=await run(t,{body,reply:{...reply,airFrame,contactFrame}})
    assert.equal(data.clipFrames,undefined)
    assert.equal(data.tip,reply.tip)
  }
  for (const frameSheets of [[],[image],[image,image,'https://example.invalid'],Array(9).fill(image)]) {
    const {code,calls}=await run(t,{body:{...body,frameSheets}})
    assert.equal(code,400)
    assert.equal(calls.length,0)
  }
})

test('video proposal measures source times, including skipped and duplicated frames',()=>{
  const frames=Array.from({length:121},(_,i)=>({time:20+i/60}))
  const map=Array.from({length:61},(_,i)=>i*2)
  const proposal=videoProposal(frames,map,[19,28])
  assert.deepEqual(proposal.marks,[38,56])
  assert.equal(proposal.ms,300)
  assert.equal(proposal.cm.toFixed(1),'11.0')
  map[28]=55
  assert.equal(videoProposal(frames,map,[19,28]).ms,283)
  for(const invalid of [null,[0,1],[19,19],[19,21],[19,61],[28,19],[19,28.5]]) {
    assert.equal(videoProposal(frames,map,invalid),null)
  }
  map[28]=map[27]
  assert.equal(videoProposal(frames,map,[19,28]),null)
  map[28]=60
  assert.equal(videoProposal(frames,map,[19,28]),null)
})
