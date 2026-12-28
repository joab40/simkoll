import test from 'node:test'
import assert from 'node:assert/strict'

process.env.SUPABASE_URL='https://reminders.invalid'
process.env.SUPABASE_SECRET_KEY='local'
process.env.WEB_PUSH_SUBJECT='mailto:local@test.invalid'
process.env.WEB_PUSH_PUBLIC_KEY=Buffer.alloc(65,1).toString('base64url')
process.env.WEB_PUSH_PRIVATE_KEY=Buffer.alloc(32,1).toString('base64url')
const {deliverTrainingReminders}=await import('../server/web-push.js')
const subscription={endpoint:'https://fcm.googleapis.com/fake',keys:{
  p256dh:Buffer.concat([Buffer.of(4),Buffer.alloc(64,2)]).toString('base64url'),
  auth:Buffer.alloc(16,3).toString('base64url'),
}}

test('one claim and push tag per session, failed deliveries only release their own slot',async t=>{
  const date='2026-12-28'
  const claims=new Set(), messages=[]
  let slots=['strength'], devices=true, active=true
  t.mock.method(globalThis,'fetch',async (path,options={})=>{
    const url=new URL(path)
    assert.equal(url.host,'reminders.invalid')
    const table=url.pathname.split('/').pop()
    if (table==='app_settings') return Response.json([{setting_value:{enabled:active,checkinReminders:{afterTraining:true}}}])
    if (table==='simkoll_due_training_feedback') {
      assert.equal(options.method,'POST')
      return Response.json(slots.map(session_slot=>({session_slot,profile_id:'s1',reminder_date:date})))
    }
    if (table==='training_reminder_deliveries') {
      if (options.method==='DELETE') {
        assert.equal(url.searchParams.get('profile_id'),'eq.s1')
        assert.equal(url.searchParams.get('reminder_date'),'eq.'+date)
        assert.equal(url.searchParams.get('reminder_kind'),'eq.afterTraining')
        assert.equal(url.searchParams.get('session_slot'),'eq.afternoon_swim')
        claims.delete('afternoon_swim')
        return new Response(null,{status:204})
      }
      const claim=JSON.parse(options.body)
      assert.equal(claim.profile_id,'s1')
      assert.equal(claim.reminder_date,date)
      assert.match(options.headers.Prefer,/ignore-duplicates/)
      if (claims.has(claim.session_slot)) return Response.json([])
      claims.add(claim.session_slot)
      return Response.json([claim])
    }
    assert.equal(table,'push_subscriptions')
    assert.equal(url.searchParams.get('training_reminders'),'eq.true')
    return Response.json(devices?[{subscription,profile_id:'s1'}]:[])
  })
  const run=()=>deliverTrainingReminders('afterTraining',async (target,payload)=>{
    assert.deepEqual(target,subscription)
    messages.push(JSON.parse(payload))
  })
  const results=await Promise.all([run(),run()])
  assert.equal(results[0].sent+results[1].sent,1)
  assert.equal(messages.length,1)
  slots=['afternoon_swim']
  devices=false
  assert.equal((await run()).sent,0)
  assert.deepEqual([...claims],['strength'])
  devices=true
  assert.equal((await run()).sent,1)
  assert.equal((await run()).sent,0)
  assert.equal(messages.length,2)
  assert.notEqual(messages[0].tag,messages[1].tag)
  assert(messages.every(m=>m.ownerKey==='swimmer:s1'&&m.screen==='home'&&!/styrka|simning/i.test(m.body)))
  slots=['morning_swim']
  active=false
  assert.equal((await run()).sent,0)
  assert.equal(messages.length,2)
})

test('no estimated time or push before the session schedule is installed',async t=>{
  t.mock.method(globalThis,'fetch',async path=>path.includes('/app_settings?')
    ? Response.json([{setting_value:{enabled:true,checkinReminders:{afterTraining:true}}}])
    : Response.json({code:'PGRST202'},{status:404}))
  assert.deepEqual(await deliverTrainingReminders('afterTraining',()=>assert.fail()),{sent:0,skipped:0,installationRequired:true})
})
