import { moduleAllowsGroup } from '../shared/club-modules.js'
import { COACH_HELP } from '../shared/module-help.js'
import { analysisInput } from '../shared/coach-analysis.js'
const labels = {
  nextPass: 'Nästa pass', week: 'Veckans plan', about: 'Vad är Simkoll?', 'related-test': 'Deras testlopp',
  importantHelp: 'Viktiga meddelanden', confirmations: 'Vilka har inte bekräftat?',
  review: 'Analysera läget', prepare: 'Inför kvällspasset', explain: 'Hur följer jag upp?', progress: 'Lyft framsteg',
  recurring: 'Återkommande smärta', inactive: 'Inaktiva', alerts: 'Att följa upp', evening: 'Planerar kvällspass', today: 'Dagens läge', refresh: 'Uppdatera nu', trends: 'Trender', sick: 'Sjukdom', mild: 'Känningar', illnessTrend: 'Sjuktrend',
  pain: 'Smärta', absence: 'Frånvaro', missing: 'Ej incheckade', done: 'Har tränat',
  fatigue: 'Sjunkande värden', form: 'Formtecken', plan: 'Pass utan upplägg', goals: 'Klara mål',
  test: 'Testlopp', training: 'Farttider', races: 'Tävlingsresultat', news: 'Nyheter', tips: 'Funktionstips',
}
const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g,' ').trim()
const moduleNames = new Set(Object.values(COACH_HELP).map(({title}) => normalize(title)))
const patterns = [
  ['recurring', /aterkommande.*(smart|ont)|ont.*samma stalle/],
  ['inactive', /inaktiv|inte.*(inloggad|loggat in|aktiv|anvant simkoll)|senast.*(aktiv|inlogg)|inte varit inne/],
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
  if (last?.topic === 'important' && /^(vilka|vilka da|vem|visa namn|vilka saknas)$/.test(text)) return 'confirmations'
  if (/\b(bekraft\w*|kvitter\w*)/.test(text) && (/^(vilka|vem|hur manga|har alla|finns det nagon|visa vilka)\b/.test(text) || /saknar bekraftelser/.test(text))
    && !/tavling|anmal|narvaro|quiz|privat|utvecklings|samtal|incheck/.test(text)
    && (/meddelande|tranarinfo|viktig|notis|utskick/.test(text) || /^(vilka|vem|hur manga|har alla) (har )?((annu |fortfarande )?(inte |ej ))?(bekraftat|kvitterat)$/.test(text))) return 'confirmations'
  if (/viktig\w* (meddelande|notis|utskick)|last och forstatt|krav bekraftelse|visa bekraftelser|bekraft\w*.*(meddelande|notis|tranarinfo)|(meddelande|notis|tranarinfo).*bekraft/.test(text)) return 'importantHelp'
  if (last?.choices && /^(ja |och )?(vilka|vilka da|vilka ar det|vem)$/.test(text)) return last.choices.length === 1 ? last.choices[0] : 'clarify'
  if (last?.choices && text === 'vad betyder det') return 'explain'
  const about = text.match(/^vad (?:gor|ar|innebar) (.+)$/)
  if (/\bmodul(en|er|erna)?\b/.test(text) || (about && moduleNames.has(about[1]))) return null
  if (/^var(?:t)? (?:finns|hittar|ser|ligger|kan|finner)\b/.test(text)) return null
  if (/^(hur (gor|kan|skapar|funkar|fungerar|lagger|hittar|registrerar)|vad betyder)/.test(text) && !/folja upp|prioritera/.test(text)) return null
  if (/vilka.*(ikvall|i kvall|kvallspass)|hur manga.*(ikvall|i kvall|kvallspass)/.test(text)) return 'evening'
  if (/infor (dagens|kvallens|traningen|passet|kvallspass)|hur ser det ut.*(ikvall|i kvall)|kvallens traning/.test(text)) return 'prepare'
  if (/framsteg|uppmarksamma.*resultat|vem.*berom/.test(text)) return 'progress'
  if (/analysera|prioritera|vad.*viktigast|vad sticker ut|vad.*fokus|vad.*bor jag.*koll|vilka.*foljas upp/.test(text)) return 'review'
  if (last?.choices && /^(varfor|utveckla|hur da|vad betyder det|vad tycker du|vad gor jag nu|hur.*folj.*upp|vad.*fraga|vad.*tanka pa|hur.*tolka|vad innebar det)/.test(text)) return 'explain'
  if (last?.choices && /^(vilka|vem|visa|beratta mer|vilka da|vilka ar det|vem da|visa namn|vilka simmare|varfor|mer|visa fler|fler|vilka ar de|vilka galler det|vilka ar det da|kan jag fa se vilka|vilka personer|vilka namn)$/.test(text)) {
    if (last.next && /mer|fler/.test(text)) return last.next
    return last.choices.length === 1 ? last.choices[0] : 'clarify'
  }

  if (last?.choices?.length === 1 && /^(hur ser trenden ut|trend|och trenden|hur var det forra veckan)$/.test(text) && last.choices[0] === 'sick') return 'illnessTrend'
  if (/^(vilka|vem|visa namn|vilka da)$/.test(text)) return 'clarify'
  const key = patterns.find(([, re]) => re.test(text))?.[0]
  if (key && /\b(igar|forra|imorgon|i morgon|i gar|mandag|tisdag|onsdag|torsdag|fredag|lordag|sondag)\b/.test(text)) return null
  if (['training','test','races','goals'].includes(key) && /\bi ?dag\b/.test(text)) return key + 'Today'
  return key ?? null
}

