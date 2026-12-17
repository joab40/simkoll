// The live countdown runs independently of the camera's media clock. Some
// devices show moving video but never advance mediaTime or fire frame callbacks.
const READY_SECONDS = 2
const LIVE_SECONDS = READY_SECONDS + 3
export function jumpCue(elapsed) {
  return elapsed < READY_SECONDS ? 'Gör dig redo · ' + Math.ceil(READY_SECONDS - elapsed) : 'Hoppa nu!'
}

// Prefer timestamps from the camera when they track the full recording.
// Otherwise use one monotonic clock for ALL frames, including fallback samples.
function useCameraTimes(frames) {
  const first = frames[0]
  if (!frames.every(({ mediaTime, time }, i) => Number.isFinite(mediaTime) &&
      (!i || mediaTime > frames[i-1].mediaTime) &&
      Math.abs((mediaTime - first.mediaTime) - (time - first.time)) < .1)) return
  for (const frame of frames) frame.time = frame.mediaTime
}

// Downsampled images only, kept in memory. No audio, upload or persistent video.
export function sampleJump(video, live, signal, progress) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const frames = []
    let nativeFrames = typeof video.requestVideoFrameCallback === 'function'
    let handle, finished = false, timer, watchdog
    const stalled = 'Inga nya kamerabilder. Öppna kameran igen eller välj en kort film från Bilder.'
    let timeout = setTimeout(() => finish(live ? stalled : 'Filmen stannade. Försök igen med ett kort klipp.'), live ? 2000 : 15000)
    function cancelFrame() {
      if (handle == null) return
      if (nativeFrames) video.cancelVideoFrameCallback?.(handle)
      else cancelAnimationFrame(handle)
    }
    function finish(message) {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      clearInterval(timer)
      clearTimeout(watchdog)
      cancelFrame()
      video.removeEventListener('ended', ended)
      video.removeEventListener('error', failed)
      signal.removeEventListener('abort', aborted)
      if (message || frames.length < 8) return reject(new Error(message || 'För få bilder. Filma hela hoppet med fötterna i bild.'))
      if (live) useCameraTimes(frames)
      resolve(frames)
    }
    const ended = () => finish(live ? stalled : undefined)
    const failed = () => finish('Kunde inte läsa filmen. Prova kameran eller ett annat klipp.')
    const aborted = () => finish('Avbrutet')
    function fallback() {
      if (finished) return
      cancelFrame()
      nativeFrames = false
      handle = requestAnimationFrame(sample)
    }
    function schedule() {
      if (!nativeFrames) {
        handle = requestAnimationFrame(sample)
        return
      }
      if (live) {
        clearTimeout(watchdog)
        watchdog = setTimeout(fallback, 180)
      }
      try {
        handle = video.requestVideoFrameCallback(sample)
      } catch {
        clearTimeout(watchdog)
        fallback()
      }
    }
    function sample(_, metadata) {
      if (finished || (!nativeFrames && metadata)) return
      if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return schedule()
      const time = live ? performance.now() / 1000 : metadata?.mediaTime ?? video.currentTime
      // Avoid oversampling the camera on high-refresh displays.
      if (!Number.isFinite(time) || (frames.length && time - frames.at(-1).time <= (live && !nativeFrames ? .015 : 0))) return schedule()
      if (!frames.length) {
        const scale = Math.min(1, Math.sqrt(42000 / (video.videoWidth * video.videoHeight)))
        canvas.width = Math.round(video.videoWidth * scale)
        canvas.height = Math.round(video.videoHeight * scale)
        if (live) {
          clearTimeout(timeout)
          progress(0, LIVE_SECONDS)
          timer = setInterval(() => progress(performance.now() / 1000 - time, LIVE_SECONDS), 100)
          timeout = setTimeout(() => finish(), LIVE_SECONDS * 1000)
        }
      }
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
        frames.push({ time, image, mediaTime: metadata?.mediaTime })
      } catch {
        return failed()
      }
      if (!live) {
        const elapsed = time - frames[0].time
        const limit = Math.min(8, video.duration || 8)
        progress(elapsed, limit)
        if (elapsed >= limit) return finish()
      }
      if (frames.length >= 360) return finish()
      schedule()
    }
    if (signal.aborted) return aborted()
    signal.addEventListener('abort', aborted, { once:true })
    video.addEventListener('ended', ended)
    video.addEventListener('error', failed)
    schedule()
    if (video.paused) video.play().catch(failed)
  })
}
