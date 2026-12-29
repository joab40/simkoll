// Only the shortcut preference is stored. The workout lives in the open replay.
const key = id => 'simkoll-passreplay-' + id
export function showReplayShortcut(id) {
  try { return localStorage.getItem(key(id)) === '1' } catch { return false }
}
export function saveReplayShortcut(id, enabled) {
  localStorage.setItem(key(id),enabled?'1':'0')
}
