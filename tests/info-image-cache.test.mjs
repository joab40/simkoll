import test from 'node:test'
import assert from 'node:assert/strict'
import { createInfoImageCache } from '../src/info-image-cache.js'
import { createCommunityChannelResource } from '../src/community-channel-resource.js'

const day = 86400000
const key = btoa('a'.repeat(32))
const jpeg = new Blob(['fake-image'], { type:'image/jpeg' })
function harness() {
  const db = new Map()
  const firstWrite = Promise.withResolvers()
  let now = day, hits = 0
  const store = {
    read: async id => db.get(id),
    write: async (id, value) => { db.set(id, value); firstWrite.resolve() },
    clear: async () => db.clear(),
  }
  const cache = createInfoImageCache(store, () => now)
  const fetchImage = async () => { hits++; return jpeg }
  const load = (index = 0, album = key) => cache.load(() => album, index, new AbortController().signal, fetchImage)
  return { db, store, cache, load, saved: firstWrite.promise, hits: () => hits, advance: ms => { now += ms } }
}

test('reuses encrypted JPEG only for the same album, session and index, without renewing expiry', async () => {
  const h = harness()
  await h.load()
  await h.saved
  const [[id, record]] = h.db
  assert.ok(!id.includes(key))
  assert.deepEqual(Object.keys(record).sort(), ['data','iv','savedAt'])
  assert.ok(!Buffer.from(record.data).includes('fake-image'))
  h.advance(day - 1)
  assert.equal(await (await h.load()).text(), 'fake-image')
  assert.equal(h.hits(), 1)
  h.advance(1)
  await h.load()
  await h.load('preview')
  await h.load(1)
  await h.load(0, btoa('b'.repeat(32)))
  await h.load(0, null)
  assert.equal(h.hits(), 6)
})

test('corrupt data, disabled storage and lost access do not return stale images', async () => {
  const h = harness()
  await h.load()
  await h.saved
  const [record] = h.db.values()
  new Uint8Array(record.data)[0] ^= 1
  await h.load()
  assert.equal(h.hits(), 2)
  h.store.read = async () => { throw new Error('storage blocked') }
  h.store.write = async () => { throw new Error('storage full') }
  await h.load()
  assert.equal(h.hits(), 3)
  await assert.rejects(h.cache.load(() => key, 0, new AbortController().signal, async () => { throw new Error('denied') }), /denied/)
})

test('logout clears images and aborts pending local reads', async () => {
  const h = harness()
  await h.load()
  await h.saved
  const pending = h.load()
  await h.cache.clear()
  await assert.rejects(pending, {name:'AbortError'})
  assert.equal(h.db.size, 0)
  assert.equal(h.hits(), 1)
})

test('only a current and successfully loaded channel can supply album keys', async t => {
  t.mock.timers.enable({ apis:['Date'], now:day })
  let error = false
  const channel = createCommunityChannelResource({request:async () => {
    if (error) throw new Error('offline')
    return {openChat:{albumKeys:{album:key}}}
  }, onChange() {} })
  assert.equal(channel.freshData(), null)
  await channel.refresh()
  assert.equal(channel.freshData().openChat.albumKeys.album, key)
  t.mock.timers.tick(35000)
  assert.equal(channel.freshData(), null)
  await channel.refresh()
  assert.ok(channel.freshData())
  error = true
  await assert.rejects(channel.refresh(), /offline/)
  assert.equal(channel.freshData(), null)
  error = false
  await channel.refresh()
  channel.invalidate()
  assert.equal(channel.freshData(), null)
  await channel.refresh()
  channel.dispose()
  assert.equal(channel.freshData(), null)
})
