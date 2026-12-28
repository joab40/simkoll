export function nearestCard(left, step, count) {
  return Math.max(0, Math.min(count - 1, Math.round(left / step)))
}

// Correct incomplete native snaps only after the finger and momentum have stopped.
export function watchCarouselEnd(track, settle) {
  if ('onscrollend' in track) {
    track.addEventListener('scrollend', settle)
    return () => track.removeEventListener('scrollend', settle)
  }

  // Older WebKit has touch events but no scrollend.
  let touching = false
  let timer
  function schedule() {
    clearTimeout(timer)
    if (!touching) timer = setTimeout(settle, 160)
  }
  function touch(event) {
    touching = event.touches.length > 0
    schedule()
  }
  const events = ['touchstart', 'touchend', 'touchcancel']
  for (const event of events) track.addEventListener(event, touch, { passive: true })
  track.addEventListener('scroll', schedule, { passive: true })
  return () => {
    clearTimeout(timer)
    for (const event of events) track.removeEventListener(event, touch)
    track.removeEventListener('scroll', schedule)
  }
}
