import { normalizeQuizDraft, QUIZ_LIMITS, quizOptionLabel } from '../shared/quiz.js'

export const importSizeLimit = 128 * 1024
export const sizeError = 'Filen eller texten är för stor. Använd högst 128 kB.'
const example = {
  title: 'Koll på bassängen',
  questions: [
    { question: 'Hur många längder är 100 m i en 25-metersbassäng?',
      options: ['2', '4', '6', '8'], answer: 'B', explanation: 'Fyra längder på 25 m blir 100 m.' },
    { question: 'Hur långt simmar laget totalt i en lagkapp på 4 × 50 m?',
      options: ['200 m', '400 m'], answer: 'A', explanation: 'Fyra simmare simmar 50 m var.' },
  ],
}
export const quizExamples = {
  JSON: JSON.stringify(example, null, 2),
  Text: ['Titel: ' + example.title, ...example.questions.map(q => [
    q.question, ...q.options.map((s, i) => quizOptionLabel(i) + ') ' + s),
    'Rätt: ' + q.answer, 'Förklaring: ' + q.explanation,
  ].join('\n'))].join('\n\n'),
  CSV: ['Fråga;A;B;C;D;Rätt;Förklaring', ...example.questions.map(q =>
    [q.question, ...Array.from({ length: 4 }, (_, i) => q.options[i]), q.answer, q.explanation].join(';'))].join('\n'),
}

export function quizInstruction(topic, count) {
  return [
    'Skapa ett quiz på svenska för ungdomssimmare om ' + (topic.trim() || 'simning') + '.',
    'Antal frågor: ' + count + '. Anpassa språket till ungdomar. Använd kontrollerbara fakta och undvik tvetydiga svar.',
    'Svara bara med giltig JSON enligt exemplet nedan. Använd samma fältnamn och dubbla citattecken.',
    'Ge quizet en titel på högst ' + QUIZ_LIMITS.title + ' tecken. Varje fråga får ha högst ' + QUIZ_LIMITS.prompt + ' tecken.',
    'Ge 2–4 olika svarsalternativ i textform, högst ' + QUIZ_LIMITS.option + ' tecken per alternativ.',
    'Exakt ett svar ska vara rätt. Ange dess bokstav A, B, C eller D i "answer". Variera placeringen av rätt svar.',
    'Förklara kort varför svaret är rätt i "explanation", högst ' + QUIZ_LIMITS.explanation + ' tecken.',
    JSON.stringify({ title: example.title, questions: example.questions.slice(0, 1) }),
  ].join('\n')
}

function fromJson(text) {
  let data
  try { data = JSON.parse(text) } catch {
    throw new Error('Ogiltig JSON. Kopiera hela svaret inklusive klamrarna. Kontrollera citattecken och kommatecken.')
  }
  return Array.isArray(data) ? { questions: data } : data
}

// One question per block, with either Swedish labels or the standard Aiken answer line.
function fromText(text) {
  const lines = text.split('\n').map(s => s.trim()).filter(Boolean)
  const hasTitle = /^titel:/i.test(lines[0])
  const title = hasTitle ? lines[0].slice(6).trim() : ''
  const questions = []
  let i = hasTitle ? 1 : 0
  while (i < lines.length) {
    const label = 'Fråga ' + (questions.length + 1)
    const question = lines[i++].replace(/^(?:fråga\s*)?\d+[.):]\s+/i, '')
    const options = []
    while (i < lines.length) {
      const match = /^([a-z])[.)]\s*(.*)$/i.exec(lines[i])
      if (!match) break
      if (match[1].toUpperCase() !== quizOptionLabel(options.length)) {
        throw new Error(label + ' behöver alternativ i ordning från A till D.')
      }
      options.push(match[2])
      i++
    }
    const key = /^(?:rätt(?: svar)?|answer):\s*([a-d])$/i.exec(lines[i++] || '')
    if (!key) throw new Error(label + ' behöver en frågerad, alternativ med A) och B) samt en egen rad med exempelvis ”Rätt: B”.')
    const explanation = /^förklaring:\s*(.*)$/i.exec(lines[i] || '')
    if (explanation) i++
    questions.push({ question, options, answer: key[1], explanation: explanation?.[1] })
  }
  return { title, questions }
}

