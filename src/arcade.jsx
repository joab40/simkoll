import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { GameBetaList } from './game-beta-settings.jsx'
import { ArcadeIcon, ArcadeSunset } from './arcade-art.jsx'
import './arcade.css'

function Ranking({ rows }) {
  return <ol className="arcade-ranking">
    {rows.map(row => <li key={row.rank} className={row.self ? 'mine' : ''}>
      <b>{row.rank}</b><span>{row.emoji} {row.name}{row.self && ' (du)'}</span><strong>{row.result}</strong>
    </li>)}
  </ol>
}

function Cabinet({ game, board, weekly, onOpen }) {
  const personal = board?.personal
  const leader = board?.leaderboard[0]
  const [expanded, setExpanded] = useState(false)
  return <article className="arcade-game" data-game={game.route}>
    <div className="arcade-game-title">
      <ArcadeIcon game={game} />
      <div>{weekly && <small>Veckans spel</small>}<h3>{game.title}</h3></div>
    </div>
    <p>{game.description}</p>
    {board ? <div className="arcade-stats">
      <div><span>Ditt rekord{personal && <b>#{personal.rank}</b>}</span><strong>{personal?.result || 'Inget ännu'}</strong></div>
      <div><span>{leader?.self ? '★ Du leder' : leader ? '★ Leder · ' + leader.name : '★ Ledare'}</span><strong>{leader?.result || 'Ingen ännu'}</strong></div>
    </div> : <p>Rekorden kunde inte hämtas.</p>}
    <div className="arcade-actions">
      <button type="button" className="arcade-play" onClick={() => onOpen(game.route)} aria-label={'Spela ' + game.title}><span aria-hidden="true">▶</span> Spela</button>
      {leader && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        Topp 10 <span aria-hidden="true">{expanded ? '−' : '+'}</span>
      </button>}
    </div>
    {expanded && leader && <div className="arcade-detail">
      <h4>Genom tiderna</h4>
      <Ranking rows={board.leaderboard} />
      {game.key === 'rally' && <p>≈ markerar en omräknad äldre tid.</p>}
    </div>}
  </article>
}

function Games({ data, onOpen, onBetaGame, sort, onSort }) {
  const { catalog, previousGames, betaGames, standings } = data
  const games = [...catalog, ...previousGames]
  const count = game => standings[game.key]?.activity || 0
  if (sort === 'plays') games.sort((a, b) => count(b) - count(a))
  if (sort === 'name') games.sort((a, b) => a.title.localeCompare(b.title, 'sv'))
  return <>
    {games.length ? <>
      <div className="arcade-toolbar">
        <h2>Dina spel <span>{games.length}</span></h2>
        <select value={sort} aria-label="Sortera spel" onChange={event => onSort(event.target.value)}>
          <option value="plays">Mest spelade</option>
          <option value="recent">Senast publicerade</option>
          <option value="name">Namn A–Ö</option>
        </select>
      </div>
      <div className="arcade-grid">
        {games.map(game => <Cabinet key={game.key} game={game} board={standings[game.key]} weekly={catalog.includes(game)} onOpen={onOpen} />)}
      </div>
    </> : !betaGames.length && <p className="empty">Här dyker spelen upp när tränaren publicerar dem.</p>}
    <GameBetaList games={betaGames} onPlay={onBetaGame} />
  </>
}

function SharedRanking({ data }) {
  const { personal, playerCount } = data
  return <section className="arcade-common">
    <div className="arcade-place">
      <div>
        <span>Din placering</span>
        {personal ? <strong>{personal.rank} <small>av {playerCount}</small></strong>
          : <p>Nå topp 10 i ett spel för att få din första placering.</p>}
      </div>
      <b>{personal?.score ?? 0} p</b>
    </div>
    <h2>Topp 10 · Alla spel</h2>
    <p>Förstaplatsen i varje spel ger 10 poäng, andra plats 9 och så vidare ner till 1 poäng för tionde plats.</p>
    {data.leaderboard.length ? <Ranking rows={data.leaderboard.map(row => ({
      ...row, self: personal?.rank === row.rank, name: row.displayName, result: row.score + ' p',
    }))} /> : <p>Ingen har fått poäng ännu.</p>}
    <p>I Kustrally räknas den snabbaste tiden på tre varv.</p>
  </section>
}

export default function Arcade({ code, request, onBack, onOpen, onBetaGame, common, origin, sort = 'plays', onSort }) {
  const page = useRef(null)
  const restored = useRef(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    request(common ? '/api/points?game=alltime' : '/api/points?games=true&arcade=true', code, { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return
        if (!common && !result.standings) throw new Error('Missing game standings')
        setData(result)
      }).catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [code, common, request, retry])
  useLayoutEffect(() => {
    if (restored.current) return
    if (!data || common) {
      window.scrollTo(0, 0)
      return
    }
    restored.current = true
    window.scrollTo(0, origin?.scroll || 0)
    // An accepted round may move this game up in the player's list.
    const cards = page.current.querySelectorAll('[data-game]')
    const played = Array.from(cards).find(card => card.dataset.game === origin?.route)
    played?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [data, common, origin])
  const partial = data && !common && Object.values(data.standings).some(board => !board)
  return <section ref={page} className={'arcade-page' + (common ? ' shared' : '')}>
    <button type="button" className="back-button inline" onClick={onBack}>← {common ? 'Till Arkad' : 'Tillbaka'}</button>
    <div className="arcade-hero">
      <ArcadeSunset />
      <h1>{common ? <>Gemensam <em>topplista</em></> : <>Simkoll <em>Arkad</em></>}</h1>
      {common ? <p>Alla spelare · Genom tiderna</p> :
        <button type="button" onClick={() => onOpen('alltime-games')}>Gemensam topplista <span aria-hidden="true">→</span></button>}
    </div>
    {(error || partial) && <div className="arcade-error" role="alert">
      {partial ? 'Vissa rekord saknas just nu.' : common ? 'Topplistan kunde inte hämtas.' : 'Spelen kunde inte hämtas.'}
      <button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>Försök igen</button>
    </div>}
    {!data && !error && <p className="empty" role="status">{common ? 'Hämtar topplistan…' : 'Hämtar spel och rekord…'}</p>}
    {data && (common ? <SharedRanking data={data} /> : <Games data={data} sort={sort} onSort={onSort} onOpen={onOpen} onBetaGame={onBetaGame} />)}
  </section>
}
