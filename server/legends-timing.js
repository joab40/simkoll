import { AsyncLocalStorage } from 'node:async_hooks'

// Each HTTP request gets its own clock. Count overlapping Supabase calls
// once, measuring wall time until the response headers (not SQL CPU time).
const timing = new AsyncLocalStorage()

export function beginDatabaseRead() {
  const meter = timing.getStore()
  if (!meter) return
  if (!meter.pending++) meter.start = meter.now()
  return () => {
    if (!--meter.pending) meter.elapsed += meter.now() - meter.start
  }
}

export async function timeLegends(response, run, now = () => performance.now()) {
  const meter = { now, elapsed: 0, pending: 0 }
  const data = await timing.run(meter, run)
  response.setHeader('Server-Timing', 'legends-db;dur=' + Math.round(meter.elapsed))
  return data
}
