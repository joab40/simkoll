import { GAME_CATALOG } from '../shared/game-catalog.js'
import { COACH_HELP } from '../shared/module-help.js'
import { featureFaqFor, featureFaqGuide } from '../shared/feature-faq.js'

export const normalizeAssistantText = text => text.toLocaleLowerCase('sv-SE').normalize('NFD').replace(/\p{M}/gu, '')
const words = text => normalizeAssistantText(text).match(/[a-z0-9]{3,}/g) || []
const commonWords = new Set('vad var vart vilka vilken vilket vem det den som kan jag man hur att med till och for finns fungerar hittar betyder mina ditt min mitt ska fran'.split(' '))

// Leave questions about a specific race, time period or comparison to the usual assistant.
export function isPersonalBestsOverview(question) {
  const text = normalizeAssistantText(question).trim().replace(/\s+/g, ' ')
  return /^(?:(?:visa|vilka ar|kan du visa) )?(?:mina )?(?:personbasta|pb|pers)(?: per gren(?: och bassanglangd)?)?[?!.]*$/.test(text)
}

export function assistantQuestionTopic(question, history, role) {
  const recentQuestion = history.findLast(item => item.role === 'user')?.content || ''
  const followUp = /^(?:hur manga saknas|vilka grenar|vem leder|hur far jag hogre|hur blir jag battre|och |men |aven |hur ar det med |vad sags om |nar da|var da|hur da|vilken tid|vilka da|(?:imorgon|igar|idag) da|(?:forra|senaste|sista|den har) (?:veck|manad|ar)\w*|pa \d{2,4}\s*(?:m\b|frisim|fri|rygg))/.test(normalizeAssistantText(question))
  const helpFollowUp = role === 'coach' && /^(?:(?:kan (?:jag|man|vi)|gar det att) (?:exportera|skriva ut) (?:den|det)|for (?:en (?:enskild )?simmare|hela gruppen)|var(?:t)? (?:hittar|ser) jag (?:den|det))\b/.test(normalizeAssistantText(question))
  return (followUp || helpFollowUp) && recentQuestion ? `${recentQuestion}\n${question}` : question
}

