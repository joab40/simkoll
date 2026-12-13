import test from 'node:test'
import assert from 'node:assert/strict'
import { painHistory } from '../src/pain-history.js'
import { coachWeekAddDays } from '../shared/coach-week.js'

const today = '2026-01-03'
const shoulder = 'front-left-shoulder'
const row = (offset, pain, type = 'before') => ({ date: coachWeekAddDays(today, offset), pain, type })

test('different sides and views stay separate and repeat counts are calendar days', () => {
  const answers = [row(-2, { [shoulder]: 6 }), row(-2, { [shoulder]: 5 }, 'after'),
    row(-1, { [shoulder]: 3 }), row(0, { 'front-right-shoulder': 8, 'back-left-shoulder': 2 })]
  const { reports } = painHistory({ answers, today }, 7, '')
  assert.equal(reports.length, 3)
  assert.equal(reports[0].count, 2)
  assert.equal(reports[0].change, -3)
  assert.equal(reports[0].points.length, 3)
  assert.equal(reports[1].change, null)
  assert.equal(painHistory({ answers, today }, 7, 'after').reports[0].count, 1)
})

test('only explicit no counts as zero, and filters respect the period boundary', () => {
  const answers = [row(-7, { [shoulder]: 8 }), row(-6, {}), row(-5, { [shoulder]: 2 }),
    row(-4, { [shoulder]: 5 }), row(0, {}, 'after')]
  const { reports, answeredDays } = painHistory({ answers, today }, 7, '')
  assert.equal(answeredDays, 4)
  assert.deepEqual(reports[0].points.map(point => point.score), [2,5,0])
  assert.equal(reports[0].change, -2)
  assert.equal(painHistory({ answers, today }, 7, 'before').reports[0].change, 3)
  assert.equal(painHistory({ answers, today }, 28, '').reports[0].count, 3)
  assert.equal(painHistory({ answers, today }, 7, 'after').reports.length, 0)
})

test('same-day before and after answers do not establish a trend', () => {
  const answers = [row(0, { [shoulder]: 3 }), row(0, { [shoulder]: 7 }, 'after')]
  const [report] = painHistory({ answers, today }, 90, '').reports
  assert.equal(report.change, null)
  assert.equal(report.count, 1)
})

test('only coach can retrieve scoped pain history, with minimal fields and no caching', async t => {
  process.env.SUPABASE_URL = 'https://pain-fixture.invalid'
  process.env.SUPABASE_SECRET_KEY = 'test'
  process.env.SIMKOLL_SWIMMER_CODE = 'test-swimmer'
  process.env.SIMKOLL_COACH_CODE = 'test-coach'
  const { default: handler } = await import('../api/responses.js')
  const id = '11111111-2222-3333-4444-555555555555'
  const call = async (code, painHistory) => {
    const res = { setHeader(k,v) { this[k] = v }, status(n) { this.code = n; return this }, json(data) { this.data = data } }
    await handler({ method: 'GET', headers: { 'x-simkoll-code': code }, query: { painHistory } }, res)
    return res
  }
  const urls = []
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(new URL(url))
    return new Response(JSON.stringify([{ activity_date: today, day_type: 'after', pain: {}, comment: 'private' }]))
  })
  assert.equal((await call('test-swimmer', id)).code, 403)
  assert.equal((await call('test-coach', id + '&x')).code, 400)
  assert.equal(urls.length, 0)
  const res = await call('test-coach', id)
  assert.equal(res.code, 200)
  assert.equal(res['Cache-Control'], 'no-store')
  assert.equal(urls[0].searchParams.get('profile_id'), 'eq.' + id)
  assert.deepEqual(urls[0].searchParams.getAll('activity_date'), ['gte.' + coachWeekAddDays(res.data.today,-89), 'lte.' + res.data.today])
  assert.equal(res.data.answers[0].comment, undefined)
  assert.deepEqual(res.data.answers[0].pain, {})
})
