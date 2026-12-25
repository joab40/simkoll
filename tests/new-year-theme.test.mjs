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
  for (const id of ['none', 'snow', 'halloween', 'christmas', 'new-year', 'january']) {
    assert.equal(swimmerThemeFor({ swimmerTheme: id, swimmer: { theme: 'snow' } }), id)
    assert.equal(swimmerThemeFor({ swimmer: { theme: id } }), id)
  }
  assert.match(swimmerThemes['new-year'], /^Nyår/)
  assert.match(swimmerThemes.january, /^Januari/)
  for (const invalid of ['constructor', 'unknown', '__proto__', ['new-year'], undefined]) {
    assert.equal(swimmerThemeFor({ swimmerTheme: invalid }), 'none')
  }
})

test('swimmer and coach use the same decorative banner and motion preferences', () => {
  assert.match(read('src/main.jsx'), /swimmerThemesEnabled && <SeasonalBanner theme=\{swimmerTheme\} animate=\{swimmerEffects\}/)
  assert.match(read('src/coach-admin.jsx'), /<SeasonalBanner preview theme=\{theme\} enabled=\{enabled\} animate=\{effects\}/)
  assert.match(read('src/seasonal-banner.jsx'), /aria-hidden="true"/)
  assert.match(read('src/seasonal-banner.css'), /pointer-events: none/)
  const hook = read('src/use-seasonal-motion.js')
  assert.match(hook, /visible && !document.hidden/)
  assert.match(hook, /observer.disconnect\(\)/)
  assert.match(hook, /removeEventListener\('visibilitychange', update\)/)
})

for (const theme of ['new-year', 'january']) {
  test(`${theme} loads independently with smaller images for phones and optional motion`, () => {
    assert.ok(read('src/seasonal-banner.jsx').includes(`lazy(() => import('./${theme}-scene.jsx')`))
    const scene = read(`src/${theme}-scene.jsx`)
    const css = read(`src/${theme}-scene.css`)
    assert.match(scene, /useSeasonalMotion\(scene, animate\)/)
    assert.match(css, /prefers-reduced-motion: no-preference/)
    assert.doesNotMatch(scene, /setInterval|requestAnimationFrame|apiRequest|fetch\(/)
    for (const source of [scene, css]) {
      const assets = source.match(/\/assets\/[\w-]+\.webp/g)
      assert.equal(assets.length, 2)
      assert.equal(assets.filter(path => path.endsWith('-small.webp')).length, 1)
      for (const path of assets) {
        assert.ok(path.startsWith('/assets/' + theme + '-'))
        assert.equal(readFileSync(new URL('../public' + path, import.meta.url)).toString('ascii', 8, 12), 'WEBP')
      }
    }
  })
}
