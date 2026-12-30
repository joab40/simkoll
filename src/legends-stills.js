// Store finished pixels, never a club roster, names or the underlying animation
// textures. Fixed pixel budget (~8 MiB RGBA) shared by small portraits and poses.
export function stillCache(limit = 2_000_000, create = () => document.createElement('canvas')) {
  const frames = new Map()
  let pixels = 0
  function remove(key) {
    const frame = frames.get(key)
    frames.delete(key)
    pixels -= frame.width * frame.height
    frame.width = 0
  }
  return {
    draw(key, target) {
      const frame = frames.get(key)
      if (!frame) return false
      frames.delete(key)
      frames.set(key,frame)
      const ctx = target.getContext('2d')
      ctx.clearRect(0,0,target.width,target.height)
      ctx.drawImage(frame,0,0)
      return true
    },
    put(key, source) {
      const size = source.width * source.height
      if (!size || size > limit || frames.has(key)) return
      while (pixels+size > limit) remove(frames.keys().next().value)
      const frame = create()
      frame.width = source.width
      frame.height = source.height
      frame.getContext('2d').drawImage(source,0,0)
      frames.set(key,frame)
      pixels += size
    },
  }
}

export const stills = stillCache()

// Decompressed avatars may all arrive together. Spread expensive full-body
// renders across frames so the user can scroll while a long roster loads.
export function drawQueue(schedule = fn => requestAnimationFrame(fn)) {
  const pending = new Set()
  let scheduled = false
  function run() {
    scheduled = false
    const draw = pending.values().next().value
    if (!draw) return
    pending.delete(draw)
    try { draw() } finally { request() }
  }
  function request() {
    if (!scheduled && pending.size) { scheduled = true; schedule(run) }
  }
  return draw => {
    pending.add(draw)
    request()
    return () => pending.delete(draw)
  }
}
export const queueStill = drawQueue()

// Preserve the model's source coordinates. Bound only the output surface
// on high-density phones, where resizing a large canvas is costly per frame.
export function figureDensity(width,height,density) {
  const ratio = Math.min(2,Math.max(1.5,density || 1))
  return Math.min(ratio, Math.sqrt(600000 / Math.max(1,width*height)))
}
