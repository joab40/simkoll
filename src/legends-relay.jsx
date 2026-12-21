import React, { useEffect, useRef, useState } from 'react'
import { fabric, skin } from './legends-sprite.js'
import { legDuration, markerAt, relaySplit, relayTarget, relayTime } from './legends-relay.js'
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
      if (/^(?:[0-9a-f-]{36}-)?(?:calm|(?:practice-)?(?:easy|normal))$/.test(suffix)) localStorage.removeItem(key)
    }
  } catch { /* New games use separate keys even if storage is blocked. */ }
}

function readLocal(key) {
  try { return key && localStorage.getItem(key) } catch { return null }
}

function Pool({ model, leg, progress, moving }) {
  const [dark, mid, light] = fabric[model.color]
  const tone = skin[model.skin][1]
  return <div className="sl-water" aria-hidden="true">
    <div className="sl-lane">
      <div className="sl-freestyle" ref={progress} style={{left:'0%'}} key={leg}>
        <svg viewBox="0 0 124 78" className={moving ? 'is-swimming' : ''}>
          <path fill="#d2fbff99" d="M92 37 26 19l17 12-36-5 14 9L0 40l23 3L8 55l36-6-18 10 66-16z"/>
          {[1,-1].map(side => <g key={side} transform={'translate(0 39) scale(1 ' + side + ')'}>
            <g className={side===1?'sl-kick':'sl-kick opposite'}>
              <path d="M54 4 35 5 17 4" stroke={tone} strokeWidth="6" strokeLinecap="round" fill="none"/>
              <path d="M58 4 40 4" stroke={dark} strokeWidth="9" strokeLinecap="round"/>
            </g>
            <g className={side===1?'sl-arm':'sl-arm opposite'}>
              <path d="M76 8 Q87 12 96 10 L113 6" stroke={tone} strokeWidth="6" strokeLinecap="round" fill="none"/>
              <ellipse cx="115" cy="6" rx="5" ry="3" fill={tone}/>
            </g>
          </g>)}
          <path d="M46 34 Q62 34 71 27 Q82 26 83 39 Q82 52 71 51 Q62 44 46 44Z" fill={dark}/>
          <path d="M55 39 74 31 79 39 74 47Z" fill={mid}/>
          <circle cx="87" cy="39" r="9" fill={tone}/>
          <circle cx="89" cy="39" r="8" fill={light} stroke="#062346"/>
          <path d="M91 31 Q88 39 91 47" fill="none" stroke={dark} strokeWidth="3"/>
          <path d="M34 22l22 10m-13 22 17-8M6 38l22 1" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>
    </div>
  </div>
}

export default function LegendsRelay({ accountId, members, names, portrait, onFinish }) {
  const solo = members.length === 1
  const finish = useRef(onFinish)
  useEffect(() => { finish.current = onFinish }, [onFinish])
  const prefix = relayPrefix(accountId)
  const [calm,setCalm] = useState(() => readLocal(prefix && prefix+'-calm') === 'true')
  const recordPrefix = prefix && prefix + (solo ? '-practice' : '')
  const recordKey = recordPrefix && recordPrefix + (calm ? '-easy' : '-normal')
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
            finish.current?.(solo ? 'start' : 'relay')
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
  }, [phase,playing,swimming,leg,calm,best,total,recordKey,split,members.length,solo])

  function act() {
    if (swimming) return
    if (phase === 'aim') {
      setTimes([...times,relaySplit(position.current)])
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
    <div className={solo ? 'sl-splits solo' : 'sl-splits'}>
      {members.map((model,i)=><div key={model.avatar} aria-current={i===leg && !done}>
        {portrait(model)}<b>{names[i]}</b><span>{times[i] ? relayTime(times[i]) : solo ? '25 m' : (i+1) + ' / ' + members.length}</span>
      </div>)}
    </div>
    <Pool model={members[leg]} leg={leg} progress={progress} moving={swimming}/>
    <div className="sl-timing" aria-hidden="true"><i ref={pointer}/></div>
    <p role="status">{done ? (record ? 'Nytt personbästa! ' : '') + (solo ? (total < relayTarget / 4 ? 'Bra start! Du kom under 15 sekunder.' : 'Starten är klar! Sikta på mitten för en snabbare tid.') : total < relayTarget ? 'Ni klarade minuten!' : 'Försök komma under 60 sekunder.')
      : swimming ? (split <= 1400 ? 'Perfekt!' : split <= 1500 ? 'Bra!' : 'Sikta närmare mitten.') + ' ' + name + ' · ' + relayTime(split)
      : phase==='ready' ? (solo ? 'Starta övningen. Tryck sedan när markören är mitt i det gröna fältet.' : 'Tajma starten och tre växlingar. Klarar ni det på under en minut?')
      : 'Tryck när markören är mitt i det gröna fältet.'}</p>
    <button type="button" className="sl-race-button" onClick={act} aria-disabled={swimming}>
      {done ? 'Spela igen ↻' : swimming ? name + ' simmar…' : phase==='ready' ? (solo ? 'Starta övning →' : 'Starta lagkapp →') : (leg ? 'Växla till ' : 'Starta med ') + name}
    </button>
    <div className="sl-race-foot"><span>Mitt rekord · {best ? relayTime(best) : '–'}</span>
      <label><input type="checkbox" checked={calm} disabled={playing} onChange={e=>{
        const next=e.target.checked
        setCalm(next); setPhase('ready'); setRecord(false); setTimes([])
        pointer.current.style.left='0%'
        setBest(Number(readLocal(recordPrefix && recordPrefix + (next ? '-easy' : '-normal'))))
        try { if (prefix) localStorage.setItem(prefix+'-calm',String(next)) } catch { /* Session only. */ }
      }}/>Lugnare tempo</label>
    </div>
    <small>Speltiderna är simulerade. Rekord sparas per tempo i den här webbläsaren.</small>
  </section>
}
