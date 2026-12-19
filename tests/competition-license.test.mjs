import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { normalizeLicense } from '../shared/competition-license.js'

process.env.SUPABASE_URL = 'https://licence.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.COACH_SESSION_SECRET = 'fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer'
process.env.SIMKOLL_COACH_CODE = 'shared'
const { createCoachToken } = await import('../server/coach-auth.js')
const { default: handler } = await import('../api/profiles.js')
const id = '88888888-0000-4000-8000-111111111111'
const other = '88888888-0000-4000-8000-222222222222'
const coach = role => createCoachToken({ id: other, role })
const save = { action: 'set-competition-license', profileId: id, licenseCode: ' ab1234 ', verified: true }

function fixture(t, { active = true, conflict = false, session = true } = {}) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (resource, options) => {
    const url = new URL(resource)
    const table = url.pathname.split('/').at(-1)
    const body = options.body && JSON.parse(options.body)
    calls.push({ table, resource, method: options.method, body })
    if (table === 'coach_accounts') return Response.json(session ? [{ id: other }] : [])
    if (table === 'profile_sessions') return Response.json(session ? [{ profile_id: id }] : [])
    if (table === 'profiles') return Response.json(active ? [{ id, approval_status: 'approved' }] : [])
    if (table === 'audit_logs') return new Response(null, { status: 201 })
    if (table === 'swimmer_competition_licenses') {
      if (conflict) return Response.json({ code: '23505', details: 'AB1234 secret' }, { status: 409 })
      if (options.method === 'DELETE') return new Response(null, { status: 204 })
      return Response.json([{ license_code: body?.license_code || 'AB1234', verified_at: body?.verified_at || null, internal: true }])
    }
    throw new Error(table)
  })
  async function run(code, query = {}, body, cookie = 'simkoll_session=test') {
    const response = {
      setHeader(k,v) { this[k] = v }, status(status) { this.code = status; return this }, json(data) { this.data = data },
    }
    await handler({ headers: { 'x-simkoll-code': code, cookie }, query, method: body ? 'POST' : 'GET', body }, response)
    assert.equal(response['Cache-Control'], 'no-store')
    return response
  }
  return { calls, run }
}

test('licence validation preserves leading zeroes, rejects personal identity numbers and unsafe input', () => {
  assert.equal(normalizeLicense(' 0a2b3 '), '0A2B3')
  for (const bad of [null, 123, [], '  ', 'AB', 'ABC', '1234567890', '20010101-1234', '010101+1234', '200101011234', 'A200101011234', 'AB&12', 'a'.repeat(16)+'1']) {
    assert.equal(normalizeLicense(bad), '')
  }
})

test('personal licence is session scoped and never exposed by the profile list', async t => {
  const { calls, run } = fixture(t)
  const own = await run('swimmer', { competitionLicense: 'self', profileId: other })
  assert.deepEqual(own.data, { license: { code: 'AB1234', verifiedAt: null } })
  assert.ok(calls.at(-1).resource.includes('profile_id=eq.' + id + '&'))
  assert.equal((await run('swimmer', { competitionLicense: other })).code, 403)
  assert.equal((await run('swimmer', { competitionLicense: 'self' }, undefined, '')).code, 401)
  assert.equal((await run('swimmer', {}, save)).code, 403)
  assert.equal((await run(coach('superadmin'))).code, 200)
  assert.equal(calls.filter(c => c.table === 'swimmer_competition_licenses').length, 1)
})

test('ordinary coaches and shared codes cannot read or change licences or transfer club backups', async t => {
  const { calls, run } = fixture(t)
  for (const code of ['shared', coach('coach')]) {
    assert.equal((await run(code, { competitionLicense: id })).code, 403)
    assert.equal((await run(code, {}, save)).code, 403)
  }
  for (const code of ['shared', coach('coach'), coach('head_coach')]) {
    assert.equal((await run(code, { backup: 'export' })).code, 403)
    assert.equal((await run(code, {}, { action: 'backup-import' })).code, 403)
  }
  assert.ok(calls.every(call => call.table === 'coach_accounts'))
})

