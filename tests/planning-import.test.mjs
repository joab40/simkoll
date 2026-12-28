import test from 'node:test'
import assert from 'node:assert/strict'
import XLSX from 'xlsx'
import { isoWeek, isoWeekMonday, planningImportMondays, validatePlanningSelection, planningDriveId, validatePlanningDraft, defaultPlanningCalendars, planningGroupChoices } from '../shared/planning-import.js'
import { openPlanningSpreadsheet, inspectPlanningSpreadsheet, planningSource, planningModelFile, parsePlanningTables, validPlanningSourceReference, normalizePlanningSourceReference, planningSourceReferenceHasContent } from '../server/planning-spreadsheet.js'
import { analyzePlanningFile, planningCalendarChoices, preparePlanningImport, loadPlanningFile, loadPlanningRows, planningDateConflict } from '../server/planning-import.js'
import { groupSwimOccasions } from '../shared/swim-workout-options.js'

const id = '11111111-1111-4111-8111-111111111111'
const row = { date: '2026-11-09', title: 'Fart', activityType: 'swim', timeOfDay: 'afternoon', distanceMeters: 3000, durationMinutes: null, notes: '', calendarKey: 'none' }
const week = { monday: '2026-11-09', groups: ['junior', 'ungdom_svart'], mode: 'add', sessions: [row] }
const selection = { groups: week.groups, mondays: [week.monday] }
const event = { calendarId: 'junior', uid: 'one', date: row.date, title: 'Träning Junior', time: '18:00', location: 'Himlabadet', targetGroups: ['junior'], durationMinutes: 120 }
const black = { ...event, calendarId: 'black', title: 'Träning Svart', targetGroups: ['ungdom_svart'] }
function fixture() {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Veckoplanering Junior-Ungdom Svart', null, null, null, null, null, null, null, null, null, null, null, 'Veckoplanering Ungdom Orange'],
    [null, 'Vecka', 'Datum'], [null, 46, '9-15 november'], [], ['Medel', 'Morgon', null, null, null, null, 'Eftermiddag'],
    ['Dag', 'Inriktning', 'Huvudserie', 'Längd', 'Banor', 'Tränare', 'Inriktning', 'Huvudserie', 'Längd', 'Banor', 'Tränare'],
    ['Måndag', null, null, null, null, null, 'Återhämtning', null, 3500],
    ['Tisdag', null, null, null, null, null, 'F2 Spec', 'Uppdelade träningstider', 4500],
    [null, null, null, null, null, null, 'Bröstsim/Medley', null, 4500],
    ['Onsdag', 'Benpass/Distans', '2 pass, välj 3000-4000', 3500, 3, 'E.W', 'Fart', '12x50 spec st.4,00', 3000],
    ['Torsdag', null, null, null, null, null, 'F2 Frisim', null, 4500],
    ['Fredag', 'Benpass/Distans', '2 pass, välj 3000-4000', 3500, null, null, 'Syra', '5x75 spec', 3000], ['Lördag'], ['Söndag', null, null, null, null, null, 'F2 Spec', null, 4000],
    ['Summa', null, null, 28000, null, null, null, 'Anpassa fartpass för sprint'],
  ])
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Närmsta veckorna')
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Old']]), 'Genomförda veckor 2025')
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Notes']]), 'Uppdelning tisdagar')
  return { workbook, bytes: XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }), fileName: 'Veckoplanering.xlsx' }
}

