import { trainingGroupId } from './club-modules.js'

export const activityNames = Object.freeze({
  knowledge: 'Kunskapsquiz', poll: 'Omröstning', cloud: 'Ordmoln',
  open: 'Öppna frågor', scale: 'Skalfrågor', team: 'Lagtävling',
})
export const isScored = kind => !kind || kind === 'knowledge' || kind === 'team'
export const isWritten = kind => kind === 'cloud' || kind === 'open'
export const textLimit = kind => kind === 'cloud' ? 28 : 320
export const scaleOptions = ['1', '2', '3', '4', '5']

export const QUIZ_LIMITS = Object.freeze({ title: 100, questions: 20, prompt: 240, option: 100, options: 4, explanation: 320,
  recipients: 10000, imageAlt: 160, imageInstructions: 1000, imageBytes: 3000000 })
export const LIVE_QUIZ_SECONDS = Object.freeze({ default: 30, min: 5, max: 180 })
export const LIVE_QUIZ_CORRECT_POINTS = 500

export const isQuizId = id => typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
export const quizNotificationId = (id, reminderId) => reminderId ? `quiz-${id}-${reminderId}` : `quiz-${id}`
const quizScreenPrefix = 'quiz/'
export const quizPushScreen = (id, reminderId) => quizScreenPrefix + id + (reminderId ? `/${reminderId}` : '')
export function quizTargetFromPushScreen(screen) {
  if (typeof screen !== 'string' || !screen.startsWith(quizScreenPrefix)) return null
  const [id, reminderId, ...extra] = screen.slice(quizScreenPrefix.length).split('/')
  if (!isQuizId(id) || extra.length || (reminderId !== undefined && !isQuizId(reminderId))) return null
  return { id: id.toLowerCase(), reminderId: reminderId?.toLowerCase() }
}

export const MAX_QUIZ_TEAMS = 20

function normalizeTeams(teams, profiles, publish) {
  if (!profiles || !Array.isArray(teams) || teams.length < 2 || teams.length > MAX_QUIZ_TEAMS) {
    throw new Error('Välj simmare och skapa 2–20 lag.')
  }
  const remaining = new Set(profiles.map(id => id.toLowerCase()))
  const names = new Set()
  const normalized = teams.map((team, index) => {
    const name = typeof team?.name === 'string' ? team.name.trim().normalize('NFC') : ''
    const key = name.toLocaleLowerCase('sv-SE')
    if (!name || name.length > 40 || names.has(key)) throw new Error('Ge varje lag ett eget namn på högst 40 tecken.')
    names.add(key)
    if (!Array.isArray(team.members) || (publish && !team.members.length)) throw new Error('Lägg till en simmare i lag ' + (index + 1) + '.')
    const members = team.members.map(id => {
      if (!isQuizId(id) || !remaining.delete(id.toLowerCase())) throw new Error('Varje vald simmare ska tillhöra ett enda lag.')
      return id.toLowerCase()
    })
    return { name, members: members.sort() }
  })
  if (remaining.size) throw new Error('Fördela alla valda simmare mellan lagen.')
  return normalized
}

