import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { startupFiles, summarizeFiles } from '../scripts/startup-files.mjs'

test('startup follows static imports once, including stylesheets but excluding deferred pages', () => {
  const manifest = {
    'index.html': { file: 'entry.js', css: ['main.css'], imports: ['a', 'b'], dynamicImports: ['coach'] },
    a: { file: 'a.js', imports: ['shared'], css: ['main.css'] },
    b: { file: 'b.js', imports: ['shared'] },
    shared: { file: 'shared.js', imports: ['a'], css: ['shared.css'] },
    coach: { file: 'coach.js', css: ['coach.css'] },
  }
  assert.deepEqual(startupFiles(manifest, 'index.html').sort(),
    ['a.js', 'b.js', 'entry.js', 'main.css', 'shared.css', 'shared.js'])
})

test('incomplete manifest fails the health check instead of reporting a smaller package', () => {
  assert.throws(() => startupFiles({ main: { file: 'x.js', imports: ['missing'] } }, 'main'), /missing/)
})

test('startup reports per-file compressed bytes separately for JS and CSS', () => {
  assert.deepEqual(summarizeFiles([
    { name: 'start.js', bytes: 5300, gzip: 740 },
    { name: 'shared.js', bytes: 1100, gzip: 250 },
    { name: 'main.css', bytes: 900, gzip: 150 },
  ]), {
    JS: { count: 2, bytes: 6400, gzip: 990 },
    CSS: { count: 1, bytes: 900, gzip: 150 },
  })
})

test('logout only calls existing state setters and resets training and screen', () => {
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
  const [app, rest] = main.split('  const logout = async () => {')
  const logout = rest.split('\n  }')[0]
  const setters = new Set([...app.matchAll(/\[\w+,\s*(set\w+)\]\s*=\s*useState\(/g)].map(([, name]) => name))
  for (const [, setter] of logout.matchAll(/\b(set[A-Z]\w+)\(/g)) assert.ok(setters.has(setter), setter)
  assert.match(logout, /setTraining\(null\)/)
  assert.match(logout, /setScreen\('home'\)/)
})
