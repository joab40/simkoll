import { useEffect, useState, useRef } from 'react'
import { apiRequest } from './api-request.js'
import './legacy-games.css'

function useLegacyGameFullscreen(selector) {
  useEffect(() => {
    const board = document.querySelector(selector); if (!board) return undefined
    const target = selector === '.swimgames-board' ? (board.parentElement || board) : board
    let button = board.querySelector('.legacy-game-fullscreen')
    const managedButton = !button
    if (!button) { button = document.createElement('button'); button.type = 'button'; button.className = 'secondary-button legacy-game-fullscreen'; button.textContent = '⛶ Fullskärm'; board.appendChild(button) }
    const update = () => { const active = document.fullscreenElement === target || document.webkitFullscreenElement === target; const immersive = active || target.classList.contains('legacy-game-immersive'); target.classList.toggle('legacy-game-active', active); target.classList.toggle('legacy-game-immersive', !active && target.classList.contains('legacy-game-immersive')); button.textContent = immersive ? '↙ Lämna fullskärm' : '⛶ Fullskärm'; if (immersive) { button.style.position = 'fixed'; button.style.top = 'max(12px, env(safe-area-inset-top))'; button.style.right = 'max(12px, env(safe-area-inset-right))'; button.style.zIndex = '1001'; } else { button.style.position = ''; button.style.top = ''; button.style.right = ''; button.style.zIndex = ''; } }
    const toggle = async () => { try { if (document.fullscreenElement === target) await document.exitFullscreen(); else if (document.webkitFullscreenElement === target) await document.webkitExitFullscreen?.(); else if (target.requestFullscreen) await target.requestFullscreen(); else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen(); else { target.classList.toggle('legacy-game-immersive'); update() } } catch { target.classList.add('legacy-game-immersive'); update() } }
    button.addEventListener('click', toggle); document.addEventListener('fullscreenchange', update); document.addEventListener('webkitfullscreenchange', update); return () => { button.removeEventListener('click', toggle); document.removeEventListener('fullscreenchange', update); document.removeEventListener('webkitfullscreenchange', update); if (managedButton) button.remove() }
  }, [selector])
}

const formatRaceTime = (milliseconds) => { const total = Math.max(0, Math.round(milliseconds)); const minutes = Math.floor(total / 60000); const seconds = Math.floor((total % 60000) / 1000); const hundredths = Math.floor((total % 1000) / 10); return `${minutes}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}` }

