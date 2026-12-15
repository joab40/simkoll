import { workoutRestSeconds } from './workout-start.js'

export const WORKOUT_STROKE_ABBREVIATIONS = { FR: 'frisim', BK: 'ryggsim', BR: 'bröstsim', FL: 'fjärilsim', IM: 'medley' }

const sectionPrefix = /^(tävlingsinsim|insim|uppvärmning|huvudserie|main|serie|ben(?:serier?)?|arm|spec|teknik|fart|avsim|nedvarvning|styrka)\b/i
const zoneHeading = /^f[1-5]\b(?!\s*(?::\s*)?\d)/i
const timedSection = /^\d{1,3}\s*[–—-]\s*\d{1,3}\s*(?:min\s*)?\|\s*(\p{L}.*)$/iu
const sectionTotal = /\s+[–—·-]\s+(?:\d{1,2}[ \u00a0\u202f]\d{3}|\d{1,5})\s*m(?:eter)?(?:\s*[,·/]\s*\d{1,3}\s*min)?$/i
const legacyNote = /^(?:RPE\s*[:≈]?\s*\d|varje (?:block|varv)\s*:|(?:block|varv)\s+\d+\s*:|\d+\s*min\s+intervalltid\b)/i
const startPart = /^(?:starttid|start|st\.?)\s*[:.]?\s*\d/i
const startSuffix = /\s+((?:starttid|start|st\.?)\s*[:.]?\s*\d[\d:.,-]*)$/i
const repeatOpening = /^(\d+)\s*[x×]\s*([\[{])$/i
const repeatClosing = /^([\]}])(?=$|\s|·)(?:\s*·\s*|\s*)(.*)$/
const closingBracket = { '[': ']', '{': '}' }

function workoutLine(line) {
  const trimmed = line.trim()
  const markedHeading = trimmed.match(/^#{1,6}\s+(\S.*)$/)?.[1]
  const explicitHeading = markedHeading && (!/^\d/.test(markedHeading) || markedHeading.endsWith(':'))
  const clean = trimmed.replace(/^#+\s*/, '').replace(/^[-•]\s*/, '')
  const timedHeading = clean.match(timedSection)?.[1]
  if (timedHeading || explicitHeading || sectionPrefix.test(clean) || zoneHeading.test(clean) || (/^[^·]{1,42}:$/.test(clean) && !/\d/.test(clean))) {
    return { type: 'heading', text: (timedHeading || clean).replace(sectionTotal, '').replace(/:$/, '') }
  }
  if (/^>\s+\S/.test(clean)) return { type: 'note', text: clean.replace(/^>\s+/, '') }
  if (legacyNote.test(clean)) return { type: 'note', text: clean }
  const parts = clean.split(/\s*·\s*/).filter(Boolean)
  const timeIndex = parts.findIndex(part => startPart.test(part))
  const time = timeIndex >= 0 ? parts.splice(timeIndex, 1)[0] : ''
  const lastPart = parts.at(-1)
  if (!time && parts.length > 1 && /\bvila\b/i.test(lastPart) && workoutRestSeconds(lastPart) !== null) {
    parts.pop()
    return { type: 'set', text: parts.join(' · '), rest: lastPart, start: '', indented: /^\s/.test(line) }
  }
  const text = parts.join(' · ')
  const shorthand = time ? null : text.match(/^(.+?)\s*@\s*(.+)$/)
  if (shorthand) {
    const mark = shorthand[2]
    if (/^\d{1,3}:[0-5]\d$/.test(mark)) {
      return { type: 'set', text: shorthand[1], start: 'Start ' + mark, indented: /^\s/.test(line) }
    }
    if (/\bvila\b/i.test(mark) && workoutRestSeconds(mark) !== null) {
      return { type: 'set', text: shorthand[1], rest: mark, start: '', indented: /^\s/.test(line) }
    }
  }
  const suffix = time ? null : text.match(startSuffix)
  return {
    type: 'set',
    text: suffix ? text.slice(0, suffix.index) : text,
    start: time || suffix?.[1] || '',
    indented: /^\s/.test(line),
  }
}

export function parseWorkoutContent(content, { includeSource = false } = {}) {
  const rows = [], pending = []
  const lines = String(content || '').split(/\r?\n/)
  // Strip paired wrappers around swim rows without shifting source line numbers.
  let start = -1
  for (const [index, raw] of lines.entries()) {
    if (/^\s*\(\s*\d/.test(raw)) start = index
    if (start < 0) continue
    if (!raw.trim() || /^\s*[#\[\]{}]/.test(raw)) start = -1
    else if (/\)\s*$/.test(raw) && (index === start || !raw.includes('('))) {
      lines[start] = lines[start].replace('(', '')
      lines[index] = lines[index].replace(/\)\s*$/, '')
      start = -1
    }
  }
  for (const [lineIndex, line] of lines.entries()) {
    if (!line.trim()) continue
    const row = workoutLine(line)
    if (includeSource) Object.assign(row, { firstLine: lineIndex, lastLine: lineIndex })
    if (row.type === 'set') {
      const opening = row.text.match(repeatOpening)
      if (opening) {
        pending.push({ row, count: opening[1], end: closingBracket[opening[2]], rows: [] })
        continue
      }

      const block = pending.at(-1)
      const closing = row.text.match(repeatClosing)
      if (block && closing?.[1] === block.end) {
        pending.pop()
        const destination = pending.at(-1)?.rows ?? rows
        if (block.rows.length) {
          destination.push({
            type: 'repeat', count: block.count, rows: block.rows,
            start: block.row.start || row.start,
            closingText: closing[2],
            closingStart: block.row.start ? row.start : '',
            ...(includeSource ? { firstLine: block.row.firstLine, lastLine: lineIndex } : {}),
          })
        } else {
          destination.push(block.row, row)
        }
        continue
      }
    }
    const destination = pending.at(-1)?.rows ?? rows
    destination.push(row)
  }

  // Keep the original reading order if a draft ends before its closing bracket.
  while (pending.length) {
    const block = pending.pop()
    const destination = pending.at(-1)?.rows ?? rows
    destination.push(block.row, ...block.rows)
  }
  return rows
}
