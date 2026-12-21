import React, { useLayoutEffect, useRef } from 'react'
import SwimmerSetupIndicator from './swimmer-setup.jsx'
import './swimmer-card-header.css'
import './swimmer-card-copy.css'

export default function SwimmerCardHeader({ profile, groupName, expanded, onToggle: toggle, setup, setupOpen, onSetupToggle, setupControls, focus, speed, onOpenAssistant, children }) {
  const header = useRef(null)
  const previousTop = useRef(null)
  const onToggle = () => {
    previousTop.current = header.current.getBoundingClientRect().top
    toggle()
  }
  // An open card spans both columns. Keep the chosen swimmer in sight
  // when a grid row moves, including when another card above closes.
  useLayoutEffect(() => {
    if (previousTop.current === null) return
    const top = header.current.getBoundingClientRect().top
    const target = Math.max(12, Math.min(previousTop.current, expanded ? 72 : window.innerHeight - 160))
    window.scrollBy({ top: top - target, behavior: 'instant' })
    previousTop.current = null
  }, [expanded])

  // The full-header hit area and setup control are siblings, never nested
  // buttons. This keeps both pointer and keyboard behavior independent.
  return <div ref={header} className="swimmer-card-header swimmer-card-header-inline" onClick={event => { if (!event.target.closest('button') && event.target.closest('.swimmer-card-header-content')) onToggle() }}>
    <button type="button" className="swimmer-card-toggle swimmer-card-hitarea" aria-label={`${expanded ? 'Dölj' : 'Visa mer om'} ${profile.displayName}`} aria-expanded={expanded} onClick={onToggle} />
    <div className="swimmer-card-header-content">
      <div className="swimmer-card-top">
        <div className="swimmer-name">{onOpenAssistant ? <button type="button" className="swimmer-assistant-avatar" aria-label={`Öppna simmarassistenten för ${profile.displayName}`} aria-haspopup="dialog" title="Prata med assistenten om simmaren" onClick={onOpenAssistant}><span aria-hidden="true">{profile.emoji}</span></button> : <span>{profile.emoji}</span>}<div>
          <strong>{profile.displayName}</strong>
          <span className="swimmer-username-line"><small>@{profile.username}</small>{!expanded && <SwimmerSetupIndicator setup={setup} open={setupOpen} onToggle={onSetupToggle} controls={setupControls} />}{groupName && <small className="swimmer-group-name">{groupName}</small>}</span>
        </div></div>
        {focus}{speed}
        {expanded && onOpenAssistant && <button className="swimmer-ask" type="button" aria-haspopup="dialog" onClick={onOpenAssistant}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M20 14a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3zM8 8h7M8 12h4" /></svg>
          Fråga assistenten
        </button>}
      </div>
      <div className="swimmer-card-meta">{children}</div>
    </div>
  </div>
}
