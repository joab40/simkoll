import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { celebrationYear } from '../src/new-year.js'
import { swimmerThemeFor, swimmerThemes } from '../src/swimmer-themes.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('December and January show the same year at Swedish midnight without hard-coded dates', () => {
  const yearAt = timestamp => celebrationYear(new Date(timestamp))
  assert.equal(yearAt('2026-11-30T22:59:59Z'), 2026)
  assert.equal(yearAt('2026-11-30T23:00:00Z'), 2027)
  assert.equal(yearAt('2026-12-31T22:59:59Z'), 2027)
  assert.equal(yearAt('2026-12-31T23:00:00Z'), 2027)
  assert.equal(yearAt('2028-12-31T12:00:00Z'), 2029)
})

test('the theme picker and legacy swimmer preferences resolve the same choices', () => {
  for (const id of ['none', 'snow', 'halloween', 'christmas', 'new-year']) {
    assert.equal(swimmerThemeFor({ swimmerTheme: id, swimmer: { theme: 'snow' } }), id)
    assert.equal(swimmerThemeFor({ swimmer: { theme: id } }), id)
  }
  assert.match(swimmerThemes['new-year'], /^Nyår/)
  for (const invalid of ['constructor', 'unknown', '__proto__', ['new-year'], undefined]) {
    assert.equal(swimmerThemeFor({ swimmerTheme: invalid }), 'none')
  }
})

test('the New Year scene loads on demand and keeps the existing theme and motion switches', () => {
  assert.match(read('src/main.jsx'), /swimmerThemesEnabled && swimmerTheme === 'new-year' && <NewYearBanner animate=\{swimmerEffects\}/)
  assert.match(read('src/new-year-banner.jsx'), /lazy\(\(\) => import\('\.\/new-year-scene.jsx'\)/)
  assert.match(read('src/new-year-scene.css'), /prefers-reduced-motion: no-preference/)
  assert.match(read('src/new-year-theme.css'), /pointer-events: none/)
  const hook = read('src/use-seasonal-motion.js')
  assert.match(hook, /visible && !document.hidden/)
  assert.match(hook, /observer.disconnect\(\)/)
  assert.match(hook, /removeEventListener\('visibilitychange', update\)/)
  assert.doesNotMatch(read('src/new-year-scene.jsx'), /setInterval|requestAnimationFrame|apiRequest|fetch\(/)
})
