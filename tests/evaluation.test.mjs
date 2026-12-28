import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluationForms, evaluationTemplate, evaluationQuestions, evaluationAnswers, evaluationPages, evaluationMetric, areaMean, areas, applies, validTicket, cleanTicket } from '../shared/evaluation.js'
import { makeTickets } from '../src/evaluation-tickets.js'
import { publicEvaluation } from '../src/evaluation-request.js'
import { sampleReport, sampleRound } from '../src/evaluation-example.js'

process.env.SIMKOLL_SWIMMER_CODE='evaluation-swim'
process.env.SIMKOLL_COACH_CODE='evaluation-shared'
process.env.SUPABASE_URL='https://evaluation.invalid'
process.env.SUPABASE_SECRET_KEY='fixture'
process.env.COACH_SESSION_SECRET='evaluation-coach-fixture'
const {createCoachToken}=await import('../server/coach-auth.js')
const {hashToken}=await import('../server/profile-auth.js')
const {default:handler}=await import('../api/community.js')
const id='7eb5655c-01f4-4b6b-b8a8-a17443d96f0b'
const admin='ad76ea2d-0138-4ed1-97b0-447ea62703cd'
const json=(data,status=200)=>new Response(JSON.stringify(data),{status})
const swimmer=process.env.SIMKOLL_SWIMMER_CODE
const token=role=>createCoachToken({id:admin,role,session_version:3})
async function request(code,query={},body,cookie='simkoll_session=mypilottest') {
  const response={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(data){this.data=data}}
  await handler({method:body?'POST':'GET',headers:{'x-simkoll-code':code,cookie},query,body},response)
  assert.equal(response.headers['Cache-Control'],'no-store')
  return response
}

