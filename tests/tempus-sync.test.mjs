import test from 'node:test'
import assert from 'node:assert/strict'
import { tempusResultRows } from '../server/tempus-results.js'

process.env.SUPABASE_URL = 'https://tempus-sync-test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'tempus-sync-test-secret'
process.env.CRON_SECRET = 'test'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: profiles } = await import('../api/profiles.js')
const actor = '11111111-1111-4111-8111-111111111111'
const coach = createCoachToken({id:actor, role:'head_coach', display_name:'Test'})
const first = '22222222-2222-4222-8222-222222222222'
const second = '33333333-3333-4333-8333-333333333333'

async function call(query, body) {
  const response = {setHeader(){},status(code){this.code=code;return this},json(value){this.value=value}}
  const headers = query.cron ? {authorization:'Bearer test'} : {'x-simkoll-code':coach}
  await profiles({method: body ? 'POST' : 'GET', headers, query, body},response)
  assert.equal(response.code,200,JSON.stringify(response.value?.error))
  return response.value
}

test('manual and nightly Tempus refreshes page through history, skip unchanged races and isolate failed swimmers', async t => {
  const pb = { event_name:'100m Freestyle', pool_type_name:'25 M', result_date:'2022-10-12', result_time:6004, swim_time:'01:00.04', competition_name:'Höstsimmet' }
  const qualifier = { ...pb, result_date:'2023-06-14', result_time:6040, swim_time:'01:00.40', aqua_points:575, competition_name:'Sommarcupen' }
  const old = Array.from({length:1000}, (_,i) => ({...pb,competition_name:'Tävling '+i}))
  const stored = tempusResultRows(first, [...old, pb])
  const calls = [], writes = []
  let failSecond = false, sync
  t.mock.method(globalThis, 'fetch', async (input, options={}) => {
    const url = new URL(input)
    const query = url.searchParams
    const post = options.method === 'POST'
    if (url.host === 'www.tempusopen.se') {
      const swimmer_id = url.pathname.split('/')[2]
      assert.equal(options.headers?.Authorization, undefined)
      if (post) {
        calls.push(swimmer_id)
        assert.equal(options.headers.cookie, 'XSRF-TOKEN=fixture' + swimmer_id)
        if (swimmer_id === '20' && failSecond) return new Response(null,{status:503})
      }
      const data = post ? [pb,qualifier] : [pb]
      const props = {swimmer:{swimmer_id},results_short:{data},results_long:{data:[]}}
      return new Response('<script type="application/json" data-page="app">'+JSON.stringify({props})+'</script>',
        {headers:{'Set-Cookie':'XSRF-TOKEN=fixture'+swimmer_id+'; Path=/'}})
    }
    assert.equal(url.host, 'tempus-sync-test.invalid')
    const table = url.pathname.split('/').at(-1)
    if (table === 'coach_accounts') return Response.json([{id:actor}])
    if (table === 'app_settings') {
      if (post) sync = JSON.parse(options.body).setting_value
      return Response.json(query.get('setting_key')==='eq.tempus_sync' ? [{setting_value:sync}] : [])
    }
    // Return both even for an individual sync to exercise the server-side guard.
    if (table === 'profiles') return Response.json([{id:first,tempus_id:'10'},{id:second,tempus_id:'20'}])
    if (table === 'competition_results') {
      if (post) {
        const batch = JSON.parse(options.body)
        writes.push(batch.map(row=>row.profile_id))
        stored.push(...batch)
        return new Response(null,{status:201})
      }
      const offset = Number(query.get('offset'))
      const rows = stored.filter(row => query.get('profile_id') === 'eq.'+row.profile_id)
      assert.match(query.get('order'), /id.asc/)
      assert.equal(query.get('limit'), '500')
      return Response.json(rows.slice(offset,offset+500))
    }
    throw new Error(table)
  })
  const manual = await call({}, {action:'sync-tempus-results', profileId:first})
  assert.equal(manual.complete,true)
  assert.deepEqual(calls,['10'])
  assert.deepEqual(writes,[[first]])
  assert.equal(stored.at(-1).result_time,6040)
  assert.equal(manual.personalBests,0)
  const read = await call({tempusResults:'true',profileId:first})
  assert.equal(read.results.length,1002)
  assert.equal(read.tempusSync.history,true)
  failSecond = true
  const cron = await call({cron:'tempus'})
  assert.equal(cron.complete,false)
  assert.equal(sync.complete,false)
  assert.equal(sync.batch.complete,false)
  await call({}, {action:'sync-tempus-results', profileId:first})
  assert.equal(sync.complete,true)
  assert.equal(sync.batch.complete,false)
  assert.deepEqual(writes,[[first]])
  assert.match(cron.failures[0],/503/)
  failSecond = false
  const all = await call({}, {action:'sync-tempus-results'})
  assert.equal(all.complete,true)
  assert.equal(all.profileCount,2)
  assert.equal(all.synced,4)
  assert.deepEqual(writes,[[first],[second,second]])
  assert.equal(sync.mode,'manual')
  assert.equal(sync.batch.complete,true)
})
