// Only keep downsampled frames in memory. A four second 60 Hz recording
// stays below 42 MB. No audio, recorder, file upload or persistent video.
export function sampleJump(video, live, signal, progress) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const frames = []
    const videoClock = typeof video.requestVideoFrameCallback === 'function'
    let handle, finished = false
    const timeout = setTimeout(() => finish('Filmen stannade. Försök igen med ett kort klipp.'), 15000)
    function finish(message) {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      if (videoClock) video.cancelVideoFrameCallback(handle)
      else cancelAnimationFrame(handle)
      video.removeEventListener('ended', ended)
      video.removeEventListener('error', failed)
      signal.removeEventListener('abort', aborted)
      if (message || frames.length < 8) reject(new Error(message || 'För få bilder. Filma hela hoppet med fötterna i bild.'))
      else resolve(frames)
    }
    const ended = () => finish()
    const failed = () => finish('Kunde inte läsa filmen. Prova kameran eller ett annat klipp.')
    const aborted = () => finish('Avbrutet')
    function schedule() {
      handle = videoClock ? video.requestVideoFrameCallback(sample) : requestAnimationFrame(sample)
    }
    function sample(_, metadata) {
      if (finished) return
      if (!video.videoWidth || video.readyState < 2) return schedule()
      const time = metadata?.mediaTime ?? video.currentTime
      if (!Number.isFinite(time) || (frames.length && time <= frames.at(-1).time)) return schedule()
      if (!frames.length) {
        const scale = Math.min(1, Math.sqrt(42000 / (video.videoWidth * video.videoHeight)))
        canvas.width = Math.round(video.videoWidth * scale)
        canvas.height = Math.round(video.videoHeight * scale)
      }
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
        frames.push({ time, image })
      } catch {
        return failed()
      }
      const elapsed = time - frames[0].time
      const limit = live ? 4 : Math.min(8, video.duration || 8)
      progress(elapsed, limit)
      if (elapsed >= limit || frames.length >= 360) return finish()
      schedule()
    }
    signal.addEventListener('abort', aborted, { once:true })
    video.addEventListener('ended', ended)
    video.addEventListener('error', failed)
    schedule()
    video.play().catch(failed)
  })
}
