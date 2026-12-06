import React, { useEffect, useRef, useState } from 'react'
import { adventCandleCount } from './christmas-advent.js'
import { startVisiblePolling } from './visible-refresh.js'
import './christmas-theme.css'

const stars = [
  [5, 23, 8], [38, 9, 8], [52, 18, 12], [63, 7, 7], [72, 22, 16],
  [82, 10, 10], [92, 24, 20], [95, 10, 7], [89, 46, 9], [97, 60, 12],
  [45, 80, 14], [58, 89, 9], [70, 77, 12], [6, 70, 8], [32, 90, 8],
]

export default function ChristmasHeroDecor({ animate = true }) {
  const scene = useRef(null)
  const [candles, setCandles] = useState(adventCandleCount)
  const [moving, setMoving] = useState(false)

  useEffect(() => startVisiblePolling(() => setCandles(adventCandleCount()), 60000), [])

  useEffect(() => {
    if (!animate || typeof IntersectionObserver === 'undefined') return undefined
    let visible = false
    const update = () => setMoving(visible && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update() })
    observer.observe(scene.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [animate])

  return <div className={`christmas-decor${animate && moving ? ' christmas-moving' : ''}`}>
    <div className="christmas-stars" aria-hidden="true">{stars.map(([left, top, size], index) =>
      <i key={left} style={{ left: `${left}%`, top: `${top}%`, '--star-size': `${size}px`, '--star-delay': `-${index * 0.8}s` }} />
    )}</div>
    <div ref={scene} className="christmas-scene">
      <img className="christmas-tomtar" src="/assets/christmas-tomtar.webp"
        alt="" width="600" height="473" decoding="async" draggable={false} />
      <div className="christmas-advent" role="img" aria-label={`Adventsljusstake. ${candles} av 4 ljus tända.`}>
        <div className="christmas-candles" aria-hidden="true">
          {[0, 1, 2, 3].map(index => <div key={index} className={`christmas-candle${index < candles ? ' is-lit' : ''}`}>
            {index < candles && <i className="christmas-flame" />}
          </div>)}
        </div>
      </div>
    </div>
  </div>
}
