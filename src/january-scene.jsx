import { useRef } from 'react'
import { useSeasonalMotion } from './use-seasonal-motion.js'
import './january-scene.css'

function SnowCrystal() {
  return <svg viewBox="-12 -12 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" focusable="false">
    {[0, 60, 120, 180, 240, 300].map(angle =>
      <path key={angle} transform={`rotate(${angle})`} d="M0 0V-11 M-3 -9L0 -6L3 -9 M-2 -3.5L0 -2L2 -3.5" />)}
  </svg>
}

export default function JanuaryScene({ animate }) {
  const scene = useRef(null)
  const moving = useSeasonalMotion(scene, animate)
  return <div ref={scene} className={`january-scene${moving ? ' january-moving' : ''}`}>
    <div className="january-bay" />
    <div className="january-snow" />
    <picture>
      <source media="(max-width: 640px)" srcSet="/assets/january-seal-small.webp" />
      <img className="january-seal" src="/assets/january-seal.webp" width="540" height="540" decoding="async" draggable={false} alt="" />
    </picture>
    <div className="january-title">
      <span><SnowCrystal /></span>
      <strong>Januari</strong>
    </div>
  </div>
}
