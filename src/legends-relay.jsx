import React, { useEffect, useRef, useState } from 'react'
import { gameFabric, hair, lensColor, skin } from './legends-graphics/materials.js'
import { capColor } from './legends-graphics/caps.js'
import { gameDimensions, partScales } from './legends-graphics/proportions.js'
import { usePublished } from './legends-studio-context.js'
import { standardTechnique } from '../shared/legends-technique.js'
import { favoriteStrokes, strokeName } from '../shared/legends-player.js'
import { defaultEvent, isRelayRecord, legDuration, markerAt, raceRecordKey, relaySplit, relayTarget, relayTime, strokeBonus, strokeForLeg } from './legends-relay.js'
import './legends-relay.css'

const relayPrefix = accountId => accountId ? 'simkoll-legends-relay-' + accountId : null
// The coach cannot reach the swimmer's browser. Discard this swimmer's
// retired records on open, keeping the current career and other accounts.
export function clearOldRelayProgress(accountId, gameId) {
  const prefix = relayPrefix(accountId) + '-'
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (!key?.startsWith(prefix)) continue
      const suffix = key.slice(prefix.length)
      if (gameId && suffix.startsWith(gameId + '-')) continue
      if (isRelayRecord(suffix)) localStorage.removeItem(key)
    }
  } catch { /* New games use separate keys even if storage is blocked. */ }
}

function readLocal(key) {
  try { return key && localStorage.getItem(key) } catch { return null }
}

export function Pool({ model, leg, progress, moving, stroke, techniques }) {
  const live=usePublished('technique')
  const s={...standardTechnique,...(techniques??live?.value)?.[stroke]}
  const period=(stroke==='breaststroke'?1.16:.82)*100/s.cadence
  const movement={
    '--cycle':period+'s','--kick-delay':s.kickDelay+'s',
    '--entry':(-5+s.entry)+'deg','--catch':(s.rotation*.7)+'deg',
    '--sweep':(s.sweep*.56)+'deg','--heels':(s.heels*.56)+'deg','--kick':(-7*s.legs/100)+'deg',
    '--recovery':.52*100/(stroke==='butterfly'?s.recovery:s.elbow),
    '--first':1-.18*s.kickOne/100,'--second':1-.18*s.kickTwo/100,
  }
  const {height,width}=gameDimensions(model)
  const {arms,hands,thighs,belly}=partScales(model)
  const [dark, mid, trim] = gameFabric(model)
  const [,shorts]=gameFabric(model,'shorts')
  const light=capColor(model.cap)??hair[model.hairColor][1]
  const tone = skin[model.skin][1]
  return <div className="sl-water" aria-hidden="true">
    <div className="sl-lane" style={{'--swimmer-length':height,'--swimmer-width':width/height}}>
      <div className="sl-freestyle" data-stroke={stroke} ref={progress} style={{left:'0%',...movement}} key={leg}>
        <svg viewBox="0 0 124 78" className={moving ? 'is-swimming' : ''}>
          <path fill="#d2fbff99" d="M92 37 26 19l17 12-36-5 14 9L0 40l23 3L8 55l36-6-18 10 66-16z"/>
          {[1,-1].map(side => <g key={side} transform={'translate(0 39) scale(1 ' + side + ')'}>
            <g className={side===1?'sl-kick':'sl-kick opposite'}>
              <path className="sl-shin" d="M40 4 17 4" stroke={tone} strokeWidth="6" strokeLinecap="round" fill="none"/>
              <path d="M58 4 40 4" stroke={shorts} strokeWidth={9*thighs} strokeLinecap="round"/>
            </g>
            <g className={side===1?'sl-arm':'sl-arm opposite'}>
              <path d="M76 8 Q87 12 96 10 L113 6" stroke={tone} strokeWidth={6*arms} strokeLinecap="round" fill="none"/>
              <ellipse cx="115" cy="6" rx={5*hands} ry={3*hands} fill={tone}/>
            </g>
          </g>)}
          <path d={`M46 34 Q62 ${34-12*(belly-1)} 71 27 Q82 26 83 39 Q82 52 71 51 Q62 ${44+12*(belly-1)} 46 44Z`} fill={dark}/>
          <path d="M55 39 74 31 79 39 74 47Z" fill={mid} stroke={trim} strokeWidth="1.5"/>
          {!model.cap && <>
            {[0,3,7].includes(model.hair)&&<ellipse cx="79" cy="39" rx={model.hair===7?10:6} ry="5" fill={light}/>}
            {model.hair===9&&[32,46].map(y=><circle key={y} cx="81" cy={y} r="4" fill={light}/>)}
          </>}
          <circle cx="87" cy="39" r="9" fill={tone}/>
          {stroke === 'backstroke' ? <>
            <path d="M90 31a9 9 0 0 1 0 16z" fill={light}/>
            <path d="M87 33v12" stroke={lensColor[model.goggles]} strokeWidth="4" strokeDasharray="5 2" />
          </> : <>
            <circle cx="89" cy="39" r={!model.cap&&model.hair===6?10:8} fill={light} stroke="#062346"/>
            <path d="M91 31 Q88 39 91 47" fill="none" stroke={lensColor[model.goggles]} strokeWidth="3"/>
          </>}
          <path d="M34 22l22 10m-13 22 17-8M6 38l22 1" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>
    </div>
  </div>
}

