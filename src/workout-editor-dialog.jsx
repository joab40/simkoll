import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import './workout-editor.css'

export default function WorkoutEditorDialog({ label, busy, onClose, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.({ preventScroll: true })
    }
  }, [])

  return createPortal(<dialog ref={dialog} className="workout-editor workout-editor-dialog" aria-label={label}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    onClick={event => { if (!busy && event.target === event.currentTarget) onClose() }}>
    <div className="workout-editor-dialog-body">{children}</div>
  </dialog>, document.body)
}