const formatRaceTimeMs = (milliseconds) => { const total = Math.max(0, Math.round(milliseconds)); const minutes = Math.floor(total / 60000); const seconds = Math.floor((total % 60000) / 1000); const millis = total % 1000; return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}` }

const SWIMGAMES_LENGTHS = 1

const SWIMGAMES_DISTANCE_METERS = 25

const twenty48Spawn = (board) => { const empty = []; board.forEach((row, r) => row.forEach((value, c) => { if (!value) empty.push([r, c]) })); if (!empty.length) return board; const [r, c] = empty[Math.floor(Math.random() * empty.length)]; const next = board.map((row) => [...row]); next[r][c] = Math.random() < .9 ? 2 : 4; return next }

const twenty48NewBoard = () => twenty48Spawn(twenty48Spawn(Array.from({ length: 4 }, () => Array(4).fill(0))))

const twenty48Slide = (line) => { const values = line.filter(Boolean); const merged = []; let gained = 0; for (let index = 0; index < values.length; index += 1) { if (values[index] === values[index + 1]) { const value = values[index] * 2; merged.push(value); gained += value; index += 1 } else merged.push(values[index]) } return { line: [...merged, ...Array(4 - merged.length).fill(0)], gained } }

const twenty48Move = (board, direction) => { const rotate = (input) => input[0].map((_, column) => input.map((row) => row[column]).reverse()); let working = board.map((row) => [...row]); for (let turns = 0; turns < direction; turns += 1) working = rotate(working); const slid = working.map((row) => twenty48Slide(row)); working = slid.map((item) => item.line); for (let turns = 0; turns < (4 - direction) % 4; turns += 1) working = rotate(working); return { board: working, changed: JSON.stringify(working) !== JSON.stringify(board), gained: slid.reduce((sum, item) => sum + item.gained, 0) } }

const twenty48CanMove = (board) => board.some((row, r) => row.some((value, c) => !value || value === board[r]?.[c + 1] || value === board[r + 1]?.[c]))

export function Twenty48({ code, onBack, preview = false }) {
  const [board, setBoard] = useState(twenty48NewBoard)
  const [score, setScore] = useState(0)
  const [status, setStatus] = useState('ready')
  const [best, setBest] = useState({ leaderboard: [], ownBest: 0 })
  const [fullscreen, setFullscreen] = useState(false)
  const shellRef = useRef(null); const touchRef = useRef(null)
  useEffect(() => { if (!preview) apiRequest('/api/points?game=twenty48&lifetime=true', code).then(setBest).catch(() => {}) }, [code, preview])
  const reset = () => { setBoard(twenty48NewBoard()); setScore(0); setStatus('playing') }
  const move = (direction) => { if (status !== 'playing') return; const result = twenty48Move(board, direction); if (!result.changed) { if (!twenty48CanMove(board)) setStatus('over'); return } const next = twenty48Spawn(result.board); const nextScore = score + result.gained; setBoard(next); setScore(nextScore); if (next.flat().includes(2048)) setStatus('won'); else if (!twenty48CanMove(next)) setStatus('over') }
  useEffect(() => { const key = (event) => { const keys = { ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3 }; if (keys[event.key] != null) { event.preventDefault(); move(keys[event.key]) } }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key) })
  useEffect(() => { if (!['won', 'over'].includes(status) || preview || score <= 0) return; apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit-game-score', gameKey: 'twenty48', score }) }).then(setBest).catch(() => {}) }, [status])
  const toggleFullscreen = async () => { if (!shellRef.current) return; try { if (document.fullscreenElement) await document.exitFullscreen(); else await shellRef.current.requestFullscreen?.() } catch {} setFullscreen(Boolean(document.fullscreenElement)) }
  useEffect(() => { const update = () => setFullscreen(Boolean(document.fullscreenElement)); document.addEventListener('fullscreenchange', update); return () => document.removeEventListener('fullscreenchange', update) }, [])
  const tileClass = (value) => `twenty48-tile tile-${value || 0}`
  return <section className="game-page twenty48-page"><button className="back-button inline" onClick={onBack}>← Tillbaka</button><div className="game-layout"><div><p className="eyebrow">Veckans spel · 2048</p><h1>2048 🔢</h1><p className="game-intro">Slå ihop lika brickor och försök nå 2048. Svep på mobilen eller använd piltangenterna.</p><div ref={shellRef} className="twenty48-shell"><button type="button" className="twenty48-fullscreen" onClick={toggleFullscreen}>{fullscreen ? '↙ Lämna fullskärm' : '⛶ Fullskärm'}</button><div className="twenty48-head"><span>Poäng <strong>{score}</strong></span><span>Bästa <strong>{Math.max(score, best.ownBest || 0)}</strong></span></div><div className="twenty48-board" onTouchStart={(event) => { const touch = event.touches[0]; touchRef.current = [touch.clientX, touch.clientY] }} onTouchEnd={(event) => { if (!touchRef.current) return; const touch = event.changedTouches[0]; const dx = touch.clientX - touchRef.current[0]; const dy = touch.clientY - touchRef.current[1]; touchRef.current = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 0) : (dy > 0 ? 3 : 1)) }}>{board.flat().map((value, index) => <span className={tileClass(value)} key={index}>{value || ''}</span>)}</div>{status !== 'playing' && <div className="game-overlay"><span>{status === 'won' ? '🏆' : status === 'over' ? '💥' : '🔢'}</span><strong>{status === 'won' ? 'Du nådde 2048!' : status === 'over' ? 'Inga drag kvar' : 'Redo?'}</strong><small>{status === 'ready' ? 'Bygg större brickor och slå ditt rekord.' : `Du fick ${score} poäng.`}</small><button className="primary-button" onClick={reset}>{status === 'ready' ? 'Starta spelet' : 'Spela igen'}</button></div>}</div>{status === 'playing' && <button className="secondary-button twenty48-new" onClick={reset}>Nytt spel</button>}</div><section className="game-scoreboard"><p className="eyebrow">2048 · all time</p><h2>Topplistan</h2>{best.leaderboard?.length ? <div>{best.leaderboard.map((item) => <article key={item.profileId}><b>{item.rank}</b><span>{item.emoji}</span><strong>{item.displayName}</strong><em>{item.score}</em></article>)}</div> : <p className="empty">Ingen har spelat ännu.</p>}</section></div></section>
}

export function BikeRun({ code, onBack, preview = false }) {
  const canvasRef = useRef(null)
  const frameRef = useRef(null)
  const stateRef = useRef({ running: false, finished: false, crashed: false, start: 0, x: 70, y: 0, vy: 0, angle: 0, control: 0, score: 0 })
  const [status, setStatus] = useState('ready')
  const [result, setResult] = useState(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [data, setData] = useState({ leaderboard: [], ownBest: 0 })
  useEffect(() => { if (!preview) apiRequest('/api/points?game=bikerun&lifetime=true', code).then(setData).catch(() => {}) }, [code, preview])
  const draw = (ctx, width, height, game) => {
    const scale = width / 900; ctx.clearRect(0, 0, width, height); ctx.fillStyle = '#bdebf0'; ctx.fillRect(0, 0, width, height); ctx.fillStyle = '#fff'; for (let i = 0; i < 8; i += 1) { ctx.globalAlpha = .35; ctx.beginPath(); ctx.arc((i * 150 - game.x * .2) % (width + 100), 58 + (i % 3) * 25, 18, 0, Math.PI * 2); ctx.fill() } ctx.globalAlpha = 1; ctx.fillStyle = '#71a65b'; ctx.fillRect(0, height * .63, width, height * .37); ctx.strokeStyle = '#345944'; ctx.lineWidth = 4 * scale; ctx.beginPath(); ctx.moveTo(0, height * .63); for (let x = 0; x < width; x += 8 * scale) { const world = x / scale + game.x; const ramp = [500, 1050, 1700, 2350, 3000].find((point) => Math.abs(world - point) < 110); const y = ramp ? height * .63 - Math.sin((world - ramp + 110) / 220 * Math.PI) * height * .14 : height * .63; ctx.lineTo(x, y) } ctx.stroke(); ctx.fillStyle = '#df8247'; [500, 1050, 1700, 2350, 3000].forEach((point) => { const sx = (point - game.x) * scale; if (sx > -150 && sx < width + 150) { ctx.beginPath(); ctx.moveTo(sx - 110 * scale, height * .63); ctx.lineTo(sx, height * .49); ctx.lineTo(sx + 110 * scale, height * .63); ctx.fill() } }); const bikeX = width * .18, bikeY = height * .63 - 25 * scale; ctx.save(); ctx.translate(bikeX, bikeY); ctx.rotate(game.angle); ctx.strokeStyle = '#173a4c'; ctx.lineWidth = 5 * scale; ctx.beginPath(); ctx.moveTo(-28 * scale, 4 * scale); ctx.lineTo(0, -24 * scale); ctx.lineTo(28 * scale, 4 * scale); ctx.moveTo(-28 * scale, 4 * scale); ctx.lineTo(28 * scale, 4 * scale); ctx.stroke(); ctx.fillStyle = '#e9654b'; ctx.fillRect(-4 * scale, -54 * scale, 8 * scale, 30 * scale); ctx.fillStyle = '#182e3a'; ctx.beginPath(); ctx.arc(-28 * scale, 8 * scale, 13 * scale, 0, Math.PI * 2); ctx.arc(28 * scale, 8 * scale, 13 * scale, 0, Math.PI * 2); ctx.fill(); ctx.restore(); ctx.fillStyle = '#153b4d'; ctx.fillRect(16, 16, 220, 42); ctx.fillStyle = '#fff'; ctx.font = `${18 * scale}px Manrope, sans-serif`; ctx.fontWeight = '800'; ctx.fillText(`Tid ${((performance.now() - game.start) / 1000).toFixed(1)} s`, 30, 43); ctx.fillText(`${Math.min(100, Math.round(game.x / 3900 * 100))}%`, 188, 43)
  }
  useEffect(() => { const canvas = canvasRef.current; if (!canvas) return undefined; const ctx = canvas.getContext('2d'); const game = stateRef.current; const resize = () => { const rect = canvas.getBoundingClientRect(); const ratio = window.devicePixelRatio || 1; canvas.width = Math.max(1, rect.width * ratio); canvas.height = Math.max(1, rect.height * ratio); ctx.setTransform(ratio, 0, 0, ratio, 0, 0) }; resize(); window.addEventListener('resize', resize); const tick = (now) => { if (game.running) { const dt = Math.min(.035, (now - (game.last || now)) / 1000); game.last = now; game.x += 250 * dt; game.vy += 900 * dt; game.y += game.vy * dt; const ground = 330 - (Math.abs(game.x % 700 - 350) < 100 ? Math.sin((game.x % 700 - 250) / 200 * Math.PI) * 70 : 0); if (game.y >= ground - 34) { game.y = ground - 34; game.vy = 0; game.angle *= .82 } else game.angle += game.control * dt * .9; game.angle = Math.max(-.75, Math.min(.75, game.angle)); if (Math.abs(game.angle) > 1.2) { game.running = false; game.crashed = true; setStatus('crashed') } else if (game.x >= 3900) { game.running = false; game.finished = true; const time = (now - game.start) / 1000; game.score = Math.max(1, Math.round(10000 - time * 100)); setResult({ time, score: game.score }); setStatus('over'); if (!preview) apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit-game-score', gameKey: 'bikerun', score: game.score }) }).then(setData).catch(() => {}) } } draw(ctx, canvas.clientWidth, canvas.clientHeight, game); frameRef.current = requestAnimationFrame(tick) }; frameRef.current = requestAnimationFrame(tick); return () => { cancelAnimationFrame(frameRef.current); window.removeEventListener('resize', resize) } }, [code, preview])
  const start = () => { const game = stateRef.current; game.running = true; game.finished = false; game.crashed = false; game.start = performance.now(); game.last = game.start; game.x = 70; game.y = 296; game.vy = 0; game.angle = 0; setResult(null); setStatus('running') }
  const control = (value) => { stateRef.current.control = value }
  const toggleFullscreen = async () => { const target = canvasRef.current?.parentElement; if (!target) return; try { if (document.fullscreenElement) await document.exitFullscreen(); else await target.requestFullscreen?.() } catch { target.classList.toggle('bike-run-immersive') } setFullscreen(Boolean(document.fullscreenElement)) }
  useEffect(() => { const update = () => setFullscreen(Boolean(document.fullscreenElement)); document.addEventListener('fullscreenchange', update); return () => document.removeEventListener('fullscreenchange', update) }, [])
  return <section className="game-page bike-run-page"><button className="back-button inline" onClick={onBack}>← Tillbaka</button><div className="game-layout"><div><p className="eyebrow">Veckans spel · Bike Run</p><h1>Bike Run 🏍️</h1><p className="game-intro">Håll balansen över banan och ta dig till mål så snabbt du kan.</p><div className="bike-run-shell"><button type="button" className="bike-run-fullscreen" onClick={toggleFullscreen}>{fullscreen ? '↙ Lämna fullskärm' : '⛶ Fullskärm'}</button><canvas ref={canvasRef} className="bike-run-canvas" />{status !== 'running' && <div className="game-overlay"><span>{status === 'over' ? '🏁' : status === 'crashed' ? '💥' : '🏍️'}</span><strong>{status === 'over' ? `Mål på ${result.time.toFixed(1)} sekunder` : status === 'crashed' ? 'Cykeln välte' : 'Redo?'}</strong><small>{status === 'over' ? `${result.score} poäng` : 'Luta med knapparna i hoppen.'}</small><button className="primary-button" onClick={start}>{status === 'ready' ? 'Starta banan' : 'Kör igen'}</button></div>}</div><div className="bike-run-controls"><button onPointerDown={() => control(-1)} onPointerUp={() => control(0)} onPointerLeave={() => control(0)}>↙ Luta bakåt</button><button onPointerDown={() => control(1)} onPointerUp={() => control(0)} onPointerLeave={() => control(0)}>Luta framåt ↗</button></div></div><section className="game-scoreboard"><p className="eyebrow">Bike Run · all time</p><h2>Topplistan</h2><p className="game-best">Ditt bästa resultat: <strong>{data.ownBest || '—'}</strong></p>{data.leaderboard?.length ? <div>{data.leaderboard.map((item) => <article key={item.profileId}><b>{item.rank}</b><span>{item.emoji}</span><strong>{item.displayName}</strong><em>{item.score}</em></article>)}</div> : <p className="empty">Ingen har kört ännu.</p>}</section></div></section>
}

export function PreppeBreakout({ code, onBack, preview = false }) {
  const canvasRef = useRef(null)
  const shellRef = useRef(null)
  const gameRef = useRef({ running: false, raf: null, last: 0, paddleX: 240, paddleWidth: 80, ball: { x: 240, y: 560, vx: 210, vy: -290 }, bricks: [], score: 0, lives: 1, level: 1 })
  const [status, setStatus] = useState('ready')
  const [hud, setHud] = useState({ score: 0, lives: 3, level: 1 })
  const [best, setBest] = useState({ ownBest: 0, leaderboard: [] })
  const [fullscreen, setFullscreen] = useState(false)
  const makeBricks = (level = 1) => { const pattern = level % 3; const palette = [['#ffcf4a', '#ef8b68', '#65c6c9', '#9e9bea', '#f49bb6', '#7bd39a'], ['#ff8a65', '#ffd166', '#06d6a0', '#4cc9f0', '#8d99ae', '#f72585'], ['#f9c74f', '#90be6d', '#43aa8b', '#577590', '#f9844a', '#f94144']][(level - 1) % 3]; return Array.from({ length: Math.min(8, 5 + level) }, (_, row) => Array.from({ length: 8 }, (_, column) => { const hollow = pattern === 1 && row > 0 && row < 4 && column > 1 && column < 6 && row % 2 === 0; const checker = pattern === 2 && (row + column) % 3 === 0; return { x: 18 + column * 57, y: 82 + row * 30, width: 50, height: 20, color: palette[row % palette.length], alive: !(hollow || checker) } })).flat() }
  useEffect(() => { if (!preview) apiRequest('/api/points?game=breakout&lifetime=true', code).then(setBest).catch(() => {}); return () => cancelAnimationFrame(gameRef.current.raf) }, [code, preview])
  const resetBall = (current) => { current.ball = { x: 240, y: 550, vx: (Math.random() > .5 ? 1 : -1) * 255, vy: -345 } }
  const finish = () => { const current = gameRef.current; current.running = false; setStatus('over'); if (!preview && current.score > 0) apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit-game-score', gameKey: 'breakout', score: current.score }) }).then(setBest).catch(() => {}) }
  const start = () => { const current = gameRef.current; current.running = true; current.last = 0; current.score = 0; current.lives = 1; current.level = 1; current.paddleX = 240; current.paddleWidth = 80; current.bricks = makeBricks(1); resetBall(current); setHud({ score: 0, lives: 1, level: 1 }); setStatus('running'); cancelAnimationFrame(current.raf); current.raf = requestAnimationFrame(loop) }
  const movePaddle = (event) => { const canvas = canvasRef.current; if (!canvas) return; const rect = canvas.getBoundingClientRect(); gameRef.current.paddleX = Math.max(48, Math.min(432, ((event.clientX - rect.left) / rect.width) * 480)) }
  const loop = (now) => { const canvas = canvasRef.current; const current = gameRef.current; if (!canvas || !current.running) return; const ctx = canvas.getContext('2d'); const dt = Math.min(.03, (now - (current.last || now)) / 1000); current.last = now; const ball = current.ball; ball.x += ball.vx * dt; ball.y += ball.vy * dt; if (ball.x < 11 || ball.x > 469) { ball.x = Math.max(11, Math.min(469, ball.x)); ball.vx *= -1 } if (ball.y < 55) { ball.y = 55; ball.vy = Math.abs(ball.vy) } const paddle = { x: current.paddleX - current.paddleWidth / 2, y: 594, width: current.paddleWidth, height: 14 }; if (ball.vy > 0 && ball.y + 9 >= paddle.y && ball.y - 9 <= paddle.y + paddle.height && ball.x >= paddle.x - 8 && ball.x <= paddle.x + paddle.width + 8) { const offset = (ball.x - current.paddleX) / (current.paddleWidth / 2); ball.vx = 300 * offset; ball.vy = -Math.max(300, 370 - Math.abs(offset) * 55) } for (const brick of current.bricks) if (brick.alive && ball.x + 9 > brick.x && ball.x - 9 < brick.x + brick.width && ball.y + 9 > brick.y && ball.y - 9 < brick.y + brick.height) { brick.alive = false; current.score += 10; ball.vy *= -1; break } if (ball.y > 650) { finish(); return } if (current.bricks.every((brick) => !brick.alive)) { current.level += 1; current.paddleWidth = Math.max(38, 80 - (current.level - 1) * 8); current.bricks = makeBricks(current.level); const speed = Math.min(1.22, 1.04 + current.level * .025); ball.vx *= speed; ball.vy *= speed } setHud({ score: current.score, lives: 1, level: current.level }); ctx.clearRect(0, 0, 480, 640); drawBoard(ctx, current); current.raf = requestAnimationFrame(loop) }
  const drawBoard = (ctx, current) => { const backgrounds = [['#102f77', '#07143e'], ['#3b176d', '#120b35'], ['#075985', '#082f49'], ['#7c2d12', '#2b0b18']]; const [top, bottom] = backgrounds[(current.level - 1) % backgrounds.length]; const gradient = ctx.createLinearGradient(0, 0, 0, 640); gradient.addColorStop(0, top); gradient.addColorStop(1, bottom); ctx.fillStyle = gradient; ctx.fillRect(0, 0, 480, 640); ctx.strokeStyle = 'rgba(117, 207, 255, .12)'; for (let x = 0; x < 480; x += 32) { ctx.beginPath(); ctx.moveTo(x, 45); ctx.lineTo(x - 80, 640); ctx.stroke() } for (let y = 80; y < 640; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(480, y); ctx.stroke() } current.bricks.filter((brick) => brick.alive).forEach((brick) => { ctx.fillStyle = brick.color; ctx.beginPath(); ctx.roundRect(brick.x, brick.y, brick.width, brick.height, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(brick.x + 5, brick.y + 4, brick.width - 10, 3) }); ctx.fillStyle = '#ffd34f'; ctx.beginPath(); ctx.roundRect(current.paddleX - current.paddleWidth / 2, 594, current.paddleWidth, 14, 7); ctx.fill(); ctx.fillStyle = '#fff6c7'; ctx.beginPath(); ctx.arc(current.ball.x, current.ball.y, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(current.ball.x - 2, current.ball.y - 2, 3, 0, Math.PI * 2); ctx.fill() }
  const toggleFullscreen = async () => { const target = shellRef.current; if (!target) return; try { if (document.fullscreenElement === target) await document.exitFullscreen(); else if (document.webkitFullscreenElement === target) await document.webkitExitFullscreen?.(); else if (target.requestFullscreen) await target.requestFullscreen(); else if (target.webkitRequestFullscreen) await target.webkitRequestFullscreen(); else target.classList.toggle('breakout-immersive') } catch { target.classList.toggle('breakout-immersive') } setFullscreen(Boolean(document.fullscreenElement === target || document.webkitFullscreenElement === target || target.classList.contains('breakout-immersive'))) }
  useEffect(() => { const update = () => setFullscreen(Boolean(document.fullscreenElement === shellRef.current || document.webkitFullscreenElement === shellRef.current || shellRef.current?.classList.contains('breakout-immersive'))); document.addEventListener('fullscreenchange', update); document.addEventListener('webkitfullscreenchange', update); return () => { document.removeEventListener('fullscreenchange', update); document.removeEventListener('webkitfullscreenchange', update) } }, [])
  useEffect(() => { const canvas = canvasRef.current; if (!canvas) return; const resize = () => { const rect = canvas.getBoundingClientRect(); canvas.width = 480; canvas.height = 640; canvas.style.aspectRatio = '3 / 4'; if (rect.width > 0 && !gameRef.current.running) { const ctx = canvas.getContext('2d'); drawBoard(ctx, gameRef.current) } }; resize(); window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize) }, [])
  return <section className="game-page breakout-page"><button className="back-button inline" onClick={onBack}>← Tillbaka</button><div className="game-layout"><div><p className="eyebrow">Veckans spel · Breakout</p><h1>Breakout 🧱</h1><p className="game-intro">Flytta racket med fingret eller musen. Håll bollen i spel och slå sönder brickorna.</p><div ref={shellRef} className="breakout-shell"><button type="button" className="breakout-fullscreen" onClick={toggleFullscreen}>{fullscreen ? '↙ Lämna fullskärm' : '⛶ Fullskärm'}</button><div className="breakout-hud"><span>Poäng <strong>{hud.score}</strong></span><span>Nivå <strong>{hud.level}</strong></span></div><canvas ref={canvasRef} onPointerMove={movePaddle} onPointerDown={(event) => { movePaddle(event); if (status !== 'running') start() }} />{status !== 'running' && <div className="game-overlay"><span>{status === 'over' ? '🏆' : '🧱'}</span><strong>{status === 'over' ? 'Spelet är slut' : 'Redo för Breakout?'}</strong><small>{status === 'over' ? `Du fick ${hud.score} poäng.` : 'Slå sönder brickorna och håll bollen i spel.'}</small><button className="primary-button" onPointerDown={(event) => event.stopPropagation()} onClick={start}>{status === 'ready' ? 'Starta spelet' : 'Spela igen'}</button></div>}</div><button className="secondary-button breakout-start" onClick={start}>{status === 'running' ? 'Starta om' : '▶ Starta'}</button></div><section className="game-scoreboard"><p className="eyebrow">Breakout · all time</p><h2>Topplistan</h2>{best.leaderboard?.length ? <div>{best.leaderboard.map((item) => <article key={item.profileId}><b>{item.rank}</b><span>{item.emoji}</span><strong>{item.displayName}</strong><em>{item.score}</em></article>)}</div> : <p className="empty">Ingen har spelat ännu.</p>}</section></div></section>
}

export function Swimgames({ code, onBack, preview = false }) {
  useLegacyGameFullscreen('.swimgames-board')
  const [status, setStatus] = useState('ready')
  const [length, setLength] = useState(0)
  const [direction, setDirection] = useState('left')
  const [phase, setPhase] = useState('idle')
  const [turnMessage, setTurnMessage] = useState('')
  const [signal, setSignal] = useState('')
  const [speed, setSpeed] = useState(52)
  const [reactionMs, setReactionMs] = useState(null)
  const [strokeSide, setStrokeSide] = useState('')
  const [strokePulse, setStrokePulse] = useState(0)
  const [liveTime, setLiveTime] = useState(0)
  const [resultMs, setResultMs] = useState(null)
  const [gameData, setGameData] = useState({ leaderboard: [], ownBest: 0 })
  const swimmerRef = useRef(null)
  const waterFillRef = useRef(null)
  const raceRef = useRef({ start: 0, goAt: 0, distance: 0, pace: 2.1, lastArm: '', lastStroke: 0, frame: null, timers: [], lastTick: 0 })

  useEffect(() => {
    if (!preview) apiRequest('/api/points?game=swimgames&lifetime=true', code).then(setGameData).catch(() => {})
    return () => { cancelAnimationFrame(raceRef.current.frame); raceRef.current.timers.forEach((timer) => window.clearTimeout(timer)) }
  }, [code, preview])

  const finish = (race, disqualified = false) => {
    if (disqualified) { cancelAnimationFrame(race.frame); race.frame = null; setStatus('disqualified'); setPhase('foul'); return }
    const simulated = Math.max(0, Math.round(performance.now() - race.start))
    setLiveTime(simulated); setResultMs(simulated); setStatus('over'); setPhase('finish')
    if (swimmerRef.current) swimmerRef.current.style.left = '94%'
    if (waterFillRef.current) { waterFillRef.current.style.width = '100%'; waterFillRef.current.style.marginLeft = '0' }
    const score = Math.max(0, 100000 - simulated)
    if (!preview) apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit-game-score', gameKey: 'swimgames', score }) }).then(setGameData).catch(() => {})
  }

  const loop = (now) => {
    const race = raceRef.current; const delta = Math.min(80, now - (race.lastTick || now)); race.lastTick = now
    race.pace = Math.max(1.15, race.pace - delta / 1000 * 0.42)
    race.distance = Math.min(SWIMGAMES_DISTANCE_METERS, race.distance + race.pace * delta / 1000)
    const currentProgress = race.distance / SWIMGAMES_DISTANCE_METERS
    if (race.distance >= SWIMGAMES_DISTANCE_METERS) { finish(race); return }
    setLiveTime(Math.round(now - race.start))
    setLength(currentProgress >= 1 ? SWIMGAMES_LENGTHS : 0)
    setSpeed(Math.round(Math.min(100, race.pace / 3.8 * 100)))
    if (swimmerRef.current) swimmerRef.current.style.left = `${Math.max(0, Math.min(94, currentProgress * 94))}%`
    if (waterFillRef.current) { waterFillRef.current.style.width = `${currentProgress * 100}%`; waterFillRef.current.style.marginLeft = '0' }
    race.frame = requestAnimationFrame(loop)
  }

  const start = () => {
    const race = { start: 0, goAt: 0, distance: 0, pace: 2.1, startReaction: 0, lastArm: '', lastStroke: 0, phase: 'idle', frame: null, timers: [], lastTick: 0 }
    raceRef.current = race; setLength(0); setDirection('left'); setPhase('idle'); setSpeed(0); setReactionMs(null); setStrokeSide(''); setStrokePulse(0); setLiveTime(0); setTurnMessage(''); setResultMs(null); setSignal('Vissling!'); setStatus('starting')
    if (swimmerRef.current) swimmerRef.current.style.left = '0%'
    if (waterFillRef.current) { waterFillRef.current.style.width = '0%'; waterFillRef.current.style.marginLeft = '0' }
    race.timers.push(window.setTimeout(() => setSignal('På era platser'), 700))
    race.timers.push(window.setTimeout(() => { race.goAt = performance.now(); setSignal('GO!'); setStatus('start-go'); setPhase('start') }, 1500))
  }

  const beginRace = () => { const race = raceRef.current; race.start = performance.now(); race.lastTick = race.start; race.startReaction = race.start - race.goAt; race.phase = 'swim'; setLiveTime(0); setReactionMs(Math.round(race.startReaction)); setSignal(''); setStatus('running'); setPhase('swim'); race.frame = requestAnimationFrame(loop) }

  const centerAction = () => {
    if (status === 'ready') { start(); return }
    if (status === 'starting') { setSignal('Tjuvstart!'); setTurnMessage('För tidig start – diskvalificerad'); setStatus('disqualified'); setPhase('foul'); return }
    if (status === 'start-go') beginRace()
  }

  const armStroke = (side) => {
    if (status === 'start-go') { beginRace(); return }
    if (status !== 'running') return
    const race = raceRef.current; const now = performance.now()
    if (phase === 'swim') {
      const interval = race.lastStroke ? now - race.lastStroke : 240
      const rhythmScore = Math.max(0, Math.min(100, Math.round(100 - Math.abs(interval - 220) * .42)))
      const alternationBonus = race.lastArm && race.lastArm !== side ? 0.25 : 0
      race.lastArm = side; race.lastStroke = now; race.pace = Math.min(3.8, 2.1 + rhythmScore / 100 * 1.35 + alternationBonus)
      setStrokeSide(side); setStrokePulse((value) => value + 1); setSpeed(Math.round(Math.min(100, race.pace / 3.8 * 100)))
      setTurnMessage(`${side === 'left' ? 'Vänster' : 'Höger'} ✓`)
    }
  }

  return <section className="game-page swimgames-page"><button className="back-button inline" onClick={onBack}>← Tillbaka</button><div className="game-layout"><div><p className="eyebrow">Veckans spel · Swimgames</p><h1>Swimgames 25 🏊</h1><p className="game-intro"><strong>25 m bassäng × 1 längd = 25 m.</strong> Tryck Start och växla vänster och höger så snabbt du kan.</p><div className={`swimgames-board ${status} stroke-${strokeSide} pulse-${strokePulse % 2}`}><div className="swimgames-player-track"><div><strong>{status === 'running' ? `Längd ${Math.min(length + 1, SWIMGAMES_LENGTHS)} av ${SWIMGAMES_LENGTHS}` : '25 m frisim'}</strong><small>{turnMessage || (status === 'running' ? 'Växla vänster och höger så snabbt du kan' : 'Starta när du är redo')}</small></div><div className="player-water"><span ref={swimmerRef}>🏊</span><i ref={waterFillRef} /></div><div className="player-distance"><span>{direction === 'left' ? '← Start' : 'Start →'}</span><span className="wall-label">25 m · MÅL</span></div></div><div className="swimgames-live-clock" aria-live="polite"><span>TID</span><strong>{formatRaceTimeMs(status === 'running' ? liveTime : status === 'over' ? resultMs : 0)}</strong></div>{(status === 'starting' || status === 'start-go') && <div className="swimgames-signal">🔔 <strong>{signal}</strong></div>}<div className="swim-meters"><span>⚡ Reaktion <b>{reactionMs == null ? "—" : reactionMs + " ms"}</b></span><i><em className="reaction-meter" style={{ width: (reactionMs == null ? 0 : Math.max(0, Math.min(100, 100 - reactionMs / 6))) + "%" }} /></i><span>🚀 Hastighet <b>{speed}</b></span><i><em className="speed-meter" style={{ width: speed + "%" }} /></i></div>{(status === 'over' || status === 'disqualified') && <div className="swimgames-overlay"><span>{status === 'over' ? '🏁' : status === 'disqualified' ? '🚩' : '🏊'}</span><strong>{status === 'over' ? `Din tid ${formatRaceTimeMs(resultMs)}` : status === 'disqualified' ? 'Diskvalificerad' : 'Redo för start?'}</strong><small>{status === 'over' ? 'Startreaktion och växling påverkar tiden.' : status === 'disqualified' ? 'Tjuvstart – du tryckte innan GO.' : 'Tryck Start och växla sedan vänster och höger så snabbt du kan.'}</small><button className="primary-button" onClick={start}>{status === 'over' || status === 'disqualified' ? 'Simma igen' : 'Starta race'}</button></div>}</div><div className="swimgames-controls"><button className={strokeSide === "left" ? "stroke-active" : ""} disabled={status !== "running"} onPointerDown={(event) => { event.preventDefault(); armStroke("left") }}>← Vänster</button><button className="turn" disabled={status !== "ready" && status !== "starting" && status !== "start-go"} onClick={centerAction}>Start</button><button className={strokeSide === "right" ? "stroke-active" : ""} disabled={status !== "running"} onPointerDown={(event) => { event.preventDefault(); armStroke("right") }}>Höger →</button></div></div><section className="game-scoreboard"><p className="eyebrow">Swimgames · all time</p><h2>25 frisim</h2><p className="game-best">Ditt bästa lopp: <strong>{gameData.ownBest ? formatRaceTime(100000 - gameData.ownBest) : '—'}</strong></p>{gameData.leaderboard?.length ? <div>{gameData.leaderboard.map((item) => <article key={item.profileId}><b>{item.rank}</b><span>{item.emoji}</span><strong>{item.displayName}</strong><em>{item.displayTime}</em></article>)}</div> : <p className="empty">Ingen har simmat ännu.</p>}<small>Spelets perfekta riktmärke är 9 sekunder. Topplistan sparas över tid.</small></section></div></section>
}

export function Vandningsmastaren({ code, onBack, preview = false }) {
  useLegacyGameFullscreen('.reaction-stage')
  const timerRef = useRef(null)
  const goAtRef = useRef(0)
  const [status, setStatus] = useState('ready')
  const [round, setRound] = useState(0)
  const [score, setScore] = useState(0)
  const [lastReaction, setLastReaction] = useState(null)
  const [teamBonus, setTeamBonus] = useState(null)
  const [gameData, setGameData] = useState({ leaderboard: [], ownBest: 0 })

  useEffect(() => {
    if (!preview) apiRequest('/api/points?game=vanda&lifetime=true', code).then(setGameData).catch(() => {})
    return () => { if (timerRef.current) window.clearTimeout(timerRef.current) }
  }, [code, preview])

  const finish = (finalScore, failed = false) => {
    setStatus(failed ? 'false' : 'over')
    if (!preview) apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit-game-score', gameKey: 'vanda', score: finalScore }) }).then((data) => { setGameData(data); if (data.teamBonus?.unlocked) setTeamBonus(data.teamBonus) }).catch(() => {})
  }

  const nextTurn = (nextRound, currentScore) => {
    if (nextRound >= 5) { finish(currentScore); return }
    setRound(nextRound)
    setStatus('waiting')
    timerRef.current = window.setTimeout(() => { goAtRef.current = performance.now(); setStatus('go') }, 900 + Math.random() * 1700)
  }

  const start = () => { setScore(0); setLastReaction(null); setRound(0); setStatus('waiting'); timerRef.current = window.setTimeout(() => { goAtRef.current = performance.now(); setStatus('go') }, 1000 + Math.random() * 1500) }
  const turn = () => {
    if (status === 'waiting') { if (timerRef.current) window.clearTimeout(timerRef.current); finish(0, true); return }
    if (status !== 'go') return
    const reaction = Math.round(performance.now() - goAtRef.current)
    const gained = Math.max(50, 1100 - reaction)
    const nextScore = score + gained
    setLastReaction(reaction); setScore(nextScore); nextTurn(round + 1, nextScore)
  }

  return <section className="game-page reaction-page"><button className="back-button inline" onClick={onBack}>← Tillbaka</button><div className="game-layout"><div><p className="eyebrow">Månadens spel · reaktion</p><h1>Vändningsmästaren ↻</h1><p className="game-intro">Vänta på <strong>VÄND!</strong> och tryck så snabbt du kan. Tjuvtrycker du blir rundan nollad.</p>{teamBonus && <div className="team-game-bonus">🎉 Gruppen klarade målet! Alla som deltagit får <strong>+20 poäng</strong>.</div>}<div className="reaction-stage"><div className={`reaction-board ${status}`}><div className="pool-lanes" aria-hidden="true"><i /><i /><i /></div><span>{status === 'go' ? 'VÄND!' : status === 'waiting' ? 'Vänta…' : status === 'false' ? 'För tidigt!' : status === 'over' ? 'Bra jobbat!' : 'Redo?'}</span><small>{status === 'go' ? 'Tryck nu!' : status === 'waiting' ? `Runda ${round + 1} av 5` : status === 'false' ? 'Starta om och vänta på signalen.' : lastReaction ? `${lastReaction} ms · ${score} poäng` : 'Fem snabba vändningar.'}</small><button className="reaction-button" onClick={status === 'ready' || status === 'over' || status === 'false' ? start : turn}>{status === 'ready' ? 'Starta' : status === 'over' || status === 'false' ? 'Spela igen' : 'Tryck här!'}</button></div></div></div><section className="game-scoreboard"><p className="eyebrow">Månadens highscore</p><h2>Vändningslistan</h2><p className="game-best">Ditt rekord: <strong>{gameData.ownBest || 0}</strong></p>{gameData.leaderboard.length ? <div>{gameData.leaderboard.map((item) => <article key={item.profileId}><b>{item.rank}</b><span>{item.emoji}</span><strong>{item.displayName}</strong><em>{item.score}</em></article>)}</div> : <p className="empty">Ingen har spelat ännu.</p>}<small>Poängen visar snabb och schysst reaktion – inte simförmåga. När 10 olika simmare har spelat får deltagarna +20 grupppoäng.</small></section></div></section>
}

export function Simpaus({ code, onBack, preview = false }) {
  useLegacyGameFullscreen('.game-board')
  const canvasRef = useRef(null)
  const gameRef = useRef({ running: false })
  const [status, setStatus] = useState('ready')
  const [score, setScore] = useState(0)
  const [gameData, setGameData] = useState({ leaderboard: [], ownBest: 0 })

  useEffect(() => { if (!preview) apiRequest('/api/points?game=simpaus&lifetime=true', code).then(setGameData).catch(() => {}) }, [code, preview])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    const width = canvas.width, height = canvas.height
    const draw = () => {
      const game = gameRef.current
      const gradient = ctx.createLinearGradient(0, 0, 0, height); gradient.addColorStop(0, '#123e52'); gradient.addColorStop(1, '#0b293d'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = 'rgba(82,209,196,.12)'; for (let i = 0; i < 8; i += 1) { const x = (i * 53 + (game.time || 0) * 12) % width; const y = 50 + ((i * 71) % 320); ctx.beginPath(); ctx.arc(x, y, 3 + (i % 3), 0, Math.PI * 2); ctx.fill() }
      game.obstacles?.forEach((obstacle) => { ctx.fillStyle = '#c9f05a'; ctx.fillRect(obstacle.x, 0, obstacle.width, obstacle.gap - obstacle.size); ctx.fillRect(obstacle.x, obstacle.gap + obstacle.size, obstacle.width, height); ctx.fillStyle = '#a9d33e'; ctx.fillRect(obstacle.x - 4, obstacle.gap - obstacle.size - 9, obstacle.width + 8, 9); ctx.fillRect(obstacle.x - 4, obstacle.gap + obstacle.size, obstacle.width + 8, 9) })
      const y = game.y ?? height / 2; ctx.font = '30px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🏊', 56, y + 11)
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '800 24px Manrope, sans-serif'; ctx.fillText(String(game.score || 0), width / 2, 38)
    }
    let frame
    const loop = (time) => {
      const game = gameRef.current
      if (!game.running) { draw(); return }
      const delta = Math.min(.035, (time - (game.last || time)) / 1000); game.last = time; game.time = time / 1000; game.velocity += 920 * delta; game.y += game.velocity * delta; game.spawn = (game.spawn || 0) - delta
      if (game.spawn <= 0) { game.obstacles.push({ x: width + 10, width: 42, gap: 110 + Math.random() * 190, size: 66 }); game.spawn = 1.45 }
      ;(game.obstacles || []).forEach((obstacle) => { obstacle.x -= 145 * delta; if (!obstacle.passed && obstacle.x + obstacle.width < 56) { obstacle.passed = true; game.score += 1; setScore(game.score) } })
      game.obstacles = game.obstacles.filter((obstacle) => obstacle.x + obstacle.width > -10)
      const hit = game.y < 14 || game.y > height - 8 || game.obstacles.some((obstacle) => obstacle.x < 68 && obstacle.x + obstacle.width > 40 && (game.y < obstacle.gap - obstacle.size || game.y > obstacle.gap + obstacle.size))
      draw()
      if (hit) { game.running = false; setStatus('over'); if (!preview) apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit-game-score', score: game.score }) }).then(setGameData).catch(() => {}) ; return }
      frame = requestAnimationFrame(loop)
    }
    gameRef.current.loop = loop
    const flap = () => { if (gameRef.current.running) gameRef.current.velocity = -330 }
    const keydown = (event) => { if (event.code === 'Space') { event.preventDefault(); flap() } }
    window.addEventListener('keydown', keydown); canvas.addEventListener('pointerdown', flap); draw()
    return () => { window.removeEventListener('keydown', keydown); canvas.removeEventListener('pointerdown', flap); if (frame) cancelAnimationFrame(frame) }
  }, [code])

  const start = () => { gameRef.current = { ...gameRef.current, running: true, y: 210, velocity: 0, obstacles: [], score: 0, spawn: .5, time: 0, last: performance.now() }; setScore(0); setStatus('running'); gameRef.current.loop?.(gameRef.current.last) }
  return <section className="game-page"><button className="back-button inline" onClick={onBack}>← Tillbaka</button><div className="game-layout"><div><p className="eyebrow">Simpaus</p><h1>Håll dig mellan vågorna</h1><p className="game-intro">Tryck på skärmen eller mellanslag för att simma uppåt. Hur långt kommer du?</p><div className="game-board"><canvas ref={canvasRef} width="320" height="420" aria-label="Simpaus-spelet" />{status !== 'running' && <div className="game-overlay"><span>{status === 'over' ? '🌊' : '🏊'}</span><strong>{status === 'over' ? `Du fick ${score} poäng` : 'Redo?'}</strong><small>{status === 'over' ? 'Försök slå ditt rekord!' : 'Tryck på start och klicka sedan för att simma.'}</small><button className="primary-button" onClick={start}>{status === 'over' ? 'Spela igen' : 'Starta spelet'}</button></div>}</div></div><section className="game-scoreboard"><p className="eyebrow">Veckans highscore</p><h2>Topplistan</h2><p className="game-best">Ditt rekord: <strong>{gameData.ownBest || 0}</strong></p>{gameData.leaderboard.length ? <div>{gameData.leaderboard.map((item) => <article key={item.profileId}><b>{item.rank}</b><span>{item.emoji}</span><strong>{item.displayName}</strong><em>{item.score}</em></article>)}</div> : <p className="empty">Ingen har spelat ännu.</p>}<small>Spelpoäng påverkar inte din träningspoäng eller nivå.</small></section></div></section>
}