// Preserve empty columns and quoted separators, including doubled quotes in spreadsheet cells.
function tableRows(text, separator) {
  const rows = []
  let row = [], field = '', quoted = false, closed = false
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? '\n'
    if (quoted) {
      if (char !== '"') field += char
      else if (text[i + 1] === '"') { field += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (char === separator || char === '\n') {
      row.push(field.trim())
      field = ''
      closed = false
      if (char === '\n') {
        if (row.length > 1 || row[0]) rows.push(row)
        row = []
      }
    } else if (!field && !closed && char === '"') quoted = true
    else if (closed && char.trim()) throw new Error('Kontrollera citattecknen i tabellen på rad ' + (rows.length + 1) + '.')
    else field += char
  }
  if (quoted) throw new Error('Det saknas ett avslutande citattecken i tabellen på rad ' + (rows.length + 1) + '.')
  return rows
}

function fromTable(text, separator) {
  const [head, ...rows] = tableRows(text, separator)
  const keys = head.map(s => s.toLowerCase()).join('|')
  if (!/^(fråga|question)\|a\|b(\|c(\|d)?)?\|(rätt|answer)(\|förklaring|\|explanation)?$/.test(keys)) {
    throw new Error('Använd rubrikerna Fråga, A, B, C, D, Rätt och Förklaring i den ordningen.')
  }
  const key = head.findIndex(s => /^(rätt|answer)$/i.test(s))
  return { questions: rows.map((row, i) => {
    if (row.length < key + 1 || row.length > head.length) {
      throw new Error('Fråga ' + (i + 1) + ' har fel antal kolumner. Lämna tomma svarskolumner på plats.')
    }
    const options = row.slice(1, key)
    while (options.at(-1) === '') options.pop()
    return { question: row[0], options, answer: row[key], explanation: row[key + 1] }
  }) }
}

function importedQuestion(row, i) {
  const label = 'Fråga ' + (i + 1)
  const prompt = row?.question ?? row?.prompt
  const options = row?.options
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > QUIZ_LIMITS.prompt) {
    throw new Error(label + ' behöver en frågetext på 1–' + QUIZ_LIMITS.prompt + ' tecken.')
  }
  if (!Array.isArray(options) || options.length < 2 || options.length > QUIZ_LIMITS.options ||
      options.some(s => typeof s !== 'string' || !s.trim() || s.length > QUIZ_LIMITS.option)) {
    throw new Error(label + ' behöver 2–4 ifyllda alternativ i textform med högst ' + QUIZ_LIMITS.option + ' tecken var.')
  }
  if (row.explanation != null && (typeof row.explanation !== 'string' || row.explanation.length > QUIZ_LIMITS.explanation)) {
    throw new Error(label + ' behöver en förklaring i textform på högst ' + QUIZ_LIMITS.explanation + ' tecken.')
  }
  // Letter keys avoid the ambiguity of 0-based versus 1-based numeric answers.
  const key = typeof row.answer === 'string' ? row.answer.trim().toUpperCase() : ''
  const correctIndex = Object.hasOwn(row, 'answer') ? options.findIndex((_, index) => quizOptionLabel(index) === key) : row.correctIndex
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length ||
      (Object.hasOwn(row, 'correctIndex') && row.correctIndex !== correctIndex)) {
    throw new Error(label + ' behöver ett rätt svar. Ange en bokstav från A till ' + quizOptionLabel(options.length - 1) + ' i ”answer” eller på raden ”Rätt”.')
  }
  return { prompt, options, correctIndex, explanation: row.explanation }
}

export function parseQuizImport(source) {
  if (source.length > importSizeLimit || new TextEncoder().encode(source).length > importSizeLimit) throw new Error(sizeError)
  const raw = source.trim().replace(/\r\n?/g, '\n')
  if (!raw) throw new Error('Klistra in frågor eller välj en fil.')
  if (/[\u0000\ufffd]/.test(raw)) throw new Error('Spara filen som UTF-8 och försök igen.')
  // Accept a single fenced answer copied from a chat, even with a short introduction.
  const parts = raw.split('\x60\x60\x60')
  if (parts.length !== 1 && parts.length !== 3) throw new Error('Kopiera ett komplett kodblock i taget.')
  const text = parts.length === 3 ? parts[1].replace(/^[a-z0-9_-]*[ \t]*\n/i, '').trim() : raw
  const separator = /^"?(?:fråga|question)"? *([;,\t])/i.exec(text)?.[1]
  const format = /^[\[{]/.test(text) ? 'JSON' : separator ? 'CSV' : 'Text'
  const { title = '', questions } = format === 'JSON' ? fromJson(text) : separator ? fromTable(text, separator) : fromText(text)
  if (!Array.isArray(questions) || !questions.length || questions.length > QUIZ_LIMITS.questions) {
    throw new Error('Ange 1–' + QUIZ_LIMITS.questions + ' frågor. I JSON ska de ligga i listan ”questions”.')
  }
  if (typeof title !== 'string' || title.trim().length > QUIZ_LIMITS.title) throw new Error('Titeln får vara högst ' + QUIZ_LIMITS.title + ' tecken.')
  // Import content only. Audience, images, teams and publishing always belong to the editor.
  const draft = normalizeQuizDraft({ title: title.trim() || 'Quiz', questions: questions.map(importedQuestion), targetGroups: [] }, { publish: true })
  return { format, title: title.trim(), questions: draft.questions }
}
