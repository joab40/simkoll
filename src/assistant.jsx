import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { UNASSIGNED } from '../shared/coach-group-filter.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { confirmationAnswer, coachMenu, coachAnswer, coachHelp, coachRequest, prepareAnalysis, coachFollowUps } from './coach-briefing.js'
import { apiRequest } from './api-request.js'
import AssistantReply from './assistant-reply.jsx'
import './assistant.css'

const paths = {
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
  send: 'M12 20V4m-7 7 7-7 7 7',
  mic: 'M9 5a3 3 0 1 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1m-7 8v3',
  stop: 'M6 6h12v12H6z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  close: 'M6 6l12 12M6 18 18 6',
  clear: 'M3 6h18m-12 0V3h6v3m-10 0 1 13q0 2 2 2h8q2 0 2-2l1-13m-9 4v7m4-7v7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  arrowUpRight: 'M6 18 18 6M8 6h10v10',
}

function Icon({ name }) {
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill={name === 'stop' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}

const briefing = 'Vad behöver jag ha koll på idag och imorgon?'

const swimmerQuestions = {
  Träning: [
    ['Nästa pass', 'När och var är nästa simpass? Har jag planerat det?'],
    ['Närvaro', 'Hur ser min närvaro ut de senaste 28 dagarna jämfört med perioden innan?'],
    ['Min trend', 'Hur går det för mig? Visa min trend de senaste fyra veckorna och ge ett tips.'],
    ['Mina mål', 'Vilka utvecklingsmål har jag och vad är mitt nästa steg?'],
    ['Utvecklingssamtal', 'Vad kom vi överens om på mitt senaste utvecklingssamtal?'],
    ['Veckan', 'Vad är planerat den här veckan?'],
  ],
  Tävling: [
    ['Personbästa', 'Vilka är mina personbästa per gren och bassänglängd?'],
    ['Nästa tävling', 'När och var är nästa tävling?'],
    ['Mina grenar', 'Vilka grenar är jag anmäld till på nästa tävling och vilka ligger i utkast?'],
    ['Tidigare tävlingar', 'Vilka tävlingar har jag simmat i år?'],
    ['Testlopp', 'Hur har mina senaste testlopp gått?'],
  ],
  Spel: [
    ['Min nivå', 'Hur många poäng har jag, vilken nivå är jag på och hur långt har jag kvar till nästa nivå?'],
    ['Vem leder?', 'Vem leder veckans spel och vilket är mitt rekord?'],
    ['Speltips', 'Hur får jag högre highscore i veckans spel?'],
    ['Kvar att prova', 'Vilka spel har jag inte spelat än?'],
    ['Topplistan', 'Vem leder All time-topplistan?'],
  ],
  Hjälp: [
    ['Tränarinfo', 'Vad har tränarna skickat för information senast?'],
    ['Simkoll', 'Vad är Simkoll?'],
    ['Quiz', 'Hur fungerar livequiz?'],
    ['Gruppchatt', 'Var hittar jag gruppchatten?'],
    ['AI och mina uppgifter', 'Hur fungerar assistenten och vilka uppgifter använder den?'],
  ],
}

function QuickQuestions({ ask, topics, featured, category, onCategory, onBack, busy }) {
  const names = Object.keys(topics)
  const current = topics[category] ? category : names[0]
  return <section className="chat-questions" aria-label="Snabbfrågor">
    {onBack ? <button className="chat-back" type="button" onClick={onBack}><Icon name="back" />Tillbaka till chatten</button>
      : <h2>Vad vill du veta?</h2>}
    {featured ? <button className="chat-brief" type="button" disabled={busy} onClick={featured.open}>
      <Icon name="calendar" />
      <span><strong>{featured.title}</strong><small>{featured.subtitle}</small></span>
      <Icon name="arrow" />
    </button> : <p className="chat-scope-note">Välj en träningsgrupp i tränarvyn för att se dagens läge.</p>}
    <div role="group" aria-label="Välj ämne" className="chat-topics">
      {names.map(name => <button key={name} type="button" aria-pressed={name === current}
        onClick={() => onCategory(name)}>{name}</button>)}
    </div>
    <div className="chat-options">
      {topics[current].map(([label, prompt, key]) => <button key={label} type="button" disabled={busy}
        title={prompt} onClick={() => ask(prompt, key)}>{label}<Icon name="arrowUpRight" /></button>)}
    </div>
  </section>
}

function CoachFollowUps({ actions, ask, busy }) {
  if (!actions.length) return null
  const visible = actions.length <= 4 ? actions.length : 3
  const buttons = actions.map(([label, prompt, key]) => <button type="button" key={key} disabled={busy}
    onClick={() => ask(prompt, key)}>{label}</button>)
  return <div role="group" className="chat-followups" aria-label="Följdfrågor">
    {buttons.slice(0, visible)}
    {buttons.length > visible && <details>
      <summary>Fler följdfrågor ({buttons.length - visible})</summary>
      <div>{buttons.slice(visible)}</div>
    </details>}
  </div>
}

function conversation(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key))
    if (Array.isArray(saved)) {
      const items = saved.filter(item => ['assistant', 'user'].includes(item?.from) && typeof item.text === 'string' && !item.private)
      // Previous versions saved the welcome text as the first message.
      if (items[0]?.from === 'assistant' && /^(Hej! |Historiken är rensad\.)/.test(items[0].text)) items.shift()
      return items.slice(-40)
    }
  } catch {}
  return []
}

