// A component-owned, in-memory resource. No shared/global or persistent cache:
// a different login cannot inherit another user's private messages.
export function createCommunityChannelResource({ request, code, url, onChange, merge = (_current, next) => next }) {
  let state = { data: null, loading: true, refreshing: false, error: '' }, pending = null, controller = null, disposed = false, loadedAt = -Infinity
  const notify = next => { state = next; onChange(state) }
  return {
    activate() { disposed = false },
    freshData() {
      const age = Date.now() - loadedAt
      return !disposed && !state.error && age >= 0 && age < 35000 ? state.data : null
    },
    refresh({ force = false, maxAge = 0 } = {}) {
      if (disposed) return Promise.resolve()
      if (force) { controller?.abort(); pending = null }
      if (pending) return pending
      if (!force && !state.error && maxAge > 0 && Date.now() - loadedAt < maxAge) return Promise.resolve(state.data)
      const current = new AbortController(); controller = current
      const background = !force && !state.loading && !state.error
      if (!background) notify({ ...state, refreshing: true })
      const task = Promise.resolve().then(() => {
        if (current.signal.aborted) throw new DOMException('Aborted', 'AbortError')
        return request(url, code, { retry: false, signal: current.signal })
      }).then(data => {
        if (!disposed && !current.signal.aborted) {
          loadedAt = Date.now()
          // Avoid rebuilding message lists and re-running scroll effects on unchanged polls.
          const next = merge(state.data, data)
          if (!background || state.refreshing || JSON.stringify(next) !== JSON.stringify(state.data)) {
            notify({ data: next, loading: false, refreshing: false, error: '' })
          }
        }
        return data
      }, error => {
        if (!disposed && !current.signal.aborted) notify({ ...state, loading: false, refreshing: false, error: error.message })
        throw error
      }).finally(() => { if (pending === task) pending = null })
      pending = task
      return task
    },
    invalidate() {
      loadedAt = -Infinity
      controller?.abort()
      pending = null
    },
    update(updater) {
      if (disposed) return
      controller?.abort()
      pending = null
      notify({ ...state, refreshing: false, data: updater(state.data) })
    },
    dispose() { disposed = true; controller?.abort(); pending = null },
  }
}
