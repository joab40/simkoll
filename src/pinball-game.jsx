import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPinballSound } from './pinball-sound.js'
import { apiRequest } from './api-request.js'
import { enterBalanceFullscreen, exitBalanceFullscreen } from './balance-fullscreen.js'
import {
  GUARDIANS, advancePinball, createPinballGame, PINBALL_BALLS, PINBALL_BUMPERS, PINBALL_KEY, PINBALL_LAUNCH, PINBALL_LEFT,
  PINBALL_NUDGE, PINBALL_RIGHT, PINBALL_ROUND_SECONDS, PINBALL_STEP, PINBALL_TARGETS, pinballCharge,
  RAMP_STEPS, doubleChance, iceRampOpen, pinballMode, pinballMultiplier, pinballReady, pinballReplay, setPinballControl, validPinballScore,
} from './pinball-engine.js'
import { formatPinballScore } from './pinball-art.js'
import { PINBALL_LOOPS } from './pinball-loops.js'
import { createPinballCabinet } from './pinball-cabinet.js'
import { PINBALL_MODE_NAMES } from './pinball-playfield.js'
import './pinball-game.css'

const controls = {
  ArrowLeft: PINBALL_LEFT, KeyA: PINBALL_LEFT, ArrowRight: PINBALL_RIGHT, KeyD: PINBALL_RIGHT,
  Space: PINBALL_LAUNCH, ArrowUp: PINBALL_LAUNCH, KeyT: PINBALL_NUDGE, ArrowDown: PINBALL_NUDGE,
}
const cues = {
  victory: 'Boss besegrad!',
  guardian: 'En väktare vaknar!',
  return: 'Startränna · Kulan är tillbaka!',
  auroraDouble: 'Norrskensdubbel!',
  iceOpen: 'Isfallet öppet · Sikta i mitten!',
  isfall: 'Isrush · Fyrdubbel poäng!',
  jackpot: 'Isvak · Jackpot!',
  saved: 'Kulräddning! Skjut iväg kulan igen.',
  combo: '×6-kombo!',
  midnight: 'Midnight Sun · Isvarvet öppet!',
  diamond: 'Black Diamond · Tredubbel bonus',
  multiball: 'Aurora Multiball · Tre kulor!',
}
const prefersMotion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function snapshot(game) {
  const mode = pinballMode(game)
  const modeUntil = mode === 'diamond' ? game.diamondUntil : mode === 'midnight' ? game.midnightUntil : game.tick
  return {
    boss: game.boss && { ...game.boss }, victories: game.victories,
    wait: Math.max(0, Math.ceil((game.multiballReadyAt - game.liveTicks) * PINBALL_STEP)),
    countdown: Math.max(0, Math.ceil((game.nextBoss - game.liveTicks) * PINBALL_STEP)),
    chance: doubleChance(game), liveSeconds: Math.floor(game.liveTicks * PINBALL_STEP), rampTimes: [...game.rampTimes], snowHits: game.snowHits, iceRuns: game.iceRuns, iceOpen: iceRampOpen(game),
    iceSeconds: Math.max(0, Math.ceil((game.iceUntil - game.tick) * PINBALL_STEP)),
    rushSeconds: Math.max(0, Math.ceil((game.rushUntil - game.tick) * PINBALL_STEP)),
    score: game.score, number: game.ballNumber, multiplier: pinballMultiplier(game), maxMultiplier: game.maxMultiplier,
    charge: pinballCharge(game), ready: pinballReady(game), tilt: game.tilt, tilted: game.tiltedAt !== null,
    bumperMask: game.bumperMask, targetMask: game.targetMask, loopCounts: [...game.loopCounts],
    multiballs: game.multiballs, midnightRuns: game.midnightRuns, diamondRuns: game.diamondRuns,
    mode, modeSeconds: Math.ceil((modeUntil - game.tick) * PINBALL_STEP),
    seconds: PINBALL_ROUND_SECONDS - Math.floor(game.tick * PINBALL_STEP),
  }
}

