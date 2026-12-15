import { parseWorkoutContent, WORKOUT_STROKE_ABBREVIATIONS } from './workout-content.js'
import { workoutClockSeconds, workoutRestSeconds } from './workout-start.js'

export const MAX_WORKOUT_TEXT = 5000

export const WORKOUT_F_ZONES = {
  f1: { label: 'Återhämtning', colorName: 'White' },
  f2: { label: 'Aerob uthållighet', colorName: 'Pink' },
  f3: { label: 'Tröskel', colorName: 'Red' },
  f4: { label: 'Hög aerob intensitet', colorName: 'Blue' },
  f5: { label: 'Mycket hög intensitet', colorName: 'Purple' },
}

export const WORKOUT_ZONES = {
  ...Object.fromEntries(Object.entries(WORKOUT_F_ZONES).map(([code, { label }]) => [code, code.toUpperCase() + ' · ' + label])),
  warmup: 'Insim', technique: 'Teknik', easy: 'Lugnt', threshold: 'Tröskel',
  fast: 'Fart', sprint: 'Sprint', cooldown: 'Avsim', mixed: 'Blandad intensitet', unspecified: 'Intensitet ej angiven',
}

export const DEFAULT_WORKOUT_WARMUP = { key: 'warmup', label: 'Insim', meters: 400, text: 'Insim\n4 × 100 m lugnt frisim' }

export const WORKOUT_TEMPLATES = [
  DEFAULT_WORKOUT_WARMUP,
  { key: 'technique', label: 'Teknik', text: 'Teknik\n8 × 50 m teknik @ 15 s vila' },
  { key: 'ladder', label: 'Stege', text: 'Stege:\n50 m frisim @ 1:00\n100 m frisim @ 1:50\n150 m frisim @ 2:40\n100 m frisim @ 1:50\n50 m frisim @ 1:00' },
  { key: 'main', label: 'Huvudserie', text: 'Huvudserie\n8 × 50 m frisim @ 1:10' },
  { key: 'cooldown', label: 'Avsim', text: 'Avsim\n200 m lugnt' },
]

export const WORKOUT_REPEAT_PRESETS = [
  {
    key: 'main', label: 'Upprepat block', title: 'Huvudserie', repetitions: '3', start: '2:40',
    steps: '75 m progressivt per 25 m, från F2 till snabbt\n10 sek vila\n25 m F4 teknikfart',
  },
  {
    key: 'legs', label: 'Benserie', title: 'Ben', repetitions: '4', start: '',
    steps: '50 m frisimben med platta\n25 m ryggsimben',
  },
]

export const isWorkoutWarmup = title => /^(?:tävlingsinsim|insim|uppvärmning)\b/i.test(title)

const sprintCue = /\b(?:sprint|maxfart)\b/i
const leadingZone = /^(f[1-5])\b\s*(?::\s*)?(?=\d)/i

function writtenZone(text) {
  const [first, ...others] = text.toLowerCase().match(/\bf[1-5]\b/g) || []
  if (!first) return null
  if (others.some(zone => zone !== first) || /\bf[1-5](?:\s+till\b|[-–—][1-5]\b)/i.test(text)) return 'mixed'
  return first
}

function sectionIntensity(title, parentPhase = null) {
  const phase = isWorkoutWarmup(title) ? 'warmup' : /^(?:avsim|nedvarvning)\b/i.test(title) ? 'cooldown' : parentPhase
  return { phase, zone: writtenZone(title) || phase || swimZone(title, 'unspecified') }
}

