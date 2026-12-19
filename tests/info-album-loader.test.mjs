import test from 'node:test'
import assert from 'node:assert/strict'
import { createAlbumLoader } from '../src/info-album-loader.js'

const jpeg = index => new Blob(['image-' + index], { type:'image/jpeg' })
const tick = () => new Promise(resolve => setImmediate(resolve))

function setup(canPrefetch = () => true) {
  const calls = []
  const loader = createAlbumLoader(21, (index, options) => {
    const { promise, resolve, reject } = Promise.withResolvers()
    calls.push({ index, ...options, resolve:() => resolve(jpeg(index)), reject })
    return promise
  }, canPrefetch)
  return { calls, loader, indices:() => calls.map(call => call.index) }
}

test('21 images load only on demand and one slide ahead, including when swiping mid-fetch', async () => {
  const {loader, calls, indices} = setup()
  assert.deepEqual(indices(), [])
  const first = loader.show(0)
  assert.deepEqual(indices(), [0])
  calls[0].resolve()
  await first
  assert.deepEqual(indices(), [0,1])
  assert.equal(calls[1].priority, 'low')
  assert.equal(calls[1].retry, false)
  const second = loader.show(1)
  assert.deepEqual(indices(), [0,1])
  calls[1].resolve()
  assert.equal(await (await second).text(), 'image-1')
  calls[2].resolve()
  await tick()
  assert.deepEqual(indices(), [0,1,2])
  await loader.show(0)
  assert.deepEqual(indices(), [0,1,2])
  assert.ok(calls[2].signal.aborted)
  loader.clear()
})

test('jumping cancels obsolete loads, reverse navigation prefetches backwards and close prevents late work', async () => {
  const {loader, calls, indices} = setup()
  const old = loader.show(0)
  const last = loader.show(20)
  assert.ok(calls[0].signal.aborted)
  calls[0].resolve()
  calls[1].resolve()
  await Promise.all([old, last])
  assert.deepEqual(indices(), [0,20,19])
  const back = loader.show(19)
  calls[2].resolve()
  await back
  assert.deepEqual(indices(), [0,20,19,18])
  loader.clear()
  assert.ok(calls[3].signal.aborted)
  calls[3].resolve()
  await tick()
  const reopen = loader.show(18)
  assert.deepEqual(indices(), [0,20,19,18,18])
  loader.clear()
  calls[4].resolve()
  await reopen
  assert.equal(calls.length, 5)
})

test('no speculative transfers in data saving mode', async () => {
  const {loader, calls, indices} = setup(() => false)
  const current = loader.show(4)
  calls[0].resolve()
  await current
  assert.deepEqual(indices(), [4])
})

test('a failed background load can recover on demand and a failed foreground load can be retried', async () => {
  const {loader, calls, indices} = setup()
  const first = loader.show(0)
  calls[0].resolve()
  await first
  const next = loader.show(1)
  calls[1].reject(new Error('offline'))
  await tick()
  assert.deepEqual(indices(), [0,1,1])
  calls[2].reject(new Error('offline'))
  await assert.rejects(next, /offline/)
  const retry = loader.show(1)
  calls[3].resolve()
  await retry
  assert.deepEqual(indices(), [0,1,1,1,2])
  calls[4].reject(new Error('offline'))
  await tick()
  loader.clear()
})

test('opening thumbnail three warms both directions sequentially and stops there', async () => {
  const {loader, calls, indices} = setup()
  const ready = []
  const current = loader.show(2, (index, blob) => ready.push([index,blob.type]))
  calls[0].resolve()
  await current
  assert.deepEqual(indices(), [2,3])
  calls[1].resolve()
  await tick()
  assert.deepEqual(indices(), [2,3,1])
  calls[2].resolve()
  await tick()
  assert.deepEqual(ready, [[3,'image/jpeg'],[1,'image/jpeg']])
  assert.deepEqual(indices(), [2,3,1])
  loader.clear()
})
