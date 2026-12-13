// One short-lived hand-off from the coach menu to Tränarinfo. No shared cache.
export function createCoachInfoPreload(code, request) {
  const url = '/api/community?openChat=true'
  let pending
  function clear() {
    pending?.controller.abort()
    clearTimeout(pending?.timer)
    pending = null
  }
  function prepare() {
    if (pending) return
    const controller = new AbortController()
    const promise = request(url, code, { signal: controller.signal, retry: false })
    pending = { promise, controller, timer: setTimeout(clear, 10000) }
    promise.catch(() => { if (pending?.promise === promise) clear() })
  }
  function read(path, account, options = {}) {
    if (!pending || account !== code || path !== url || options.method) return request(path, account, options)
    const { promise, controller, timer } = pending
    pending = null
    clearTimeout(timer)
    const cancel = () => controller.abort()
    options.signal?.addEventListener('abort', cancel, { once: true })
    return promise.finally(() => options.signal?.removeEventListener('abort', cancel))
  }
  return { prepare, read, clear }
}
