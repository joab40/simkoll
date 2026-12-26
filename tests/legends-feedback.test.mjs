import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { feedbackArea, feedbackAreas, feedbackLimit } from '../shared/legends-feedback.js'

process.env.SUPABASE_URL = 'https://legends.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'legends'
process.env.SIMKOLL_SWIMMER_CODE = 'swim'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default:handler } = await import('../api/points.js')
const id = '10000000-0000-4000-8000-111111111111'
const other = '20000000-0000-4000-8000-111111111111'
const bug = { action:'beta-feedback', kind:'bug', area:'world', message:'  Kartan stannar.  ', blocking:true, requestId:other }
const coach = createCoachToken({ id:other, role:'coach' })
const lead = createCoachToken({ id:other, role:'head_coach' })

async function call(code, body, query = {}) {
  const res = { setHeader(){}, status(s){ this.code=s; return this }, json(data){ this.data=data } }
  await handler({ method:'POST', headers:{ cookie:'simkoll_session=test', 'x-simkoll-code':code }, query:{ legends:'true', ...query }, body }, res)
  return res
}

function fixture(t) {
  const setup = { beta:{ groupId:'junior' }, grant:false, active:true, requests:[], rows:[] }
  t.mock.method(globalThis, 'fetch', async (resource, options={}) => {
    const url = new URL(resource)
    switch (url.pathname.split('/').at(-1)) {
      case 'app_settings': return Response.json([
        { setting_key:'module_swim_legends', setting_value:{ scope:'groups', groupIds:['junior'] } },
        { setting_key:'swim_legends_beta', setting_value:setup.beta },
      ])
      case 'profile_sessions': return Response.json([{ profile_id:id }])
      case 'profiles': return Response.json([{ id, training_group:'junior', terms_accepted_at:'2026-01-01' }])
      case 'training_groups': return Response.json(setup.active ? [{ id:'junior' }] : [])
      case 'coach_accounts': return Response.json([{ id:other, navigation_assignment:{ coach:{ legends:setup.grant } } }])
      case 'swim_legends_feedback':
        setup.requests.push({ query:url.searchParams, body:options.body && JSON.parse(options.body), options })
        if (setup.missing) return Response.json({ code:'PGRST205' }, { status:404 })
        return options.method === 'POST' ? new Response(null, { status:204 }) : Response.json(setup.rows)
      default: throw new Error('Unexpected request ' + url.pathname)
    }
  })
  return setup
}

test('Feedback works before avatar creation without a vote, but only for the invited session', async t => {
  const f = fixture(t)
  const send = body => call('swim', body, { player:id })
  assert.equal((await call('swim', bug)).code, 403)
  assert.equal((await call('swim', bug, { player:other })).code, 403)
  assert.equal((await call(lead, bug, { player:id })).code, 403)
  f.active = false
  assert.equal((await send(bug)).code, 403)
  f.active = true
  f.beta = { groupId:null, profileIds:[other] }
  assert.equal((await send(bug)).code, 403)
  f.beta = { groupId:null, profileIds:[id] }
  for (const fields of [{ message:' \t' }, { message:'a'.repeat(feedbackLimit + 1) }, { message:1 },
    { area:'__proto__' }, { kind:'toString' }, { kind:'idea' }, { requestId:'x' }, { blocking:'true' }]) {
    assert.equal((await send({ ...bug, ...fields })).code, 400)
  }
  assert.equal(f.requests.length, 0)
  assert.deepEqual((await send({ ...bug, profileId:other, status:'done', name:'ignored' })).data, { sent:true })
  const [submitted] = f.requests
  assert.deepEqual(submitted.body, { profile_id:id, request_id:other, area:'world', message:'Kartan stannar.', kind:'bug', blocking:true })
  assert.equal(submitted.query.get('on_conflict'), 'profile_id,request_id')
  assert.match(submitted.options.headers.Prefer, /resolution=ignore-duplicates/)
  f.beta = { groupId:'junior' }
  assert.equal((await send({ ...bug, kind:'idea', blocking:false, requestId:id })).code, 200)
  f.missing = true
  assert.equal((await send(bug)).code, 503)
})

