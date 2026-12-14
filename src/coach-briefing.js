const labels = {
  today: 'Dagens läge', refresh: 'Uppdatera nu', trends: 'Trender', sick: 'Sjukdom', mild: 'Känningar', illnessTrend: 'Sjuktrend',
  pain: 'Smärta', absence: 'Frånvaro', missing: 'Ej incheckade', done: 'Har tränat',
  fatigue: 'Sjunkande värden', form: 'Formtecken', plan: 'Planering', goals: 'Klara mål',
  test: 'Testlopp', training: 'Farttider', races: 'Tävlingsresultat', news: 'Nyheter', tips: 'Funktionstips',
}
const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g,' ').trim()
const patterns = [
  ['refresh', /^uppdatera nu$/],
  ['news', /nytt i simkoll|nyheter|nya funktion|vad ar nytt$/],
  ['tips', /funktion.*missat|tips.*funktion|funktionstips|smart funktion/],
  ['illnessTrend', /sjuk.*trend|trend.*sjuk|sjuk.*(okat|vecka)|fler sjuka/],
  ['sick', /\bsjuk|sjuka|sjukdom/], ['mild', /kanningar/],
  ['pain', /\bont\b|smart(a|or)|skad/], ['absence', /franvaro|franvarande|borta idag/],
  ['missing', /ej incheck|inte checkat|saknar incheck|inte svarat/],
  ['done', /vilka.*tranat|vem.*tranat/],
  ['fatigue', /nertran|nedtran|trott|sliten|slitna|sjunkande|tungt|dalande/],
  ['form', /\b(i form|formen|formtecken|form|toppform|pigg|pigga)\b|stark ut|bra form/],
  ['test', /testlopp|testtider/], ['training', /farttider|fartider|traningstider idag/],
  ['races', /tavlings? ?resultat|tavlingstider/], ['goals', /\bmal.*(klara|natt|uppnatt|fardig)|klar.*mal|uppnatt.*mal/],
  ['plan', /dalig planering|luckor|saknas.*pass|saknar.*pass|missat.*plan|planeringen idag|planeringsmiss/],
  ['trends', /trend/],
  ['today', /\b(update|uppdatering|dagslage|laget idag|sammanfattning|dagens lage|dagsrapport|status idag|koll idag)\b|bra att kanna till|hur gar det idag|lage idag|sammanfatta dagen|vad har jag missat|hur har det gatt|nagot.*missat|ha koll pa idag|vad har hant|hur ser det ut idag/],
]

export function coachIntent(value, last) {
  const text = normalize(value)
  if (last?.choices && /^(vilka|vem|visa|beratta mer|vilka da|vilka ar det|vem da|visa namn|vilka simmare|varfor|mer|visa fler|fler|vilka ar de|vilka galler det|vilka ar det da|kan jag fa se vilka|vilka personer|vilka namn)$/.test(text)) {
    if (last.next && /mer|fler/.test(text)) return last.next
    return last.choices.length === 1 ? last.choices[0] : 'clarify'
  }
  if (/^(hur (gor|kan|skapar|fungerar|lagger|hittar|registrerar)|var (finns|hittar)|vad betyder)/.test(text)) return null
  if (last?.choices?.length === 1 && /^(hur ser trenden ut|trend|och trenden|hur var det forra veckan)$/.test(text) && last.choices[0] === 'sick') return 'illnessTrend'
  if (/^(vilka|vem|visa namn|vilka da)$/.test(text)) return 'clarify'
  const key = patterns.find(([, re]) => re.test(text))?.[0]
  if (key && /\b(igar|forra|imorgon|i morgon|i gar|mandag|tisdag|onsdag|torsdag|fredag|lordag|sondag)\b/.test(text)) return null
  if (['training','test','races','goals'].includes(key) && /\bi ?dag\b/.test(text)) return key + 'Today'
  return key ?? null
}

const top = ['today','form','fatigue','news','tips']
export const coachShortcuts = ['När är nästa träningspass?', 'Vad är planerat den här veckan?', 'Vad är Simkoll?']
export function coachActions(last) {
  const keys = [...new Set([last?.next, ...(last?.links || []), ...top, ...Object.keys(labels)])].filter(Boolean)
  return keys.map(key => [key, key.includes('/') ? 'Visa fler' : labels[key]])
}

export function coachHelp(key, quiz) {
  if (key === 'news') return { text: 'Nytt i Simkoll\n' + (quiz ? '• Lagtävling har egna lag och tid per fråga i livevyn.\n• Kunskapsquiz kan visa vinnaren eller köras anonymt.\n' : '') + '• Fråga mig om dagens läge och välj en rad för att se vilka det gäller.', links: ['today','tips'] }
  if (key === 'tips') return { text: 'Öppna Rapporterad smärta under Pass och incheckningar. Tryck på ett namn för att se om samma område återkommer i smärthistoriken på simmarkortet.', links: ['pain','missing'] }
}

export function coachAnswer(intent, snapshot, last) {
  const { sections, summary, partial } = snapshot
  const [key, offset = '0'] = (intent === 'refresh' ? 'today' : intent).split('/')
  if (key === 'clarify' && !last?.choices) return { text: 'Vilka vill du se?', links: ['sick','pain','absence','done'] }
  if (key === 'clarify') return { text: 'Vilka vill du se? ' + last.choices.map(k => labels[k]).join(' · '), choices: last.choices, links: last.choices }
  if (key === 'today' || key === 'trends') {
    const overview = key === 'today'
    const order = overview ? ['sick','pain','absence','fatigue','plan','goals','races','test','form','mild','training'] : ['fatigue','form','illnessTrend']
    const matches = order.filter(k => overview ? sections[k]?.priority : sections[k])
    const choices = matches.slice(0,3)
    const text = [overview ? summary : 'Senaste 7 dagarna jämfört med föregående 7',
      ...choices.map(k => '• ' + (k === 'illnessTrend' ? sections[k].lines.join(' · ') : sections[k].headline)),
      partial && 'Vissa uppgifter kunde inte hämtas.',
      !overview && !sections.form && 'Formjämförelse saknas för urvalet.',
    ].filter(Boolean).join('\n')
    return { text, choices: choices.length ? choices : ['done','missing'], links: [...choices, 'refresh', 'done','missing', ...matches.slice(3)] }
  }
  const section = sections[key]
  if (!section) return { text: (labels[key.replace(/Today$/, '')] || 'Underlag') + ' saknas för urvalet. Kontrollera gruppens moduler eller försök igen.' }
  const start = Number(offset)
  const { headline, lines, note } = section
  const next = start + 6 < lines.length ? key + '/' + (start + 6) : null
  const links = { sick: ['illnessTrend','mild'], illnessTrend: ['sick'], form: ['test','fatigue'], fatigue: ['pain','form'], absence: ['missing'], test: ['training','races'] }
  return { text: [headline, ...lines.slice(start,start+6).map(line => '• ' + line), !lines.length && 'Inga träffar i underlaget.', note].filter(Boolean).join('\n'),
    choices: [key], links: links[key], next }
}
