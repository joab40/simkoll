const startPrefix = /^(?:starttid|start|st\.?)\s*[:.]?\s*/i

export const workoutStartLabel = (value) => String(value || '').replace(startPrefix, 'Start ')

export function workoutClockSeconds(value) {
  const text = String(value ?? '').trim().replace(startPrefix, '').replace(/\.$/, '')
  const clock = text.match(/^(\d{1,3})[:.,]([0-5]\d)$/)
  if (clock) return Number(clock[1]) * 60 + Number(clock[2])
  const seconds = text.match(/^(\d{1,3})(?:\s*(?:s|sek|sekunder))?$/i)
  return seconds ? Number(seconds[1]) : null
}

export function workoutRestSeconds(value) {
  const text = String(value ?? '').trim().replace(/^vila\s+/i, '').replace(/\s+vila[.]?$/i, '').replace(/\.$/, '')
  const minutes = text.match(/^(\d{1,3})\s*(?:min|minuter)$/i)
  return minutes ? Number(minutes[1]) * 60 : workoutClockSeconds(text)
}