export function assistantChatSources(role, topic) {
  const text = normalizeAssistantText(topic)
  const helpQuestion = /(?:^|[.!?]\s*|\boch\s+)(?:varfor (?:saknas|star)|hur (?:gor|kan|ska|skapar|funkar|fungerar|satter|staller|andrar|byter|ser|lagger|valjer|registrerar|checkar|oppnar|doljer|visar)|var(?:t)? (?:ser|hittar|andrar|kan|klickar|finns|ligger)|vad (?:betyder|skillnaden))\b/.test(text)
  const live = !helpQuestion || /\b(?:idag|igar|imorgon|senaste|just nu|den(?:na)? (?:har )?veckan)\b/.test(text)
  const swimmer = role === 'swimmer'
  const progress = swimmer && live && (
    /\b(?:hur gar det|hur har det gatt|hur ligger jag till)(?: for mig)?(?:[.!?]|$|\s+(?:just nu|i (?:simningen|veckan|ar)|den har|senaste|med (?:simningen|min traning|min utveckling)))/.test(text)
    || /\b(?:hur gar min (?:traning|simning|utveckling)|mina framsteg|vad har jag (?:gjort|simmat|tranat) pa sistone)\b/.test(text)
  )
  const streak = swimmer && live && /\b(?:streak\w*|strikes?|inloggnings\w*|inloggad\w*|loggat in|dagar i rad)\b/.test(text)
  const meetQuestion = /\b(?:tavling\w*|gren\w*|pers|pb|anmal\w*)\b/.test(text) && !/\b(?:spel\w*|flipper\w*|high ?score)\b/.test(text)
  const gameKey = meetQuestion ? null : GAME_CATALOG.find(game => text.includes(normalizeAssistantText(game.title)))?.key
    || (/\b(?:flipper\w*|pinball)\b/.test(text) ? 'norrland' : /\bkustrally\w*\b/.test(text) ? 'rally' : null)
  const overall = swimmer && /\ball ?time\b/.test(text)
  const weekly = /\b(?:denna vecka|den har veckan|i veckan|veckotopplistan|veckans (?:ledare|topplista))\b/.test(text)
  const gameHistory = swimmer && live && /\b(?:spelat|ospelad\w*|spel kvar|spel\w* .*?(?:inte (?:testat|provat)|utan (?:sparat )?resultat))\b/.test(text)
  const gameQuestion = Boolean(gameKey) || /\b(?:veckans spel|speltips|spelet|spel(?:et)?s rekord|vilket spel|nytt (?:vecko)?spel|nya (?:vecko)?spelet|spel (?:den har|denna) veckan|high ?score\w*)\b/.test(text)
  const ranking = swimmer && (live || /\bvem leder\b/.test(text)) && (overall
    || /\b(?:vem leder|veckotopplistan|topplista\w*|spelrekord\w*|spelpoang)\b/.test(text)
    || (gameQuestion && /\b(?:leder|ledare\w*|placering\w*|rekord\w*|mitt high ?score|mina poang)\b/.test(text)))
  const weeklyGame = swimmer && Boolean(ranking || gameHistory || gameQuestion)
  const rewards = swimmer && (live || /\b(?:min niva|mina poang|har jag|ligger jag|jag har)\b/.test(text))
    && /\b(?:niva\w*|poang\w*|beloningspoang|simkollpoang)\b/.test(text)
    && (!weeklyGame || /\b(?:min niva|vilken niva|simkollpoang|beloningspoang)\b/.test(text))
  const attendance = swimmer && (live || /\b(?:min narvaro|min franvaro|har jag)\b/.test(text)) && /\b(?:narvaro\w*|franvaro\w*|narvarande|missat \w*pass|deltagit i \w*pass|varit pa traning\w*)\b/.test(text)
  const trend = swimmer && (live || /\b(?:min trend|min formkurva|min traningstrend)/.test(text)) && /\b(?:trend\w*|traningstrend\w*|formkurva\w*|utvecklingskurva\w*)\b/.test(text)
  const pastMeet = swimmer && live && /\b(?:tavling\w*|tavlat|tavlade|masterskap\w*)\b/.test(text)
    && /\b(?:simmat|simmade|kort|deltagit|varit med|tavlat|tavlade|tidigare|senaste|historik)\b/.test(text)
  const entries = swimmer && (live || /\b(?:mina grenar|jag ar anmald|ar jag anmald)\b/.test(text) || /\b(?:jag (?:valt|anmalde|skickade)|jag har skickat)\b/.test(text)) && /\b(?:tavlingsgren\w*|grenar\w*|grenval\w*|grenen|anmal\w*|inskick\w*|utkast)\b/.test(text)
  const competitionCalendar = (live || /\b(?:min nasta tavling|nasta tavling)\b/.test(text)) && /\b(?:tavling\w*|tavlar|masterskap\w*|usm)\b/.test(text)
    && (!entries || /\b(?:oppen|oppna|kommande|nasta)\b/.test(text))
  const goals = swimmer && (live || /\b(?:mina mal|mitt mal|mina utvecklingsmal)\b/.test(text)) && /\b(?:simmal\w*|traningsmal\w*|utvecklingsmal\w*|veckomal\w*|mal|malen|(?:min[ae]?|mitt|eget|egna) mal)\b/.test(text)

  const personal = /\b(?:mina?|mitt|egna?|jag|mig)\b/.test(text)
  const notes = swimmer && live && /\b(?:reflektion\w*|dagboksanteckning\w*|(?:mina|senaste|egna) (?:kommentar\w*|anteckning\w*)|vad (?:jag skrev|skrev jag))\b/.test(text)
  const historicalCount = /\b(?:forra|(?:senaste|sista) (?:\d+|en|ett|tva|tre|fyra|sex|tolv)|i ar|i fjol|januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december|(?:19|20)\d{2})\b/.test(text)
    && /\b(?:pass\w*|simmat|tranat)\b/.test(text)
  const diary = trend || swimmer && live && (progress || notes || (historicalCount && !pastMeet && !attendance) || /\b(?:traningsdagbok\w*|dagbok\w*|traningsstatistik\w*|traningsmangd\w*|simmeter\w*|simvolym\w*|rpe|passets kansla|kroppskansla\w*|dagskansla\w*|fartkansla\w*|passbetyg\w*|upplaggsbetyg\w*|srpe|traningshistorik\w*|traningsminuter\w*)\b/i.test(text)
    || (personal && !rewards && !weeklyGame && !attendance && /\b(?:statistik|traningsutveckling\w*|formutveckling\w*|energi|motivation|hur (?:langt|mycket)|hur manga (?:meter|minuter)|hur .*utvecklats|hur kandes|meter simmade|minuter tranade)\b/.test(text)))
  const practiceTimes = swimmer && live && /\b(?:testlopp\w*|traningstid\w*|mina tider|egna tider|egna simtider|sparade simtider|mina simtider|min senaste simtid)\b/.test(text)
  const training = goals || (swimmer && live && !diary && !practiceTimes && !weeklyGame && !rewards && !attendance && !pastMeet && !entries && /\b(?:veckosammanfattning|hur manga|antal|genomfort\w*|deltagit|tranat|simmat|gjort)\b/.test(text))
  const schedule = live && (!swimmer || !/\b(?:tavling\w*|niva\w*|spel\w*|gren\w*|utvecklings\w*)\b/.test(text) || /\b(?:\w*pass(?:et|en)?|traning|kalender|schema)\b/.test(text)) && /\b(?:schema\w*|kalender\w*|planer\w*|sportadmin|kommande|nasta|(?:sim|klubb|morgon|eftermiddags|kvalls|tranings|styrke|landtranings)?pass(?:et|en)?|traning\w*|samling)\b/.test(text)
    && (!(training || diary || practiceTimes) || /\b(?:schema\w*|kalender\w*|planer\w*|sportadmin|kommande|nasta|imorgon|samling)\b/.test(text))
  const results = pastMeet || swimmer && (live || /\b(?:mitt|mina) (?:pb|pers|personbast\w*)/.test(text)) && (!weeklyGame || /\b(?:pb|pers|personbast\w*|tempus)\b/.test(text)) && /\b(?:resultat\w*|tempus|personbast\w*|pb|pers|rekord\w*|basta tid\w*|simmat snabbast|tavlingstid\w*|mina (?:sim)?tider|nar tavlade jag|simmade jag pa|snabbaste tid\w*|aqua(?:poang)?)\b/.test(text)
  const talks = swimmer && (live || /\bmitt utvecklings?samtal/.test(text)) && /\b(?:utvecklings?samtal\w*|mitt samtal|samtalet med tranaren|overenskommelse\w*|samtals\w*)\b/.test(text)
  const messages = live && /\b(?:meddelande\w*|tranarinfo\w*|info(?:rmation)? fran tranar\w*|besked|(?:skrivit|sagt|skickat) tranar\w*|tranar\w* (?:skriv\w*|sa|sagt|skick\w*))\b/.test(text)
  const competition = competitionCalendar && (!results || /\b(?:oppen|oppna|kommande|nasta)\b/.test(text))
  const personalBest = swimmer && live && !practiceTimes && /\b(?:personbast\w*|pb|pers)\b/.test(text)
  return { attendance, rewards, gameKey, ranking, weekly, overall, gameHistory, schedule, competition, entries, goals, training, results: results && (!practiceTimes || /\b(?:tempus|pb|pers|personbast\w*|tavling\w*|resultat\w*|mina (?:sim)?tider)\b/.test(text)), practiceTimes, diary, notes, talks, messages, progress, streak, weeklyGame, recentMilestones: progress || streak || personalBest }
}