const coachTopics = {
  Idag: ['alerts', 'review', 'missing', 'done', 'prepare', 'evening', 'absence', 'inactive'],
  Mående: ['sick', 'mild', 'pain', 'recurring', 'illnessTrend', 'trends', 'form', 'fatigue'],
  Träning: ['nextPass', 'week', 'plan', 'goals', 'test', 'training', 'races', 'progress'],
  Hjälp: ['importantHelp', 'confirmations', 'news', 'tips', 'about'],
}
const prompts = {
  nextPass: 'När är nästa träningspass?',
  week: 'Vad är planerat den här veckan?',
  about: 'Vad är Simkoll?',
}

function actionFor(key) {
  const title = key.endsWith('Today') ? labels[key.slice(0, -5)] + ' idag' : labels[key]
  return [title, prompts[key] || title, prompts[key] ? undefined : key]
}

export function coachMenu({ groups = [], modules, messageScope, attendance = false }) {
  const enabled = id => groups.some(group => moduleAllowsGroup(modules?.[id], group))
  const allowed = key => {
    if (key === 'importantHelp' || key === 'confirmations') return Boolean(messageScope)
    if (prompts[key] || ['news','tips'].includes(key)) return true
    if (!groups.length) return false
    if (['form', 'fatigue'].includes(key)) return enabled('trends')
    if (key === 'races') return enabled('competition')
    return true
  }
  const topics = {}
  for (const [name, keys] of Object.entries(coachTopics)) {
    const options = keys.filter(allowed).map(actionFor)
    if (name === 'Hjälp' && attendance) options.unshift(['Närvaro mot simmål', 'Var hittar jag närvarorapporten?'])
    if (options.length) topics[name] = options
  }
  return { topics, allowed }
}

// Only the latest reply can identify the correct cohort for a follow-up.
export function coachFollowUps(last, allowed) {
  if (!last?.private || last.from !== 'assistant') return []
  const keys = []
  if (last.next) keys.push(last.next)
  // Today's overview is always in the footer. Report rows are already clickable.
  const visible = new Set(['today', ...(last.report?.rows || []).map(row => row.key)])
  for (const key of last.links || []) {
    if (!visible.has(key)) keys.push(key)
  }
  if (last.choices?.length === 1) {
    keys.push('explain')
    if (!['plan','illnessTrend','test','testToday'].includes(last.choices[0])) keys.push('related-test')
  }
  return [...new Set(keys)].filter(allowed).map(key =>
    key === last.next ? ['Visa fler', 'Visa fler', key] : actionFor(key))
}

function overview(snapshot, title, keys, note, showCounts = false) {
  const { missing, done } = snapshot.sections
  const counts = showCounts && missing && done ? {
    checked: snapshot.size - missing.lines.length, total: snapshot.size, done: done.lines.length,
  } : null
  const rows = keys.map(key => ({
    key, label: actionFor(key)[0],
    headline: key === 'illnessTrend' ? snapshot.sections[key].lines.join(' · ') : snapshot.sections[key].headline,
  }))
  return {
    text: [title, ...rows.map(row => '• ' + row.headline), note].filter(Boolean).join('\n'),
    report: { title, counts, rows, note },
  }
}

