import test from 'node:test'
import assert from 'node:assert/strict'
import webpush from 'web-push'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { coachWeekAddDays } from '../shared/coach-week.js'

const keys = webpush.generateVAPIDKeys()
Object.assign(process.env, {
  SUPABASE_URL:'https://test.invalid', SUPABASE_SECRET_KEY:'fixture', CRON_SECRET:'test',
  WEB_PUSH_PUBLIC_KEY:keys.publicKey, WEB_PUSH_PRIVATE_KEY:keys.privateKey, WEB_PUSH_SUBJECT:'mailto:fixture@example.org',
  OPENAI_API_KEY:'fixture',
})
const { deliverCoachDigest } = await import('../server/coach-digest.js')
const { coachAnalysis } = await import('../server/coach-analysis.js')
const res = () => ({ setHeader(){}, status(n){ this.code=n; return this },json(body){this.body=body} })

test('authenticated digest claims a device once, skips unrelated groups and avoids private notification details', async t => {
  const subscription = {endpoint:'https://web.push.apple.com/fixture', keys:{p256dh:keys.publicKey, auth:Buffer.alloc(16, 1).toString('base64url')}}
  const sent = []
  t.mock.method(webpush,'sendNotification',async (_,payload) => sent.push(JSON.parse(payload)))
  let claimed = false
  const requests = []
  t.mock.method(globalThis,'fetch',async (url,options) => {
    requests.push(url)
    const table = new URL(url).pathname.split('/').pop()
    if (table === 'app_settings') return Response.json([{setting_key:'web_push',setting_value:{enabled:true}}])
    if (table === 'profiles') return Response.json([{id:1,display_name:'Ada',training_group:'junior'}])
    if (table === 'coach_last_activity') return Response.json([{profile_id:1,last_active:coachWeekAddDays(stockholmActivityDay(),-7)}])
    if (table === 'push_subscriptions') {
      if (options.method === 'PATCH') {
        const rows = claimed ? [] : [{id:1}]
        claimed = true
        return Response.json(rows)
      }
      return Response.json(['junior','other'].map((group,i)=>({id:i,coach_id:'coach'+i,subscription,briefing_groups:[group],updated_at:'2026-12-01'})))
    }
    return Response.json([])
  })
  const response = res()
  await deliverCoachDigest({method:'GET',headers:{}},response)
  assert.equal(response.code,401)
  assert.equal(requests.length,0)
  for (let i=0;i<2;i++) await deliverCoachDigest({method:'GET',headers:{authorization:'Bearer test'}},response)
  assert.equal(response.code,200)
  assert.equal(sent.length,1)
  assert.equal(sent[0].ownerKey,'coach:coach0')
  assert.equal(sent[0].screen,'coach-briefing')
  assert.doesNotMatch(JSON.stringify(sent),/Ada|junior|inaktiv|smärta|sjuk/i)
  assert.equal(requests.filter(q=>q.includes('updated_at=eq.')).length,2)
})

test('coach analysis protects free text, checks role and limits accepted topics',async t=>{
  const request = {headers:{},body:{task:'prepare',signals:{evening:'flera',pain:'Ada'},question:'Ada',focus:['evening','Ada']}}
  const response = res()
  let calls = 0
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if (!url.startsWith('https://api.openai.com')) return Response.json([])
    calls++
    assert.doesNotMatch(options.body,/Ada/)
    return Response.json({choices:[{message:{content:JSON.stringify({topics:['evening','pain'],reflection:'Stäm av inför passet.',question:'Vad vill ni fokusera på?'})}}]})
  })
  await coachAnalysis(request,response,'swimmer')
  assert.equal(response.code,403)
  assert.equal(calls,0)
  await coachAnalysis(request,response,'coach')
  assert.equal(calls,1)
  assert.deepEqual(response.body.topics,['evening'])
})