test('inactive profile and revoked coach session prevent writes', async t => {
  const { calls, run } = fixture(t, { active: false })
  assert.equal((await run(coach('head_coach'), {}, save)).code, 404)
  assert.ok(!calls.some(call => call.table === 'swimmer_competition_licenses'))
  t.mock.restoreAll()
  const expired = fixture(t, { session: false })
  assert.equal((await expired.run(coach('superadmin'), {}, save)).code, 401)
  assert.equal((await expired.run('swimmer', { competitionLicense: 'self' })).code, 401)
})

test('privileged coaches can read, save, correct and remove. No licence in URLs or audit', async t => {
  const { calls, run } = fixture(t)
  for (const code of [coach('head_coach'), coach('superadmin')]) {
    assert.equal((await run(code, { competitionLicense: id + '&select=*' })).code, 400)
    assert.equal((await run(code, { competitionLicense: id })).code, 200)
    assert.equal((await run(code, {}, { ...save, licenseCode: '0101011234' })).code, 400)
    const { data } = await run(code, {}, save)
    assert.equal(data.license.code, 'AB1234')
    assert.ok(Date.parse(data.license.verifiedAt))
    assert.equal((await run(code, {}, { ...save, licenseCode: 'AB1235', verified: false })).data.license.verifiedAt, null)
    assert.deepEqual((await run(code, {}, { ...save, licenseCode: null })).data, { license: null })
  }
  assert.equal(calls.filter(c => c.table === 'audit_logs').length, 6)
  assert.equal(calls.filter(c => c.method === 'DELETE' && c.resource.endsWith('profile_id=eq.'+id)).length, 2)
  assert.ok(calls.every(c => !/AB123/i.test(c.resource)))
  assert.doesNotMatch(JSON.stringify(calls.filter(c => c.table === 'audit_logs')), /AB123/i)
})

test('duplicate responses reveal neither number nor owner', async t => {
  const { run } = fixture(t, { conflict: true })
  const response = await run(coach('head_coach'), {}, save)
  assert.equal(response.code, 409)
  assert.doesNotMatch(JSON.stringify(response.data), /AB1234|secret/)
})

test('SQL 174 enforces access, uniqueness and removal on archive or hard delete', { skip: !process.env.SIMKOLL_PGLITE_MODULE }, async t => {
  const { PGlite } = await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.profiles(id uuid primary key, active boolean default true, approval_status text default 'approved');
    grant all on public.profiles to service_role;
    insert into public.profiles(id) values ('${id}'), ('${other}');`)
  const sql = await readFile(new URL('../supabase/migrations/174_swimmer_competition_licenses.sql', import.meta.url), 'utf8')
  await db.exec(sql)
  await db.exec(sql)
  const insert = (profile, value) => db.query('insert into swimmer_competition_licenses(profile_id,license_code) values ($1,$2)', [profile, value])
  const all = () => db.query('select * from swimmer_competition_licenses')
  await db.exec('set role service_role')
  await insert(id, 'AB1234')
  await assert.rejects(insert(other, 'AB1234'), { code: '23505' })
  await assert.rejects(insert(other, '200101011234'), { code: '23514' })
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role)
    await assert.rejects(all(), { code: '42501' })
  }
  await db.exec('set role service_role')
  await db.query("update profiles set approval_status='pending' where id=$1", [id])
  assert.equal((await all()).rows.length, 1)
  await assert.rejects(db.query("update swimmer_competition_licenses set license_code='ABC234'"), { code: '23503' })
  await db.query('update profiles set active=false where id=$1', [id])
  assert.equal((await all()).rows.length, 0)
  await assert.rejects(insert(id, 'AB1234'), { code: '23503' })
  await insert(other, 'AB1234')
  await db.query('delete from profiles where id=$1', [other])
  assert.equal((await all()).rows.length, 0)
})
