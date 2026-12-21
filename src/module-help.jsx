import React, { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { COACH_HELP } from '../shared/module-help.js'
import './module-help.css'

export function CoachTitle({ moduleKey, as: Heading = 'h1', children, intro, ...props }) {
  const { title, answer } = COACH_HELP[moduleKey]
  return <>
    <Heading {...props}>{children ?? title}<ModuleHelp moduleKey={moduleKey} /></Heading>
    {intro !== false && <small>{intro ?? answer[0]}</small>}
  </>
}

export default function ModuleHelp({ moduleKey }) {
  const { title, answer } = COACH_HELP[moduleKey]
  const id = useId()
  const button = useRef(null)
  const panel = useRef(null)
  const timer = useRef(null)
  const [mode, setMode] = useState('closed')
  const open = mode !== 'closed'
  const cancelClose = () => clearTimeout(timer.current)
  const dismiss = () => { cancelClose(); setMode('closed') }
  function preview() {
    cancelClose()
    setMode(current => current === 'closed' ? 'preview' : current)
  }
  function leave() {
    if (mode !== 'preview') return
    cancelClose()
    timer.current = setTimeout(() => setMode(current => current === 'preview' ? 'closed' : current), 180)
  }

  // Render outside clipped cards and position relative to the visible trigger.
  useLayoutEffect(() => {
    if (!open) return
    const anchor = button.current
    const box = panel.current
    function position() {
      const rect = anchor.getBoundingClientRect()
      const height = document.documentElement.clientHeight
      const width = document.documentElement.clientWidth
      if (rect.bottom < 0 || rect.top > height) { dismiss(); return }
      const below = height - rect.bottom - 20
      const above = rect.top - 20
      const useTop = below < box.scrollHeight && above > below
      box.style.maxHeight = Math.max(0, useTop ? above : below) + 'px'
      box.style.left = Math.max(12, Math.min(rect.left + (rect.width - box.offsetWidth) / 2, width - box.offsetWidth - 12)) + 'px'
      box.style.top = (useTop ? rect.top - 8 - box.offsetHeight : rect.bottom + 8) + 'px'
    }
    function outside(event) {
      if (!anchor.contains(event.target) && !box.contains(event.target)) dismiss()
    }
    function escape(event) {
      if (event.key === 'Escape') dismiss()
    }
    // Only one explanation should cover the screen, even when moving from a pinned button.
    document.dispatchEvent(new Event('simkoll-module-help-open'))
    document.addEventListener('simkoll-module-help-open', dismiss)
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape)
    return () => {
      cancelClose()
      document.removeEventListener('simkoll-module-help-open', dismiss)
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return <>
    <button className="module-help-trigger" type="button" ref={button} aria-label={'Om ' + title}
      aria-expanded={open} aria-describedby={open ? id : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') preview() }}
      onPointerLeave={leave} onFocus={preview} onBlur={leave}
      onClick={() => mode === 'pinned' ? dismiss() : setMode('pinned')}>?</button>
    {open && createPortal(<div className="module-help-panel" id={id} role="tooltip" ref={panel}
      onPointerEnter={cancelClose} onPointerLeave={leave}>
      <strong>{title}</strong>
      {answer.map(text => <p key={text}>{text}</p>)}
    </div>, document.body)}
  </>
}