function displayTime(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function GuardianBar({ hud }) {
  const boss = hud.boss
  const index = boss?.index ?? hud.victories
  const enemy = GUARDIANS[index]
  const last = GUARDIANS[index - 1]
  const progress = boss?.progress ?? 0
  const task = index === 0 && boss
    ? 'Kvar · ' + PINBALL_TARGETS.filter((_, n) => !(boss.mask & (1 << n))).map(t => t.label).join(' · ')
    : enemy?.task
  return <div className="pinball-guardian" style={{ '--aura': enemy?.color ?? '#ffcd67' }}>
    {index < 3 ? <i style={{ backgroundPosition: index * 50 + '% 43%' }} /> : <i className="pinball-ancient" />}
    <div><strong>{enemy?.name ?? 'Ragnarök besegrad'} {boss && index === 2 && '· Fas ' + (progress + 1)}</strong>
      <small>{boss ? task : enemy ? (last ? '×' + last.reward + ' säkrad · ' : '') + 'Vaknar om ' + hud.countdown + ' s' : 'Alla väktare besegrade · ×10'}</small>
      {boss && <em style={{ width: (1 - progress / enemy.goal) * 100 + '%' }} />}</div>
    {boss && <b>{index === 3 ? 1000 - progress + ' HP' : progress + '/' + enemy.goal}</b>}
  </div>
}

function MissionPanel({ hud }) {
  return <section className="pinball-panel pinball-missions" aria-label="Utmaningar">
    <h2>Utmaningar</h2>
    <article><h3>Norrlands väktare</h3>
      {GUARDIANS.slice(0, 3).map((enemy, i) => <p key={enemy.name}><strong>{hud.victories > i && '✓ '}{enemy.name} · ×{enemy.reward}</strong><br/>{enemy.task}</p>)}
      <p>Varje seger höjer din grundbonus resten av omgången. Besegra alla tre för att väcka den sista väktaren.</p>
    </article>
    <article>
      <header><h3>Aurora Multiball</h3>{hud.multiballs > 0 && <span className="pinball-unlocked">✓ {hud.multiballs}</span>}</header>
      <p>Tänd Start, Vänd och Under med en kula i spel. Kör sedan en ramp när nedräkningen är klar. {hud.wait ? hud.wait + ' s kvar.' : hud.bumperMask === 7 && 'Sikta på en ramp nu!'}</p>
      <ul className="pinball-mission-lights" aria-label="Träffade bumprar">
        {PINBALL_BUMPERS.map((bumper, index) => <li key={bumper.label} data-lit={Boolean(hud.bumperMask & (1 << index))}>{bumper.label}</li>)}
      </ul>
    </article>
    <article>
      <header><h3>Isfallet</h3><span className="pinball-unlocked">{hud.iceRuns > 0 && '✓ ' + hud.iceRuns}</span></header>
      <p>Träffa snöflingorna tre gånger med samma kula. Skjut upp i mitten inom 20 sekunder för att nå bonusvaken och få ×4 i 12 sekunder.</p>
      <ul className="pinball-mission-lights" aria-label="Träffar på snöflingor">
        {[1, 2, 3].map(n => <li key={n} data-lit={hud.iceOpen || hud.rushSeconds > 0 || hud.snowHits >= n}>❄</li>)}
      </ul>
    </article>
    <article>
      <h3>Norrskensdubbel</h3>
      <p>Kör båda ytterramperna inom 12 sekunder utan att förlora kulan. Det ger 12 000 poäng före multiplikatorn. Slå tidigt för att nå motsatt ramp eller sent för att nå rampen på samma sida.</p>
    </article>
    <article>
      <h3>Rampstegen</h3>
      <p>Fjällpassen öppnas när du har tänt tillräckligt många olika distanser och haft kulan i spel tillräckligt länge.</p>
      <ul className="pinball-mission-lights" aria-label="Upplåsta ramper">
        {[1, 2, ...RAMP_STEPS.map(step => step.index)].map(index => {
          const loop = PINBALL_LOOPS[index]
          const step = RAMP_STEPS.find(item => item.index === index)
          const unlocked = !step || hud.rampTimes[index] !== null
          return <li key={loop.id} data-lit={unlocked}>
            {!unlocked && step.distances + '/5 · ' + (hud.liveSeconds < step.seconds ? step.seconds + ' s · ' : '')}
            {loop.label}{hud.loopCounts[index] > 0 ? ' ×' + hud.loopCounts[index] : ''}
          </li>
        })}
      </ul>
    </article>
    <article>
      <header><h3>Midnight Sun</h3>{hud.midnightRuns > 0 && <span className="pinball-unlocked">✓ {hud.midnightRuns}</span>}</header>
      <p>Tänd alla fem distanser för att öppna Isvarvet i mitten och få dubbel poäng i 24 sekunder. Isfallet har förtur när båda bonusarna är aktiva.</p>
      <ul className="pinball-mission-lights pinball-distances" aria-label="Tända distanser">
        {PINBALL_TARGETS.map((target, index) => <li key={target.label} data-lit={Boolean(hud.targetMask & (1 << index))}>{target.label}</li>)}
      </ul>
    </article>
    <article className="pinball-secret">
      <header><h3>{hud.diamondRuns ? 'Black Diamond' : 'Hemlig kombination'}</h3>{hud.diamondRuns > 0 && <span className="pinball-unlocked">✓ {hud.diamondRuns}</span>}</header>
      <p>{hud.diamondRuns ? 'Båda ramperna och Isvak i samma kula ger tredubbel bonus.' : 'Båda ramperna leder till Isvak.'}</p>
    </article>
  </section>
}

function Leaderboard({ board, boardError, reload, preview, scope, setScope, ghost, setGhost, rivals, testBest }) {
  const rows = board?.[scope]?.leaderboard ?? []
  return <section className="pinball-panel pinball-ranking" aria-label="Topplista">
    <h2>{preview ? 'Ditt testrekord' : 'Topplista'}</h2>
    {preview ? <p className="pinball-test-best"><strong>{formatPinballScore(testBest)}</strong> <span>poäng i den här sessionen</span></p> : <>
      <div className="pinball-board-tabs" aria-label="Välj topplista">
        <button type="button" aria-pressed={scope === 'weekly'} onClick={() => setScope('weekly')}>Veckan</button>
        <button type="button" aria-pressed={scope === 'lifetime'} onClick={() => setScope('lifetime')}>Genom tiderna</button>
      </div>
      {rows.length ? <ol className="pinball-ranks">{rows.map(row =>
        <li key={row.profileId} data-own={row.profileId === board.ownProfileId}>
          <span className="pinball-rank-place">{row.rank}</span>
          <span className="pinball-rank-name">{row.emoji} {row.displayName}{row.profileId === board.ownProfileId && <small>Du</small>}</span>
          <strong>{formatPinballScore(row.score)}</strong>
        </li>,
      )}</ol> : !boardError && <p className="pinball-empty" role="status">{board ? 'Inga resultat ännu.' : 'Hämtar topplistan…'}</p>}
      {boardError && <p className="pinball-empty" role="status">{boardError} <button type="button" onClick={reload}>Hämta igen</button></p>}
      <div className="pinball-ghost-choice">
        <label htmlFor="pinball-ghost">Ghost Score</label>
        <select id="pinball-ghost" value={ghost} onChange={event => setGhost(event.target.value)} disabled={!rivals.length}>
          <option value="">{rivals.length ? 'Välj ett personbästa att jaga' : 'Väntar på klubbkompisarnas resultat'}</option>
          {rivals.map(row => <option value={row.profileId} key={row.profileId}>{row.displayName} · {formatPinballScore(row.score)}</option>)}
        </select>
      </div>
    </>}
  </section>
}

export default function PinballGame({ code, onBack, preview = false, unlimited = false, request = apiRequest }) {
  const game = useRef(null), surface = useRef(null), machine = useRef(null), fullscreenButton = useRef(null)
  const renderer = useRef(null), held = useRef(new Map()), phaseRef = useRef('intro')
  const resetClock = useRef(false)
  const phaseEnded = useRef(false), boardRequest = useRef(null), mounted = useRef(false), pending = useRef(null), saveLock = useRef(false)
  const cue = useRef({ text: '', until: 0 }), fullscreenBusy = useRef(false)
  if (!game.current) game.current = createPinballGame({ practice: preview && unlimited })
  const [phase, setPhase] = useState('intro')
  const [hud, setHud] = useState(() => snapshot(game.current))
  const [callout, setCallout] = useState('')
  const [board, setBoard] = useState(null), [boardError, setBoardError] = useState('')
  const [scope, setScope] = useState('weekly'), [ghost, setGhost] = useState('')
  const [testBest, setTestBest] = useState(0), [record, setRecord] = useState(false)
  const [saveMessage, setSaveMessage] = useState(''), [saving, setSaving] = useState(false)
  const [fullscreen, setFullscreen] = useState('')
  const [phoneFocus, setPhoneFocus] = useState(false)
  const [options, setOptions] = useState(false)
  const [effects, setEffects] = useState(prefersMotion)
  const [haptic, setHaptic] = useState(true)
  const audio = useRef(null)
  const [sound, setSound] = useState(() => {
    try { return localStorage.getItem('pinball.sound') !== 'off' } catch { return true }
  })
  const enableAudio = () => {
    try {
      audio.current ??= createPinballSound()
      audio.current?.resume()
    } catch { setSound(false) }
  }
  const stopAudio = useCallback(() => {
    audio.current?.close()
    audio.current = null
  }, [])
  useEffect(() => stopAudio, [stopAudio])
  const toggleSound = () => {
    setSound(!sound)
    try { localStorage.setItem('pinball.sound', sound ? 'off' : 'on') } catch { /* private browsing */ }
    if (sound) stopAudio()
    else {
      enableAudio()
      audio.current?.paddle(false, true)
    }
  }
  const preferences = useRef({})
  preferences.current = { effects, haptic }

  const changePhase = useCallback(next => {
    phaseRef.current = next
    resetClock.current = true
    setPhase(next)
    setHud(snapshot(game.current))
  }, [])

  const clearHeld = useCallback(() => {
    for (const action of new Set(held.current.values())) setPinballControl(game.current, action, false)
    held.current.clear()
  }, [])

  const pause = useCallback(() => {
    if (phaseRef.current !== 'playing') return
    clearHeld()
    stopAudio()
    changePhase('paused')
  }, [changePhase, clearHeld, stopAudio])

  const reload = useCallback(async () => {
    if (preview || saveLock.current) return
    boardRequest.current?.abort()
    const controller = new AbortController()
    boardRequest.current = controller
    setBoardError('')
    try {
      const data = await request('/api/points?game=' + PINBALL_KEY, code, { signal: controller.signal, retry: false })
      if (!controller.signal.aborted && mounted.current) setBoard(data)
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) setBoardError(error.message)
    }
  }, [code, preview, request])

  useEffect(() => {
    mounted.current = true
    void reload()
    return () => {
      mounted.current = false
      boardRequest.current?.abort()
    }
  }, [reload])

  const save = useCallback(async () => {
    if (preview || saveLock.current || !pending.current) return
    saveLock.current = true
    boardRequest.current?.abort()
    setSaving(true)
    setSaveMessage('Kontrollerar och sparar resultatet…')
    try {
      const result = await request('/api/points', code, {
        method: 'POST', retry: false, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit-game-score', gameKey: PINBALL_KEY, ...pending.current }),
      })
      pending.current = null
      if (mounted.current) {
        setBoard(result)
        setBoardError('')
        setSaveMessage('Resultatet är sparat.')
      }
    } catch (error) {
      if ([400, 403].includes(error.status)) pending.current = null
      if (mounted.current) setSaveMessage(error.message || 'Resultatet kunde inte sparas.')
    } finally {
      saveLock.current = false
      if (mounted.current) setSaving(false)
    }
  }, [code, preview, request])

  useEffect(() => {
    if (phase !== 'over' || phaseEnded.current) return
    phaseEnded.current = true
    const score = game.current.score
    const previousBest = preview ? testBest : board?.lifetime?.ownBest
    if (previousBest != null && score > previousBest) setRecord(true)
    if (preview) setTestBest(best => Math.max(best, score))
    else if (validPinballScore(score)) {
      pending.current = { score, replay: pinballReplay(game.current) }
      void save()
    }
  }, [board, phase, preview, save, testBest])

  useEffect(() => {
    const graphics = createPinballCabinet(surface.current)
    renderer.current = graphics
    graphics.resize()
    const resize = new ResizeObserver(() => graphics.resize())
    resize.observe(surface.current)
    let frame = 0, last = 0, lastPaint = 0, lastHud = 0
    const loop = now => {
      const active = phaseRef.current === 'playing'
      const seconds = last && !resetClock.current ? (now - last) / 1000 : 0
      resetClock.current = false
      last = now
      if (active) {
        const current = game.current
        advancePinball(current, seconds)
        audio.current?.rolling(current)
        if (current.events.length) {
          const events = current.events.splice(0)
          graphics.effects(events, now)
          for (const event of events) audio.current?.hit(event)
          const announcement = events.find(event => event.type === 'victory' || event.type === 'guardian') ?? events.find(event => event.type === 'auroraDouble' || event.type === 'midnight') ?? events.find(event => event.type === 'ramp') ?? events.findLast(event => cues[event.type] || event.type === 'loop')
          if (announcement) {
            const label = PINBALL_LOOPS.find(loop => loop.id === announcement.loopId)?.label
            cue.current = { text: announcement.type === 'victory' ? GUARDIANS[current.victories - 1].name + ' besegrad! ×' + GUARDIANS[current.victories - 1].reward
              : announcement.type === 'guardian' ? (current.boss?.index === 3 ? 'Ragnarök · Fem kulor!' : current.boss?.index === 2 ? 'Storsjöodjuret · Tre kulor!' : current.boss?.index === 1 ? 'Snöflingorna fryser!' : 'Bjärven ryter!')
              : announcement.type === 'ramp' ? label + ' upplåst!' : label ? label + '!' : cues[announcement.type], until: now + 3200 }
            setCallout(cue.current.text)
          }
          if (preferences.current.haptic && events.some(event => ['ice', 'pop', 'auroraDouble', 'rampShot', 'isfall', 'iceOpen', 'loop', 'jackpot', 'diamond', 'midnight', 'multiball', 'tilt'].includes(event.type))) {
            navigator.vibrate?.(events.some(event => cues[event.type] || event.type === 'tilt') ? [30, 30, 45] : 18)
          }
        }
        if (current.status === 'over') changePhase('over')
        else if (now - lastHud >= 75) { lastHud = now; setHud(snapshot(current)) }
      }
      if (cue.current.text && now >= cue.current.until) {
        cue.current = { text: '', until: 0 }
        setCallout('')
      }
      if (active || now - lastPaint >= 33) {
        lastPaint = now
        graphics.draw(game.current, now, preferences.current.effects, phaseRef.current)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    const hide = () => { if (document.hidden) pause() }
    window.addEventListener('blur', pause)
    document.addEventListener('visibilitychange', hide)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('blur', pause)
      document.removeEventListener('visibilitychange', hide)
      graphics.dispose()
    }
  }, [changePhase, pause])

  const focusTable = () => {
    if (!phoneFocus && !fullscreen && window.matchMedia('(max-width: 720px)').matches) setPhoneFocus(true)
    else if (!phoneFocus && !fullscreen) machine.current?.scrollIntoView({ block: 'start' })
    machine.current?.focus({ preventScroll: true })
  }

  const practice = preview && unlimited
  const start = () => {
    if (practice) setTestBest(best => Math.max(best, game.current.score))
    if (saveLock.current) return
    clearHeld()
    game.current = createPinballGame({ practice: preview && unlimited })
    renderer.current?.reset()
    phaseEnded.current = false
    pending.current = null
    cue.current = { text: '', until: 0 }
    setCallout('')
    setRecord(false)
    setSaveMessage('')
    if (sound) enableAudio()
    changePhase('playing')
    focusTable()
  }

  const resume = () => {
    if (sound) enableAudio()
    changePhase('playing')
    focusTable()
  }

  const press = (id, action) => {
    if (phaseRef.current !== 'playing' || held.current.has(id)) return
    if (sound) enableAudio()
    if (action < PINBALL_LAUNCH && !game.current.controls[action] && game.current.tiltedAt === null) {
      audio.current?.paddle(action === PINBALL_RIGHT, true)
    }
    held.current.set(id, action)
    setPinballControl(game.current, action, true)
  }

  const release = id => {
    if (!held.current.has(id)) return
    const action = held.current.get(id)
    held.current.delete(id)
    if (![...held.current.values()].includes(action)) {
      if (action < PINBALL_LAUNCH && game.current.tiltedAt === null) audio.current?.paddle(action === PINBALL_RIGHT, false)
      setPinballControl(game.current, action, false)
    }
  }

  const pointer = (event, key) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    if (event.pointerType !== 'touch') machine.current?.focus({ preventScroll: true })
    press(event.pointerId, key)
  }

  const controlEvents = key => ({
    onPointerDown: event => pointer(event, key),
    onPointerUp: event => release(event.pointerId),
    onPointerCancel: event => release(event.pointerId),
    onLostPointerCapture: event => release(event.pointerId),
    onClick: event => {
      if (event.detail !== 0) return
      press('activate', key)
      release('activate')
    },
  })

  const keyDown = event => {
    if (event.key === 'Tab' && (phoneFocus || fullscreen)) {
      const buttons = [...machine.current.querySelectorAll('button:not(:disabled), input:not(:disabled)')].filter(item => item.offsetParent)
      const first = buttons[0], last = buttons.at(-1)
      if (event.shiftKey && (event.target === first || event.target === machine.current) && last) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && event.target === last && first) {
        event.preventDefault()
        first.focus()
      }
      return
    }
    if (event.code === 'KeyP' && !event.repeat) {
      event.preventDefault()
      if (phaseRef.current === 'paused') resume()
      else pause()
      return
    }
    const focusedControl = event.target.dataset.pinballControl
    if (event.target !== machine.current && focusedControl == null) return
    if (!Object.hasOwn(controls, event.code) || phaseRef.current !== 'playing') return
    event.preventDefault()
    const action = event.code === 'Space' && focusedControl != null ? Number(focusedControl) : controls[event.code]
    if (!event.repeat) press(event.code, action)
  }

  const closeFullscreen = useCallback(async () => {
    await exitBalanceFullscreen(machine.current, document).catch(() => {})
    if (mounted.current) {
      setFullscreen('')
      const target = phaseRef.current === 'playing' ? machine.current : fullscreenButton.current
      target?.focus({ preventScroll: true })
    }
  }, [])

  const toggleFullscreen = async () => {
    if (fullscreenBusy.current) return
    fullscreenBusy.current = true
    const target = machine.current
    try {
      if (fullscreen) await closeFullscreen()
      else {
        const mode = await enterBalanceFullscreen(target, document)
        if (mounted.current) { setFullscreen(mode); target.focus({ preventScroll: true }) }
        else await exitBalanceFullscreen(target, document).catch(() => {})
      }
    } finally { fullscreenBusy.current = false }
  }

  useEffect(() => {
    const target = machine.current
    const update = () => {
      if ((document.fullscreenElement || document.webkitFullscreenElement) !== target) setFullscreen(current => current === 'native' ? '' : current)
    }
    document.addEventListener('fullscreenchange', update)
    document.addEventListener('webkitfullscreenchange', update)
    return () => {
      document.removeEventListener('fullscreenchange', update)
      document.removeEventListener('webkitfullscreenchange', update)
      void exitBalanceFullscreen(target, document).catch(() => {})
    }
  }, [])

  const openOverview = useCallback(() => {
    pause()
    setPhoneFocus(false)
    requestAnimationFrame(() => fullscreenButton.current?.focus({ preventScroll: true }))
  }, [pause])

  useEffect(() => {
    if (!phoneFocus && fullscreen !== 'immersive') return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const escape = event => {
      if (event.code !== 'Escape') return
      if (fullscreen === 'immersive') void closeFullscreen()
      else openOverview()
    }
    document.addEventListener('keydown', escape)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', escape)
    }
  }, [closeFullscreen, fullscreen, openOverview, phoneFocus])

  const allRows = [...(board?.lifetime?.leaderboard ?? []), ...(board?.weekly?.leaderboard ?? [])]
  const rivals = allRows.filter((row, index) => row.profileId !== board.ownProfileId
    && allRows.findIndex(candidate => candidate.profileId === row.profileId) === index)
  const rival = rivals.find(row => row.profileId === ghost)
  const gap = rival ? hud.score - rival.score : 0
  const best = preview ? testBest : board?.lifetime?.ownBest
  const active = phase === 'playing'
  const status = hud.tilted ? 'TILT · Flippers låsta till nästa kula' : callout
  const launch = controlEvents(PINBALL_LAUNCH)
  const firstBall = phase === 'intro'

  return <section className="pinball-page" data-mode={hud.mode} data-focus={phoneFocus} data-fullscreen={fullscreen} data-motion={effects}
    style={{ '--pinball-aurora-strength': Math.min(1, .22 + (hud.multiplier - 1) * .14), '--pinball-aurora-hue': (hud.multiplier - 1) * 21 + 'deg' }}>
    <div className="pinball-page-header">
      <button type="button" className="pinball-back" onClick={onBack}>← Tillbaka</button>
      <h1>Norrlandsmästerskapen</h1>
      <span>{preview ? 'Testläge' : 'Veckans spel'}</span>
    </div>
    <div className="pinball-layout">
      <MissionPanel hud={hud} />
      <div ref={machine} tabIndex={0} className={'pinball-machine' + (fullscreen ? ' pinball-fullscreen ' + fullscreen : '')}
        aria-label="Flipper. Vänster och höger pil styr flippers. Håll mellanslag och släpp för att skjuta. T knuffar. P pausar."
        onKeyDown={keyDown} onKeyUp={event => release(event.code)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) clearHeld() }}>
        <div className="pinball-machine-inner">
          <div className="pinball-display">
            <div className="pinball-digits" data-long={hud.score >= 100000}><span>Poäng</span><strong>{formatPinballScore(hud.score)}</strong></div>
            <div className="pinball-multiplier"><span>Multiplikator</span><strong>×{hud.multiplier}</strong></div>
            <div className="pinball-balls" aria-label={practice ? 'Obegränsat med kulor' : 'Kula ' + hud.number + ' av ' + PINBALL_BALLS}>
              <span>Kulor</span><span className="pinball-ball-lights" aria-hidden="true">
                {practice ? <strong>∞</strong> : Array.from({ length: PINBALL_BALLS }, (_, index) => <i key={index} data-used={index + 1 < hud.number} />)}
              </span>
            </div>
            <button type="button" ref={fullscreenButton} className="pinball-expand" onClick={toggleFullscreen}
              aria-label={fullscreen ? 'Stäng helskärm' : 'Visa spelet i helskärm'} aria-pressed={Boolean(fullscreen)}>
              <span aria-hidden="true">{fullscreen ? '↙' : '⛶'}</span>
              <span>{fullscreen ? 'Stäng' : 'Helskärm'}</span>
            </button>
          </div>
          {rival && <div className="pinball-ghost-meter">
            <div className="pinball-ghost-track" style={{ '--pinball-ghost-fill': Math.min(100, hud.score / rival.score * 100) + '%' }} />
            <span>◈ {rival.displayName}</span><strong>{gap === 0 ? 'Lika' : formatPinballScore(Math.abs(gap)) + (gap < 0 ? ' kvar' : ' före')}</strong>
          </div>}
          <GuardianBar hud={hud} />
          <div className="pinball-stage">
            <div ref={surface} className="pinball-stage-view" role="img" aria-label="Spelplan med två glasramper, tre loopar, två fjällpass till isvaken, sex bumprar och flipperarmar" />
            <div className="pinball-play-status" aria-live="polite">
              {active && status && <span data-tilted={hud.tilted}>{status}</span>}
            </div>
            {(phase === 'paused' || phase === 'over') && <div className="pinball-overlay">
              <div>
                {phase === 'paused' ? <>
                  <h2>Paus</h2>
                  {practice && <button type="button" className="pinball-primary" onClick={start}>Börja om</button>}<button type="button" className="pinball-primary" onClick={resume}>Fortsätt spela <span aria-hidden="true">▶</span></button>
                </> : <>
                  <p className="pinball-kicker">{record ? 'Nytt personbästa' : 'Omgången är slut'}</p>
                  <h2 className="pinball-final-score">{formatPinballScore(hud.score)}</h2>
                  {hud.victories > 0 && <p>{hud.victories === 4 ? '🐉 Ragnaröks besegrare' : hud.victories + ' av 3 väktare besegrade'}</p>}
                  <p>Högsta multiplikator ×{hud.maxMultiplier} · {hud.multiballs} multiball</p>
                  {saveMessage && <p role="status">{saveMessage}</p>}
                  {pending.current && !saving && <button type="button" className="pinball-retry" onClick={save}>Försök spara igen</button>}
                  <button type="button" className="pinball-primary" onClick={start} disabled={saving}>{pending.current && !saving ? 'Spela igen utan att spara' : 'Spela igen'} <span aria-hidden="true">↻</span></button>
                </>}
              </div>
            </div>}
          </div>
          <div className="pinball-condition">
            {hud.rushSeconds > 0 ? <span>Isrush ×4 · {hud.rushSeconds} s</span>
              : hud.iceOpen ? <span>Isfallet · {hud.iceSeconds ? hud.iceSeconds + ' s' : 'På väg!'}</span>
              : <span data-mode-label={hud.mode}>{PINBALL_MODE_NAMES[hud.mode]} {hud.modeSeconds > 0 && <small>{hud.modeSeconds} s</small>}</span>}
            <span>{active && hud.ready ? 'Håll och släpp för att skjuta' : active && hud.chance ? <strong>Dubbel {hud.chance.next === 1 ? '←' : '→'} {hud.chance.seconds} s</strong> : active && hud.snowHits ? <strong>❄ {hud.snowHits}/3</strong> : <>Rekord <strong>{best ? formatPinballScore(best) : '–'}</strong></>}</span>
            {practice ? <span>Fri tid</span> : <span aria-label="Återstående speltid">{displayTime(hud.seconds)}</span>}
          </div>
          <div className="pinball-buttons" role="group" aria-label="Spelkontroller" onContextMenu={event => event.preventDefault()}>
            <button type="button" data-pinball-control={PINBALL_LEFT} className="pinball-flipper left" aria-label="Vänster flipper" disabled={!active || hud.tilted} {...controlEvents(PINBALL_LEFT)}><i aria-hidden="true" /><span>Vänster</span></button>
            {hud.ready || firstBall ? <button type="button" data-pinball-control={PINBALL_LAUNCH} className="pinball-launch" disabled={!active && !firstBall}
              style={{ '--pinball-charge': hud.charge * 100 + '%' }} {...launch}
              onPointerDown={event => {
                if (event.button !== 0) return
                if (firstBall) start()
                launch.onPointerDown(event)
              }}
              onClick={event => {
                if (event.detail === 0 && firstBall) start()
                launch.onClick(event)
              }}>{firstBall ? 'Spela' : 'Skjut'}</button>
              : <button type="button" data-pinball-control={PINBALL_NUDGE} className="pinball-nudge" aria-label="Knuffa spelplanen" disabled={!active || hud.tilted} {...controlEvents(PINBALL_NUDGE)}>
                Knuff <meter min="0" max="1" value={hud.tilt} aria-label="Tiltnivå" />
              </button>}
            <button type="button" data-pinball-control={PINBALL_RIGHT} className="pinball-flipper right" aria-label="Höger flipper" disabled={!active || hud.tilted} {...controlEvents(PINBALL_RIGHT)}><i aria-hidden="true" /><span>Höger</span></button>
          </div>
          <div className="pinball-toolbar">
            <button type="button" onClick={active ? pause : resume} disabled={!active && phase !== 'paused'}>{phase === 'paused' ? '▶ Fortsätt' : 'Ⅱ Paus'}</button>
            <button type="button" onClick={toggleSound} aria-pressed={sound}>Ljud {sound ? 'på' : 'av'}</button>
            <button type="button" onClick={() => { if (!options) pause(); setOptions(value => !value) }} aria-expanded={options}>Inställningar</button>
            {phoneFocus && !fullscreen && <button type="button" onClick={openOverview}>← Översikt</button>}
          </div>
          {options && <div className="pinball-options">
            <label><input type="checkbox" checked={effects} onChange={event => setEffects(event.target.checked)} /> Rörelseeffekter</label>
            {typeof navigator.vibrate === 'function' && <label><input type="checkbox" checked={haptic} onChange={event => setHaptic(event.target.checked)} /> Vibrationer</label>}
          </div>}
        </div>
      </div>
      <Leaderboard board={board} boardError={boardError} reload={reload} preview={preview} scope={scope} setScope={setScope}
        ghost={ghost} setGhost={setGhost} rivals={rivals} testBest={practice ? Math.max(testBest, hud.score) : testBest} />
    </div>
    <details className="pinball-help">
      <summary>Så spelar du</summary>
      <p><kbd>←</kbd> och <kbd>→</kbd> styr dina flippers. Håll <kbd>Mellanslag</kbd> och släpp för att skjuta. <kbd>T</kbd> knuffar bordet och <kbd>P</kbd> pausar. På mobilen använder du knapparna under spelplanen.</p>
      <p>Håll upp en flipper för att fånga kulan. Släpp och tryck igen tidigt för att skjuta diagonalt, eller vänta tills kulan når spetsen för att sikta på samma sida. Prickarna visar riktningen. Kulan skjuts ut automatiskt om den rullar tillbaka i startrännan.</p>
      <p>Knuffa sparsamt. När tiltmätaren fylls låser sig flippers tills du får nästa kula. Träffa tätt för att bygga multiplikatorn till ×6. {practice ? 'Tränartestet har obegränsat med kulor och fri speltid.' : 'Du har tre kulor och upp till fem minuters speltid.'}</p>
    </details>
  </section>
}
