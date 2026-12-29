import { readFitMessages, readFitUnsignedField } from 'fit-file-parser/raw'
import { unzipSync } from 'fflate'
import { poolWorkout } from './swim-workout.js'

// Used in the local worker and by the one-shot Garmin import. Only the
// length clock reaches the game, never GPS, pulse or device identifiers.
const limit = 5 * 1024 * 1024
const SESSION = 18, LAP = 19, LENGTH = 101
const field = (message, number, size = 1) => readFitUnsignedField(
  message.fields.find(f => f.fieldNumber === number), {1:0, 2:4, 4:6}[size], size, message.littleEndian)

function original(bytes) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return bytes
  let count = 0
  const files = unzipSync(bytes, {filter: file => {
    if (!/\.fit$/i.test(file.name) || /(^|\/)\._|^__MACOSX\//.test(file.name)) return false
    return ++count === 1 && file.originalSize > 0 && file.originalSize <= limit
  }})
  if (count !== 1 || !Object.keys(files).length) return null
  return Object.values(files)[0]
}

export async function readPoolFile(file) {
  if (!file.size || file.size > limit) throw new Error('Välj en FIT- eller zip-fil på högst 5 MB.')
  let messages
  try {
    const bytes = original(new Uint8Array(await file.arrayBuffer()))
    if (bytes) messages = readFitMessages(bytes, {messageNumbers:[SESSION,LAP,LENGTH], maxInputBytes:limit}).messages
  } catch {
    throw new Error('Filen kunde inte läsas. Prova att exportera originalet igen.')
  }
  if (!messages) throw new Error('Välj en zip-fil med ett enda FIT-pass på högst 5 MB.')
  const rows = kind => messages.filter(message => message.globalMessageNumber === kind)
  const sessions = rows(SESSION)
  if (sessions.length !== 1 || field(sessions[0],5) !== 5 || ![0,17,undefined].includes(field(sessions[0],6))) {
    throw new Error('Välj ett enskilt simpass i bassäng.')
  }
  const pool = field(sessions[0],44,2) / 100
  const lapStarts = new Set(rows(LAP).map(row => field(row,35,2)).filter(Number.isInteger))
  const lengths = rows(LENGTH).map((row, i) => ({
    lap:lapStarts.has(field(row,254,2) ?? i),
    start:field(row,2,4), ms:field(row,3,4) || field(row,4,4),
    type:field(row,12), stroke:field(row,7), strokes:field(row,5,2),
  }))
  return poolWorkout(pool,lengths)
}
