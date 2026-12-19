// One viewer owns the current image and its immediate neighbours. Never share
// these protected files between dialogs, accounts or message threads.
export function createAlbumLoader(count, load, canPrefetch = () => {
  const network = navigator.connection
  return !document.hidden && !network?.saveData && !['slow-2g', '2g'].includes(network?.effectiveType)
}) {
  const entries = new Map()
  let current = null
  let direction = 1

  function remove(index) {
    entries.get(index)?.controller.abort()
    entries.delete(index)
  }

  function fetchImage(index, background) {
    const controller = new AbortController()
    const options = background ? { priority:'low', retry:false } : {}
    const entry = { controller, background, ready:false }
    entries.set(index, entry)
    entry.promise = load(index, { ...options, signal:controller.signal }).then(blob => {
      if (blob.type !== 'image/jpeg') throw new Error('image')
      entry.ready = true
      return blob
    }).catch(error => {
      if (entries.get(index) === entry) entries.delete(index)
      throw error
    })
    return entry
  }

  async function show(index, onPrefetch) {
    if (current !== null && index !== current) direction = Math.sign(index - current)
    current = index
    for (const [key, entry] of entries) {
      if (key !== index && (!entry.ready || Math.abs(key - index) > 1)) remove(key)
    }

    const entry = entries.get(index) || fetchImage(index, false)
    let blob
    try {
      blob = await entry.promise
    } catch (error) {
      // A speculative request may have failed just as the viewer moved to it.
      if (!entry.background || entry.controller.signal.aborted || current !== index) throw error
      blob = await fetchImage(index, false).promise
    }
    // Opening from the second or third thumbnail leaves both neighbours
    // missing. Load one at a time, starting in the direction of travel.
    async function prepareNeighbours() {
      for (const next of [index + direction, index - direction]) {
        if (current !== index || entry.controller.signal.aborted || !canPrefetch()) return
        if (next < 0 || next >= count || entries.has(next)) continue
        const neighbour = fetchImage(next, true)
        const file = await neighbour.promise
        if (current === index && !neighbour.controller.signal.aborted) onPrefetch?.(next, file)
      }
    }
    void prepareNeighbours().catch(() => {}) // A failed prefetch is retried on demand.
    return blob
  }

  return { show, remove, clear() {
    current = null
    direction = 1
    for (const index of entries.keys()) remove(index)
  } }
}
