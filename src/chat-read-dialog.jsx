import React, { useEffect, useId, useRef } from 'react'
import './open-chat-engagement.css'

export default function ChatReadDialog({ title, eyebrow, onClose, children, closeLabel = 'Stäng visningslistan', className = '' }) {
  const dialog = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const element = dialog.current
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  return <dialog className={`info-read-dialog ${className}`} ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose() }} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="info-read-dialog-content">
      <header>
        <div><p className="eyebrow">{eyebrow}</p><h2 id={titleId}>{title}</h2></div>
        <button type="button" className="secondary-button" autoFocus onClick={onClose} aria-label={closeLabel}>Stäng</button>
      </header>
      {children}
    </div>
  </dialog>
}
