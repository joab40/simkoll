export function demoPlayerKey(accountId) {
  return accountId ? 'simkoll-legends-demo-' + accountId : null
}

export function readDemoTraining(key) {
  try { return key && JSON.parse(localStorage.getItem(key)) }
  catch { return null }
}
