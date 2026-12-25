import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeQuizDraft, QUIZ_LIMITS } from '../shared/quiz.js'
import { parseQuizImport, quizExamples, quizInstruction, importSizeLimit } from '../src/quiz-import.js'

const question = { question: 'Hur många längder är 50 m i kortbana?', options: ['1', '2'], answer: 'B' }

test('JSON, text and CSV templates yield identical questions ready for a live team quiz', () => {
  const expected = parseQuizImport(quizExamples.JSON)
  assert.equal(expected.title, 'Koll på bassängen')
  assert.deepEqual(expected.questions.map(q => q.correctIndex), [1, 0])
  for (const [format, source] of Object.entries(quizExamples)) {
    const parsed = parseQuizImport('\ufeff' + source.replaceAll('\n', '\r\n'))
    assert.equal(parsed.format, format)
    assert.deepEqual(parsed.questions, expected.questions)
    const draft = normalizeQuizDraft({ ...parsed, title: 'Simning', kind: 'team',
      targetGroups: ['junior', 'senior'], liveMode: true }, { publish: true })
    assert.equal(draft.questions[0].kind, 'team')
    assert.equal(draft.questions[1].timeLimitSeconds, 30)
  }
})

test('the copied ChatGPT instruction includes a working JSON example and only the requested topic and count', () => {
  const prompt = quizInstruction('  Lagkapper ', 7)
  assert.match(prompt, /om Lagkapper\./)
  assert.match(prompt, /Antal frågor: 7/)
  const json = prompt.split('\n').at(-1)
  const parsed = parseQuizImport('Här kommer ett quiz!\n\x60\x60\x60json\n' + json + '\n\x60\x60\x60\nLycka till!')
  assert.equal(parsed.questions[0].correctIndex, 1)
  assert.throws(() => parseQuizImport('\x60\x60\x60json\n' + json), /kodblock/)
})

test('a pasted quiz imports only editable question content, never settings, images or publication flags', () => {
  const parsed = parseQuizImport(JSON.stringify({
    title: '  Laget ', publish: true, targetGroups: ['senior'], targetProfiles: ['x'], kind: 'poll', liveMode: true,
    questions: [{ ...question, answer: ' b ', kind: 'open', image: { id: 'foreign' }, timeLimitSeconds: 2, editorKey: 3 }],
  }))
  assert.deepEqual(parsed, { format: 'JSON', title: 'Laget', questions: [
    { prompt: question.question, options: ['1', '2'], correctIndex: 1, explanation: '' },
  ] })
  assert.deepEqual(parseQuizImport(JSON.stringify(parsed.questions)).questions, parsed.questions)
})

test('the whole import fails on an invalid question with an actionable question number', () => {
  for (const invalid of [
    { answer: 'C' }, { answer: undefined }, { answer: 1 }, { answer: 'A,B' }, { correctIndex: 0 },
    { question: '' }, { question: 'a'.repeat(QUIZ_LIMITS.prompt + 1) }, { options: ['A', ' a '] },
    { options: ['1', ''] }, { options: [1, 2] }, { options: ['1','2','3','4','5'] },
    { options: ['a'.repeat(QUIZ_LIMITS.option + 1), 'B'] }, { explanation: 'x'.repeat(QUIZ_LIMITS.explanation + 1) },
  ]) assert.throws(() => parseQuizImport(JSON.stringify([question, { ...question, ...invalid }])), /Fråga 2/)
  assert.throws(() => parseQuizImport('{"questions": ['), /JSON/)
  assert.throws(() => parseQuizImport('[]'), /1–20/)
  assert.throws(() => parseQuizImport(JSON.stringify(Array(21).fill(question))), /1–20/)
  assert.throws(() => parseQuizImport('å'.repeat(importSizeLimit / 2 + 1)), /128 kB/)
  assert.throws(() => parseQuizImport('\u0000'), /UTF-8/)
})

test('text accepts numbered questions, Swedish keys and Aiken, keeping answer order strict', () => {
  const parsed = parseQuizImport('1. Första?\nA) Ja\nB) Nej\nRätt svar: b\nFörklaring: Första svaret är fel.\n\nAndra?\nA. Jo\nB. Nej\nANSWER: A')
  assert.deepEqual(parsed.questions.map(q => q.correctIndex), [1, 0])
  assert.equal(parsed.questions[0].prompt, 'Första?')
  assert.equal(parsed.questions[0].explanation, 'Första svaret är fel.')
  assert.throws(() => parseQuizImport('Fråga?\nA) 1\nC) 2\nRätt: A'), /ordning/)
  assert.throws(() => parseQuizImport(quizExamples.Text + '\nFörlorad fråga?'), /Fråga 3/)
})

test('spreadsheet input preserves column positions, quotes, delimiters and tabs', () => {
  const csv = 'Question,A,B,C,D,Answer,Explanation\n"Vad betyder ""PB"", på svenska?",Personbästa,Poolbana,,,A,"Första raden\nAndra raden"'
  const [item] = parseQuizImport(csv).questions
  assert.equal(item.prompt, 'Vad betyder "PB", på svenska?')
  assert.deepEqual(item.options, ['Personbästa', 'Poolbana'])
  assert.equal(item.explanation, 'Första raden\nAndra raden')
  const tsv = 'Fråga\tA\tB\tRätt\nHur långt?\t25 m\t50 m\tB'
  assert.equal(parseQuizImport(tsv).questions[0].correctIndex, 1)
  assert.throws(() => parseQuizImport('Fråga;A;B;C;Rätt\nVilket?;Ja;;Nej;B'), /Fråga 1/)
  assert.throws(() => parseQuizImport('Fråga;A;B;Rätt\nVilket?;Ja;Nej;B;extra'), /kolumner/)
  assert.throws(() => parseQuizImport('Fråga;A;B;Rätt\n"Vilket?;Ja;Nej;B'), /citattecken/)
})
