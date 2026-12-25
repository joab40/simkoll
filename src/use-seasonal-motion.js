import { useEffect, useState } from 'react'

export function useSeasonalMotion(scene, animate) {
  const [moving, setMoving] = useState(false)
  useEffect(() => {
    setMoving(false)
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
  }, [animate, scene])

  return animate && moving
}
