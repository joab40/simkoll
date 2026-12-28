import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nearestCard, watchCarouselEnd } from '../src/swimmer-carousel.js'

test('a partial swipe settles on the nearest whole card, including after overscroll', () => {
  const step = 398 + 16
  const nearest = left => nearestCard(left, step, 3)
  assert.deepEqual([-40, 30, 380, 449, 790, 1050].map(nearest), [0, 0, 1, 1, 2, 2])
})

test('native scrollend waits for the gesture and cleans up on card changes', () => {
  const track = new EventTarget()
  track.onscrollend = null
  let calls = 0
  const stop = watchCarouselEnd(track, () => calls++)
  track.dispatchEvent(new Event('scroll'))
  assert.equal(calls, 0)
  track.dispatchEvent(new Event('scrollend'))
  stop()
  track.dispatchEvent(new Event('scrollend'))
  assert.equal(calls, 1)
})

test('without scrollend, a paused finger and ongoing momentum prevent premature snaps', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const track = new EventTarget()
  let calls = 0
  const stop = watchCarouselEnd(track, () => calls++)
  const touch = (type, touches) => track.dispatchEvent(Object.assign(new Event(type), { touches }))
  touch('touchstart', [{}])
  track.dispatchEvent(new Event('scroll'))
  t.mock.timers.tick(500)
  assert.equal(calls, 0)
  touch('touchend', [])
  t.mock.timers.tick(100)
  track.dispatchEvent(new Event('scroll'))
  t.mock.timers.tick(100)
  assert.equal(calls, 0)
  t.mock.timers.tick(200)
  assert.equal(calls, 1)
  touch('touchstart', [{}])
  touch('touchcancel', [])
  t.mock.timers.tick(300)
  assert.equal(calls, 2)
  track.dispatchEvent(new Event('scroll'))
  stop()
  t.mock.timers.tick(300)
  assert.equal(calls, 2)
})

test('the compact profile keeps its space on inactive slides and its actions on the card', () => {
  const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')
  assert.doesNotMatch(read('swim-legends.css'), /\.swimmer-hero-slide\[inert\][^{]*\{[^}]*contain:\s*size/)
  const source = read('legends-avatar-card.jsx')
  assert.doesNotMatch(source, /sl-profile-skills|scores\.map/)
  assert.match(source, /<Wallet /)
  assert.match(source, /sl-profile-footer/)
  const header = read('swim-legends.jsx').match(/<header className="sl-beta-header">([\s\S]*?)<\/header>/)[1]
  assert.match(header, /BetaFeedback/)
  assert.doesNotMatch(header, /backToGroup|hero-return/)
})