test('23 questions per role, short branch, validation including exclusive and capped choices',()=>{
  const swim=evaluationQuestions('swimmer'),coach=evaluationQuestions('coach')
  assert.equal(swim.length,23)
  assert.equal(swim.filter(q=>q.scale).length,15)
  assert.equal(coach.filter(q=>q.scale).length,15)
  assert.match(coach[15].text,/administration/)
  assert.match(swim[17].text,/press/)
  assert.deepEqual(evaluationPages('coach',{1:0}).flat().map(q=>q.id),[1,3,19,22,23])
  assert.equal(evaluationPages('swimmer',{1:1}).flat().length,23)
  assert.deepEqual(evaluationAnswers('coach',{1:0,3:[0,1],19:3,22:' ok '}),{1:0,3:[0,1],19:3,22:'ok'})
  assert.deepEqual(evaluationAnswers('swimmer',{1:5,19:0,21:'   ',20:[2,4,0]}),{1:5,19:0,20:[2,4,0]})
  for (const answers of [null,{},[],{1:5,19:9},{1:1.5,19:1},{1:0,19:2,8:2},{1:4,19:0,6:'1'},{1:1,19:2,23:'a'.repeat(401)},
    {1:3,19:0,profileId:'fake'},...[[],[1,1],[10,0],[1,2,3,4],5,[11]].map(value=>({1:2,19:3,20:value}))])
    assert.equal(evaluationAnswers('coach',answers),null)
})
test('example denominators, distinct bases, small samples and separate pressure',()=>{
  for (const [role,metrics] of Object.entries(sampleReport.counts)) {
    assert(!areas(role).flatMap(([,ids])=>ids).includes(18))
    for (const q of evaluationQuestions(role).filter(x=>x.options)) {
      const m=evaluationMetric(q,metrics[q.id])
      const shown=sampleRound[role].received-(applies(q.id,{1:0})?0:metrics[1][0])
      assert.ok(m.answered<=shown,role+q.id)
      assert.equal(m.values.length,q.options.length)
      if (q.required) assert.equal(m.answered,shown)
      if(q.multiple) {
        assert(m.values.every(n=>n<=m.answered))
        if(q.limit)assert(m.values.reduce((n,x)=>n+x,0)<=q.limit*m.answered)
      }
    }
  }
  const q=evaluationQuestions('swimmer')[3]
  assert.equal(evaluationMetric(q,[2,1,1,0,0,4]),null)
  assert.equal(evaluationMetric(q,[2,1,1,1,0,4]).valid,5)
  assert.equal(evaluationMetric(evaluationQuestions('coach')[3],[0,0,1,2,0,10]).valid,3)
  assert.equal(areaMean('swimmer',{4:[0,0,0,5],6:[0,0,0,0,10]},[4,6]),4.5)
  assert.equal(areaMean('swimmer',{4:[0,0,0,5]},[4,6]),null)
})
test('public survey sends no user credentials or code in URL. Admin sends only hashes when opening',async()=>{
  const {sheets,tickets}=await makeTickets({swimmer:34,coach:4})
  const codes=sheets.flatMap(s=>s.codes)
  assert.equal(new Set(codes).size,38)
  assert(codes.every(validTicket))
  assert.deepEqual(codes.map(hashToken),[...tickets.swimmer,...tickets.coach])
  assert.equal(cleanTicket('abcd-efgh JKLM'),'ABCDEFGHJKLM')
  globalThis.fetch=async (url,options)=>{
    assert(!url.includes(codes[0]))
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    assert(!options.headers?.['x-simkoll-code'])
    return json({open:true})
  }
  await publicEvaluation()
  await publicEvaluation({action:'evaluation-redeem',ticket:codes[0]})
})
test('community endpoint accepts tickets and verified administrators, never trusts identity or admin rights in the request',async()=>{
  const calls=[]
  globalThis.fetch=async(raw,options)=>{
    if (new URL(raw).pathname.endsWith('/coach_accounts')) return json([{id:admin}])
    const body=JSON.parse(options.body)
    assert.equal(new URL(raw).pathname,'/rest/v1/rpc/simkoll_evaluation'+(body.p_action==='status'?'_delivery':''))
    calls.push(body)
    return json({submitted:true})
  }
  for(const code of [swimmer,token('coach'),token('head_coach'),process.env.SIMKOLL_COACH_CODE,'']) {
    assert.equal((await request(code,{evaluation:'report',id})).code,403)
    assert.equal((await request(code,{}, {action:'evaluation-open',version:1,confirm:true,id:null})).code,403)
  }
  assert.equal((await request('',{evaluation:'status'},undefined,'')).code,200)
  assert.deepEqual(calls.pop(),{p_action:'status'})
  assert.equal((await request(token('superadmin'),{evaluation:'open',id})).code,400)
  const ticket='ABCDEFGHJKLM'
  const payload={action:'evaluation-submit',version:1,id,ticket,answers:{1:1,19:0,22:' Bra '},role:'coach',actor:admin}
  assert.equal((await request(swimmer,{},{...payload,answers:{1:0,19:1,22:'hidden',4:3}})).code,400)
  assert.equal((await request(swimmer,{},{...payload,version:0})).code,400)
  assert.equal(calls.length,0)
  assert.equal((await request('',{},{...payload,ticket:'guess'})).code,400)
  for(const code of ['',swimmer,token('coach')]) {
    assert.equal((await request(code,{},payload)).code,200)
    assert.deepEqual(calls.pop(),{p_action:'submit',p_token:hashToken(ticket),p_id:id,p_payload:{1:1,19:0,22:'Bra'}})
  }
  assert.equal((await request('',{},{action:'evaluation-redeem',ticket,version:1})).code,200)
  assert.deepEqual(calls.pop(),{p_action:'redeem',p_token:hashToken(ticket)})
  const {tickets}=await makeTickets({swimmer:5,coach:4})
  const groups=['one','two']
  const open={tickets,groups,action:'evaluation-open',id:null,version:1,from:'2026-03-01',to:'2026-05-01',until:'2026-05-10'}
  const manager=token('superadmin')
  for(const invalid of [open,{...open,confirm:true,tickets:{}},{...open,confirm:true,tickets:{...tickets,coach:Array(4).fill(tickets.coach[0])}},{...open,confirm:true,to:'2026-02-31'},{...open,confirm:true,until:'2026-04-28'}])
    assert.equal((await request(manager,{},invalid)).code,400)
  assert.equal((await request(manager,{},{...open,confirm:true})).code,200)
  assert.deepEqual(calls.pop(),{p_action:'open',p_coach:admin,p_ver:3,p_payload:{tickets,groups,from:open.from,to:open.to,until:open.until}})
  assert.equal((await request(manager,{}, {action:'evaluation-purge',version:1,id})).code,400)
  assert.equal((await request(manager,{}, {action:'evaluation-notes',version:1,id,notes:{raw:'text'},revision:0})).code,400)
  assert.equal(calls.length,0)
  globalThis.fetch=async()=>json([])
  assert.equal((await request(manager,{evaluation:'comments',id})).code,401)
})
test('absent migration leaves survey closed, admin can still preview, and errors cannot leak SQL',async()=>{
  globalThis.fetch=async url=>url.includes('coach_accounts')?json([{id:admin}]):json({code:'PGRST202',message:'db-private'},404)
  assert.deepEqual((await request(swimmer,{evaluation:'status'})).data,{open:false})
  assert.equal((await request(token('superadmin'),{evaluation:'manage'})).data.installationRequired,true)
  const failed=await request(swimmer,{}, {action:'evaluation-submit',id,version:1,ticket:'ABCDEFGHJKLM',answers:{1:1,19:2}})
  assert.equal(failed.code,503)
  assert(!JSON.stringify(failed.data).includes('db-private'))
})

