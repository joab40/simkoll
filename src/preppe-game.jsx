import React, { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { enterBalanceFullscreen as enterFullscreen, exitBalanceFullscreen as exitFullscreen } from './balance-fullscreen.js'
import { guardGameTouches } from './balance-touch.js'
import { advancePreppe, createPreppeRound, preppeRoundView } from './preppe-engine.js'
import { createPreppeScene } from './preppe-scene.js'
import './preppe-game.css'

const DIRECTIONS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
}
const BOARD_URL = '/api/points?game=aljakten&lifetime=true'
const format = (value) => value.toLocaleString('sv-SE')

export default function PreppeGame({ code, onBack, preview = false, request = apiRequest }) {
  const round = useRef(null)
  if (!round.current) round.current = createPreppeRound()
  const scene = useRef(null)
  const shell = useRef(null)
  const canvas = useRef(null)
  const boostButton = useRef(null)
  const screenButton = useRef(null)
  const actionButton = useRef(null)
  const input = useRef({ angle: null, keys: new Set(), boostKeys: new Set(), boostPointers: new Set(), steeringId: null })
  const mounted = useRef(false)
  const saving = useRef(null)
  const boardRead = useRef(null)
  const fullscreenBusy = useRef(false)
  const phaseRef = useRef('ready')
  const [phase, setPhase] = useState('ready')
  const [view, setView] = useState(() => preppeRoundView(round.current))
  const [fullscreen, setFullscreen] = useState(null)
  const [board, setBoard] = useState(null)
  const [boardError, setBoardError] = useState(false)
  const [saveState, setSaveState] = useState('idle')
  const [sessionBest, setSessionBest] = useState(0)

  const updatePhase = useCallback((next) => {
    phaseRef.current = next
    setPhase(next)
  }, [])
  const release = useCallback(() => {
    const controls = input.current
    controls.keys.clear()
    controls.boostKeys.clear()
    controls.boostPointers.clear()
    controls.steeringId = null
    controls.angle = null
  }, [])
  const pause = useCallback(() => {
    if (phaseRef.current !== 'playing') return
    release()
    updatePhase('paused')
  }, [release, updatePhase])

  const loadBoard = useCallback(async () => {
    if (preview) return
    boardRead.current?.abort()
    const controller = new AbortController()
    boardRead.current = controller
    setBoardError(false)
    try {
      const data = await request(BOARD_URL, code, { signal: controller.signal })
      if (!controller.signal.aborted) setBoard(data)
    } catch {
      if (!controller.signal.aborted) setBoardError(true)
    }
  }, [code, preview, request])

  const save = useCallback(async (score) => {
    if (preview || saving.current) return
    const controller = new AbortController()
    saving.current = controller
    setSaveState('saving')
    const timeout = window.setTimeout(() => controller.abort(), 9000)
    try {
      const data = await request('/api/points', code, {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit-game-score', gameKey: 'aljakten', score }),
      })
      if (controller.signal.aborted) return
      boardRead.current?.abort()
      setBoard(data)
      setBoardError(false)
      setSaveState('saved')
    } catch {
      if (saving.current === controller) setSaveState('error')
    } finally {
      window.clearTimeout(timeout)
      if (saving.current === controller) saving.current = null
    }
  }, [code, preview, request])

  useEffect(() => {
    mounted.current = true
    loadBoard()
    return () => {
      mounted.current = false
      boardRead.current?.abort()
      saving.current?.abort()
      saving.current = null
    }
  }, [loadBoard])

  useEffect(() => {
    const node = canvas.current
    const painter = createPreppeScene(node)
    scene.current = painter
    const resize = () => {
      painter.resize(node.clientWidth, node.clientHeight, window.devicePixelRatio || 1)
      painter.draw(round.current)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    resize()
    return () => { observer.disconnect(); scene.current = null }
  }, [])

  useEffect(() => {
    if (phase !== 'playing') return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stopTouches = guardGameTouches([canvas.current, boostButton.current])
    let frame, lastTime, lastHud = -Infinity
    function tick(now) {
      if (phaseRef.current !== 'playing') return
      const elapsed = lastTime === undefined ? 0 : (now - lastTime) / 1000
      lastTime = now
      const game = round.current
      const currentInput = input.current
      advancePreppe(game, elapsed, { angle: currentInput.angle, boost: currentInput.boostKeys.size > 0 || currentInput.boostPointers.size > 0 })
      scene.current?.draw(game, Math.min(.1, elapsed), motion.matches)
      if (now - lastHud >= 90 || game.over) {
        lastHud = now
        setView(preppeRoundView(game))
      }
      if (game.over) {
        release()
        updatePhase('over')
        setSessionBest(best => Math.max(best, game.player.score))
        save(game.player.score)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const visibility = () => { if (document.hidden) pause() }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('blur', pause)
    return () => {
      cancelAnimationFrame(frame)
      stopTouches()
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('blur', pause)
    }
  }, [phase, pause, release, save, updatePhase])

  useEffect(() => {
    const target = shell.current
    const sync = () => {
      if ((document.fullscreenElement || document.webkitFullscreenElement) === target) setFullscreen('native')
      else { pause(); setFullscreen(current => current === 'native' ? null : current) }
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
      exitFullscreen(target, document).catch(() => {})
    }
  }, [pause])

  useEffect(() => {
    if (!fullscreen) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [fullscreen])

  useEffect(() => {
    if (phase === 'paused' || (phase === 'over' && saveState !== 'saving')) actionButton.current?.focus({ preventScroll: true })
  }, [phase, saveState])

  async function toggleFullscreen() {
    if (fullscreenBusy.current) return
    fullscreenBusy.current = true
    pause()
    const target = shell.current
    try {
      if (fullscreen) {
        await exitFullscreen(target, document)
        if (mounted.current) setFullscreen(null)
      } else {
        const mode = await enterFullscreen(target, document)
        if (mounted.current) setFullscreen(mode)
        else await exitFullscreen(target, document)
      }
      if (mounted.current && phaseRef.current !== 'playing') screenButton.current?.focus({ preventScroll: true })
    } catch {
      // The visible exit control remains available if a browser refuses to close fullscreen.
    } finally { fullscreenBusy.current = false }
  }

  function play() {
    if (saving.current || phaseRef.current === 'playing') return
    release()
    if (phaseRef.current === 'over') round.current = createPreppeRound()
    setView(preppeRoundView(round.current))
    setSaveState('idle')
    canvas.current?.focus({ preventScroll: true })
    updatePhase('playing')
  }

  function aimAtPointer(event) {
    if (phaseRef.current !== 'playing') return
    const controls = input.current
    if (controls.keys.size || (event.pointerType !== 'mouse' && controls.steeringId !== event.pointerId)) return
    const bounds = canvas.current.getBoundingClientRect()
    const x = event.clientX - bounds.left - bounds.width / 2
    const y = event.clientY - bounds.top - bounds.height / 2
    if (x * x + y * y > 11 ** 2) controls.angle = Math.atan2(y, x)
  }

  function pressArena(event) {
    if (phaseRef.current !== 'playing' || event.button !== 0) return
    const controls = input.current
    if (event.pointerType !== 'mouse' && controls.steeringId !== null) return
    event.preventDefault()
    if (event.pointerType === 'mouse') controls.boostPointers.add(event.pointerId)
    else controls.steeringId = event.pointerId
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    aimAtPointer(event)
  }

  function pressBoost(event) {
    if (phaseRef.current !== 'playing' || event.button !== 0) return
    event.preventDefault()
    input.current.boostPointers.add(event.pointerId)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function liftPointer(event) {
    const controls = input.current
    controls.boostPointers.delete(event.pointerId)
    if (controls.steeringId === event.pointerId) controls.steeringId = null
  }

  function keyboard(event, down) {
    if (event.code === 'Escape' && down) {
      if (fullscreen === 'immersive') { event.preventDefault(); toggleFullscreen() }
      else if (!fullscreen) pause()
      return
    }
    if (phaseRef.current !== 'playing' || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.code === 'KeyP' && down) { event.preventDefault(); pause(); return }
    const controls = input.current
    if (DIRECTIONS[event.code]) {
      event.preventDefault()
      if (down) controls.keys.add(event.code)
      else controls.keys.delete(event.code)
      let x = 0, y = 0
      for (const key of controls.keys) { x += DIRECTIONS[key][0]; y += DIRECTIONS[key][1] }
      if (x || y) controls.angle = Math.atan2(y, x)
    }
    const boostFocused = event.target === boostButton.current
    if (!down) controls.boostKeys.delete(event.code)
    else if ((event.code === 'Space' && !event.target.closest('button')) || (boostFocused && ['Space', 'Enter'].includes(event.code))) {
      event.preventDefault()
      controls.boostKeys.add(event.code)
    }
  }

  const playing = phase === 'playing'
  const finished = phase === 'over'
  const title = phase === 'ready' ? 'Nattbadet' : finished ? `${format(view.score)} poäng` : 'Pausat'
  const explanation = phase === 'ready' ? 'Samla bubblor och väx. Ta en genväg framför en rival och samla bubblorna som blir kvar.'
    : phase === 'paused' ? 'Fortsätt när du är redo.'
    : view.result?.cause === 'edge' ? 'Preppe träffade bassängkanten.' : `Preppe krockade med ${view.result?.rival}.`
  const arenaPointerRelease = { onPointerUp: liftPointer, onPointerCancel: liftPointer, onLostPointerCapture: liftPointer }
  return <section className="preppe-page">
    <button type="button" className="back-button inline" onClick={onBack}>← Tillbaka</button>
    <h1>Preppejakten</h1>
    <div className="preppe-layout">
      <section ref={shell} className={`preppe-shell${fullscreen === 'immersive' ? ' preppe-immersive' : ''}`}
        aria-label="Preppejaktens spelpanel" onKeyDown={event => keyboard(event, true)} onKeyUp={event => keyboard(event, false)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) pause() }}>
        <div className="preppe-toolbar">
          <div className="preppe-stats">
            <div><span>Poäng</span><strong>{format(view.score)}</strong></div>
            <div><span>Plats i rundan</span><strong>{view.place}<small> / {view.entrants}</small></strong></div>
          </div>
          <div className="preppe-toolbar-actions">
            <button type="button" disabled={!playing} aria-label="Pausa spelet" title="Pausa spelet" onClick={pause}>Ⅱ</button>
            <button ref={screenButton} type="button" aria-label={fullscreen ? 'Lämna fullskärm' : 'Fullskärm'} title={fullscreen ? 'Lämna fullskärm' : 'Fullskärm'} onClick={toggleFullscreen}>
              <span aria-hidden="true">{fullscreen ? '↙' : '⛶'}</span><span className="preppe-screen-label">{fullscreen ? 'Lämna fullskärm' : 'Fullskärm'}</span>
            </button>
          </div>
        </div>
        <div className="preppe-stage">
          <canvas ref={canvas} tabIndex={0} aria-label="Spelplan. Styr med musen, fingret eller piltangenterna." aria-describedby="preppe-controls-help"
            onPointerMove={aimAtPointer} onPointerDown={pressArena} {...arenaPointerRelease} />
          {playing && (view.nearEdge || view.bonus) && <p className={`preppe-signal${view.nearEdge ? ' preppe-edge' : ''}`} role="status">{view.nearEdge ? 'Bassängkanten nära' : view.bonus === 'gold' ? 'Guldbubbla · +5' : 'Snygg omkörning · +5'}</p>}
          {!playing && <div className="preppe-overlay">
            <div className="preppe-dialog">
              <h2>{title}</h2><p>{explanation}</p>
              <div className="preppe-dialog-actions">
                <button ref={actionButton} className="primary-button" type="button" disabled={saveState === 'saving'} onClick={play}>{finished ? 'Spela igen →' : phase === 'paused' ? 'Fortsätt →' : 'Spela →'}</button>
                {saveState === 'error' && <button className="preppe-retry" type="button" onClick={() => save(view.score)}>Spara igen</button>}
              </div>
              {saveState === 'saving' && <small role="status">Sparar resultatet…</small>}
              {saveState === 'saved' && <small role="status">Resultatet är sparat.</small>}
              {saveState === 'error' && <small role="status">Resultatet kunde inte sparas.</small>}
            </div>
          </div>}
        </div>
        <div className="preppe-controls">
          <div className="preppe-energy"><span>Turboenergi</span><progress aria-label="Turboenergi" max={100} value={view.energy} /></div>
          <button ref={boostButton} type="button" disabled={!playing} className={`preppe-boost${playing && view.boosting ? ' boosting' : ''}`}
            aria-label="Håll för turbo" onPointerDown={pressBoost} {...arenaPointerRelease}>⚡ Turbo</button>
        </div>
      </section>
      <aside className="preppe-side">
        <section className="preppe-records" aria-label={preview ? 'Ditt bästa i testet' : 'Topplista genom tiderna'}>
          <h2>{preview ? 'Ditt bästa i testet' : 'Topplista'}</h2>
          {!preview && <p className="preppe-period">Alla tider</p>}
          <div className="preppe-best"><span>{preview ? 'Poäng' : 'Ditt rekord'}</span><strong>{format(preview ? sessionBest : board?.ownBest || 0)}</strong></div>
          {!preview && (boardError ? <button className="secondary-button" type="button" onClick={loadBoard}>Hämta topplistan igen</button>
            : !board ? <p className="preppe-empty" role="status">Hämtar topplistan…</p>
            : board.leaderboard?.length ? <ol>{board.leaderboard.map(item => <li key={item.profileId}><span>{item.rank}</span><span aria-hidden="true">{item.emoji}</span><strong>{item.displayName}</strong><b>{format(item.score)}</b></li>)}</ol>
            : <p className="preppe-empty">Inga resultat ännu.</p>)}
        </section>
        <div className="preppe-help" id="preppe-controls-help">
          <p>Styr med musen, fingret eller piltangenterna.</p>
          <p>Håll <strong>Turbo</strong>, vänster musknapp eller mellanslag för fart. Preppe blir kortare medan turbon är på.</p>
        </div>
      </aside>
    </div>
  </section>
}
