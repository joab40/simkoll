export const PROGRAM_GENDERS = ['Dam', 'Herr', 'Mix', 'Alla']
export const PROGRAM_STROKES = ['Frisim', 'Ryggsim', 'Bröstsim', 'Fjärilsim', 'Medley', 'Annat']
export const PROGRAM_ROUNDS = {
  preliminary: 'Försök',
  final: 'Final',
  a_final: 'A-final',
  b_final: 'B-final',
  ab_final: 'A- och B-final',
  direct_final: 'Direktfinal',
  direct_final_heat: 'Direktfinal · finalheat',
}

const qualifyingFinals = ['final', 'a_final', 'b_final', 'ab_final']
const isScheduleRound = round => qualifyingFinals.includes(round) || round === 'direct_final_heat'

function isFinalsPass(session, races) {
  if (typeof session.finalsOnly === 'boolean') return session.finalsOnly
  if (/\bfinalpass(?:et)?\b/i.test(`${session.label} ${session.sourceHeader || ''}`)) return true
  // A pass with timed finals alone may be the only chance to enter those races.
  return races.some(race => qualifyingFinals.includes(race.raceRound))
    && races.every(race => isScheduleRound(race.raceRound) || race.raceRound === 'direct_final')
}

// Shared by the review screen and the publish endpoint. Never infer gender
// from a class letter (notably D), or invent missing event numbers.
export function normalizeProgram(draft = {}) {
  const trim = (value, max = 120) => String(value ?? '').trim().slice(0, max)
  const time = (value) => {
    const text = trim(value, 60)
    const match = text.match(/^(?:kl\.?\s*)?([01]?\d|2[0-3])[:.]([0-5]\d)$/i)
    return match ? `${match[1].padStart(2, '0')}:${match[2]}` : text
  }
  const events = Array.isArray(draft.events) ? draft.events.map((e, i) => {
    const itemType = ['race', 'pause', 'award', 'info'].includes(e.itemType) ? e.itemType : 'race'
    return {
      eventOrder: i + 1, eventNumber: trim(e.eventNumber, 20), sessionLabel: trim(e.sessionLabel, 60),
      itemType, raceRound: itemType === 'race' && Object.hasOwn(PROGRAM_ROUNDS, e.raceRound) ? e.raceRound : '',
      gender: ({ Damer: 'Dam', Herrar: 'Herr', Mixed: 'Mix', H: 'Herr' })[e.gender] || trim(e.gender, 20),
      ageClass: trim(e.ageClass, 60), distanceMeters: e.distanceMeters === null || e.distanceMeters === '' ? null : Number(e.distanceMeters),
      stroke: trim(e.stroke, 30), label: trim(e.label), source: trim(e.source, 300), uncertain: e.uncertain === true,
    }
  }) : []
  const sessions = Array.isArray(draft.sessions) ? draft.sessions.map(s => {
    const label = trim(s.label, 60)
    return {
      label, date: trim(s.date, 40), warmup: time(s.warmup), start: time(s.start),
      finalsOnly: isFinalsPass(s, events.filter(event => event.sessionLabel === label && event.itemType === 'race')),
      expectedNumbers: Array.isArray(s.expectedNumbers) ? s.expectedNumbers.map(n => trim(n, 20)) : [],
      ...(Number.isInteger(s.sourcePage) && s.sourcePage > 0 ? { sourcePage: s.sourcePage } : {}),
      ...(s.sourceHeader ? { sourceHeader: trim(s.sourceHeader, 150) } : {}),
    }
  }) : []
  const finalsPasses = new Set(sessions.filter(s => s.finalsOnly).map(s => s.label))
  return {
    sessions,
    warnings: Array.isArray(draft.warnings) ? draft.warnings.map((w) => trim(w, 400)) : [],
    events: events.map(event => ({
      ...event,
      entryAllowed: event.itemType === 'race' && !isScheduleRound(event.raceRound) && !finalsPasses.has(event.sessionLabel),
    })),
  }
}

export function validateProgram(draft) {
  const issues = []
  const add = (message, row = null, severity = 'error') => issues.push({ message, row, severity })
  if (!draft.events.length || draft.events.length > 300) add('Programmet måste innehålla 1–300 rader. Dela större dokument i mindre delar.')
  const sessions = new Set(draft.sessions.map((s) => s.label))
  const identities = new Set()
  for (const [i, e] of draft.events.entries()) {
    const name = `Rad ${i + 1}${e.eventNumber ? ` (gren ${e.eventNumber})` : ''}`
    if (!e.label) add(`${name}: rubrik saknas.`, i)
    if (!sessions.has(e.sessionLabel)) add(`${name}: välj ett pass.`, i)
    if (!PROGRAM_GENDERS.includes(e.gender)) add(`${name}: kontrollera kön; klass D betyder inte Damer.`, i)
    if (e.itemType === 'race') {
      if (!Number.isInteger(e.distanceMeters) || e.distanceMeters <= 0 || e.distanceMeters > 100000) add(`${name}: kontrollera distansen.`, i)
      if (!PROGRAM_STROKES.includes(e.stroke) || e.stroke === 'Annat') add(`${name}: kontrollera simsättet.`, i)
      if (/\b(paus|insim|samling|prisutdelning)\b/i.test(e.label)) add(`${name}: en informationsrad har tolkats som gren.`, i)
      const key = JSON.stringify([e.sessionLabel, e.eventNumber || e.label, e.gender, e.ageClass, e.raceRound])
      if (identities.has(key)) add(`${name}: samma gren, omgång, kön och klass förekommer flera gånger i passet.`, i)
      identities.add(key)
    } else if (e.eventNumber || e.distanceMeters !== null || e.stroke !== 'Annat') add(`${name}: information får inte ha grennummer, distans eller simsätt.`, i)
    if (e.uncertain) add(`${name}: AI är osäker. Jämför med originalet och markera raden som kontrollerad.`, i)
  }
  for (const session of draft.sessions) {
    if (!session.label) add('Ett pass saknar namn.')
    const actual = draft.events.filter((e) => e.sessionLabel === session.label && e.itemType === 'race').map((e) => e.eventNumber)
    const remaining = [...actual]
    const missing = session.expectedNumbers.filter(number => {
      const index = remaining.indexOf(number)
      if (index < 0) return true
      remaining.splice(index, 1)
      return false
    })
    const extra = [...new Set(actual.filter((n) => n && session.expectedNumbers.length && !session.expectedNumbers.includes(n)))]
    if (missing.length) add(`${session.label}: saknade grennummer jämfört med källans inventering: ${missing.join(', ')}.`)
    if (extra.length) add(`${session.label}: grennummer som inte fanns i inventeringen: ${extra.join(', ')}.`)
  }
  if (sessions.size !== draft.sessions.length) add('Passnamnen måste vara unika.')
  return issues
}
