import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchTempusResults, parseTempusPage, tempusResultRows, storeTempusRows, newTempusBests } from '../server/tempus-results.js'
import { checkedMeet, compareQualification } from '../shared/qualifications.js'
import { competitionCourses, recentCompetitionResults } from '../src/competition-results.js'
const row = (id = 1) => ({ event_name: '100 m frisim', result_date: `2026-01-${String(id % 28 + 1).padStart(2, '0')}`, swim_time: `${id}:00`, pool_type_name: '25m', result_time: id * 100, competition_name: 'Testtävling' })
const page = (props) => new Response(`<div data-page="${JSON.stringify({ props }).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div>`)
const history = ({fetcher, ...options}, best = []) => fetchTempusResults('123', {
  toDate: '2026-12-28', ...options,
  fetcher: async (url, init) => {
    assert.equal(init.redirect, 'manual')
    if (!init.method) {
      const overview = page({ swimmer: { swimmer_id: 123 }, results_short: { data: best }, results_long: { data: [] } })
      overview.headers.append('Set-Cookie', 'XSRF-TOKEN=fixture%3D; Path=/')
      overview.headers.append('Set-Cookie', 'session=test; HttpOnly')
      return overview
    }
    assert.equal(init.method, 'POST')
    assert.equal(init.headers['X-XSRF-TOKEN'], 'fixture=')
    assert.equal(init.headers.cookie, 'XSRF-TOKEN=fixture%3D; session=test')
    assert.deepEqual(JSON.parse(init.body), { from_date: '2000-01-01', to_date: '2026-12-28', best_time_only: false, filter: {} })
    return fetcher(url)
  },
})
test('a slower swim after a PB qualifies in the correct season, even behind 20 later swims', async () => {
  const pb = { ...row(), swimmer_id: 123, event_name: '100m Freestyle', pool_type_name: '25 M', result_date: '2025-10-12', result_time: 6004, swim_time: '01:00.04' }
  const qualifier = { ...pb, result_date: '2026-06-14', result_time: 6040, swim_time: '01:00.40', competition_name: 'Sommarcupen' }
  const later = Array.from({ length: 21 }, (_, i) => ({ ...pb, result_date: '2026-12-' + String(i+1).padStart(2, '0'), result_time: 6100, swim_time: '01:01.00' }))
  const long = { ...qualifier, pool_type_name: '50 M', result_time: 5900, swim_time: '00:59.00' }
  const fetched = await history({ fetcher: async url => {
    assert.equal(url, 'https://www.tempusopen.se/swimmers/123/swimming')
    return page({ swimmer: { swimmer_id: 123 }, results_short: { data: [pb, ...later, qualifier] }, results_long: { data: [long] } })
  } }, [pb])
  assert.equal(fetched.complete, true)
  const all = tempusResultRows('s', fetched.results)
  assert.equal(all.length, 24)
  const saved = []
  await storeTempusRows(async (_, opts) => { saved.push(...JSON.parse(opts.body)); return { ok: true } }, all)
  assert.deepEqual(newTempusBests(saved, new Map([['100m Freestyle|25 M', 6004]]), '2026-12-28'), [])
  const category = 'Damer'
  const meet = checkedMeet({ title: 'Exempel', starts: '2026-01-01', ends: '2026-12-28', season: 2026,
    standards: [{ category, event: '100 m frisim', pool: 25, time: '1:00,50' }] })
  const manual = { ...saved[0], result_date: '2026-04-04', source: 'manual', result_time: 5700 }
  const dsq = { ...manual, source: 'tempus', swim_time: 'DSQ' }
  const input = [...saved, manual, dsq]
  const [event] = compareQualification(meet, category, input)
  assert.equal(event.status, 'qualified')
  assert.deepEqual(event.top.result, { time: 6040, date: '2026-06-14', meet: 'Sommarcupen' })
  assert.equal(event.top.diff, -10)
  const [course, other] = competitionCourses(input, { ...meet, category })
  assert.equal(course.pb.time, 6004)
  assert.equal(course.best.time, 6040)
  assert.deepEqual(course.standard, event.top)
  assert.equal(course.races.length, 22)
  assert.equal(recentCompetitionResults(course.races).includes(course.best), false)
  assert.equal(other.pb.time, 5900)
  assert.equal(other.standard, undefined)
  const [empty] = competitionCourses(input, { starts: '2026-01-01', ends: '2026-06-13' })
  assert.equal(empty.pb.time, 6004)
  assert.equal(empty.best, undefined)
})

