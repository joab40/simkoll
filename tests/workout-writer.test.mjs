import assert from 'node:assert/strict'
import test from 'node:test'
import { parseWorkoutContent } from '../shared/workout-content.js'
import {
  analyzeWorkoutDraft, moveWorkoutDraftBlock, replaceWorkoutDraftBlock, usableWorkoutMeasures, workoutPaceSeconds,
} from '../shared/workout-writer.js'

test('start intervals and between-rep rests give separate time calculations', () => {
  const text = '8x50 frisim @ 1:10\n4x100 medley @ 15s vila'
  const [sendOff, rest] = parseWorkoutContent(text)
  assert.equal(sendOff.start, 'Start 1:10')
  assert.equal(rest.rest, '15s vila')
  const withoutPace = analyzeWorkoutDraft(text)
  assert.equal(withoutPace.meters, 800)
  assert.equal(withoutPace.seconds, null)
  assert.equal(withoutPace.knownSeconds, 560)
  assert.deepEqual(usableWorkoutMeasures(withoutPace), { distanceMeters: 800, durationMinutes: null })
  const paced = analyzeWorkoutDraft(text, { pool: 25, pace: workoutPaceSeconds('1:30') })
  assert.equal(paced.seconds, 965)
  assert.equal(paced.estimated, true)
  assert.deepEqual(usableWorkoutMeasures(paced), { distanceMeters: 800, durationMinutes: 17 })
  assert.equal(analyzeWorkoutDraft(text, { pool: 50, pace: workoutPaceSeconds('1:40') }).seconds, 1005)
  assert.equal(analyzeWorkoutDraft('4x100 medley · vila 15 s', { pace: 90 }).seconds, 405)
  assert.equal(workoutPaceSeconds('1:99'), null)
})

test('nested repeats multiply meters, keep intensity order and honor the whole-block start time', () => {
  const text = [
    'Insim', '400 m lugnt @ 8:00', 'Huvudserie', '3 × [', '  2 × 75 m tröskel @ 1:35', '  15 s vila',
    '  2x {', '    25 m sprint @ 0:30', '  }', '] · Start 5:00', 'Avsim', '200 m lugnt',
  ].join('\n')
  const report = analyzeWorkoutDraft(text, { pool: 50, pace: 90 })
  assert.equal(report.meters, 1200)
  assert.equal(report.seconds, 1560)
  assert.deepEqual(report.badDistances, [25, 75])
  assert.deepEqual(report.segments.map(item => [item.zone, item.meters]), [
    ['warmup', 400], ['threshold', 450], ['sprint', 150], ['cooldown', 200],
  ])
  assert.equal(report.missingWarmup, false)
  assert.equal(report.missingCooldown, false)
  assert.equal(report.blocks[1].text, text.split('\n').slice(2, 10).join('\n'))
})

test('checks flag short send-offs and high sprint volume without changing prescribed start times', () => {
  const report = analyzeWorkoutDraft('Sprint:\n30 × 50 m sprint St. 0,40', { pool: 50, pace: 100 })
  assert.equal(report.meters, 1500)
  assert.equal(report.seconds, 1200)
  assert.equal(report.estimated, false)
  assert.equal(report.sprintMeters, 1500)
  assert.equal(report.missingWarmup, true)
  assert.equal(report.missingCooldown, true)
  assert.deepEqual(report.shortStarts, [{ line: 2, interval: 40, estimate: 50 }])
})

test('unclosed repeats, compound distances and malformed times are never saved as complete summaries', () => {
  for (const text of ['3 × [\n4 × 50 m', '200 m frisim + 50 m löst', 'Teknik 400 m\n200 m']) {
    const report = analyzeWorkoutDraft(text, { pace: 90 })
    assert.ok(report.unparsed > 0)
    assert.deepEqual(usableWorkoutMeasures(report), { distanceMeters: null, durationMinutes: null })
  }
  const timed = analyzeWorkoutDraft('4 × 50 m @ 1:6', { pace: 90 })
  assert.deepEqual(usableWorkoutMeasures(timed), { distanceMeters: 200, durationMinutes: null })
})

test('moving an independent series preserves its text and keeps it out of the preceding labeled block', () => {
  const text = '8 × 50 m sprint @ 1:10\n\nAvsim\n200 m lugnt'
  const original = analyzeWorkoutDraft(text, { pace: 90 })
  const moved = moveWorkoutDraftBlock(text, original.blocks, 0, 1)
  const report = analyzeWorkoutDraft(moved, { pace: 90 })
  assert.equal(report.meters, 600)
  assert.deepEqual(report.segments.map(item => item.zone), ['cooldown', 'sprint'])
  assert.match(moved, /^Avsim\n200 m lugnt\n\nSerie:\n8 × 50 m sprint @ 1:10$/)
  assert.equal(replaceWorkoutDraftBlock(moved, report.blocks[0], 'Avsim\n100 m lugnt'), 'Avsim\n100 m lugnt\n\nSerie:\n8 × 50 m sprint @ 1:10')
})
