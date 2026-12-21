import React, { useLayoutEffect } from 'react'
import './assistant.css'

const paths = {
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
  chevron: 'M6 9l6 6 6-6',
  send: 'M12 20V4m-7 7 7-7 7 7',
  mic: 'M9 5a3 3 0 1 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1m-7 8v3',
  stop: 'M6 6h12v12H6z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  close: 'M6 6l12 12M6 18 18 6',
  clear: 'M3 6h18m-12 0V3h6v3m-10 0 1 13q0 2 2 2h8q2 0 2-2l1-13m-9 4v7m4-7v7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  arrowUpRight: 'M6 18 18 6M8 6h10v10',
}

export function Icon({ name }) {
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill={name === 'stop' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}

export function useAssistantDialog(dialog) {
  useLayoutEffect(() => {
    const node = dialog.current
    const previous = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    node.showModal()
    const viewport = window.visualViewport
    const resize = () => {
      if (!viewport) return
      node.style.setProperty('--chat-height', viewport.height + 'px')
      node.style.setProperty('--chat-offset', viewport.offsetTop + 'px')
    }
    resize()
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    return () => {
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      node.close()
      document.body.style.overflow = overflow
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [dialog])
}
