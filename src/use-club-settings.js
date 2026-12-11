import { useEffect, useState } from 'react'
import { apiRequest } from './api-request.js'
import { createVisibleRefresh } from './visible-refresh.js'

const empty = { settings: {}, modules: null, error: '' }

export function useClubSettings(code) {
  const [record, setRecord] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const data = record && record.code === code ? record : empty

  useEffect(() => {
    if (code == null) return
    const request = new AbortController()
    let revision = 0
    const update = change => setRecord(current => ({ ...change(current?.code === code ? current : empty), code }))
    const refresh = createVisibleRefresh(async () => {
      const version = revision
      try {
        const { settings, modules } = await apiRequest('/api/goals?settings=true', code, { retry: false, signal: request.signal })
        if (!request.signal.aborted && revision === version) update(() => ({
          settings: settings ?? {}, modules: modules ?? null, error: modules ? '' : 'Modulinställningarna kunde inte hämtas.',
        }))
      } catch (reason) {
        if (!request.signal.aborted && revision === version) update(current => ({ ...current, error: reason.message }))
        throw reason
      }
    }, { freshFor: 30000 })
    const load = () => { void refresh.refresh().catch(() => {}) }
    const settingsChanged = event => {
      revision += 1
      update(current => ({ ...current, settings: { ...current.settings, ...event.detail } }))
    }
    const moduleChanged = ({ detail: { module, setting } }) => {
      revision += 1
      update(current => ({ ...current, modules: { ...current.modules, [module]: setting }, error: '' }))
    }
    load()
    window.addEventListener('focus', load)
    window.addEventListener('simkoll-settings-updated', settingsChanged)
    window.addEventListener('simkoll-module-updated', moduleChanged)
    document.addEventListener('visibilitychange', load)
    return () => {
      request.abort()
      refresh.dispose()
      window.removeEventListener('focus', load)
      window.removeEventListener('simkoll-settings-updated', settingsChanged)
      window.removeEventListener('simkoll-module-updated', moduleChanged)
      document.removeEventListener('visibilitychange', load)
    }
  }, [code, attempt])
  return { ...data, retry: () => setAttempt(current => current + 1) }
}
