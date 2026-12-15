import test from 'node:test'
import assert from 'node:assert/strict'
process.env.SUPABASE_URL = 'https://brief.invalid'
process.env.SUPABASE_SECRET_KEY = 'test'
const { buildBriefing, formSignals } = await import('../server/coach-briefing.js')
import { coachAnswer, coachIntent, coachHelp } from '../src/coach-briefing.js'

const today = '2026-12-14'
const groups = new Set(['junior'])
const modules = { trends: { scope: 'all' }, competition: { scope: 'all' } }
const data = {
  profiles: ['Ada','Alva','Alex'].map((display_name,id) => ({ display_name, id, training_group: id === 2 ? 'other' : 'junior' })),
  responses: [], illness: [], attendance: [], goals: [], times: [], results: [], plans: [], workouts: [],
}
const report = overrides => buildBriefing(today, groups, modules, { ...data, ...overrides })

test('coach phrases use fast path, feature help stays available', () => {
  for (const q of ['Bra att känna till om idag?', 'Hur har det gått idag?', 'något jag missat?', 'ge mig en update', 'uppdatering']) assert.equal(coachIntent(q), 'today')
  assert.equal(coachIntent('någon som är i form?'), 'form')
  assert.equal(coachIntent('någon som ser nertränad ut?'), 'fatigue')
  assert.equal(coachIntent('Någon bra funktion jag missat?'), 'tips')
  assert.equal(coachIntent('Vad är nytt i Simkoll?'), 'news')
  assert.doesNotMatch(coachHelp('news', false).text, /quiz/i)
  assert.equal(coachIntent('Hur fungerar testlopp?'), null)
  assert.equal(coachIntent('Vad är planerat den här veckan?'), null)
})

test('day report counts people, separates absent and missing, clarifies ambiguous follow-ups', () => {
  const snapshot = report({
    responses: [{ profile_id: 0, activity_date: today, day_type: 'before', pain: { 'front-left-knee': 5 } },
      { profile_id: 0, activity_date: today, day_type: 'after', pain: {} }],
    illness: [0,1,2].map(profile_id => ({ profile_id, activity_date: today, status: profile_id === 1 ? 'mild' : 'sick' })),
    attendance: [{ profile_id: 0, present: false }, { profile_id: 1, present: true }],
  })
  const overview = coachAnswer('today', snapshot)
  assert.equal(overview.choices.length, 3)
  assert.equal(coachIntent('vilka?', overview), 'clarify')
  assert.doesNotMatch(JSON.stringify(snapshot), /Alex/)
  assert.deepEqual(snapshot.sections.absence.lines, ['Ada · 1 pass'])
  assert.deepEqual(snapshot.sections.missing.lines, ['Alva'])
  assert.deepEqual(snapshot.sections.sick.lines, ['Ada'])
  assert.match(snapshot.sections.pain.lines[0], /knä.*5\/10.*Ingen smärta/)
  assert.equal(coachIntent('Vilka?', coachAnswer('sick', snapshot)), 'sick')
  assert.equal(coachIntent('Vilka?', coachAnswer('today', report({ illness: [{ profile_id: 0, activity_date: today, status: 'sick' }] }))), 'sick')
})

test('form needs two consistent signals on three different swim days in each window', () => {
  const rows = [1,2,7,8,9,14].map(day => ({
    activity_date: '2026-12-' + String(day).padStart(2,'0'), day_type: 'after', activity_type: 'swim',
    body: day <= 7 ? 3 : 4, speed_feeling: day <= 7 ? 3 : 5, profile_id: 0,
  }))
  assert.equal(formSignals(rows,today).topic, 'form')
  assert.equal(formSignals(rows.map(r => ({ ...r, body: 7-r.body, speed_feeling: 7-r.speed_feeling })),today).topic, 'fatigue')
  assert.equal(formSignals(rows.map(r => ({ ...r, body: 7-r.body })),today).topic, 'stable')
  assert.equal(formSignals([...rows.slice(1),rows[1],{...rows[0],competition:true}],today),null)
  assert.equal(formSignals(rows.map(r => ({ ...r, body: null })),today),null)
  const snapshot = buildBriefing(today, groups, {}, { ...data, responses: rows })
  assert.equal(snapshot.sections.form, undefined)
  assert.equal(snapshot.sections.races, undefined)
})

test('missing source stays unknown, goals use local completion day and planning flags only unlinked sessions', () => {
  const snapshot = report({ illness: null,
    goals: [{ created_at:'2026-12-07T23:15:00Z', development_goals: { profile_id: 1, title: 'Vändning' } }],
    plans: [{ id: 1, plan_date: today, activity_type: 'swim', title: 'Teknik', target_groups:['junior'] }],
    times: [{ profile_id: 0, result_date: today, kind:'test', result_time: 6312, stroke:'freestyle', distance_meters:100 }] })
  assert.equal(snapshot.partial,true)
  assert.equal(snapshot.sections.sick,undefined)
  assert.match(snapshot.sections.goals.lines[0], /Alva.*Vändning/)
  assert.match(snapshot.sections.plan.lines[0], /Teknik/)
  assert.match(snapshot.sections.test.lines[0], /1:03,12/)
})

