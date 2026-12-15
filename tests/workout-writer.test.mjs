import assert from 'node:assert/strict'
import test from 'node:test'
import { parseWorkoutContent } from '../shared/workout-content.js'
import {
  WORKOUT_REPEAT_PRESETS, analyzeWorkoutDraft, formatWorkoutNotation, moveWorkoutDraftBlock, readWorkoutRepeat, replaceWorkoutDraftBlock,
  usableWorkoutMeasures, workoutPaceSeconds, writeWorkoutRepeat,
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

test('F zones on headings and series count meters independently of warm-up and cooldown', () => {
  const text = [
    'Insim F1', '400 m lugnt @ 8:00', 'F2 Frisim', '4 × 100 m teknik @ 1:55',
    'Huvudserie F3', '2 × [', '  100 m FR @ 15 s vila', '  50 m f4 teknikfart @ 1:00',
    '  F5: 50 m sprint @ 1:00', ']', 'Avsim', '200 m F1 @ 4:00',
  ].join('\n')
  const report = analyzeWorkoutDraft(text, { pace: 95 })
  assert.equal(report.meters, 1400)
  assert.equal(report.seconds, 1610)
  assert.equal(report.unparsed, 0)
  assert.equal(report.sprintMeters, 100)
  assert.equal(report.missingWarmup, false)
  assert.equal(report.missingCooldown, false)
  assert.equal(report.blocks[2].zone, 'mixed')
  assert.deepEqual(report.segments.map(item => [item.zone, item.meters]), [
    ['f1', 400], ['f2', 400], ['f3', 200], ['f4', 100], ['f5', 100], ['f1', 200],
  ])
})

test('measured splits get their own zones while progressions keep a mixed classification', () => {
  const text = '4 × 50 m · 25 m F2 + 25 m F4 @ 15 s vila\n100 m från F2 till snabbt @ 2:00\n100 m F2–F3 @ 2:00'
  const withPaces = analyzeWorkoutDraft(text, { pool: 50, pace: 95, zonePaces: { f2: 120, f4: 80 } })
  assert.deepEqual(withPaces.segments, [
    { zone: 'f2', meters: 100 }, { zone: 'f4', meters: 100 }, { zone: 'mixed', meters: 200 },
  ])
  assert.deepEqual(withPaces.badDistances, [])
  assert.equal(withPaces.seconds, 485)
  const withoutF4Pace = analyzeWorkoutDraft(text, { pace: 95, zonePaces: { f2: 120 } })
  assert.equal(withoutF4Pace.seconds, null)
  assert.equal(withoutF4Pace.knownSeconds, 240)
  assert.equal(analyzeWorkoutDraft('50 m F20').segments[0].zone, 'unspecified')
})

test('a set uses its own zone pace and keeps the written start interval', () => {
  const text = '4 × 100 m F3 @ 15 s vila\n2 × 100 m F2 @ 1:30\n2 × 100 m F3 @ 1:30\n100 m F5'
  const report = analyzeWorkoutDraft(text, { pace: 95 })
  assert.equal(report.seconds, null)
  assert.equal(report.knownSeconds, 785)
  assert.equal(report.sprintMeters, 0)
  assert.deepEqual(report.shortStarts, [{ line: 3, interval: 90, estimate: 95 }])
  const withF5Pace = analyzeWorkoutDraft(text, { pace: 95, zonePaces: { f5: 65 } })
  assert.equal(withF5Pace.seconds, 850)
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

test('a repeated main set keeps the rest row and measures the time of the whole rounds', () => {
  const { title, repetitions, start, steps } = WORKOUT_REPEAT_PRESETS[0]
  const content = writeWorkoutRepeat({ title, repetitions, start, steps })
  const [heading, repeat] = parseWorkoutContent(content)
  assert.equal(heading.text, 'Huvudserie')
  assert.equal(repeat.count, '3')
  assert.equal(repeat.start, 'Start 2:40')
  assert.deepEqual(repeat.rows.map(row => row.text), steps.split('\n'))
  assert.deepEqual(readWorkoutRepeat(content), { title, repetitions, start, steps })
  assert.deepEqual(usableWorkoutMeasures(analyzeWorkoutDraft(content)), { distanceMeters: 300, durationMinutes: 8 })
})

test('a leg set can be edited and removed independently from the other sets', () => {
  const main = 'MAIN\n3 × [\n  100 m frisim\n] · Start 2:40'
  const legs = writeWorkoutRepeat({ ...WORKOUT_REPEAT_PRESETS[1], start: '2:00' })
  const workout = [main, legs, 'Avsim\n200 m lugnt @ 4:00'].join('\n\n')
  const report = analyzeWorkoutDraft(workout)
  assert.equal(readWorkoutRepeat(main).title, 'MAIN')
  assert.equal(report.blocks.length, 3)
  assert.equal(report.meters, 800)
  assert.equal(report.seconds, 1200)
  const legBlock = report.blocks[1]
  assert.equal(legBlock.title, 'Ben')
  const edited = writeWorkoutRepeat({ ...readWorkoutRepeat(legBlock.text), title: '', repetitions: '2' })
  const editedReport = analyzeWorkoutDraft(replaceWorkoutDraftBlock(workout, legBlock, edited))
  assert.equal(editedReport.blocks.length, 3)
  assert.equal(editedReport.meters, 650)
  assert.equal(editedReport.seconds, 960)
  const removed = analyzeWorkoutDraft(replaceWorkoutDraftBlock(workout, legBlock, ''))
  assert.deepEqual(removed.blocks.map(block => block.text), [main, 'Avsim\n200 m lugnt @ 4:00'])
  assert.equal(removed.meters, 500)
  assert.equal(removed.seconds, 720)
  assert.equal(replaceWorkoutDraftBlock(main + '\n\n', analyzeWorkoutDraft(main).blocks[0], ''), '')
})

test('the repeat editor accepts valid starts and preserves imported repeats with closing notes', () => {
  const preset = WORKOUT_REPEAT_PRESETS[0]
  assert.throws(() => writeWorkoutRepeat({ ...preset, start: '2:90' }), /startintervall/)
  assert.throws(() => writeWorkoutRepeat({ ...preset, repetitions: '1e3' }), /antal varv/)
  assert.throws(() => writeWorkoutRepeat({ ...preset, steps: '2 × [\n50 m frisim' }), /klamrarna/)
  assert.equal(readWorkoutRepeat('Benserie\n2x {\n50 m frisimben\n}').title, 'Benserie')
  assert.equal(readWorkoutRepeat('2x [\n50 m\n] · Vila efter blocket'), null)
})

test('older AI time windows create their own sections and retain coaching notes', () => {
  const text = [
    '0–16 | INSIM – 400 m, 16 min', '200 m valfritt, lugnt. Startfönster 4:00.', '2×100 m medley. Start 2:30.',
    'RPE 2–3. Fenor vid behov.', '16–30 | BEN OCH KROPPSLINJE – 400 m, 14 min', '2× [',
    '  4×50 m: 25 m lugna ben + 25 m helsim. Start 1:30.', ']', '12 min intervalltid + 2 min gemensam återkoppling.',
    '44–77 | HUVUDSERIE: ÖVERFÖR TEKNIKEN – 1 200 m, 33 min', '3× [',
    '  4×50 m spec: 25 m teknikövning + 25 m helsim. Start 1:15.',
    '  2×100 m jämn, kontrollerad simning. Start 2:30.', '  1 min återkoppling och vattenpaus.', ']',
    'Varje block: 400 m och 11 min inklusive återkoppling.', 'Block 1: kroppslinje och lugnt huvud.',
  ].join('\n')
  const report = analyzeWorkoutDraft(text)
  assert.deepEqual(report.blocks.map(block => [block.title, block.meters]), [
    ['INSIM', 400], ['BEN OCH KROPPSLINJE', 400], ['HUVUDSERIE: ÖVERFÖR TEKNIKEN', 1200],
  ])
  assert.equal(report.blocks[2].seconds, 33 * 60)
  assert.equal(report.meters, 2000)
  assert.equal(report.unparsed, 0)
  assert.equal(report.segments[0].meters, 400)
  assert.ok(parseWorkoutContent(text).some(row => row.type === 'note' && row.text.includes('Fenor vid behov')))
  assert.equal(analyzeWorkoutDraft('4×50 m: 25 m teknik + 50 m helsim. Start 1:15.').unparsed, 1)
})

test('compact notation preserves sendoffs, rest, repeats and the notes in a published workout', () => {
  const source = [
    'Insim', '4x100m frisim F2 @ 1:35', '',
    '16–30 | BEN OCH TEKNIK – 300 m, 14 min', '2x [',
    '  2x50 m ryggsim st. 0,55', '  2x25 m fjärilsim @ 15 s vila', '  10 sek vila',
    '] · Start 5:00', '> Känn efter i frisimmet och håll kroppen rak.',
    'Avsim', '100 m medley.',
  ].join('\n')
  const formatted = formatWorkoutNotation(source)
  assert.match(formatted, /^## Insim:\n4 × 100 m FR F2 · Start 1:35/)
  assert.match(formatted, /16–30 \| BEN OCH TEKNIK – 300 m, 14 min\n2 × \[/)
  assert.match(formatted, /2 × 50 m BK · Start 0:55\n  2 × 25 m FL @ 15 s vila\n  10 sek vila/)
  assert.match(formatted, /\] · Start 5:00\n> Känn efter i frisimmet och håll kroppen rak\.\n## Avsim:\n100 m IM\.$/)
  assert.equal(formatWorkoutNotation(formatted), formatted)
  const options = { pool: 25, pace: 87 }
  const before = analyzeWorkoutDraft(source, options)
  const after = analyzeWorkoutDraft(formatted, options)
  assert.equal(after.meters, before.meters)
  assert.equal(after.seconds, before.seconds)
  assert.equal(after.unparsed, before.unparsed)
  assert.deepEqual(after.segments, before.segments)
})

test('progression and easy rep inside a parenthesized leg block', () => {
  for (const wrapped of [true, false]) {
    const rows = '100 fr · F2 · Platta–Fenor · st. 2,30\n4x25 spec · 10–15–20 max+ 1 Lös · Valf Utr · st. 1,00'
    const report = analyzeWorkoutDraft('## Ben:\n2 × [\n' + (wrapped ? '(' + rows + ')' : rows) + '\n]')
    assert.equal(report.meters, 400)
    assert.equal(report.seconds, 780)
  }
})