export function normalizeQuizDraft(value, { publish = false } = {}) {
  const { title, targetGroups, targetProfiles, questions, liveMode } = value ?? {}
  const trim = input => typeof input === 'string' ? input.trim() : ''
  const kind = value?.kind ?? questions?.[0]?.kind ?? 'knowledge'
  if (typeof kind !== 'string' || !Object.hasOwn(activityNames, kind)) throw new Error('Välj en aktivitet.')
  if (!isScored(kind) && liveMode === true) throw new Error('Välj kunskapsquiz eller lagtävling för styrt liveläge.')
  const name = trim(title)
  if (!name || name.length > QUIZ_LIMITS.title) throw new Error('Ge quizet en titel på högst 100 tecken.')
  if (!Array.isArray(targetGroups) || targetGroups.length > 100
    || targetGroups.some(group => typeof group !== 'string' || group !== trainingGroupId(group))) {
    throw new Error('Kontrollera valda träningsgrupper.')
  }
  if (targetProfiles != null && (!Array.isArray(targetProfiles) || !targetProfiles.length || targetProfiles.length > QUIZ_LIMITS.recipients
    || !targetGroups.length || targetProfiles.some(id => !isQuizId(id)))) {
    throw new Error('Välj minst en giltig simmare i en träningsgrupp.')
  }
  if (!Array.isArray(questions) || !questions.length || questions.length > QUIZ_LIMITS.questions) {
    throw new Error('Ett quiz behöver 1–20 frågor.')
  }
  const teams = kind === 'team' && value.teams != null ? normalizeTeams(value.teams, targetProfiles, publish) : null
  if (publish && kind === 'team' && !teams && new Set(targetGroups).size < 2) throw new Error('Välj minst två träningsgrupper som lag.')
  return {
    title: name,
    ...(teams ? { teams } : {}),
    targetGroups: [...new Set(targetGroups)],
    ...(targetProfiles != null ? { targetProfiles: [...new Set(targetProfiles.map(id => id.toLowerCase()))].sort() } : {}),
    questions: questions.map((question, index) => {
      const { correctIndex, image } = question ?? {}
      const options = isWritten(kind) ? [] : kind === 'scale' ? scaleOptions : question?.options
      const prompt = trim(question?.prompt)
      const explanation = isScored(kind) ? trim(question?.explanation) : ''
      const label = `Fråga ${index + 1}`
      if (prompt.length > QUIZ_LIMITS.prompt || explanation.length > QUIZ_LIMITS.explanation
        || !Array.isArray(options) || (!isWritten(kind) && options.length < 2)
        || (kind !== 'scale' && options.length > QUIZ_LIMITS.options)
        || options.some(option => typeof option !== 'string' || option.trim().length > QUIZ_LIMITS.option)) {
        throw new Error(`${label} behöver 2–4 svarsalternativ och kortare texter.`)
      }
      const choices = options.map(trim)
      const correct = isScored(kind) && Number.isInteger(correctIndex) && correctIndex >= 0 && correctIndex < choices.length ? correctIndex : null
      if (publish) {
        if (!prompt || choices.some(option => !option)) throw new Error(`Fyll i frågan och alla svarsalternativ i ${label.toLowerCase()}.`)
        if (new Set(choices.map(option => option.toLocaleLowerCase('sv-SE'))).size !== choices.length) {
          throw new Error(`${label} har två likadana svarsalternativ.`)
        }
        if (isScored(kind) && correct == null) throw new Error(`Markera rätt svar i ${label.toLowerCase()}.`)
      }
      const alt = trim(image?.alt)
      if (image != null && (!isQuizId(image.id) || alt.length > QUIZ_LIMITS.imageAlt)) {
        throw new Error(`${label} har en ogiltig bild eller för lång bildbeskrivning.`)
      }
      const timeLimitSeconds = question?.timeLimitSeconds ?? LIVE_QUIZ_SECONDS.default
      if (liveMode === true && timeLimitSeconds !== 0 && (!Number.isInteger(timeLimitSeconds)
        || timeLimitSeconds < LIVE_QUIZ_SECONDS.min || timeLimitSeconds > LIVE_QUIZ_SECONDS.max)) {
        throw new Error(`${label} behöver en svarstid på ${LIVE_QUIZ_SECONDS.min}–${LIVE_QUIZ_SECONDS.max} sekunder eller 0 för fri tid.`)
      }
      return { ...(kind === 'knowledge' ? {} : { kind }), prompt, options: choices, correctIndex: correct, explanation,
        ...(liveMode === true ? { timeLimitSeconds } : {}),
        ...(image != null ? { image: { id: image.id.toLowerCase(), alt } } : {}) }
    }),
  }
}

export const quizOptionLabel = index => String.fromCharCode(65 + index)
