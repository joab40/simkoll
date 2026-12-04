export const norrlandsCompetition = {
  title: 'Öppna Norrländska Mästerskapen',
  startDate: '2026-12-18',
  endDate: '2026-12-20',
}

// Grenordningen på PDF-sida 4. Det tredje och femte passet återanvänder
// grenarnas nummer från försök och tidigare heat.
const disciplines = [
  ['4 x 100 Medley', 'Mix'], ['50 Ryggsim', 'Dam'], ['50 Bröstsim', 'Herr'],
  ['400 Medley', 'Dam'], ['400 Medley', 'Herr'], ['50 Frisim', 'Dam'], ['50 Fjärilsim', 'Herr'],
  ['50 Bröstsim', 'Dam'], ['50 Ryggsim', 'Herr'], ['50 Fjärilsim', 'Dam'], ['50 Frisim', 'Herr'],
  ['4 x 200 Frisim', 'Dam'], ['4 x 200 Frisim', 'Herr'],
  ['200 Medley', 'Dam'], ['100 Frisim', 'Herr'], ['200 Frisim', 'Dam'], ['100 Bröstsim', 'Dam'],
  ['200 Fjärilsim', 'Herr'], ['100 Fjärilsim', 'Dam'], ['100 Ryggsim', 'Herr'], ['1500 Frisim', 'Dam'],
  ['400 Frisim', 'Herr'], ['200 Ryggsim', 'Dam'], ['200 Bröstsim', 'Herr'],
  ['4 x 50 Frisim', 'Dam'], ['4 x 50 Medley', 'Herr'], ['4 x 100 Medley', 'Dam'], ['4 x 100 Frisim', 'Herr'],
  ['4 x 50 Frisim', 'Herr'], ['4 x 50 Medley', 'Dam'],
  ['200 Medley', 'Herr'], ['100 Frisim', 'Dam'], ['200 Frisim', 'Herr'], ['100 Bröstsim', 'Herr'],
  ['200 Fjärilsim', 'Dam'], ['100 Fjärilsim', 'Herr'], ['100 Ryggsim', 'Dam'], ['800 Frisim', 'Herr'],
  ['400 Frisim', 'Dam'], ['200 Ryggsim', 'Herr'], ['200 Bröstsim', 'Dam'],
  ['4 x 100 Medley', 'Herr'], ['4 x 100 Frisim', 'Dam'],
]

const passes = [
  ['Fredag', '18', '16:30', [1, 'Paus 5 min', 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 'Paus 5 min', 12, 13]],
  ['Lördag', '19', '10:00', [14, 15, 16, 'Paus 5 min', 17, 18, 19, 20, 21, 22, 23, 24]],
  ['Lördag', '19', '16:30', [25, 26, 14, 15, 16, 3, 17, 18, 19, 20, 2, 22, 6, 7, 23, 24, 'Paus 10 min', 27, 28]],
  ['Söndag', '20', '10:00', [31, 32, 33, 'Paus 5 min', 34, 35, 36, 37, 38, 39, 40, 41]],
  ['Söndag', '20', '15:30', [29, 30, 31, 32, 33, 8, 34, 35, 36, 37, 9, 39, 11, 10, 40, 41, 'Paus 10 min', 42, 43]],
]
const timedFinals = new Set([1, 4, 5, 12, 13, 21, 22, 25, 26, 27, 28, 29, 30, 38, 39, 42, 43])
const aOnly = new Set([14, 16, 18, 23, 24, 31, 33, 35, 40, 41])

export const norrlandsLayout = {
  programTitle: 'Grenordning Norrländska mästerskapen – 25 m',
  sessions: passes.map(([day, date, start, rows], index) => ({
    id: `pass-${index + 1}`, label: `${day} ${start}`, weekday: day.toLowerCase(), date: '', warmup: '', start,
    sourcePage: 4, sourceHeader: `${day} ${date} dec Kl. ${start.replace(':', '.')}`,
    expectedNumbers: rows.filter(row => typeof row === 'number').map(String),
  })),
  warnings: [],
}

export const norrlandsEvents = passes.flatMap(([, , , rows], index) => {
  const session = norrlandsLayout.sessions[index]
  const finalsPass = index === 2 || index === 4
  return rows.map(number => {
    const placement = { sessionId: session.id, sessionLabel: session.label, sourcePage: 4, uncertain: false, ageClass: '' }
    if (typeof number === 'string') return { ...placement, itemType: 'pause', eventNumber: '', raceRound: '', distanceMeters: null, stroke: 'Annat', gender: 'Alla', label: number, source: number }
    const [label, gender] = disciplines[number - 1]
    const stroke = label.split(' ').at(-1)
    const distanceMeters = label.split(' ').slice(0, -1).filter(part => part !== 'x').map(Number).reduce((total, metres) => total * metres, 1)
    const splitHeat = number === 22 || number === 39
    const round = timedFinals.has(number) ? (splitHeat && finalsPass ? 'direct_final_heat' : 'direct_final')
      : finalsPass ? (aOnly.has(number) ? 'a_final' : 'ab_final') : 'preliminary'
    const stage = {
      preliminary: 'Försök',
      a_final: 'A final',
      ab_final: 'A och B final',
      direct_final: splitHeat ? 'Direktfinal, sista heatet i finalpasset' : 'Direktfinal',
      direct_final_heat: number === 22 ? 'Direktfinal, finalheat' : 'Direktfinal sista heatet',
    }[round]
    return {
      ...placement, itemType: 'race', eventNumber: String(number), raceRound: round, distanceMeters, stroke, gender, label,
      source: `${number} ${label} ${gender} ${stage}`,
    }
  })
})
