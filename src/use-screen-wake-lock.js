import { useEffect } from 'react'

export function useScreenWakeLock() {
  useEffect(() => {
    if (!navigator.wakeLock?.request) return undefined
    let active = true
    let pending = false
    let lock
    const keepAwake = async () => {
      if (!active || document.hidden || pending || (lock && !lock.released)) return
      pending = true
      try {
        const next = await navigator.wakeLock.request('screen')
        if (active) lock = next
        else await next.release()
      } catch {
        // The presentation still works when the device declines the lock.
      } finally {
        pending = false
      }
    }
    document.addEventListener('visibilitychange', keepAwake)
    void keepAwake()
    return () => {
      active = false
      document.removeEventListener('visibilitychange', keepAwake)
      void lock?.release().catch(() => {})
    }
  }, [])
}