export function coachHelp(key, quiz, attendanceLinks = []) {
  if (key === 'importantHelp') return {
    text: 'Välj mottagare i Meddelanden → Tränarinfo eller välj en simmare under Privat. Tryck på klockan Viktig notis bredvid Bild för en orange markering och prioriterad notis. Simkoll begär två korta vibrationer på mobiler som stöder det. Mottagarens notisinställningar gäller.\n\nKräv bekräftelse är avstängt från början. Bocka i det om du vill ha svar. Då ligger meddelandet överst i simmarens Tränarinfo tills simmaren trycker ”Jag har läst och förstått”. Sett av visar bara att meddelandet varit synligt.\n\nTryck på Visa bekräftelser i meddelandet för att se vilka som återstår. Jag kan också visa vilka som saknas för det senaste grupputskicket med bekräftelsekrav i ditt urval.',
    topic:'important', links:['confirmations'],
  }
  if (key === 'news') {
    const news = [
      attendanceLinks.some(link => link.key === 'followup') && 'I Uppföljning → Närvaro kan du följa varje simmares närvaro mot simmålet månad för månad.',
      'Simmarna kan checka in och ge återkoppling separat för styrka och simning samma dag.',
      'Påminnelser om saknad återkoppling kan skickas 30 minuter efter varje schemalagd sluttid.',
      'Med Viktig notis kan du välja Kräv bekräftelse och följa upp svaren.',
      quiz && 'Kunskapsquiz kan visa vinnaren eller köras anonymt.',
    ]
    return { text: 'Nytt i Simkoll\n• ' + news.filter(Boolean).join('\n• '), links: ['importantHelp','today','tips'] }
  }
  if (key === 'tips') return { text: 'Öppna Rapporterad smärta under Pass och incheckningar. Tryck på ett namn för att se om samma område återkommer i smärthistoriken på simmarkortet.', links: ['pain','missing'] }
}

export function confirmationAnswer({sentAt, confirmedCount, recipientCount, missing}) {
  if (!recipientCount) return {text:'Jag hittar inget utskick med bekräftelsekrav i Tränarinfo med aktiva mottagare i ditt urval.'}
  const when = new Date(sentAt).toLocaleString('sv-SE', {timeZone:'Europe/Stockholm', dateStyle:'short', timeStyle:'short'})
  const names = missing.slice(0,12).map(person => person.displayName).join(', ')
  return {
    text: [`Senaste utskicket med bekräftelsekrav i Tränarinfo · ${when}`, `${confirmedCount} av ${recipientCount} har bekräftat i ditt urval.`,
      missing.length ? `Väntar på ${names}${missing.length > 12 ? ' och ' + (missing.length - 12) + ' till' : ''}.` : 'Alla har bekräftat.',
      missing.length > 12 && 'Öppna Visa bekräftelser i meddelandet för hela listan.'].filter(Boolean).join('\n'),
    topic:'important', links:['importantHelp','confirmations'],
  }
}