export function swimmerAssistantView(profile, settings) {
  return {
    trainingGroup: profile.training_group || null,
    flightRecord: profile.flight_record_offer_id ? profile.flight_record_choice ?? null : 'not_offered',
    features: settings ? {
      veckoplanering: settings.swimmer?.planning === true,
      traningsstjarnor: settings.swimmer?.stars !== false,
      appfeedback: settings.swimmer?.appFeedback !== false,
      infoFranTranarna: settings.openChat?.enabled === true,
    } : null,
  }
}

// Keep related views together even when the name of only one of them matches.
// IDs are looked up in the role-filtered help, never in the full FAQ.
function relatedHelp(role, text) {
  const ids = new Set()
  if (role === 'coach') {
    const attendance = /\bnarvaro(?:n|rapport\w*|statistik\w*|procent\w*|oversikt\w*|uppfoljning\w*|lista\w*)?\b/.test(text)
    const target = /\bsim ?mal(?:et|en)?\b/.test(text)
    if (attendance && /\b(?:markera\w*|registrera\w*|bocka|narvarolista\w*)\b/.test(text)) {
      ids.add('coach-mark-attendance')
    } else if (attendance || (target && /\b(?:uppfolj\w*|rapport\w*|procent\w*)\b/.test(text))) {
      ids.add('coach-attendance')
      ids.add('module-followup')
      ids.add('module-reports')
    }
    if (/\bveckomatris\w*\b/.test(text)) ids.add('control-panel')
  }
  if (/\b(?:enkat\w*|test ?utskick\w*|pilotutvardering\w*|utvardering\w* (?:av )?simkoll|simkoll ?utvardering\w*)\b/.test(text)) {
    ids.add('module-evaluation')
    ids.add('pilot-evaluation')
  }
  if (/\b(?:tranings)?paminnelse\w*\b/.test(text) && /\b(?:check\w*|incheck\w*|traning\w*|efterrapport\w*|aterkoppling\w*|\w*pass(?:et|en)?|styrk\w*)\b/.test(text)) {
    ids.add('module-reminders')
    ids.add('push')
  }
  if (/\b(?:styrk\w*|gym\w*)\b/.test(text) && /\b(?:check\w*|incheck\w*|aterkoppling\w*|efterrapport\w*|simpass\w*)\b/.test(text)) {
    ids.add('strength-checkin')
  }
  return ids
}