function swimZone(text, fallback) {
  if (sprintCue.test(text)) return 'sprint'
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

export function writeWorkoutRepeat({ title = '', repetitions, start = '', steps }) {
  const rounds = String(repetitions).trim()
  const count = Number(rounds)
  const label = title.trim().replace(/:$/, '').trim() || 'Upprepat block'
  const body = steps.trim()
  const interval = start.trim() ? workoutClockSeconds(start) : null
  if (!/^\d{1,4}$/.test(rounds) || count < 1 || count > 1000) throw new Error('Ange antal varv mellan 1 och 1 000.')
  if (start.trim() && !(interval > 0)) throw new Error('Ange startintervall i minuter och sekunder, till exempel 2:40.')
  if (!body) throw new Error('Skriv minst en rad i blocket.')

  const lines = body.split(/\r?\n/).map(line => '  ' + line.trimEnd())
  const close = interval === null ? ']' : '] · Start ' + formatWorkoutClock(interval)
  const content = ['## ' + label + ':', count + ' × [', ...lines, close].join('\n')
  const rows = parseWorkoutContent(content)
  if (rows.length !== 2 || rows[0].type !== 'heading' || rows[1].type !== 'repeat') throw new Error('Kontrollera klamrarna i blockets serier.')
  return content
}

export function readWorkoutRepeat(content) {
  const rows = parseWorkoutContent(content, { includeSource: true })
  const heading = rows[0]?.type === 'heading' ? rows[0] : null
  const repeat = rows.at(-1)
  if (rows.length !== (heading ? 2 : 1) || repeat?.type !== 'repeat' || repeat.closingText || repeat.closingStart) return null
  const interval = repeat.start ? workoutClockSeconds(repeat.start) : null
  if (repeat.start && !(interval > 0)) return null
  return {
    title: heading?.text || '', repetitions: repeat.count, start: interval ? formatWorkoutClock(interval) : '',
    steps: content.split(/\r?\n/).slice(repeat.firstLine + 1, repeat.lastLine).map(line => line.replace(/^(?: {1,2}|\t)/, '')).join('\n'),
  }
}

function swimQuantity(text) {
  const prefix = text.match(leadingZone)
  const match = text.slice(prefix?.[0].length || 0).match(/^(?:(\d{1,4})\s*[x×]\s*)?(\d{1,2}[ \u00a0\u202f]\d{3}|\d{1,5})(?:\s*(m|meter)\b)?(?=$|[\s·,.:;()])\s*(.*)$/i)
  if (!match) return null
  const repetitions = Number(match[1] || 1)
  const distance = Number(match[2].replace(/\s/g, ''))
  const instruction = match[4]
  if (!repetitions || !distance || /^×|^x(?:\s|\d|[([{]|$)|^[.,]\d|^(?:sek(?:under)?|min(?:uter)?|s)\b|^\d{1,3}\s*[x×]\s*\d/i.test(instruction)) return null
  const defaultZone = prefix?.[1].toLowerCase() || null
  // A progression followed by easy reps describes the existing set.
  const progression = /\b\d+(?:\s*[-–—]\s*\d+)+\s*max\s*\+\s*\d+\s+(?:lös|lugnt|lätt)\b/i
  if (!/(?:\+|\bplus\b)\s*\d/i.test(instruction.replace(progression, ""))) return { repetitions, distance, instruction, defaultZone, splits: null }
  // Only count a compound instruction when its parts explain the stated length.
  const splits = instruction.split(/\+|\bplus\b/i).map(part => {
    const quantities = [...part.matchAll(/\b(\d{1,5})\s*m(?:eter)?\b/gi)]
    return { instruction: part, distance: quantities.length === 1 ? Number(quantities[0][1]) : NaN }
  })
  if (splits.some(split => !(split.distance > 0)) || splits.reduce((sum, split) => sum + split.distance, 0) !== distance) return null
  return { repetitions, distance, instruction, defaultZone, splits }
}

export function formatWorkoutNotation(content) {
  const lines = content.split(/\r?\n/)
  const abbreviations = Object.fromEntries(Object.entries(WORKOUT_STROKE_ABBREVIATIONS).map(([code, stroke]) => [stroke, code]))
  const strokeWords = new RegExp('\\b(' + Object.keys(abbreviations).join('|') + ')\\b', 'gi')
  const intervalAtEnd = /\s+(?:·\s*)?(?:@|start(?:tid)?|st\.?)\s*[:.]?\s*(\d{1,3}[:.,][0-5]\d)\.?\s*$/i
  const normalizeSet = line => line
    .replace(/^(\s*(?:[-•]\s*)?\d+)\s*[x×]\s*(?=[\d[{])/i, '$1 × ')
    .replace(/^(\s*(?:[-•]\s*)?(?:\d+\s*×\s*)?(?:\d{1,2}[ \u00a0\u202f]\d{3}|\d{1,5}))\s*(?:m|meter)\b/i, '$1 m')
    .replace(intervalAtEnd, (_, time) => ' · Start ' + time.replace(/[.,]/, ':'))

  function formatRows(rows) {
    for (const row of rows) {
      const line = lines[row.firstLine]
      if (row.type === 'heading') {
        const label = line.trim().replace(/^#+\s*/, '').replace(/^[-•]\s*/, '').replace(/:$/, '')
        // A timed title or summary can contain additional planning information.
        if (label === row.text) lines[row.firstLine] = (line.match(/^\s*/)?.[0] || '') + '## ' + label + ':'
      } else if (row.type === 'repeat') {
        lines[row.firstLine] = normalizeSet(line)
        lines[row.lastLine] = normalizeSet(lines[row.lastLine])
        formatRows(row.rows)
      } else if (row.type === 'set' && swimQuantity(row.text)) {
        lines[row.firstLine] = normalizeSet(line).replace(strokeWords, stroke => abbreviations[stroke.toLowerCase()])
      }
    }
  }

  formatRows(parseWorkoutContent(content, { includeSource: true }))
  return lines.join('\n')
}

function isTimingRow(text) {
  return /^vila\s+\d/i.test(text) || /\bvila\.?$/i.test(text)
}

function measureSet(row, intensity, paces) {
  const pause = row.text.match(/^(\d+\s*(?:min(?:uter)?|s(?:ek(?:under)?)?))\s+(?:återkoppling|vattenpaus|paus)\b[^+]*$/i)?.[1]
  if (pause || isTimingRow(row.text)) {
    const seconds = workoutRestSeconds(pause || row.text)
    if (seconds !== null && !row.start && !row.rest) return { parts: [], seconds, estimated: false }
  }
  const quantity = swimQuantity(row.text)
  if (!quantity) {
    const uncertain = /[\d[\]{}@]/.test(row.text) && !/^(?:summa|totalt|tidsåtgång)(?:\s|:)/i.test(row.text)
    return { parts: [], seconds: uncertain ? null : 0, unparsed: uncertain ? 1 : 0 }
  }
  const { repetitions, distance, instruction, defaultZone, splits } = quantity
  const { phase, zone: sectionZone } = intensity
  const fallback = defaultZone || sectionZone
  const separateZones = splits?.some(split => writtenZone(split.instruction))
  const pieces = (separateZones ? splits : [{ instruction, distance }]).map(piece => {
    const explicit = writtenZone(piece.instruction) || defaultZone
    const zone = explicit || (phase || Object.hasOwn(WORKOUT_F_ZONES, fallback) || fallback === 'mixed'
      ? fallback : swimZone(piece.instruction, fallback))
    return {
      zone, phase, meters: repetitions * piece.distance, distance,
      sprint: zone === 'sprint' || Boolean(explicit && sprintCue.test(piece.instruction)),
    }
  })
  const interval = row.start ? workoutClockSeconds(row.start) : null
  const rest = row.rest ? workoutRestSeconds(row.rest) : 0
  let baseSeconds = 0
  for (const piece of pieces) {
    const pace = piece.zone === 'mixed' || Object.hasOwn(WORKOUT_F_ZONES, piece.zone)
      ? paces[piece.zone] : paces.reference
    if (!(pace > 0)) {
      baseSeconds = null
      break
    }
    baseSeconds += pace * (piece.meters / repetitions) / 100
  }
  const invalidTime = row.text.includes('@') || (row.start && !(interval > 0)) || rest === null
  const seconds = invalidTime ? null : interval !== null ? interval * repetitions
    : baseSeconds === null ? null : baseSeconds * repetitions + rest * (repetitions - 1)
  return {
    parts: pieces, seconds, estimated: seconds !== null && interval === null,
    shortStarts: interval > 0 && baseSeconds !== null && interval + .5 < baseSeconds
      ? [{ line: row.firstLine + 1, interval, estimate: baseSeconds }] : [],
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

function measureRow(row, intensity, paces, depth = 0) {
  if (row.type === 'note') return { parts: [], seconds: 0 }
  if (row.type === 'heading') {
    const uncertain = /\d\s*[x×]\s*\d|\d\s*m(?:eter)?\b/i.test(row.text)
    return { parts: [], seconds: uncertain ? null : 0, unparsed: uncertain ? 1 : 0 }
  }
  if (row.type !== 'repeat') return measureSet(row, intensity, paces)
  const count = Number(row.count)
  if (depth >= 12 || !Number.isInteger(count) || count < 1 || count > 1000) return { parts: [], seconds: null, unparsed: 1 }
  let currentIntensity = intensity
  const measurements = row.rows.map(child => {
    if (child.type === 'heading') currentIntensity = sectionIntensity(child.text, intensity.phase)
    return measureRow(child, currentIntensity, paces, depth + 1)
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

export function analyzeWorkoutDraft(content, { pool = 25, pace = null, zonePaces = {} } = {}) {
  const lines = String(content || '').split(/\r?\n/)
  const groups = groupDraftRows(parseWorkoutContent(content, { includeSource: true }))
  const paces = { ...zonePaces, f3: pace, reference: pace }
  const blocks = groups.map(group => {
    const intensity = sectionIntensity(group.heading ? group.title : '')
    const summary = summarize(group.rows.map(row => measureRow(row, intensity, paces)))
    const { rows, ...block } = group
    const meters = summary.parts.reduce((sum, part) => sum + part.meters, 0)
    const zones = new Set(summary.parts.map(part => part.zone))
    const mixed = zones.size > 1 && [...zones].some(zone => zone === 'mixed' || Object.hasOwn(WORKOUT_F_ZONES, zone))
    const text = lines.slice(block.firstLine, block.lastLine + 1).join('\n')
    return { ...block, zone: mixed ? 'mixed' : summary.parts[0]?.zone || intensity.zone, meters, text, ...summary }
  })
  const summary = summarize(blocks)
  const segments = []
  for (const part of summary.parts) {
    if (segments.at(-1)?.zone === part.zone) segments.at(-1).meters += part.meters
    else segments.push({ zone: part.zone, meters: part.meters })
  }
  const meters = segments.reduce((sum, part) => sum + part.meters, 0)
  const badDistances = [...new Set(summary.parts.map(part => part.distance).filter(distance => distance % pool))].sort((a, b) => a - b)
  const sprintMeters = summary.parts.reduce((sum, part) => sum + (part.sprint ? part.meters : 0), 0)
  return {
    ...summary, blocks, meters, segments, badDistances, sprintMeters,
    missingWarmup: meters >= 1200 && summary.parts[0]?.phase !== 'warmup',
    missingCooldown: meters >= 1200 && summary.parts.at(-1)?.phase !== 'cooldown',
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
  const text = replacement.trim()
  lines.splice(block.firstLine, block.lastLine - block.firstLine + 1, ...(text ? text.split(/\r?\n/) : []))
  const next = lines.join('\n')
  return next.trim() ? next : ''
}