export function coachAnswer(intent, snapshot, last) {
  const { sections, summary, partial } = snapshot
  const [key, offset = '0'] = (intent === 'refresh' ? 'today' : intent).split('/')
  if (key === 'clarify' && !last?.choices?.length) return { text: 'Vilka vill du se?', links: ['sick','pain','absence','done'] }
  if (key === 'clarify') return { text: 'Vilka vill du se? ' + last.choices.map(k => actionFor(k)[0]).join(' · '), choices: last.choices, links: last.choices }
  if (key === 'alerts') {
    if (snapshot.partial && !snapshot.alerts?.length) return { text: 'Delar av underlaget saknas. Prova att uppdatera.', links: ['refresh','inactive'] }
    const choices = snapshot.alerts || []
    const title = choices.length ? 'Att följa upp idag' : 'Inga aktuella signaler i det tillgängliga underlaget.'
    return { ...overview(snapshot, title, choices, partial ? 'Vissa uppgifter saknas.' : ''),
      choices, links: [...choices,'inactive','today'] }
  }
  if (key === 'today' || key === 'trends') {
    const daily = key === 'today'
    const order = daily ? ['sick','pain','absence','fatigue','inactive','plan','goals','races','test','form','mild','training'] : ['fatigue','form','illnessTrend']
    const matches = order.filter(k => daily ? sections[k]?.priority : sections[k])
    const choices = matches.slice(0,3)
    const title = daily ? summary : 'Senaste 7 dagarna jämfört med föregående 7'
    const note = [partial && 'Vissa uppgifter kunde inte hämtas.',
      !daily && !sections.form && 'Formjämförelse saknas för urvalet.'].filter(Boolean).join(' ')
    return { ...overview(snapshot, title, choices, note, daily), choices: choices.length ? choices : ['done','missing'],
      links: [...choices, 'refresh', 'review', 'done','missing', ...matches.slice(3)] }
  }
  if (key.startsWith('related-')) return relatedAnswer(intent, snapshot, last)
  const section = sections[key]
  if (!section) return { text: (labels[key.replace(/Today$/, '')] || 'Underlag') + ' saknas för urvalet. Kontrollera gruppens moduler eller försök igen.' }
  const start = Number(offset)
  const { headline, lines, note } = section
  const next = start + 6 < lines.length ? key + '/' + (start + 6) : null
  const links = { sick: ['illnessTrend','mild'], illnessTrend: ['sick'], form: ['test','fatigue'], fatigue: ['pain','form'], absence: ['missing'], test: ['training','races'] }
  return { text: [headline, ...lines.slice(start,start+6).map(line => '• ' + line), !lines.length && 'Inga träffar i underlaget.', note].filter(Boolean).join('\n'),
    choices: [key], links: links[key], next }
}

export function coachRequest(value, last, action) {
  const intent = action || coachIntent(value, last)
  const text = normalize(value)
  if (intent && !action && last?.choices && /^(test|training|races|goals|pain|absence|form|fatigue)(Today)?$/.test(intent)
    && /\b(de|dem|deras|dessa|dom|samma|av dessa|av dem)\b/.test(text)) return 'related-' + intent
  return intent
}

function relatedAnswer(intent, snapshot, last) {
  const [key, offset] = intent.slice(8).split('/')
  const source = last.cohort || last.choices?.[0]
  if (!last.cohort && last.choices?.length !== 1) return coachAnswer('clarify', snapshot, last)
  const selected = snapshot.people[source]
  const target = snapshot.sections[key]
  if (!selected || !target || !snapshot.people[key]) return { text: 'Det saknas jämförbart underlag för urvalet.' }
  const lines = target.lines.filter((_,i) => selected.includes(snapshot.people[key][i]))
  const label = k => labels[k.replace(/Today$/, '')]
  const headline = label(key) + ' · urval från ' + label(source) + (key.endsWith('Today') ? ' · idag' : ['test','training','goals','races'].includes(key) ? ' · senaste 7 dagarna' : '')
  const filtered = { ...snapshot, sections: { ...snapshot.sections, [key]: { ...target, headline, lines } } }
  const answer = coachAnswer(key + '/' + (offset || 0), filtered, last)
  return { ...answer, cohort: source, choices: [source], next: answer.next && 'related-' + answer.next }
}

const analysisOrder = {
  prepare: ['evening','plan','sick','pain','fatigue','absence','mild'],
  review: ['sick','pain','fatigue','absence','inactive','plan','form','goals','test','races','done'],
  progress: ['goals','form','races','test','training'],
  explain: ['sick','pain','fatigue','form','plan','absence','missing','done'],
}

export function prepareAnalysis(intent, snapshot, last) {
  if (!Object.hasOwn(analysisOrder, intent)) return null
  const focus = intent === 'explain' ? (last?.choices || []) : []
  const keys = [...new Set([...focus, ...analysisOrder[intent]])].filter(k =>
    snapshot.sections[k] && (snapshot.sections[k].lines.length || k === 'evening' || focus.includes(k)))
  const choices = keys.slice(0,3)
  const note = [snapshot.partial && 'Vissa uppgifter saknas.', !choices.length && 'Inga träffar för frågan.'].filter(Boolean).join(' ')
  const sections = Object.fromEntries(choices.map(k => [k,snapshot.sections[k]]))
  const input = analysisInput({ size: snapshot.size, sections }, intent, focus)
  return { input, answer: { ...overview(snapshot, snapshot.summary, choices, note, true), choices, links: [...choices,'today'] } }
}
