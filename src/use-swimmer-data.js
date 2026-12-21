import { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'

// A failed refresh should leave existing forms and any unsent text in place.
export function useSwimmerData(url, code, onLoaded) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const pending = useRef(null)
  const reload = async () => {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setError(null)
    try {
      const result = await apiRequest(url, code, { signal: controller.signal })
      if (controller.signal.aborted) return
      setData(result)
      onLoaded?.(result)
    } catch (reason) { if (!controller.signal.aborted) setError(reason) }
  }
  useEffect(() => {
    reload()
    return () => pending.current?.abort()
  }, [code, url])
  return { data, failed: Boolean(error), status: error?.status, reload }
}
