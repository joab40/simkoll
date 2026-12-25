import { useRef } from 'react'
import { celebrationYear } from './new-year.js'
import { useSeasonalMotion } from './use-seasonal-motion.js'
import './new-year-scene.css'

// Draw the trails once. Animate only the finished bursts, never each spark.
const trails = Array.from({ length: 36 }, (_, i) => {
  const angle = 2 * Math.PI * i / 36
  const radius = (i % 2 ? 31 : 43) + 4 * Math.sin(i * 5)
  const x = Math.round(radius * Math.cos(angle))
  const y = Math.round(radius * Math.sin(angle))
  return `M${x * 0.1} ${y * 0.1} Q${x * 0.76} ${y * 0.76 - 3} ${x} ${y + 3}`
}).join(' ')

function Firework({ color }) {
  return <svg className={`ny-firework ny-${color}`} viewBox="-50 -50 100 100" fill="none" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d={trails} stroke="currentColor" strokeWidth=".8" opacity=".58" />
    <path d={trails} stroke="currentColor" strokeWidth="1.55" strokeDasharray=".4 6 1 4 .3 3" />
    <path d={trails} stroke="#fff9de" strokeWidth="1.2" strokeDasharray=".2 12" />
    <path d="M-7 0 -1.5 -1.5 0 -7 1.5 -1.5 7 0 1.5 1.5 0 7 -1.5 1.5Z" fill="#fff9de" />
  </svg>
}

export default function NewYearScene({ animate }) {
  const scene = useRef(null)
  const moving = useSeasonalMotion(scene, animate)
  return <div ref={scene} className={`ny-scene${moving ? ' ny-moving' : ''}`}>
    <div className="ny-coast" aria-hidden="true" />
    <Firework color="gold" />
    <Firework color="aqua" />
    <Firework color="peach" />
    <picture>
      <source media="(max-width: 640px)" srcSet="/assets/new-year-tomtar-small.webp" />
      <img className="ny-friends" src="/assets/new-year-tomtar.webp" width="540" height="540" decoding="async" draggable={false} alt="" />
    </picture>
    <div className="ny-greeting">
      <span>Gott nytt år</span>
      <strong>{celebrationYear()}</strong>
    </div>
  </div>
}
