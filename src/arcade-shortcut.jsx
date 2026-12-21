import React from 'react'
import './arcade-shortcut.css'

export function Controller() {
  return <svg viewBox="0 0 64 48" aria-hidden="true" fill="none" shapeRendering="crispEdges">
    <path fill="var(--arcade-edge, #35b3c4)" d="M12 8h40v4h4v8h4v12h4v12H48v-4h-4v-4H20v4h-4v4H0V32h4V20h4v-8h4z"/>
    <path fill="var(--arcade-light, #d8fff6)" d="M12 4h12v4h16V4h12v4h4v8h4v12h4v12H48v-4h-4v-4H20v4h-4v4H0V28h4V16h4V8h4z"/>
    <path fill="var(--arcade-deep, #10243c)" d="M14 12h6v6h6v6h-6v6h-6v-6H8v-6h6zM28 24h8v4h-8z"/>
    <path fill="var(--arcade-edge, #008692)" d="M40 20h7v8h-7z"/>
    <path fill="#fc5975" d="M48 12h7v8h-7z"/>
    <path fill="var(--arcade-accent, #c6ff54)" d="M40 19h7v6h-7z"/>
  </svg>
}

export default function ArcadeShortcut({ onOpen }) {
  return <button type="button" className="arcade-shortcut" onClick={onOpen}>
    <Controller />
    <span><strong>Simkoll Arkad</strong><small>Spel, rekord och topplistor</small></span>
    <span className="arcade-go" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 12h16m-7-7 7 7-7 7" />
      </svg>
    </span>
  </button>
}