// Only simple lookups have an unambiguous local answer. Leave calculations,
// access questions, requests for actual data and multi-part questions to chat.
export function isAttendanceLookup(question) {
  const subject = normalizeAssistantText(question).trim()
    .replace(/[?!.,]+$/, '').replace(/[\s-]+/g, ' ').trim()
    .replace(/^hej[,!]? /, '')
    .replace(/^var(?:t)? (?:finns|ligger) /, '')
    .replace(/^(?:var(?:t)?|hur) (?:hittar|ser|finner|tar|far) (?:jag|man|vi) (?:ut |fram )?/, '')
    .replace(/^(?:var(?:t)?|hur) kan (?:jag|man|vi) (?:hitta|se|ta ut|fa fram) /, '')
    .replace(/^(?:en |gruppens )/, '')
    .replace(/(?: i (?:simkoll|tranarvyn)| for (?:min grupp|(?:hela )?gruppen))$/, '')
    .replace(/ mot sim ?mal(?:et|en)?$/, '')
  return /^narvaro(?:n| ?(?:rapport(?:en|er|erna)?|statistik(?:en)?|procent(?:en)?|oversikt(?:en)?))?$/.test(subject)
    || /^rapport(?:en|er|erna)? (?:om|for|over) narvaron?$/.test(subject)
}

// Index the actual module names once. Splitting a compound such as
// “grupp trend” or “kval kollen” should still match the whole name.
const moduleNames = new Map(Object.entries(COACH_HELP).map(([key, { title }]) => [
  'module-' + key, words(title).join(''),
]))

const faqByRole = Object.fromEntries(['swimmer', 'coach'].map(role => [
  role,
  featureFaqFor(role).map(entry => ({
    entry,
    titleWords: words(entry.question),
    answerWords: words(entry.answer.join(' ')),
  })),
]))

export function assistantChatFaq(role, topic) {
  const normalized = normalizeAssistantText(topic)
  const related = relatedHelp(role, normalized.replace(/[-\s]+/g, ' '))
  const tokens = words(topic)
  const terms = [...new Set(tokens.filter(word => !commonWords.has(word)))]
  const compact = tokens.join('')
  const ranked = faqByRole[role].map(({ entry, titleWords, answerWords }) => {
    const score = terms.reduce((total, word) => {
      const matches = vocabulary => vocabulary.includes(word) || (word.length >= 5 && vocabulary.some(candidate => candidate.startsWith(word) || (candidate.length >= 5 && word.startsWith(candidate))))
      return total + (matches(titleWords) ? 4 : matches(answerWords) ? 1 : 0)
    }, 0)
    const matchesGame = entry.id.startsWith('tip-') && normalized.includes(normalizeAssistantText(GAME_CATALOG.find(game => 'tip-' + game.key === entry.id)?.title || entry.id))
    const name = moduleNames.get(entry.id)
    const named = name && name.length >= 5 && compact.includes(name)
    const weight = role === 'coach' && entry.roles?.includes('coach') ? 1.25 : 1
    const bonus = related.has(entry.id) ? 12 : named || matchesGame ? 10 : 0
    return { entry, score: entry.id.startsWith('tip-') && !matchesGame ? 0 : bonus + score * weight }
  })
  const entries = ranked.filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 5).map(item => item.entry)
  return featureFaqGuide(role, entries)
}

export const assistantChatDefaultModel = 'gpt-6-luna'

export function assistantChatRequest(model, messages) {
  const effort = /^gpt-6(?:[.-]|$)|^gpt-5\.[1-9]\d*(?:-(?!pro(?:-|$))|$)/.test(model) ? 'none' : undefined
  return {
    model,
    store: false,
    max_completion_tokens: 500,
    ...(effort ? { reasoning_effort: effort } : {}),
    messages,
    response_format: { type: 'json_object' },
  }
}
