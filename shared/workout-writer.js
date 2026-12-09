import { parseWorkoutContent } from './workout-content.js'
import { workoutClockSeconds, workoutRestSeconds } from './workout-start.js'

export const MAX_WORKOUT_TEXT = 5000

export const WORKOUT_ZONES = {
  warmup: 'Insim', technique: 'Teknik', easy: 'Lugnt', threshold: 'Tröskel',
  fast: 'Fart', sprint: 'Sprint', cooldown: 'Avsim', unspecified: 'Intensitet ej angiven',
}

export const WORKOUT_TEMPLATES = [
  { key: 'warmup', label: 'Insim', text: 'Insim\n4 × 100 m lugnt frisim' },
  { key: 'technique', label: 'Teknik', text: 'Teknik\n8 × 50 m teknik @ 15 s vila' },
  { key: 'ladder', label: 'Stege', text: 'Stege:\n50 m frisim @ 1:00\n100 m frisim @ 1:50\n150 m frisim @ 2:40\n100 m frisim @ 1:50\n50 m frisim @ 1:00' },
  { key: 'main', label: 'Huvudserie', text: 'Huvudserie\n8 × 50 m frisim @ 1:10' },
  { key: 'cooldown', label: 'Avsim', text: 'Avsim\n200 m lugnt' },
]

const sectionZone = (title) => {
  if (/^(?:tävlingsinsim|insim|uppvärmning)\b/i.test(title)) return 'warmup'
  if (/^(?:avsim|nedvarvning)\b/i.test(title)) return 'cooldown'
  return swimZone(title, 'unspecified')
}

function swimZone(text, fallback) {
  if (/\b(?:sprint|maxfart)\b/i.test(text)) return 'sprint'
  if (/\b(?:tröskel\w*|css)\b/i.test(text)) return 'threshold'
  if (/\bteknik\w*/i.test(text)) return 'technique'
  if (/\b(?:fart|tävlingsfart|tävlingstempo)\b/i.test(text)) return 'fast'
  if (/\b(?:lugnt|löst|lätt|återhämtning)\b/i.test(text)) return 'easy'
  return fallback
}

export function workoutPaceSeconds(value) {
  const text = String(value ?? '').trim()
  if (!/^\d{1,2}:[0-5]\d$/.test(text)) return null
  const seconds = workoutClockSeconds(text)
  return seconds > 0 && seconds <= 600 ? seconds : null
}

export function formatWorkoutClock(seconds) {
  const whole = Math.round(seconds)
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
}

