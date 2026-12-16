import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

process.env.SUPABASE_URL = 'https://navigation.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'navigation-fixture'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/auth.js')
const id = '11111111-1111-4111-8111-111111111111'
const target = '22222222-2222-4222-8222-222222222222'
const navigation = { coach:{workout:true,swimmers:true},overview:{workout:true}, overviewOrder:['workout','today'] }

async function call(role, action, body = {}) {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data } }
  const token = createCoachToken({ id, role })
  await handler({ method:'POST',headers:{ 'x-simkoll-code':token },body:{action,...body} }, response)
  return response
}

function database(t, fn) {
  t.mock.method(globalThis,'fetch',async (url,options) => {
    const { pathname, searchParams } = new URL(url)
    if (pathname.endsWith('/audit_logs')) return new Response('[]')
    if (searchParams.has('session_version')) return Response.json([{id}])
    return Response.json(fn(searchParams, options.method, options.body && JSON.parse(options.body)))
  })
}

test('head coach may list only ordinary coaches and assign their menus without changing accounts', async t => {
  let writes = 0
  database(t,(query,method,body) => {
    assert.equal(query.get('role'),'eq.coach')
    if (method !== 'PATCH') {
      assert.equal(query.get('select'),'id,display_name,role,status,navigation_assignment')
      return []
    }
    assert.equal(query.get('id'),'eq.'+target)
    assert.deepEqual(Object.keys(body),['navigation_assignment'])
    assert.equal(body.navigation_assignment.coach.swimmers,true)
    assert.equal(body.navigation_assignment.overview.swimmers,false)
    writes++
    return [{id:target,...body}]
  })
  assert.equal((await call('head_coach','coach-list')).code,200)
  assert.equal((await call('head_coach','coach-set-role',{accountId:target,role:'head_coach'})).code,403)
  assert.equal((await call('coach','coach-list')).code,403)
  for (const role of ['coach','head_coach','superadmin']) {
    const res = await call(role,'coach-assign-navigation',{ accountId:target, navigation, role:'superadmin' })
    assert.equal(res.code,role === 'coach' ? 403 : 200)
  }
  assert.equal((await call('head_coach','coach-assign-navigation',{ accountId:id, navigation })).code,400)
  assert.equal(writes,2)
})

test('personal edits always use own account and cannot save additional grants', async t => {
  let writes = 0
  database(t,(query,method,body) => {
    assert.equal(query.get('id'),'eq.'+id)
    assert.match(query.get('select'),/navigation_assignment/)
    if (method === 'PATCH') {
      assert.deepEqual(body,{personal_settings_enabled:true,personal_settings:{coach:{workout:false},overview:{workout:false}}})
      writes++
    }
    return [{id,role:'coach',navigation_assignment:navigation,...body}]
  })
  const change = { update:true,accountId:target,personalSettingsEnabled:true,navigation_assignment:{},
    personalSettings:{coach:{groups:true,workout:false},overview:{workout:false,swimmers:true},overviewOrder:navigation.overviewOrder} }
  assert.equal((await call('coach','coach-profile',change)).code,200)
  assert.equal((await call('coach','coach-profile',{...change,managedGroups:['test']})).code,403)
  assert.equal(writes,1)
})

test('SQL 172 preserves existing menus once and starts pending accounts empty', {skip:!process.env.SIMKOLL_PGLITE_MODULE}, async () => {
  const { PGlite } = await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db = new PGlite()
  try {
    await db.exec(`create table app_settings(setting_key text,setting_value jsonb);
      insert into app_settings values ('webapp','{"coach":{"groups":false},"overview":{"workout":false},"overviewOrder":["swimmers","today"]}');
      create table coach_accounts(role text,status text);
      insert into coach_accounts values ('coach','active'),('coach','pending');`)
    const sql = await readFile(new URL('../supabase/migrations/172_coach_navigation_assignment.sql',import.meta.url),'utf8')
    await db.exec(sql)
    const get = async () => (await db.query('select navigation_assignment from coach_accounts order by status')).rows.map(row=>row.navigation_assignment)
    const [active,pending] = await get()
    assert.equal(active.coach.groups,false)
    assert.equal(active.overview.groups,false)
    assert.equal(active.coach.workout,true)
    assert.equal(active.overview.workout,false)
    assert.deepEqual(active.overviewOrder,['swimmers','today'])
    assert.deepEqual(pending,{})
    await db.exec("update coach_accounts set navigation_assignment='{}'")
    await db.exec(sql)
    assert.deepEqual(await get(),[{},{}])
  } finally { await db.close() }
})