test('Feedback inbox is coach-only, paginated, excludes sender IDs and checks concurrent changes', async t => {
  const f = fixture(t)
  const list = { action:'feedback-list', kind:'bug', status:'new', before:40 }
  const edit = { action:'feedback-status', id:1, previous:'new', status:'progress' }
  for (const body of [list, edit]) {
    assert.equal((await call('swim', body)).code, 403)
    assert.equal((await call('swim', body, { player:id })).code, 403)
    assert.equal((await call(coach, body)).code, 403)
  }
  for (const body of [{ ...list, kind:'oops' }, { ...list, before:-1 }, { ...edit, id:'1&x' }, { ...edit, status:'bad' }]) {
    assert.equal((await call(lead, body)).code, 400)
  }
  assert.equal(f.requests.length, 0)
  f.grant = true
  f.rows = Array.from({ length:31 }, (_, i) => ({ id:39-i, message:'Text' }))
  const page = (await call(coach, list)).data
  assert.equal(page.reports.length, 30)
  assert.equal(page.more, true)
  assert.deepEqual(Object.fromEntries(f.requests[0].query), {
    select:'id,kind,area,message,blocking,status,created_at', order:'id.desc', limit:'31', kind:'eq.bug', status:'eq.new', id:'lt.40',
  })
  f.rows = [{ id:1, status:'progress' }]
  assert.deepEqual((await call(lead, { ...edit, message:'discard' })).data, f.rows[0])
  const update = f.requests[1]
  assert.equal(update.options.method, 'PATCH')
  assert.deepEqual(update.body, { status:'progress' })
  assert.deepEqual(Object.fromEntries(update.query), { id:'eq.1', status:'eq.new', select:'id,status' })
  f.rows = []
  assert.equal((await call(coach, edit)).code, 409)
})

test('Game screens suggest editable, supported feedback areas', () => {
  for (const area of Object.keys(feedbackAreas)) assert.equal(feedbackArea(area), area)
  assert.equal(feedbackArea('create'), 'studio')
  assert.equal(feedbackArea('goals'), 'progress')
  assert.equal(feedbackArea('team'), 'relay')
  assert.equal(feedbackArea('unexpected'), 'other')
})

test('SQL 207 keeps reports private and retry-safe, and removes them with the profile', { skip:!process.env.SIMKOLL_PGLITE_MODULE }, async t => {
  const { PGlite } = await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table profiles(id uuid primary key); insert into profiles values ('${id}');`)
  const sql = await readFile('supabase/migrations/207_swim_legends_feedback.sql', 'utf8')
  await db.exec(sql)
  await db.exec(sql)
  const insert = `insert into swim_legends_feedback(profile_id,request_id,kind,area,message,blocking)
    values ('${id}','${other}','bug','world','Kartan',true) on conflict (profile_id,request_id) do nothing`
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role)
    await assert.rejects(db.exec(insert), /permission denied/)
    await assert.rejects(db.exec('select * from swim_legends_feedback'), /permission denied/)
  }
  await db.exec('set role service_role')
  await db.exec(insert)
  await db.exec("update swim_legends_feedback set status='done'")
  await db.exec(insert)
  assert.deepEqual((await db.query('select status from swim_legends_feedback')).rows, [{ status:'done' }])
  await assert.rejects(db.exec(insert.replace("'bug'", "'idea'")), /check constraint/)
  await assert.rejects(db.exec(insert.replace("'Kartan'", "'   '")), /check constraint/)
  await assert.rejects(db.exec("update swim_legends_feedback set message='changed'"), /permission denied/)
  for (const area of Object.keys(feedbackAreas)) await db.exec(insert.replace("'world'", "'" + area + "'").replace("'" + other + "'", 'gen_random_uuid()'))
  await db.exec('reset role; delete from profiles')
  assert.deepEqual((await db.query('select * from swim_legends_feedback')).rows, [])
})