function swimQuantity(text) {
  const match = text.match(/^(?:(\d{1,4})\s*[x×]\s*)?(\d{1,2}[ \u00a0\u202f]\d{3}|\d{1,5})(?:\s*(m|meter)\b)?(?=$|[\s·,.;()])\s*(.*)$/i)
  if (!match) return null
  const repetitions = Number(match[1] || 1)
  const distance = Number(match[2].replace(/\s/g, ''))
  const instruction = match[4]
  // Compound distances need a block or one line per distance to be measurable.
  if (!repetitions || !distance || /^×|^x(?:\s|\d|[([{]|$)|^[.,]\d|^(?:sek(?:under)?|min(?:uter)?|s)\b|^\d{1,3}\s*[x×]\s*\d|(?:\+|\bplus\b)\s*\d/i.test(instruction)) return null
  return { repetitions, distance, instruction }
}

function isTimingRow(text) {
  return /^vila\s+\d/i.test(text) || /\bvila\.?$/i.test(text)
}

function measureSet(row, fallback, pace) {
  if (isTimingRow(row.text)) {
    const seconds = workoutRestSeconds(row.text)
    if (seconds !== null && !row.start && !row.rest) return { parts: [], seconds, estimated: false }
  }
  const quantity = swimQuantity(row.text)
  if (!quantity) {
    const uncertain = /[\d[\]{}@]/.test(row.text) && !/^(?:summa|totalt|tidsåtgång)(?:\s|:)/i.test(row.text)
    return { parts: [], seconds: uncertain ? null : 0, unparsed: uncertain ? 1 : 0 }
  }
  const { repetitions, distance, instruction } = quantity
  const zone = fallback === 'warmup' || fallback === 'cooldown' ? fallback : swimZone(instruction, fallback)
  const pieces = [{ zone, meters: repetitions * distance, distance }]
  const interval = row.start ? workoutClockSeconds(row.start) : null
  const rest = row.rest ? workoutRestSeconds(row.rest) : 0
  const swimSeconds = pace === null ? null : pace * distance / 100
  const invalidTime = row.text.includes('@') || (row.start && !(interval > 0)) || rest === null
  const seconds = invalidTime ? null : interval !== null ? interval * repetitions
    : swimSeconds === null ? null : swimSeconds * repetitions + rest * (repetitions - 1)
  return {
    parts: pieces, seconds, estimated: seconds !== null && interval === null,
    shortStarts: interval > 0 && swimSeconds !== null && interval + .5 < swimSeconds
      ? [{ line: row.firstLine + 1, interval, estimate: swimSeconds }] : [],
  }
}

function summarize(measurements) {
  let seconds = 0
  let unparsed = 0
  let untimed = false
  let estimated = false
  const parts = []
  const shortStarts = []
  for (const measurement of measurements) {
    seconds += measurement.seconds ?? measurement.knownSeconds ?? 0
    untimed ||= measurement.seconds === null
    estimated ||= Boolean(measurement.estimated)
    unparsed += measurement.unparsed || 0
    parts.push(...measurement.parts)
    if (measurement.shortStarts) shortStarts.push(...measurement.shortStarts)
  }
  return { parts, seconds: untimed ? null : seconds, knownSeconds: seconds, estimated, unparsed, shortStarts }
}

function measureRow(row, zone, pace, depth = 0) {
  if (row.type === 'heading') {
    const uncertain = /\d\s*[x×]\s*\d|\d\s*m(?:eter)?\b/i.test(row.text)
    return { parts: [], seconds: uncertain ? null : 0, unparsed: uncertain ? 1 : 0 }
  }
  if (row.type !== 'repeat') return measureSet(row, zone, pace)
  const count = Number(row.count)
  if (depth >= 12 || !Number.isInteger(count) || count < 1 || count > 1000) return { parts: [], seconds: null, unparsed: 1 }
  let currentZone = zone
  const measurements = row.rows.map(child => {
    if (child.type === 'heading') currentZone = sectionZone(child.text)
    return measureRow(child, currentZone, pace, depth + 1)
  })
  const combined = summarize(measurements)
  const parts = combined.parts.map(part => ({ ...part, meters: part.meters * count }))
  if (parts.some(part => !Number.isSafeInteger(part.meters))) return { parts: [], seconds: null, unparsed: 1 }

  const interval = row.start ? workoutClockSeconds(row.start) : null
  const reviewClosing = /\d\s*(?:[x×]|m(?:eter)?\b)/i.test(row.closingText)
  const validInterval = interval > 0 && (!row.closingStart || workoutClockSeconds(row.closingStart) === interval)
  const seconds = row.start ? (validInterval ? interval * count : null)
    : combined.seconds === null ? null : combined.seconds * count
  const shortStarts = [...combined.shortStarts]
  if (validInterval && combined.knownSeconds > interval + .5) {
    shortStarts.push({ line: row.firstLine + 1, interval, estimate: combined.knownSeconds })
  }
  return {
    ...combined, parts, seconds: reviewClosing ? null : seconds,
    knownSeconds: seconds ?? combined.knownSeconds * count,
    estimated: !row.start && combined.estimated,
    unparsed: combined.unparsed + Number(reviewClosing), shortStarts,
  }
}

function groupDraftRows(rows) {
  const blocks = []
  let section = null
  for (const row of rows) {
    if (row.type === 'heading') {
      section = { title: row.text, heading: true, rows: [row], firstLine: row.firstLine, lastLine: row.lastLine }
      blocks.push(section)
    } else if (section) {
      section.rows.push(row)
      section.lastLine = row.lastLine
    } else {
      blocks.push({
        title: row.type === 'repeat' ? row.count + ' varv' : row.text,
        heading: false, rows: [row], firstLine: row.firstLine, lastLine: row.lastLine,
      })
    }
  }
  return blocks
}

export function analyzeWorkoutDraft(content, { pool = 25, pace = null } = {}) {
  const lines = String(content || '').split(/\r?\n/)
  const groups = groupDraftRows(parseWorkoutContent(content, { includeSource: true }))
  const blocks = groups.map(group => {
    const zone = group.heading ? sectionZone(group.title) : 'unspecified'
    const summary = summarize(group.rows.map(row => measureRow(row, zone, pace)))
    const { rows, ...block } = group
    const meters = summary.parts.reduce((sum, part) => sum + part.meters, 0)
    const text = lines.slice(block.firstLine, block.lastLine + 1).join('\n')
    return { ...block, zone: summary.parts[0]?.zone || zone, meters, text, ...summary }
  })
  const summary = summarize(blocks)
  const segments = []
  for (const part of summary.parts) {
    if (segments.at(-1)?.zone === part.zone) segments.at(-1).meters += part.meters
    else segments.push({ zone: part.zone, meters: part.meters })
  }
  const meters = segments.reduce((sum, part) => sum + part.meters, 0)
  const badDistances = [...new Set(summary.parts.map(part => part.distance).filter(distance => distance % pool))].sort((a, b) => a - b)
  const sprintMeters = summary.parts.reduce((sum, part) => sum + (part.zone === 'sprint' ? part.meters : 0), 0)
  return {
    ...summary, blocks, meters, segments, badDistances, sprintMeters,
    missingWarmup: meters >= 1200 && segments[0]?.zone !== 'warmup',
    missingCooldown: meters >= 1200 && segments.at(-1)?.zone !== 'cooldown',
  }
}

export function usableWorkoutMeasures(report) {
  const minutes = report.seconds === null ? null : Math.ceil(report.seconds / 60)
  return {
    distanceMeters: !report.unparsed && report.meters > 0 && report.meters <= 50000 ? report.meters : null,
    durationMinutes: !report.unparsed && minutes > 0 && minutes <= 600 ? minutes : null,
  }
}

export function moveWorkoutDraftBlock(content, blocks, from, to) {
  if (!blocks[from] || !blocks[to] || from === to) return content
  const lines = content.split(/\r?\n/)
  const ordered = blocks.slice()
  const [picked] = ordered.splice(from, 1)
  ordered.splice(to, 0, picked)
  const result = lines.slice(0, blocks[0].firstLine)
  let hasSection = false
  ordered.forEach((block, index) => {
    // Keep an independent series out of a preceding named section after a move.
    if (hasSection && !block.heading) result.push('Serie:')
    hasSection ||= block.heading
    result.push(...lines.slice(block.firstLine, block.lastLine + 1))
    result.push(...lines.slice(blocks[index].lastLine + 1, blocks[index + 1]?.firstLine ?? lines.length))
  })
  return result.join('\n')
}

export function replaceWorkoutDraftBlock(content, block, replacement) {
  const lines = content.split(/\r?\n/)
  lines.splice(block.firstLine, block.lastLine - block.firstLine + 1, ...replacement.replace(/\r\n/g, '\n').trim().split('\n'))
  return lines.join('\n')
}