test('ISO weeks handle new year, week 53 and DST without local timezone arithmetic', () => {
  assert.deepEqual(isoWeek('2027-01-01'), { year: 2026, week: 53 })
  assert.equal(isoWeekMonday(2026, 46), '2026-11-09')
  assert.equal(isoWeekMonday(2026, 53), '2026-12-28')
  assert.throws(() => isoWeekMonday(2025, 53))
  assert.deepEqual(isoWeek('2026-03-29'), { year: 2026, week: 13 })
})
test('analysis selection validates actual groups and dates and supports four weeks over ISO year boundaries', () => {
  assert.deepEqual(planningImportMondays(2026, 53, 3), ['2026-12-28', '2027-01-04', '2027-01-11'])
  assert.deepEqual(validatePlanningSelection(selection), selection)
  for (const patch of [{ groups: [] }, { groups: ['everyone'] }, { groups: ['junior', 'junior'] }, { mondays: [] }, { mondays: ['2026-11-10'] }, { mondays: ['2026-02-30'] }, { mondays: [week.monday, week.monday] }, { mondays: planningImportMondays(2026, 46, 4).concat('2026-12-07') }]) assert.throws(() => validatePlanningSelection({ ...selection, ...patch }))
  assert.throws(() => planningImportMondays(2025, 53, 1))
  assert.throws(() => planningImportMondays(2026, 46, 5))
})
test('active dynamic coach groups are passed to analysis instead of rejected by the old three-group whitelist', async () => {
  const labels = { junior: 'Junior', ungdom_svart: 'Ungdom Svart', ungdom_orange: 'Ungdom Orange', junior_elit: 'Junior Elit' }
  const all = { groups: Object.keys(labels), mondays: [week.monday] }
  assert.deepEqual(validatePlanningSelection(all, labels), all)
  assert.throws(() => validatePlanningSelection({ ...all, groups: ['inactive_group'] }, labels), /inte längre aktiv/)
  const file = fixture()
  file.workbook.Sheets['Närmsta veckorna'].A1.v = 'Veckoplanering Junior Elit-Ungdom Svart'
  file.bytes = XLSX.write(file.workbook, { type: 'buffer', bookType: 'xlsx' })
  const draft = await analyzePlanningFile({}, file, { ...all, sheets: ['Närmsta veckorna'], useAi: false }, { groupLabels: labels })
  assert.equal(draft.weeks.length, 1)
  assert.deepEqual(draft.weeks[0].groups, ['ungdom_svart', 'junior_elit'])
  assert.ok(draft.missing.some(item => item.group === 'junior')) // Junior Elit is not Junior.
  const prepared = preparePlanningImport([{ ...week, groups: ['junior_elit'] }], [], [], id, labels)
  assert.deepEqual(prepared.rows[0].target_groups, ['junior_elit'])
  const original = process.env.OPENAI_API_KEY; process.env.OPENAI_API_KEY = 'fixture-only'
  try {
    const ai = await analyzePlanningFile({}, file, { groups: ['junior_elit'], mondays: [week.monday], sheets: ['Närmsta veckorna'], useAi: true }, { groupLabels: labels, log: async () => {}, fetch: async (_, options) => {
      const body = JSON.parse(options.body)
      assert.deepEqual(body.text.format.schema.properties.weeks.items.properties.groups.items.enum, ['junior_elit'])
      assert.match(body.input[1].content[0].text, /Junior Elit \(junior_elit\)/)
      return new Response(JSON.stringify({ status: 'completed', output_text: JSON.stringify({ warnings: [], weeks: [{ year: 2026, weekNumber: 46, groups: ['junior_elit'], sourceSheet: 'Närmsta veckorna', sourceRange: 'A2:K15', sourceDateLabel: '9-15 november', warnings: [], sessions: [{ ...row, sourceCells: 'G7:K7' }] }] }) }))
    } })
    assert.equal(ai.usedAi, true); assert.deepEqual(ai.weeks[0].groups, ['junior_elit'])
  } finally { if (original === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = original }
})
test('model file contains selected values only, not archive sheets, formulas or out-of-scope group tables', () => {
  const { workbook } = fixture()
  workbook.Sheets['Närmsta veckorna'].G7 = { t: 's', v: 'Återhämtning', f: 'EXTERNAL()' }
  const { sheets } = planningSource(workbook, ['Närmsta veckorna'])
  const blocks = parsePlanningTables(workbook, ['Närmsta veckorna'], 2026).weeks
  const file = planningModelFile(sheets, blocks)
  assert.equal(file.type, 'input_file')
  const exported = XLSX.read(Buffer.from(file.file_data.split(',')[1], 'base64'))
  assert.deepEqual(exported.SheetNames, ['Närmsta veckorna'])
  const sheet = exported.Sheets['Närmsta veckorna']
  assert.equal(sheet.A1.v, 'Veckoplanering Junior-Ungdom Svart')
  assert.equal(sheet.G7.v, 'Återhämtning'); assert.equal(sheet.G7.f, undefined)
  assert.equal(sheet.M1, undefined)
})
test('only Drive/Sheets IDs are accepted, not arbitrary external downloads', () => {
  assert.equal(planningDriveId('https://docs.google.com/spreadsheets/d/abcdefgh123/edit?usp=sharing'), 'abcdefgh123')
  assert.throws(() => planningDriveId('https://attacker.invalid/file/abcdefgh123'))
  assert.throws(() => planningDriveId('https://docs.google.com.attacker.invalid/spreadsheets/d/abcdefgh123'))
})
test('date labels flag wrong year/week combinations, including cross-month weeks', () => {
  assert.equal(planningDateConflict('2026-11-09', '9-15 november'), false)
  assert.equal(planningDateConflict('2026-11-09', '10-16 november'), true)
  assert.equal(planningDateConflict('2026-10-26', '26 oktober-1 november'), false)
  assert.equal(planningDateConflict('2026-11-09', '2025-11-10'), true)
})
test('workbook inspection excludes archive and support tabs; source parser preserves merged weekdays and alternatives', () => {
  const { bytes } = fixture(), workbook = openPlanningSpreadsheet(bytes)
  assert.deepEqual(inspectPlanningSpreadsheet(workbook, 'x.xlsx').sheets.map(sheet => sheet.suggested), [true, false, false])
  assert.equal(planningSource(workbook, ['Närmsta veckorna']).sheets.length, 1)
  const draft = parsePlanningTables(workbook, ['Närmsta veckorna'], 2026)
  assert.equal(draft.weeks.length, 1)
  assert.deepEqual(draft.weeks[0].groups, week.groups)
  const tuesday = draft.weeks[0].sessions.filter(row => row.date === '2026-11-10')
  assert.equal(tuesday.length, 2)
  assert.equal(tuesday[1].title, 'Bröstsim/Medley')
  assert.equal(tuesday[1].distanceMeters, 4500)
  assert.match(draft.weeks[0].sessions.find(row => row.timeOfDay === 'morning').notes, /3000-4000/)
  assert.ok(!draft.weeks[0].sessions.some(row => row.title === 'Summa'))
})
test('invalid, oversized and uncached formula sources fail safely', async () => {
  assert.throws(() => openPlanningSpreadsheet(Buffer.from('not excel')), /riktig/)
  const { workbook } = fixture()
  assert.throws(() => planningSource(workbook, ['nope']))
  workbook.Sheets['Närmsta veckorna'].B7 = { t: 'n', f: '1+1' }
  assert.throws(() => planningSource(workbook, ['Närmsta veckorna']), /saknar sparat resultat/)
  await assert.rejects(loadPlanningFile({ fileName: 'x.png', fileData: 'data:image/png;base64,AA==' }), /XLS/)
})
test('source references allow blank leading cells, absolute/sheet-qualified ranges, unions and merged weekdays', () => {
  const { workbook } = fixture()
  workbook.Sheets['Närmsta veckorna']['!merges'] = [{ s: { r: 7, c: 0 }, e: { r: 8, c: 0 } }]
  const sheet = planningSource(workbook, ['Närmsta veckorna']).sheets[0]
  assert.equal(normalizePlanningSourceReference(sheet, "'Närmsta veckorna'!$A$9 : $K$9"), 'A9:K9')
  assert.equal(planningSourceReferenceHasContent(sheet, 'A9:K9'), true) // A9 is blank, G9 has the activity.
  assert.equal(planningSourceReferenceHasContent(sheet, 'A9'), true) // Merged weekday anchored at A8.
  assert.equal(planningSourceReferenceHasContent(sheet, 'G9, I9:K9'), true)
  assert.equal(validPlanningSourceReference(sheet, 'G9–K9'), true)
  assert.equal(planningSourceReferenceHasContent(sheet, 'B8:F8'), false)
  assert.equal(validPlanningSourceReference(sheet, 'A999:K999'), false)
  assert.equal(validPlanningSourceReference(sheet, "'Wrong sheet'!A9:K9"), false)
  assert.equal(validPlanningSourceReference(sheet, 'K9:A9'), false)
})
test('draft validation rejects overlapping group weeks, dates outside week, missing slot and negative quantity', () => {
  assert.equal(validatePlanningDraft([week])[0].sessions[0].distanceMeters, 3000)
  assert.throws(() => validatePlanningDraft([week, week]), /förekommer/)
  for (const patch of [{ date: '2026-11-16' }, { timeOfDay: '' }, { distanceMeters: -10 }, { durationMinutes: 0 }, { date: '2026-02-30' }]) assert.throws(() => validatePlanningDraft([{ ...week, sessions: [{ ...row, ...patch }] }]))
})
test('calendar matches merge simultaneous groups, exclude other events and require deliberate ambiguous selection', () => {
  const choices = planningCalendarChoices([event, black, { ...event, title: 'Anmälan läger' }])
  assert.equal(choices.length, 1); assert.deepEqual(choices[0].groups, week.groups)
  const prepared = preparePlanningImport([{ ...week, sessions: [{ ...row, calendarKey: choices[0].key }] }], [], [event, black], id)
  assert.equal(prepared.rows[0].duration_minutes, 120)
  assert.equal(prepared.rows[0].location, 'Himlabadet')
  assert.equal(prepared.rows[0].calendar_link.keys.length, 2)
  assert.throws(() => preparePlanningImport([{ ...week, sessions: [{ ...row, calendarKey: '' }] }], [], [event, black], id), /Välj kalender/)
  assert.throws(() => preparePlanningImport([{ ...week, sessions: [{ ...row, calendarKey: choices[0].key }] }], [], [{ ...event, date: '2026-11-10' }], id), /ändrats/)
})
test('alternatives share an occasion, independent sessions do not; repeated imports skip exact duplicates', () => {
  const prepared = preparePlanningImport([{ ...week, sessions: [row, { ...row, title: 'Bröstsim', distanceMeters: 4500 }] }], [], [], id)
  assert.equal(prepared.rows[0].alternative_group_id, prepared.rows[1].alternative_group_id)
  const options = prepared.rows.map(p => ({ ...p, id: p.id, date: p.plan_date, activityType: p.activity_type, alternativeGroupId: p.alternative_group_id, timeOfDay: p.time_of_day }))
  assert.equal(groupSwimOccasions(options).length, 1)
  const split = preparePlanningImport([{ ...week, sessions: [row, { ...row, title: 'Eget pass', separate: true }] }], [], [], id)
  assert.notEqual(split.rows[0].alternative_group_id, split.rows[1].alternative_group_id)
  assert.equal(preparePlanningImport([week], prepared.rows, [], id).summary.duplicates, 1)
})
test('shared Excel plan splits into group-specific calendar times with no duplicated swimmer volume', () => {
  const calendars = [{ ...event, time: '14:00' }, { ...black, time: '16:00', durationMinutes: 110 }]
  const choices = planningCalendarChoices(calendars)
  const calendarByGroup = defaultPlanningCalendars(row, week.groups, choices)
  assert.equal(planningGroupChoices(row, 'junior', choices).length, 1)
  const prepared = preparePlanningImport([{ ...week, sessions: [{ ...row, calendarByGroup }] }], [], calendars, id)
  assert.equal(prepared.rows.length, 2)
  assert.deepEqual(prepared.rows.map(p => [p.target_groups, p.calendar_link.time, p.duration_minutes, p.distance_meters]), [[['junior'], '14:00', 120, 3000], [['ungdom_svart'], '16:00', 110, 3000]])
  assert.notEqual(prepared.rows[0].id, prepared.rows[1].id)
  assert.notEqual(prepared.rows[0].alternative_group_id, prepared.rows[1].alternative_group_id)
  assert.equal(preparePlanningImport([{ ...week, sessions: [{ ...row, calendarByGroup }] }], prepared.rows, calendars, id).rows.length, 0)
  const oldUnlinked = preparePlanningImport([week], [], [], id).rows
  assert.throws(() => preparePlanningImport([{ ...week, sessions: [{ ...row, calendarByGroup }] }], oldUnlinked, calendars, id), /okopplad grundplan/)
  assert.equal(preparePlanningImport([{ ...week, mode: 'replace', sessions: [{ ...row, calendarByGroup }] }], oldUnlinked, calendars, id).rows.length, 2)
  const alternatives = preparePlanningImport([{ ...week, sessions: [{ ...row, calendarByGroup }, { ...row, calendarByGroup, title: 'Bröstsim' }] }], [], calendars, id).rows
  for (const group of week.groups) {
    const own = alternatives.filter(p => p.target_groups.includes(group))
    assert.equal(own.length, 2)
    assert.equal(groupSwimOccasions(own.map(p => ({ date: p.plan_date, activityType: p.activity_type, alternativeGroupId: p.alternative_group_id }))).length, 1)
  }
  const simultaneous = [event, black], together = defaultPlanningCalendars(row, week.groups, planningCalendarChoices(simultaneous))
  assert.equal(preparePlanningImport([{ ...week, sessions: [{ ...row, calendarByGroup: together }] }], [], simultaneous, id).rows.length, 1)
  assert.throws(() => preparePlanningImport([{ ...week, sessions: [{ ...row, calendarByGroup }] }], [], [calendars[0]], id), /ändrats/)
  assert.throws(() => validatePlanningDraft([{ ...week, sessions: [{ ...row, calendarByGroup: { junior: 'none' } }] }]), /varje/)
  assert.throws(() => validatePlanningDraft([{ ...week, sessions: [{ ...row, calendarByGroup: { ...calendarByGroup, other: 'none' } }] }]), /varje/)
})
test('partial or ambiguous calendar coverage requires an explicit per-group choice', () => {
  const choices = planningCalendarChoices([event, { ...event, uid: 'two', time: '19:00' }])
  const partial = defaultPlanningCalendars(row, week.groups, choices)
  assert.deepEqual(partial, { junior: 'unresolved', ungdom_svart: 'unresolved' })
  assert.throws(() => preparePlanningImport([{ ...week, sessions: [{ ...row, calendarByGroup: partial }] }], [], [event], id), /varje grupp/)
  assert.deepEqual(defaultPlanningCalendars(row, week.groups, []), { junior: 'none', ungdom_svart: 'none' })
})
test('strength stays separate from swimming at the same time and place, including on server revalidation', () => {
  const gym = { ...event, uid: 'gym', title: 'Träning styrka', durationMinutes: 90 }
  const session = { ...row, activityType: 'strength', title: 'Styrketräning', distanceMeters: null }
  const calendars = [event, black, gym, { ...black, uid: 'gym', title: 'Styrketräning', durationMinutes: 90 }]
  const choices = planningCalendarChoices(calendars)
  assert.equal(choices.length, 2)
  const linked = value => ({ ...value, calendarByGroup: defaultPlanningCalendars(value, week.groups, choices) })
  const swimming = linked(row), strength = linked(session)
  assert.notEqual(strength.calendarByGroup.junior, swimming.calendarByGroup.junior)
  assert.deepEqual(planningGroupChoices(session, 'junior', choices).map(item => item.durationMinutes), [90])
  const prepare = sessions => preparePlanningImport([{ ...week, sessions }], [], calendars, id)
  const { rows } = prepare([swimming, { ...strength, durationMinutes: 75 }])
  assert.deepEqual(rows.map(item => item.duration_minutes), [120, 75])
  assert.throws(() => prepare([{ ...strength, calendarByGroup: swimming.calendarByGroup }]), /ändrats/)
  assert.throws(() => prepare([{ ...swimming, calendarByGroup: strength.calendarByGroup }]), /ändrats/)
  assert.throws(() => preparePlanningImport([{ ...week, sessions: [strength] }], [], [event, black], id), /ändrats/)
})
test('complementing an identical linked strength session survives PostgreSQL jsonb key ordering', () => {
  const gym = { ...event, title: 'Träning styrka', durationMinutes: 90 }
  const session = { ...row, activityType: 'strength', title: 'Styrketräning', distanceMeters: null, calendarKey: planningCalendarChoices([gym])[0].key }
  const input = [{ ...week, groups: ['junior'], sessions: [session] }]
  const [stored] = preparePlanningImport(input, [], [gym], id).rows
  stored.calendar_link = Object.fromEntries(Object.entries(stored.calendar_link).reverse())
  const repeat = preparePlanningImport(input, [stored], [gym], '22222222-2222-4222-8222-222222222222')
  assert.equal(repeat.summary.duplicates, 1)
  assert.equal(repeat.rows.length, 0)
})
test('strength only offers eligible group times and keeps conflicting or missing matches explicit', () => {
  const gym = { ...event, title: 'Styrka', durationMinutes: 90 }
  const session = { ...row, activityType: 'strength', title: 'Styrketräning', distanceMeters: null }
  const ignored = [black, { ...gym, time: '00:00' }, { ...gym, time: '09:00' }, { ...gym, date: '2026-11-10' },
    ...['Anmälan styrketräning', 'Landträning', 'Träning styrka läger', 'Tävling styrka', 'Möte styrka'].map(title => ({ ...gym, title }))]
  const defaults = items => defaultPlanningCalendars(session, week.groups, planningCalendarChoices([...ignored, ...items]))
  assert.deepEqual(defaults([]), { junior: 'none', ungdom_svart: 'none' })
  assert.equal(defaults([gym]).ungdom_svart, 'unresolved')
  const other = { ...gym, time: '19:00', uid: 'other' }
  assert.deepEqual(defaults([gym, other]), { junior: 'unresolved', ungdom_svart: 'unresolved' })
  const calendars = [gym, other, ...ignored]
  const calendarByGroup = { junior: defaults([other]).junior, ungdom_svart: 'none' }
  const result = preparePlanningImport([{ ...week, sessions: [{ ...session, calendarByGroup }] }], [], calendars, id)
  assert.deepEqual(result.rows.map(item => [item.target_groups, item.calendar_link.time]), [[['junior'], '19:00'], [['ungdom_svart'], undefined]])
})
test('published workouts and competition plans are protected from replacing', () => {
  const existing = [{ ...preparePlanningImport([week], [], [], id).rows[0], source_workout_id: id, updated_at: '2026-11-01T00:00:00Z' }]
  const prepared = preparePlanningImport([{ ...week, mode: 'replace' }], existing, [], id)
  assert.equal(prepared.summary.replaced, 0); assert.equal(prepared.summary.protected, 1); assert.equal(prepared.rows.length, 0)
})
test('complementing a previous import reuses its occasion and does not duplicate covered groups', () => {
  const previous = preparePlanningImport([week], [], [], id).rows
  const nextId = '22222222-2222-4222-8222-222222222222'
  const changed = preparePlanningImport([{ ...week, sessions: [{ ...row, title: 'Spec' }] }], previous, [], nextId)
  assert.equal(changed.rows[0].alternative_group_id, previous[0].alternative_group_id)
  const subset = preparePlanningImport([{ ...week, groups: ['junior'] }], previous, [], nextId)
  assert.equal(subset.rows.length, 0)
  const partlyCovered = preparePlanningImport([week], [{ ...previous[0], target_groups: ['junior'] }], [], nextId)
  assert.deepEqual(partlyCovered.rows[0].target_groups, ['ungdom_svart'])
})
test('incomplete existing planning cannot be used for overwrite', async () => {
  await assert.rejects(loadPlanningRows([week], async () => new Response('{}', { status: 500 })), /kunde inte hämtas/)
  await assert.rejects(loadPlanningRows([week], async () => new Response(JSON.stringify(Array(2001).fill({})))), /för stor/)
})
test('existing planning is paged below the database row cap, including a full first page', async () => {
  const offsets = []
  const rows = await loadPlanningRows([week], async path => { const offset = Number(new URL(`https://fixture.invalid/${path}`).searchParams.get('offset')); offsets.push(offset); return new Response(JSON.stringify(Array(offset ? 7 : 500).fill({}))) })
  assert.equal(rows.length, 507); assert.deepEqual(offsets, [0, 500])
})
test('GPT-6.1 uses selected source only, structured output, no storage, and validated references', async () => {
  const original = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'fixture-not-real'
  const { bytes, fileName } = fixture(), aiWeek = { ...week, weekNumber: 46, year: 2026, sourceSheet: 'Närmsta veckorna', sourceRange: 'A2:K15', sourceDateLabel: '9-15 november', warnings: [], sessions: [{ ...row, sourceCells: 'G7:K7' }] }
  const logs = []; let body
  const dependencies = { log: async (...args) => logs.push(args[1]), fetch: async (_, options) => { body = JSON.parse(options.body); return new Response(JSON.stringify({ status: 'completed', output_text: JSON.stringify({ weeks: [aiWeek], warnings: [] }) })) } }
  try {
    const draft = await analyzePlanningFile({}, { bytes, fileName }, { ...selection, sheets: ['Närmsta veckorna'], useAi: true }, dependencies)
    assert.equal(draft.weeks[0].monday, week.monday)
    assert.equal(body.model, 'gpt-6.1-sol'); assert.equal(body.store, false); assert.equal(body.text.format.strict, true)
    assert.match(body.input[1].content[0].text, /Junior \(junior\).*Ungdom Svart \(ungdom_svart\)/)
    assert.match(body.input[1].content[0].text, /vecka 46, ISO-år 2026, 2026-11-09 till 2026-11-15/)
    assert.equal(body.input[1].content[1].type, 'input_file')
    assert.equal(logs[0].feature, 'weekly_planning_import')
    aiWeek.sessions[0].sourceCells = "'Närmsta veckorna'!$A$9:$K$9"
    const blankLeading = await analyzePlanningFile({}, { bytes, fileName }, { ...selection, sheets: ['Närmsta veckorna'], useAi: true }, dependencies)
    assert.equal(blankLeading.usedAi, true); assert.equal(blankLeading.weeks[0].sessions[0].sourceCells, 'A9:K9')
    aiWeek.sessions[0].sourceCells = 'A999:K999'
    const fallback = await analyzePlanningFile({}, { bytes, fileName }, { ...selection, sheets: ['Närmsta veckorna'], useAi: true }, dependencies)
    assert.equal(fallback.usedAi, false); assert.match(fallback.warnings.join(' '), /direkt från Excel/)
    assert.ok(fallback.weeks[0].sessions.length > 1)
    const unknown = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(unknown, XLSX.utils.aoa_to_sheet([['Titel'], ['Fart']]), 'Planering')
    aiWeek.sourceSheet = 'Planering'; aiWeek.sourceRange = 'A1:A2'
    await assert.rejects(analyzePlanningFile({}, { bytes: XLSX.write(unknown, { type: 'buffer', bookType: 'xlsx' }), fileName }, { ...selection, sheets: ['Planering'], useAi: true }, dependencies), /cellhänvisningar/)
  } finally { if (original === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = original }
})
test('table analysis is scoped before review, preserves shared blocks and flags each missing group/week', async () => {
  const file = fixture()
  const draft = await analyzePlanningFile({}, file, { groups: ['ungdom_svart'], mondays: ['2026-11-09', '2026-11-16'], sheets: ['Närmsta veckorna'], useAi: false })
  assert.equal(draft.weeks.length, 1)
  assert.deepEqual(draft.weeks[0].groups, ['ungdom_svart'])
  assert.equal(draft.weeks[0].sessions.length, 9)
  assert.equal(draft.weeks[0].sessions.filter(row => row.date === '2026-11-10').length, 2)
  assert.match(draft.weeks[0].sessions[0].notes, /Medel/)
  assert.deepEqual(draft.missing, [{ group: 'ungdom_svart', monday: '2026-11-16' }])
  assert.match(draft.warnings.join(' '), /47.*hittades inte/)
  const empty = await analyzePlanningFile({}, file, { groups: ['ungdom_orange'], mondays: [week.monday], sheets: ['Närmsta veckorna'], useAi: false })
  assert.equal(empty.weeks.length, 0)
  assert.deepEqual(empty.missing, [{ group: 'ungdom_orange', monday: week.monday }])
  await assert.rejects(analyzePlanningFile({}, file, { sheets: ['Närmsta veckorna'], useAi: false }), /grupper/)
})
test('AI analyzes each requested week separately and scopes exported sheets without dropping group selection', async () => {
  const original = process.env.OPENAI_API_KEY; process.env.OPENAI_API_KEY = 'fixture-not-real'
  const file = fixture(), second = structuredClone(file.workbook.Sheets['Närmsta veckorna'])
  second.B3.v = 47; second.C3.v = '16-22 november'
  XLSX.utils.book_append_sheet(file.workbook, second, 'Nästa vecka')
  file.bytes = XLSX.write(file.workbook, { type: 'buffer', bookType: 'xlsx' })
  const prompts = []
  try {
    const draft = await analyzePlanningFile({}, file, { ...selection, mondays: [week.monday, '2026-11-16'], sheets: ['Närmsta veckorna', 'Nästa vecka'], useAi: true }, {
      log: async () => {}, fetch: async (_, options) => {
        const content = JSON.parse(options.body).input[1].content, next = content[0].text.includes('vecka 47,')
        prompts.push(content[0].text)
        const exported = XLSX.read(Buffer.from(content[1].file_data.split(',')[1], 'base64'))
        assert.deepEqual(exported.SheetNames, [next ? 'Nästa vecka' : 'Närmsta veckorna'])
        return new Response(JSON.stringify({ status: 'completed', output_text: JSON.stringify({ warnings: [], weeks: [{ year: 2026, weekNumber: next ? 47 : 46, groups: week.groups, sourceSheet: exported.SheetNames[0], sourceRange: 'A2:K15', sourceDateLabel: next ? '16-22 november' : '9-15 november', warnings: [], sessions: [{ ...row, date: next ? '2026-11-16' : week.monday, sourceCells: 'G7:K7' }] }] }) }))
      },
    })
    assert.equal(prompts.length, 2); assert.equal(draft.weeks.length, 2)
    assert.deepEqual(draft.missing, [])
  } finally { if (original === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = original }
})
test('incomplete AI responses use explicit scoped table fallback; unknown layouts expose a specific retryable error', async () => {
  const original = process.env.OPENAI_API_KEY; process.env.OPENAI_API_KEY = 'fixture-not-real'
  const logs = [], options = { ...selection, sheets: ['Närmsta veckorna'], useAi: true }
  const dependencies = { log: async (_, log) => logs.push(log), fetch: async () => new Response(JSON.stringify({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, usage: { input_tokens: 100, output_tokens: 50 } })) }
  try {
    const fallback = await analyzePlanningFile({}, fixture(), options, dependencies)
    assert.equal(fallback.usedAi, false); assert.equal(fallback.weeks.length, 1)
    assert.match(fallback.warnings.join(' '), /för långt.*direkt från Excel/)
    assert.equal(logs[0].error, 'response:incomplete:max_output_tokens')
    const unknown = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(unknown, XLSX.utils.aoa_to_sheet([['Other layout']]), 'Närmsta veckorna')
    const file = { bytes: XLSX.write(unknown, { type: 'buffer', bookType: 'xlsx' }), fileName: 'x.xlsx' }
    await assert.rejects(analyzePlanningFile({}, file, options, dependencies), /för långt.*samma urval utan AI/)
    await assert.rejects(analyzePlanningFile({}, file, options, { log: async () => {}, fetch: async () => { throw Object.assign(new Error(), { name: 'TimeoutError' }) } }), /tidsgränsen/)
    const wrong = { ...week, year: 2026, weekNumber: 46, groups: ['ungdom_orange'] }
    await assert.rejects(analyzePlanningFile({}, file, options, { log: async () => {}, fetch: async () => new Response(JSON.stringify({ status: 'completed', output_text: JSON.stringify({ weeks: [wrong] }) })) }), /andra veckor eller grupper/)
  } finally { if (original === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = original }
})
