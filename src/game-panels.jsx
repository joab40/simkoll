import { useState, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import { deferredPanel, deferredExport } from './deferred-panel.jsx'

export const Swimgames = deferredExport(() => import('./legacy-games.jsx'), 'Swimgames')
export const Vandningsmastaren = deferredExport(() => import('./legacy-games.jsx'), 'Vandningsmastaren')
export const Simpaus = deferredExport(() => import('./legacy-games.jsx'), 'Simpaus')
export const PreppeBreakout = deferredExport(() => import('./legacy-games.jsx'), 'PreppeBreakout')
export const BikeRun = deferredExport(() => import('./legacy-games.jsx'), 'BikeRun')
export const Twenty48 = deferredExport(() => import('./legacy-games.jsx'), 'Twenty48')

export const Aljakten = deferredPanel(() => import('./preppe-game.jsx'), 'Öppnar Preppejakten…')
export const SprintGame = deferredPanel(() => import('./sprint-game.jsx'), 'Öppnar spelet…')
export const LongJumpGame = deferredPanel(() => import('./long-jump-game.jsx'), 'Öppnar spelet…')
export const HurdlesGame = deferredPanel(() => import('./hurdles-game.jsx'), 'Öppnar spelet…')
export const DinoRunner = deferredPanel(() => import('./dino-runner.jsx'), 'Öppnar spelet…')
export const RallyGame = deferredPanel(() => import('./rally-game.jsx'), 'Öppnar Kustrally…')
export const BalanceGame = deferredPanel(() => import('./balance-game.jsx'), 'Öppnar spelet…')
export const BottleFlipGame = deferredPanel(() => import('./bottle-flip-game.jsx'), 'Öppnar Bottle Flip…')
export const PinballGame = deferredPanel(() => import('./pinball-game.jsx'), 'Öppnar Norrlandsmästerskapen…')
export const SnowRiderGame = deferredPanel(() => import('./snow-rider-game.jsx'), 'Öppnar Snow Rider 3D…')
export const SkiJumpGame = deferredPanel(() => import('./ski-jump-game.jsx'), 'Öppnar Frostfjäll Backhoppning…')
export const DownhillGame = deferredPanel(() => import('./downhill-game.jsx'), 'Öppnar Frostfjäll Störtlopp…')
export const BobsledGame = deferredPanel(() => import('./bobsled-game.jsx'), 'Öppnar Frostfjäll Bobsläde…')

export function BetaGamePanel({ game, code, onBack }) {
  const [access,setAccess] = useState('loading')
  useEffect(() => {
    let active = true
    apiRequest('/api/points?games=true',code).then(data => { if(active)setAccess(data.betaGames?.some(item => item.key === game?.key) ? 'allowed' : 'denied') }).catch(() => { if(active)setAccess('error') })
    return () => { active = false }
  },[code,game?.key])
  if(access !== 'allowed') return <section className="settings-card"><button type="button" className="back-button inline" onClick={onBack}>← Tillbaka</button><p role="status">{access === 'loading' ? 'Kontrollerar ditt betatest…' : access === 'error' ? 'Betatestet kunde inte öppnas. Gå tillbaka och försök igen.' : 'Du har inte längre betatillgång till det här spelet.'}</p></section>
  const games = { swimgames: Swimgames, vanda: Vandningsmastaren, simpaus: Simpaus, aljakten: Aljakten, breakout: PreppeBreakout, sprint100: SprintGame, longjump: LongJumpGame, hurdles100: HurdlesGame, bikerun: BikeRun, twenty48: Twenty48, rally: RallyGame, balance: BalanceGame, dino: DinoRunner, bottleflip: BottleFlipGame, snowrider: SnowRiderGame, skijump: SkiJumpGame, downhill: DownhillGame, bobsled: BobsledGame, norrland: PinballGame }
  const Game = games[game?.key]
  if(!Game)return <button type="button" className="back-button inline" onClick={onBack}>← Tillbaka till spelen</button>
  return <section><div className="game-test-banner"><strong>🧪 Betatest · {game.title}</strong><span>Du har fått förhandstillgång av tränaren. Resultat och poäng sparas inte.</span></div><Game code={code} onBack={onBack} preview request={apiRequest} /></section>
}
