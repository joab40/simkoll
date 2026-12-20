import { maxInfoImageBytes } from '../shared/coach-info-images.js'

const lifetime = 24 * 60 * 60 * 1000
const maxFiles = 40 // At most 36 MB of JPEG data, including previews.

function transaction(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('simkoll-info-images-v1', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('files').createIndex('savedAt', 'savedAt')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('files', mode)
        tx.onabort = () => reject(tx.error)
        const request = run(tx.objectStore('files'))
        tx.oncomplete = () => resolve(request?.result)
      } catch (error) {
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}

function prune(files, now) {
  const count = files.count()
  count.onsuccess = () => {
    let remaining = count.result
    const scan = files.index('savedAt').openKeyCursor()
    scan.onsuccess = () => {
      const cursor = scan.result
      if (!cursor || (remaining <= maxFiles && cursor.key > now - lifetime)) return
      files.delete(cursor.primaryKey)
      remaining--
      cursor.continue()
    }
  }
}

const database = {
  read: id => transaction('readonly', files => files.get(id)),
  write: (id, record, valid) => transaction('readwrite', files => {
    if (!valid()) return
    files.put(record, id)
    prune(files, Date.now())
  }),
  cleanup: () => transaction('readwrite', files => prune(files, Date.now())),
  clear: () => transaction('readwrite', files => files.clear()),
}

// Keep the session-specific key in memory. Bind the encrypted bytes to both
// the slide and its original insertion time, which never changes on reads.
async function address(encoded, index) {
  const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
  const [key, hash] = await Promise.all([
    crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']),
    crypto.subtle.digest('SHA-256', bytes),
  ])
  return { key, id: btoa(String.fromCharCode(...new Uint8Array(hash))) + '/' + index }
}

const parameters = (iv, id, savedAt) => ({
  name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id + '/' + savedAt),
})

async function readFile(store, { key, id }, now) {
  const record = await store.read(id)
  if (!record) return
  const { savedAt, iv, data } = record
  const age = now() - savedAt
  if (!(age >= 0 && age < lifetime)) return
  const bytes = await crypto.subtle.decrypt(parameters(iv, id, savedAt), key, data)
  return new Blob([bytes], { type: 'image/jpeg' })
}

async function saveFile(store, { key, id }, blob, savedAt, valid) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(parameters(iv, id, savedAt), key, await blob.arrayBuffer())
  if (valid()) await store.write(id, { savedAt, iv, data }, valid)
}

export function createInfoImageCache(store = database, now = Date.now) {
  let generation = 0
  return {
    async load(getKey, index, signal, fetchImage) {
      const encoded = getKey()
      if (!encoded || !globalThis.crypto?.subtle) return fetchImage()
      const start = generation
      const valid = () => generation === start && getKey() === encoded
      let location, timer, cached
      try {
        location = await address(encoded, index)
        // A stalled browser database must not block opening the chat.
        cached = await Promise.race([
          readFile(store, location, now),
          new Promise(resolve => { timer = setTimeout(resolve, 120) }),
        ])
      } catch {
        // Blocked storage or corrupt ciphertext is a cache miss.
      } finally {
        clearTimeout(timer)
      }
      if (signal.aborted || start !== generation) throw new DOMException('Aborted', 'AbortError')
      if (cached && valid()) return cached
      const blob = await fetchImage({ cache: 'no-store' })
      if (location && valid() && !signal.aborted && blob.type === 'image/jpeg' && blob.size > 0 && blob.size <= maxInfoImageBytes) {
        void saveFile(store, location, blob, now(), valid).catch(() => {})
      }
      return blob
    },
    cleanup() { return store.cleanup().catch(() => {}) },
    clear() {
      generation++
      return store.clear().catch(() => {})
    },
  }
}

export const infoImageCache = createInfoImageCache()