test('a PB overview is never mistaken for a history when the search fails or is incomplete', async () => {
  const pbOnly = () => page({ results_short: { data: [row()] } })
  await assert.rejects(fetchTempusResults('123', { fetcher: pbOnly }), /öppna sökningen/)
  await assert.rejects(history({ fetcher: () => new Response(null, { status: 419 }) }), /419/)
  await assert.rejects(history({ fetcher: () => page({ best_time_only: true, results_short: { data: [row()] } }) }), /alla lopp/)
  await assert.rejects(history({ fetcher: () => page({ results_short: { data: [{ ...row(), swimmer_id: 999 }] } }) }), /annan simmare/)
  const incomplete = await history({ fetcher: pbOnly }, [row(2)])
  assert.equal(incomplete.complete, false)
  assert.match(incomplete.warnings[0], /saknas/)
})

test('Tempus histories with more than 500 results are preserved and stored in bounded batches', async () => {
  const result = await history({ fetcher: async () => page({ results_short: { data: Array.from({ length: 701 }, (_, index) => row(index + 1)) }, results_long: { data: [] } }) })
  assert.equal(result.results.length, 701)
  assert.equal(result.complete, true)
  const batchSizes = []
  const stored = await storeTempusRows(async (_, options) => { batchSizes.push(JSON.parse(options.body).length); return new Response(null, { status: 201 }) }, tempusResultRows('profile', result.results))
  assert.deepEqual(batchSizes, [250, 250, 201])
  assert.equal(stored.saved, 701)
})
test('next-page links for both pools are followed with filters preserved and duplicate results merged', async () => {
  const visited = []
  const result = await history({ fetcher: async (url) => {
    const parsed = new URL(url); visited.push(url)
    assert.equal(parsed.origin, 'https://www.tempusopen.se')
    if (!parsed.searchParams.has('short_page') && !parsed.searchParams.has('long_page')) return page({ results_short: { data: [row(1)], next_page_url: '/swimmers/123/swimming?short_page=2' }, results_long: { data: [], links: { next: '/swimmers/123/swimming?long_page=2' } } })
    return page({ results_short: { data: [row(1), row(parsed.searchParams.has('short_page') ? 2 : 3)] }, results_long: { data: [] } })
  } })
  assert.equal(visited.length, 3)
  assert.equal(result.results.length, 3)
  assert.equal(result.complete, true)
})
test('failed, unsafe and truncated pagination are explicitly incomplete without arbitrary outbound requests', async () => {
  const unsafe = await history({ fetcher: async () => page({ results_short: { data: [row()], next_page_url: 'https://other.invalid/private' } }) })
  assert.equal(unsafe.pages, 1)
  assert.equal(unsafe.complete, false)
  const capped = await history({ maxPages: 1, fetcher: async () => page({ results_short: { data: [row()], next_page_url: '/swimmers/123/swimming?page=2' } }) })
  assert.equal(capped.complete, false)
  let request = 0
  const failed = await history({ fetcher: async () => ++request === 1 ? page({ results_short: { data: [row()], next_page_url: '/swimmers/123/swimming?page=2' } }) : new Response(null, { status: 503 }) })
  assert.equal(failed.complete, false)
  assert.equal(failed.results.length, 1)
  assert.throws(() => parseTempusPage('<html>Login</html>'))
})
test('old records and initial imports do not trigger PB awards; newly discovered faster historical records count in the baseline', () => {
  const previous = new Map([['100 frisim|25m', 6000]])
  const recent = { event: '100 frisim', pool: '25m', result_time: 5900, result_date: '2026-10-18' }
  const old = { ...recent, result_time: 5800, result_date: '2026-01-01' }
  assert.equal(newTempusBests([recent], previous, '2026-10-19').length, 1)
  assert.equal(newTempusBests([old], previous, '2026-10-19').length, 0)
  assert.equal(newTempusBests([recent, old], previous, '2026-10-19').length, 0)
  assert.equal(newTempusBests([recent], new Map(), '2026-10-19').length, 0)
})

test('Tempus JSON script preserves profile data and literal ampersands', async () => {
  const props = {swimmer:{swimmer_id:123,birth_year:'2013',class_name:'Kvinna',name:'A &amp; B'},results_short:{data:[row()]}}
  const html = '<script type="application/json" data-page="app">'+JSON.stringify({props})+'</script>'
  const result = await history({fetcher:async()=>new Response(html)})
  assert.deepEqual(result.swimmer,props.swimmer)
  assert.equal(result.results.length,1)
  assert.throws(()=>parseTempusPage('<script data-page="app" type="application/json">null</script>'))
})
