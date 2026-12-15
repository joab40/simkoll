import { analysisTasks, analysisTopics } from '../shared/coach-analysis.js'
import { assistantChatDefaultModel, assistantChatRequest } from './assistant-chat.js'
import { aiAvailability, sendJson } from './supabase.js'
import { writeAiUsage } from './audit.js'

// Rebuild from server literals. Never forward the POST body, chat or free text.
export function modelBrief(input) {
  if (!Object.hasOwn(analysisTasks, input?.task)) return null
  const signals = {}
  for (const [key, description] of Object.entries(analysisTopics)) {
    const amount = input.signals?.[key]
    if (amount === 'flera' || amount === 'enstaka') signals[key] = { description, amount }
  }
  if (!Object.keys(signals).length) return null
  return {
    question: analysisTasks[input.task], signals,
    focus: Object.keys(signals).filter(key => Array.isArray(input.focus) && input.focus.includes(key)),
  }
}

export async function coachAnalysis(request, response, role) {
  if (role !== 'coach') return sendJson(response, 403, { error: 'Endast för tränare.' })
  const brief = modelBrief(request.body)
  if (!brief) return sendJson(response, 400, { error: 'Underlag saknas.' })
  const key = process.env.OPENAI_API_KEY
  if (!key || !(await aiAvailability()).allowed) return sendJson(response, 200, { available: false })
  const configured = process.env.OPENAI_COACH_CHAT_MODEL
  const fallback = process.env.OPENAI_MODEL || 'gpt-4o-mini'
  const messages = [
    { role: 'system', content: 'Du är samtalsstöd för en simtränare. Svara på svenska med JSON {"topics":["nyckel"],"reflection":"...","question":"...?"}. Välj en eller två relevanta nycklar ur signals, prioritera focus. Ge en kort konkret reflektion om vad tränaren kan stämma av och en öppen samtalsfråga till simmarna. Utgå endast från valda gruppuppgifter. Olika signaler kan röra helt olika personer. Saknade signaler är okända. Inga siffror, namn, diagnoser, orsaksantaganden, medicinska råd eller råd om träningsbelastning. En tid visar inte en förbättring. En utebliven incheckning är inte frånvaro. Högst 40 ord totalt.' },
    { role: 'user', content: JSON.stringify(brief) },
  ]
  const signal = AbortSignal.timeout(5500)
  for (const model of new Set(configured ? [configured] : [assistantChatDefaultModel, fallback])) {
    const log = extra => writeAiUsage(request, { role, model, feature: 'assistant_chat', ...extra })
    try {
      const result = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify(assistantChatRequest(model, messages)),
      })
      if (!result.ok) {
        await log({ status: 'failure', error: 'HTTP ' + result.status })
        if ([403,404].includes(result.status)) continue
        break
      }
      const payload = await result.json()
      await log({ response: payload })
      const answer = JSON.parse(payload.choices[0].message.content)
      const topics = Object.keys(brief.signals).filter(k => answer.topics?.includes(k)).slice(0,2)
      if (!topics.length || ![answer.reflection,answer.question].every(s => typeof s === 'string' && s.trim() && s.length <= 260 && !/\d|https?:/i.test(s))) break
      return sendJson(response, 200, { available: true, topics, reflection: answer.reflection, question: answer.question })
    } catch {
      break
    }
  }
  return sendJson(response, 200, { available: false })
}