test('direct invitations are bound to a session, and only administrators can create, reuse or remove a round',async()=>{
  const calls=[]
  globalThis.fetch=async (url,options)=>{
    if (url.includes('coach_accounts')) return json([{id:admin}])
    const body=JSON.parse(options.body)
    assert.equal(new URL(url).pathname,'/rest/v1/rpc/simkoll_evaluation'+(body.p_action==='submit'?'':'_delivery'))
    calls.push(body)
    return json({})
  }
  const manager=token('superadmin')
  for(const code of [swimmer,token('coach'),process.env.SIMKOLL_COACH_CODE,'']) {
    assert.equal((await request(code,{evaluation:'recipients',id})).code,403)
    for(const action of ['send-test','stop-test','delete','open-selected','save-template'])
      assert.equal((await request(code,{}, {action:'evaluation-'+action,id,version:1,confirm:true})).code,403)
  }
  assert.deepEqual((await request(swimmer,{evaluation:'invitation',id},null,'')).data,{})
  assert.equal(calls.length,0)
  assert.equal((await request(swimmer,{evaluation:'invitation',id,role:'coach',actor:admin})).code,200)
  assert.deepEqual(calls.pop(),{p_action:'invitation',p_token:hashToken('mypilottest')})
  assert.equal((await request(token('coach'),{evaluation:'invitation',id})).code,200)
  assert.deepEqual(calls.pop(),{p_action:'invitation',p_coach:admin,p_ver:3})
  const template={title:'Andra perioden',forms:evaluationForms()}
  const data={...template,version:1,confirm:true}
  const testCard={...data,action:'evaluation-send-test',ids:[id]}
  for(const entry of [{...testCard,ids:[]},{...testCard,ids:[id,id]},{...testCard,confirm:false},
    {...testCard,forms:{swimmer:[]}}, {...testCard,title:'  '},{...testCard,ids:['unknown']}])
    assert.equal((await request(manager,{},entry)).code,400)
  assert.equal((await request(manager,{},{...testCard,answers:{1:1,19:0}})).code,200)
  assert.deepEqual(calls.pop().p_payload,{...template,ids:[id],confirm:true})
  const send={...data,action:'evaluation-open-selected',id:null,from:'2025-01-03',to:'2025-02-01',until:'2025-02-20',usage:false,
    targets:{swimmer:[],coach:[admin,id,'a5994fc8-b886-4260-8d01-f0ed388ccfa9']}}
  for(const invalid of [{...send,targets:{swimmer:[id],coach:[]}},{...send,confirm:false},{...send,from:'2025-02-30'},
    {...send,targets:{swimmer:[],coach:[]}},{...send,targets:{swimmer:[],coach:[id,id,id]}}])
    assert.equal((await request(manager,{},invalid)).code,400)
  assert.equal((await request(manager,{},send)).code,200)
  assert.deepEqual(calls.pop().p_payload.targets,send.targets)
  const remove={action:'evaluation-delete',id,seq:7,revision:0,version:1}
  for(const invalid of [remove,{...remove,seq:0,confirm:true},{...remove,revision:-1,confirm:true}])
    assert.equal((await request(manager,{},invalid)).code,400)
  assert.equal((await request(manager,{},{...remove,confirm:true})).code,200)
  assert.deepEqual(calls.pop().p_payload,{confirm:true,seq:7,revision:0})
  const ticket='a'.repeat(64)
  assert.equal((await request('',{},{action:'evaluation-redeem',version:1,ticket})).code,400)
  assert.equal((await request('',{},{action:'evaluation-submit',version:1,id,ticket,answers:{1:1,19:3}})).code,200)
  assert.deepEqual(calls.pop(),{p_action:'submit',p_token:hashToken(ticket),p_id:id,p_payload:{1:1,19:3}})
  assert.equal(calls.length,0)
})

test('wording changes are role-specific, validated snapshots with unchanged options and branching',()=>{
  const forms=evaluationForms()
  const title='Omgång två'
  forms.swimmer[0]=' Ny formulering? '
  const saved=evaluationTemplate({title,forms})
  forms.swimmer[0]=''
  assert.equal(evaluationTemplate({title,forms}),null)
  assert.equal(saved.forms.swimmer[0],'Ny formulering?')
  assert.notEqual(saved.forms.coach[0],saved.forms.swimmer[0])
  const pages=evaluationPages('swimmer',{1:0},saved.forms.swimmer)
  assert.equal(pages[0][0].text,'Ny formulering?')
  assert.deepEqual(pages[0][0].options,evaluationQuestions('swimmer')[0].options)
  assert.deepEqual(pages.flat().map(q=>q.id),[1,3,19,22,23])
})

test('paper-only 208 still works while 209 is pending, delivery failures never open the survey',async()=>{
  const manager=token('superadmin')
  let failure='PGRST202'
  globalThis.fetch=async (url,options)=>{
    if (url.includes('coach_accounts')) return json([{id:admin}])
    if (url.endsWith('simkoll_evaluation_delivery')) return json({code:failure},404)
    const {p_action}=JSON.parse(options.body)
    if (p_action==='manage') return json({rounds:[]})
    assert.equal(p_action,'status')
    return json({open:true})
  }
  assert.deepEqual((await request(manager,{evaluation:'manage'})).data,{rounds:[]})
  assert.deepEqual((await request(swimmer,{evaluation:'invitation'})).data,{paper:true})
  assert.deepEqual((await request('',{evaluation:'status'})).data,{open:true})
  failure='XX000'
  assert.equal((await request(swimmer,{evaluation:'invitation'})).code,503)
  assert.equal((await request('',{evaluation:'status'})).code,503)
})