export default function Assistant({ code, role, profile, onClose, groups, scope, modules, openDigest, messageScope, theme = 'none' }) {
  const snapshot = useRef(null)
  const isCoach = role === 'coach'
  const historyKey = `simkoll-assistant-history:${role}:${code}:${profile?.id || 'coach'}`
  const [messages, setMessages] = useState(() => conversation(historyKey))
  const [category, setCategory] = useState(isCoach ? 'Idag' : 'Träning')
  const [menu, setMenu] = useState(false)
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState('')
  const [voice, setVoice] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const recorderRef = useRef(null)
  const dialog = useRef(null)
  const messagesRef = useRef(null)
  const analysisScroll = useRef(null)
  const inputRef = useRef(null)
  const busy = loading || !!voice
  const showingQuestions = menu || !messages.length

  useLayoutEffect(() => {
    const node = dialog.current
    const previous = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    node.showModal()
    const viewport = window.visualViewport
    const resize = () => {
      if (!viewport) return
      node.style.setProperty('--chat-height', viewport.height + 'px')
      node.style.setProperty('--chat-offset', viewport.offsetTop + 'px')
    }
    resize()
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    return () => {
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      node.close()
      document.body.style.overflow = overflow
      if (previous?.isConnected) previous.focus({ preventScroll: true })
      const recorder = recorderRef.current
      if (recorder) {
        recorder.onstop = null
        recorder.stream.getTracks().forEach(track => track.stop())
      }
    }
  }, [])

  useEffect(() => {
    try {
      const saved = messages.filter(item => !item.private).slice(-40)
      if (saved.length) window.localStorage.setItem(historyKey, JSON.stringify(saved))
      else window.localStorage.removeItem(historyKey)
    } catch {}
  }, [historyKey, messages])

  const last = messages.at(-1)
  useLayoutEffect(() => {
    const node = messagesRef.current
    if (!node || node.hidden) return
    // A delayed AI suggestion may expand the reply. Keep the question in view
    // unless the coach has scrolled away to read earlier messages.
    const prompts = node.querySelectorAll('.chat-sent')
    const prompt = prompts[prompts.length - 1]
    const previous = analysisScroll.current
    analysisScroll.current = null
    if (previous && previous.prompt === prompt && node.scrollTop !== previous.top) return
    node.scrollTop = prompt ? prompt.offsetTop - 14 : 0
    if (last?.pending) analysisScroll.current = { prompt, top: node.scrollTop }
  }, [messages.length, last?.pending, loading, failure])

  useLayoutEffect(() => {
    const input = inputRef.current
    input.style.height = 'auto'
    input.style.height = input.scrollHeight + 'px'
  }, [question])

  const clearHistory = () => {
    if (!window.confirm('Rensa assistentens chatthistorik på den här enheten?')) return
    snapshot.current = null
    setMessages([])
    setFailure('')
    setMenu(false)
  }

  const coach = isCoach ? coachMenu({ groups, modules, messageScope }) : null
  const followUps = coach ? coachFollowUps(last, coach.allowed) : []
  const scopeLabel = scope || groups?.join(', ')
  const ask = async (text = question, action, retry = false) => {
    const value = String(text || '').trim()
    if (!value || busy) return
    setMenu(false)
    setFailure('')
    setVoiceError('')
    if (!retry && text === question) setQuestion('')
    const intent = isCoach && groups && coachRequest(value, last, action)
    if (intent) {
      setMessages(items => [...items, { from: 'user', text: value, private: true }])
      const reply = answer => setMessages(items => [...items, { from: 'assistant', ...answer, private: true }])
      if (intent === 'confirmations') {
        if (!messageScope) return reply({ text:'Välj ett urval med tillgång till Meddelanden i tränarvyn.' })
        setLoading(true)
        try {
          const result = await apiRequest('/api/community?confirmationDetails=latest&kind=group&groups=' + encodeURIComponent(messageScope), code, {retry:false})
          reply({ ...confirmationAnswer(result), stamp: messageScope === 'all' ? 'Alla simmare' : messageScope === UNASSIGNED ? 'Utan grupp' : scopeLabel })
        } catch { reply({ text: 'Jag kunde inte hämta bekräftelserna.', links: ['confirmations'] }) }
        finally { setLoading(false) }
        return
      }
      const help = coachHelp(intent, groups.some(id => moduleAllowsGroup(modules?.quiz, id)))
      if (help) return reply(help)
      if (!groups.length) return reply({ text: 'Välj minst en grupp i tränarvyn.' })
      setLoading(true)
      try {
        const cache = snapshot.current
        if (!cache || cache.data.today !== stockholmActivityDay() || Date.now() - cache.at > 45000 || intent === 'refresh') {
          const data = await apiRequest('/api/weekly-report?briefing=true&groups=' + encodeURIComponent(groups.join(',')), code, { retry: false, signal: AbortSignal.timeout(6000) })
          snapshot.current = { data, at: Date.now() }
        }
        const { data, at } = snapshot.current
        const analysis = prepareAnalysis(intent, data, last)
        const answer = analysis?.answer || coachAnswer(intent, data, last)
        const token = analysis?.input ? Symbol() : null
        reply({ ...answer, pending: token, stamp: scopeLabel + ' · ' + data.today + ' · ' + new Date(at).toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }) })
        if (token) {
          const finish = extra => setMessages(items => items.map(item =>
            item.pending === token ? { ...item, pending: null, ...extra } : item))
          void apiRequest('/api/workouts', code, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'coach-analysis', ...analysis.input }),
            signal: AbortSignal.timeout(8000),
          }).then(result => finish(result.available ? {
            suggestion: { reflection: result.reflection, question: result.question },
            links: [...new Set([...result.topics, ...answer.links])],
          } : { suggestion: null }))
            .catch(() => finish({ suggestion: null }))
        }
      } catch {
        reply({ text: 'Jag kunde inte hämta gruppens läge.', links: ['refresh'] })
      } finally { setLoading(false) }
      return
    }
    const quickIntro = !isCoach && /^(vad är|vad ar|berätta om|beratta om)\s+simkoll\??$/i.test(value)
    if (!retry) setMessages(current => [...current, { from: 'user', text: value }])
    if (quickIntro) {
      setMessages((current) => [...current, { from: 'assistant', text: 'Simkoll är som en digital träningsdagbok där du står i fokus. Du kan följa dina pass och mål, checka in hur träningen känns, se din närvaro och utveckling samt få uppmuntran från tränarna. Appen hjälper dig att reflektera och följa din träning – den ersätter inte samtal med tränare eller vårdnadshavare.' }])
      return
    }
    setLoading(true)
    try {
      const history = (retry ? messages.slice(0, -1) : messages).filter(item => !item.private)
        .slice(-10).map(({ from, text }) => ({ from, text }))
      const data = await apiRequest('/api/workouts', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assistant-chat', question: value, history }),
      })
      if (data.error) throw new Error(data.error)
      setMessages(current => [...current, { from: 'assistant', leader: data.leader, records: data.records,
        text: data.text || 'Jag kunde inte hitta ett svar.' }])
      if (Number.isInteger(data.assistantBonus)) window.dispatchEvent(new Event('simkoll-points-changed'))
    } catch (error) {
      setFailure(error.message || 'Kunde inte hämta svaret just nu.')
    } finally {
      setLoading(false)
    }
  }
  const digestStarted = useRef(false)
  useEffect(() => {
    if (!openDigest || digestStarted.current) return
    digestStarted.current = true
    ask('Att följa upp', 'alerts')
  }, [openDigest])

  const recordQuestion = async () => {
    if (voice === 'recording') {
      setVoice('transcribing')
      if (recorderRef.current.state !== 'inactive') recorderRef.current.stop()
      return
    }
    setVoiceError('')
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setVoiceError('Röstinspelning stöds inte på den här enheten.')
      return
    }
    setVoice('starting')
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!dialog.current?.open) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder
      const chunks = []
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop())
        recorderRef.current = null
        setVoice('transcribing')
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = reject
            reader.readAsDataURL(blob)
          })
          if (!dialog.current?.open) return
          const data = await apiRequest('/api/workouts', code, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'assistant-transcribe', dataUrl, mimeType: blob.type }),
          })
          if (!data.text) throw new Error()
          setQuestion(current => [current.trim(), data.text].filter(Boolean).join(' ').slice(0, 600))
        } catch { setVoiceError('Jag hörde inte frågan. Prova igen eller skriv den här.') }
        finally { setVoice('') }
      }
      recorder.start()
      setVoice('recording')
    } catch {
      stream?.getTracks().forEach(track => track.stop())
      recorderRef.current = null
      setVoice('')
      setVoiceError('Kunde inte starta mikrofonen. Kontrollera att den är tillåten.')
    }
  }

  const featured = !isCoach
    ? { title: 'Idag och imorgon', subtitle: 'Få en snabb överblick', open: () => ask(briefing) }
    : groups?.length ? { title: 'Dagens läge', subtitle: scopeLabel, open: () => ask('Dagens läge', 'today') } : null
  const recording = voice === 'recording'
  const voiceLabel = recording ? 'Stoppa inspelning' : 'Tala in din fråga'
  return <dialog ref={dialog} className={'assistant-panel theme-' + theme} aria-label="Simkoll-assistenten"
    onCancel={event => { event.preventDefault(); onClose() }}>
    <header className="chat-header">
      <span className="chat-avatar" aria-hidden="true">🦉</span>
      <div><strong>Simkoll-assistenten</strong><small>{isCoach ? 'Tränarvyn' : 'Simmarvyn'}</small></div>
      {!!messages.length && <button type="button" disabled={busy} onClick={clearHistory} title="Rensa historik" aria-label="Rensa historik"><Icon name="clear" /></button>}
      <button type="button" autoFocus onClick={onClose} title="Stäng" aria-label="Stäng"><Icon name="close" /></button>
    </header>

    {showingQuestions && <QuickQuestions ask={ask} topics={coach?.topics || swimmerQuestions} featured={featured}
      category={category} onCategory={setCategory}
      onBack={messages.length ? () => setMenu(false) : null} busy={busy} />}
    <div className="chat-log" tabIndex={0} ref={messagesRef} hidden={showingQuestions} role="log" aria-label="Konversation">
      {messages.map((message, index) => message.from === 'user'
        ? <p key={index} className="chat-sent">{message.text}</p>
        : <div key={index} className={'chat-reply' + (message.records?.length ? ' with-records' : message.report ? ' with-report' : '')}>
          <AssistantReply message={message} coach={coach} ask={ask} busy={busy} />
        </div>)}
      {isCoach && <CoachFollowUps key={messages.length} actions={followUps} ask={ask} busy={busy} />}
      {loading && <div className="chat-thinking">Hämtar svar…</div>}
      {failure && <div role="alert" className="chat-failure">{failure}
        <button type="button" disabled={busy} onClick={() => ask(last.text, null, true)}>Försök igen</button>
      </div>}
    </div>

    <footer className="chat-footer">
      {!showingQuestions &&
        <div className="chat-links">
          <button type="button" disabled={busy} onClick={() => setMenu(true)}><Icon name="grid" />Snabbfrågor</button>
          {featured && <button type="button" disabled={busy} onClick={featured.open}><Icon name="calendar" />{featured.title}</button>}
        </div>}
      {voiceError && <p role="alert">{voiceError}</p>}
      {voice && <p role="status">{recording ? 'Lyssnar… Tryck på stopp när du är klar.' : voice === 'starting' ? 'Startar mikrofonen…' : 'Skriver din fråga…'}</p>}
      <form className="chat-input" onSubmit={event => { event.preventDefault(); ask() }}>
        <textarea ref={inputRef} value={question} onChange={event => setQuestion(event.target.value)}
          aria-label="Skriv en fråga" placeholder="Skriv en fråga…" rows={1} maxLength={600}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              ask()
            }
          }} />
        <button type="button" title={voiceLabel} aria-label={voiceLabel} disabled={busy && !recording}
          className={recording ? 'chat-recording' : ''} onClick={recordQuestion}><Icon name={recording ? 'stop' : 'mic'} /></button>
        <button className="chat-send" type="submit" title="Skicka" aria-label="Skicka" disabled={busy || !question.trim()}><Icon name="send" /></button>
      </form>
      <small>Svar kan innehålla fel. Dubbelkolla viktiga besked.</small>
    </footer>
  </dialog>
}