test('coach-only endpoint with parallel database reads, no AI calls or public cache', async t => {
  process.env.SIMKOLL_COACH_CODE = 'fixture-coach'
  process.env.SIMKOLL_SWIMMER_CODE = 'fixture-swimmer'
  const { default: handler } = await import('../api/weekly-report.js')
  let pending = 0, peak = 0
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(new URL(url).hostname, 'brief.invalid')
    peak = Math.max(peak, ++pending)
    await new Promise(resolve => setImmediate(resolve))
    pending--
    return Response.json(url.includes('/profiles?') ? data.profiles : [])
  })
  const ask = async code => {
    const res = { setHeader(k,v){ this[k]=v }, status(n){ this.code=n; return this }, json(body){ this.body=body } }
    await handler({ method:'GET', query:{ briefing:'true',groups:'junior' }, headers:{ 'x-simkoll-code':code } },res)
    return res
  }
  assert.equal((await ask('fixture-swimmer')).code,403)
  assert.equal(peak,0)
  const result = await ask('fixture-coach')
  assert.equal(result.code,200)
  assert.match(result['Cache-Control'],/no-store/)
  assert.equal(result.body.partial,false)
  assert.ok(peak >= 8)
})

test('sick check-ins override mild symptoms and today excludes older times', () => {
  const snapshot = report({
    responses: [{profile_id:0, activity_date:today, day_type:'sick'}],
    illness: [{profile_id:0, activity_date:today, status:'mild'}],
    times: [{ profile_id:0, result_date:'2026-12-10', kind:'test', result_time:6312, stroke:'freestyle', distance_meters:100 }],
  })
  assert.deepEqual(snapshot.sections.sick.lines,['Ada'])
  assert.deepEqual(snapshot.sections.mild.lines,[])
  assert.match(coachAnswer('test',snapshot).text,/Ada/)
  assert.doesNotMatch(coachAnswer(coachIntent('Testlopp idag?'),snapshot).text,/Ada/)
  assert.equal(coachIntent('Hur ser trenden ut?',coachAnswer('sick',snapshot)),'illnessTrend')
})

import { coachRequest, prepareAnalysis } from '../src/coach-briefing.js'
const { modelBrief } = await import('../server/coach-analysis.js')

test('analyse evening, follow up on a cohort even if names match, isolate model input', () => {
  const snapshot = report({
    profiles: Array.from({length:6}, (_,id) => ({ id, display_name:'Ada', training_group:'junior' })),
    responses: [{profile_id:0, activity_date:today, day_type:'before', session_slot:'afternoon_swim'}],
    illness: [{profile_id:0,activity_date:today,status:'sick'}],
    times: [0,1].map(profile_id => ({profile_id,result_date:today,kind:'test',distance_meters:100,stroke:'freestyle',result_time:6000+profile_id})),
  })
  const intent = coachIntent('Hur ser det ut inför kvällens träning?')
  const analysis = prepareAnalysis(intent,snapshot)
  assert.match(analysis.answer.text,/1 planerar/)
  const brief = modelBrief({...analysis.input, question:'Ada', signals:{...analysis.input.signals, details:'Ada', test:'Ada'}})
  assert.ok(brief.signals.evening)
  assert.doesNotMatch(JSON.stringify(brief),/Ada|details|junior/)
  assert.equal(prepareAnalysis(intent,{...snapshot,size:2}).input,null)
  const sick = coachAnswer('sick',snapshot)
  const followup = coachRequest('Ja, vilka? Och hur har deras senaste testlopp gått?',sick)
  const reply = coachAnswer(followup,snapshot,sick)
  assert.match(reply.text,/1:00,00/)
  assert.doesNotMatch(reply.text,/1:00,01/)
})

test('inactivity alerts only at milestones, no history is not inactivity, pain requires separate days', () => {
  const response = {profile_id:0, day_type:'after', activity_date:today, pain:{'front-left-knee':4}}
  const snapshot = report({ activity:[{profile_id:0,last_active:'2026-12-07'},{profile_id:1,last_active:null}],
    responses:[response,{...response,activity_date:'2026-12-11'}] })
  assert.equal(coachIntent('Vilka har inte varit inloggade på ett tag?'),'inactive')
  assert.deepEqual(snapshot.alerts,['inactive','recurring'])
  assert.deepEqual(snapshot.sections.inactive.lines,['Ada · 7 dagar · senast 7/12'])
  assert.deepEqual(report({activity:[{profile_id:0,last_active:'2026-12-06'}],responses:[response,response]}).alerts,[])
  assert.deepEqual(report({activity:[{profile_id:0,last_active:'2026-11-30'}]}).alerts,['inactive'])
})
