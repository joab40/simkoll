import { energyDate } from './legends-energy-clock.js'
import { batchLimit, maxDuration, requests, views } from '../shared/legends-performance.js'

// One instance per open game. Never reuse another swimmer's response or
// persist anything in browser storage. Unknown actions are writes by default.
export function gameReads(send, gameId, hit, now = Date.now) {
  const entries = new Map()
  const clear = () => entries.clear()
  const passive = new Set(['club-open','world-open','world-presence','club-pulse','challenge-open','club-news','challenge-badge','club-records','club-calendar','km-cup-list','km-cup-replay'])
  let writes = 0
  async function save(body, { fresh = false } = {}) {
    const {action} = body
    const cacheable = gameId && gameId === body.gameId &&
      (action==='challenge-badge' || action==='club-news' && body.preview===true || action==='development' && body.home===true)
    if (!cacheable) {
      if (passive.has(action)) {
        try { return await send(body) } catch (e) { clear(); throw e }
      }
      clear()
      writes++
      try { return await send(body) } finally { writes--; clear() }
    }
    const key = JSON.stringify(body)
    const start = now()
    const day = energyDate(start)
    const old = entries.get(key)
    if (!fresh && !writes && old?.day===day && start>=old.at && start-old.at<15000) {
      const result = await old.promise
      hit(action)
      return result
    }
    const entry = { at:start, day, promise:send(body) }
    if (!writes) entries.set(key,entry)
    try {
      const data = await entry.promise
      const valid = action==='development' ? data?.development?.now && !data.development.energyUnavailable :
        action==='challenge-badge' ? Number.isSafeInteger(data?.count) : Array.isArray(data?.items)
      if (!valid && entries.get(key)===entry) entries.delete(key)
      return data
    } catch (e) {
      if (entries.get(key)===entry) clear()
      throw e
    }
  }
  return {save,clear}
}

// Measurements are optional. Send small batches off the interaction path,
// and discard unfinished views on navigation or when a tab gets hidden.
export function gameTimings(send, device, now = () => performance.now()) {
  let queue = [], timer, active = false, epoch = 0, route
  function flush() {
    clearTimeout(timer)
    timer = null
    if (!queue.length) return
    const samples = queue
    queue = []
    void Promise.resolve().then(()=>send({action:'performance-samples',device,samples})).catch(()=>{})
  }
  function record(key, ms, status, db) {
    if (!active || !Number.isFinite(ms) || ms<0 || ms>maxDuration) return
    queue.push({ key, ms:Math.round(ms), status, ...(db!=null && db<=maxDuration && {db}) })
    if (queue.length>=batchLimit) flush()
    else timer ??= setTimeout(flush,15000)
  }
  function start(key) {
    if (!active || !Object.hasOwn(views,key)) return
    const at = now(), id = epoch
    let done = false
    return () => {
      if (!done && id===epoch) record(key,now()-at,'ok')
      done = true
    }
  }
  return {
    start, flush,
    visible(enabled) {
      active = enabled
      if (!enabled) { epoch++; route=null; flush() }
    },
    navigate(key) { route = {key,finish:start(key)} },
    ready(key) { if (route?.key===key) route.finish?.() },
    hit(key) { record(key,0,'cache') },
    async read(key, fetchData) {
      if (!active || !Object.hasOwn(requests,key)) return fetchData()
      const at = now(), id = epoch
      let db
      try {
        const data = await fetchData(header=>{
          const match = /(?:^|,\s*)legends-db;dur=(\d+)/.exec(header || '')
          if (match) db = Number(match[1])
        })
        if (id===epoch) record(key,now()-at,'ok',db)
        return data
      } catch (e) {
        if (id===epoch && e.name!=='AbortError') record(key,now()-at,'error')
        throw e
      }
    },
  }
}