export default function LegendsRelay({ accountId, members, names, portrait, onFinish, saving, initialSprint, showPractice }) {
  const solo = members.length === 1
  const favorite = members[0].favoriteStroke
  const [event,setEvent] = useState(() => initialSprint?.stroke ?? defaultEvent(favorite, solo))
  const bonus = strokeBonus(favorite, event, solo)
  const finish = useRef(onFinish)
  useEffect(() => { finish.current = onFinish }, [onFinish])
  const prefix = relayPrefix(accountId)
  const [calm,setCalm] = useState(() => initialSprint?.calm ?? (readLocal(prefix && prefix+'-calm') === 'true'))
  const recordKey = raceRecordKey(prefix, solo, event, calm)
  const [best,setBest] = useState(() => Number(readLocal(recordKey)))
  const [phase,setPhase] = useState('ready')
  const [times,setTimes] = useState([])
  const [record,setRecord] = useState(false)
  const pointer = useRef(null)
  const progress = useRef(null)
  const position = useRef(0)
  const swimming = phase === 'swim'
  const done = phase === 'done'
  const playing = swimming || phase === 'aim'
  const leg = Math.max(0, times.length - (swimming || done ? 1 : 0))
  const total = times.reduce((a,b) => a+b,0)
  const name = names[leg]
  const split = times[leg]

  useEffect(() => {
    if (!playing) return
    let frame
    const start = performance.now()
    const draw = now => {
      const elapsed = Math.max(0,now-start)
      if (swimming) {
        const distance = Math.min(1,elapsed / (legDuration * split / (relayTarget / 4)))
        progress.current.style.left = distance * 100 + '%'
        if (distance === 1) {
          if (leg < members.length - 1) {
            position.current=0
            pointer.current.style.left='0%'
            setPhase('aim')
          } else {
            if (!best || total < best) {
              setBest(total); setRecord(true)
              try { if (recordKey) localStorage.setItem(recordKey,String(total)) } catch { /* Session best only. */ }
            }
            setPhase('done')
            if (solo) finish.current?.('start', {id:crypto.randomUUID(), marker:position.current, stroke:event, calm})
            else finish.current?.('relay')
          }
          return
        }
      } else {
        position.current=markerAt(elapsed,leg,calm)
        pointer.current.style.left=position.current*100+'%'
      }
      frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [phase,playing,swimming,leg,calm,best,total,recordKey,split,members.length,solo,event])

  function changeRace(nextEvent, nextCalm) {
    if (playing || saving) return
    setEvent(nextEvent)
    setCalm(nextCalm)
    setPhase('ready'); setRecord(false); setTimes([])
    pointer.current.style.left='0%'
    setBest(Number(readLocal(raceRecordKey(prefix, solo, nextEvent, nextCalm))))
    if (calm !== nextCalm && prefix) {
      try { localStorage.setItem(prefix+'-calm',String(nextCalm)) } catch { /* Session only. */ }
    }
  }

  function act() {
    if (swimming || saving) return
    if (phase === 'aim') {
      setTimes([...times,relaySplit(position.current, favorite, event, solo, leg)])
      setPhase('swim')
    } else {
      position.current=0
      pointer.current.style.left='0%'
      setTimes([]); setRecord(false); setPhase('aim')
    }
  }

  return <section className="sl-relay" aria-label={solo ? "Startträning" : "Lagkapp"}>
    <div className="sl-relay-top">
      <div><small>SWIM LEGENDS · TEST</small><h2>{solo ? "Startträning · 25 m" : "Lagkapp 4 × 25 m"}</h2></div>
      <div><small>{solo ? 'Din tid' : 'Lagets tid'}</small><strong>{relayTime(total)}</strong></div>
    </div>
    <div className="sl-race-event">
      <label>{solo ? 'Simsätt' : 'Gren'}
        <select aria-label={solo ? 'Simsätt' : 'Gren'} value={event} disabled={playing || saving} onChange={e => changeRace(e.target.value, calm)}>
          {favoriteStrokes.filter(id => !solo || id !== 'medley').map(id =>
            <option key={id} value={id}>{strokeName(id)}{favorite === id ? ' ★' : ''}</option>)}
        </select>
      </label>
      {bonus > 0 && <strong>★ Din bonus · −{relayTime(bonus)}</strong>}
    </div>
    <div className={solo ? 'sl-splits solo' : 'sl-splits'}>
      {members.map((model,i)=><div key={model.avatar} aria-current={i===leg && !done}>
        {portrait(model)}<b title={names[i]}>{names[i]}</b>
        {event === 'medley' && <small>{strokeName(strokeForLeg(event,i))}</small>}
        <span>{times[i] ? relayTime(times[i]) : solo ? '25 m' : (i+1) + ' / ' + members.length}</span>
      </div>)}
    </div>
    <Pool model={members[leg]} stroke={strokeForLeg(event,leg)} leg={leg} progress={progress} moving={swimming}/>
    <div className="sl-timing" aria-hidden="true"><i ref={pointer}/></div>
    <p role="status">{done ? (record ? (solo ? 'Nytt lokalt träningsbästa! ' : 'Nytt personbästa! ') : '') + (solo ? (total < relayTarget / 4 ? 'Bra start! Du kom under 15 sekunder.' : 'Starten är klar! Sikta på mitten för en snabbare tid.') : total < relayTarget ? 'Ni klarade minuten!' : 'Försök komma under 60 sekunder.')
      : swimming ? (split <= 1400 ? 'Perfekt!' : split <= 1500 ? 'Bra!' : 'Sikta närmare mitten.') + ' ' + name + ' · ' + relayTime(split)
      : phase==='ready' ? (solo ? 'Starta övningen. Tryck sedan när markören är mitt i det gröna fältet.' : 'Tajma starten och tre växlingar. Klarar ni det på under en minut?')
      : 'Tryck när markören är mitt i det gröna fältet.'}</p>
    <button type="button" className="sl-race-button" onClick={act} disabled={saving} aria-disabled={swimming}>
      {done ? 'Spela igen ↻' : swimming ? name + ' simmar…' : phase==='ready' ? (solo ? 'Starta övning →' : 'Starta lagkapp →') : (leg ? 'Växla till ' : 'Starta med ') + name}
    </button>
    <div className="sl-race-foot"><span>{solo ? 'Bäst här' : 'Mitt rekord'} · {best ? relayTime(best) : '–'}</span>
      <label><input type="checkbox" checked={calm} disabled={playing || saving} onChange={e=>changeRace(event, e.target.checked)}/>Lugnare tempo</label>
    </div>
    <small>Speltiderna är simulerade. Rekordet här gäller valt simsätt och tempo i den här webbläsaren.</small>
    {solo && done && showPractice && <button type="button" disabled={saving}
      onClick={()=>showPractice({metric:'sprint',stroke:event,calm})}>Min resultatutveckling →</button>}
  </section>
}
