import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

process.env.SUPABASE_URL = 'https://arcade.invalid'
process.env.SUPABASE_SECRET_KEY = 'test'
process.env.SIMKOLL_SWIMMER_CODE = 'arcade-test'
const { buildStandings } = await import('../server/arcade.js')
const { default: handler } = await import('../api/points.js')
const score = (profile_id, score, game_key = 'balance', created_at = '2026-01-02') =>
  ({ profile_id, game_key, score, created_at, profiles: { display_name: 'Player ' + profile_id } })

test('personal records outside the top ten, duplicate weeks, tied scores and private counters', () => {
  const rows = Array.from({length: 11}, (_, i) => score('other-' + i, 300 - i))
  rows.push(score('first', 300, 'balance', '2026-01-01'), score('first', 200), score('me', 1), score('me', 10))
  const result = buildStandings('me', ['balance', 'breakout'], rows, [], [{game_key:'balance', rounds:25}])
  assert.equal(result.balance.activity, 25)
  assert.deepEqual(result.balance.personal, { rank:13, result:'10 p' })
  assert.equal(result.balance.leaderboard.length, 10)
  assert.equal(result.balance.leaderboard[0].name, 'Player first')
  assert.equal(result.balance.leaderboard[1].name, 'Player other-0')
  assert.ok(result.balance.leaderboard.every(row => !('profileId' in row || 'profile_id' in row)))
  assert.deepEqual(result.breakout, { activity:0, personal:null, leaderboard:[] })
})

test('units, legacy rally scores, malformed records and unavailable boards', () => {
  const keys = ['norrland','rally','skijump','longjump','swimgames']
  const rows = [score('me',6093008,'norrland'), score('me',85000,'rally'), score('me',1201,'skijump'),
    score('me',702,'longjump'), score('me',100000,'swimgames'), score('me',83000,'swimgames')]
  const boards = buildStandings('me',keys,rows,[{profileId:'me',rank:1,displayTime:'≈ 1:11.110'}],[])
  assert.equal(boards.norrland.personal.result.replace(/\s/g,''),'609300800p')
  assert.equal(boards.rally.personal.result,'≈ 1:11.110')
  assert.equal(boards.skijump.personal.result,'120,1 p')
  assert.equal(boards.longjump.personal.result,'7,02 m')
  assert.equal(boards.swimgames.personal.result,'0:17.000')
  assert.equal(boards.swimgames.leaderboard[0].self,true)
  const partial = buildStandings('me',keys,rows,null,[])
  assert.equal(partial.rally,null)
  assert.equal(partial.longjump.personal.rank,1)
})

test('arcade request only includes published games and the signed-in profile', async t => {
  const paths = []
  let session = true
  t.mock.method(globalThis,'fetch',async raw => {
    const path = raw.split('/rest/v1/')[1]
    paths.push(path)
    const schedule = [
      {gameKey:'balance',published:true,startDate:'2000-01-01',endDate:'2000-02-01'},
      {gameKey:'rally',published:true,startDate:'2999-01-01',endDate:'2999-02-01'},
      {gameKey:'breakout',published:false,startDate:'2000-01-01',endDate:'2000-02-01'},
    ]
    const rows = {
      profile_sessions: session ? [{profile_id:'me'}] : [], profiles:[{id:'me'}],
      app_settings:path.includes('game_schedule') ? [{setting_value:{schedule}}] : [],
      arcade_records:[score('me',100),score('other',200)],
      arcade_plays:[{game_key:'balance',rounds:15}],
    }
    return {ok:true,json:async()=>rows[path.split('?')[0]] || []}
  })
  async function get(arcade) {
    const res = {setHeader(){},status(code){this.code=code;return this},json(body){this.body=body}}
    await handler({method:'GET',headers:{'x-simkoll-code':'arcade-test',cookie:'simkoll_session=test'},query:{games:'true',arcade,profileId:'other'}},res)
    return res
  }
  await get('false')
  assert.ok(!paths.some(path => path.startsWith('arcade_')))
  const response = await get('true')
  assert.equal(response.code,200)
  assert.deepEqual(Object.keys(response.body.standings),['balance'])
  assert.equal(response.body.standings.balance.personal.rank,2)
  assert.equal(response.body.standings.balance.activity,15)
  assert.ok(paths.some(path=>path.startsWith('arcade_plays?profile_id=eq.me&')))
  assert.ok(!paths.some(path=>path.startsWith('rally_times')))
  session = false
  assert.equal((await get('true')).code,403)
})

test('SQL 182 seeds historical activity once, keeps best scores, protects counters and cascades removal',
  {skip:!process.env.SIMKOLL_PGLITE_MODULE}, async t => {
  const {PGlite} = await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db = new PGlite()
  t.after(() => db.close())
  const id = '00000000-0000-4000-8000-000000000001'
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table profiles(id uuid primary key, display_name text);
    create table game_scores(profile_id uuid, game_key text, score integer, created_at date);
    create table rally_times(profile_id uuid);
    insert into profiles values ('${id}', 'Example');
    insert into game_scores values ('${id}','balance',15,'2026-02-01'), ('${id}','balance',11,'2026-03-01');
    insert into rally_times values ('${id}');
    grant select on profiles, game_scores to service_role;
  `)
  const sql = await readFile(new URL('../supabase/migrations/182_arcade_plays.sql',import.meta.url),'utf8')
  await db.exec(sql)
  await db.exec(sql)
  await db.exec(`set role service_role; select record_arcade_round('${id}', 'balance'); select record_arcade_round('${id}', 'balance');`)
  assert.deepEqual((await db.query('select rounds::int from arcade_plays order by game_key')).rows,[{rounds:4},{rounds:1}])
  assert.deepEqual((await db.query('select score from arcade_records')).rows,[{score:15}])
  await db.exec('set role authenticated')
  await assert.rejects(db.exec('select * from arcade_records'),/permission denied/)
  await assert.rejects(db.exec('select * from arcade_plays'),/permission denied/)
  await assert.rejects(db.exec(`select record_arcade_round('${id}','balance')`),/permission denied/)
  await db.exec('reset role; delete from profiles')
  assert.deepEqual((await db.query('select * from arcade_plays')).rows,[])
})
