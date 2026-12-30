// Measure the production entry, including shared chunks, without modifying dist/.
import { readFile, readdir } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'
import { startupFiles, summarizeFiles } from './startup-files.mjs'

const result = await build({ logLevel: 'error', build: { write: false, manifest: true, reportCompressedSize: false } })
const output = new Map(result.output.map(file => [file.fileName, file]))
const manifest = JSON.parse(output.get('.vite/manifest.json').source)
const startup = startupFiles(manifest, 'index.html')
const files = startup.map(name => {
  const file = output.get(name)
  const source = file.type === 'chunk' ? file.code : file.source
  return { name, bytes: Buffer.byteLength(source), gzip: gzipSync(source).length }
})
function moduleIds(files) {
  return files.flatMap(name => Object.keys(output.get(name).modules || {}))
    .map(id => '/' + id.replaceAll('\\', '/').split('?')[0])
}
const modules = moduleIds(startup)
const deferred = [
  'src/coach-view.jsx', 'src/workout-editor.jsx', 'src/legacy-games.jsx',
  'src/swimmer-profile.jsx', 'shared/feature-faq.js', 'src/legends-career.jsx',
  'src/new-year-scene.jsx', 'src/january-scene.jsx',
]
const unexpected = deferred.filter(path => modules.some(id => id.endsWith('/' + path)))
if (modules.some(id => id.includes('/node_modules/three/'))) unexpected.push('three')

// The hall and training menu should not download every playable activity.
for (const [view, deferredViews] of [
  ['career', ['design', 'journey', 'progress', 'relay', 'training', 'shop']],
  ['training', ['quick-turn', 'quick-exchange', 'quick-rhythm', 'shop']],
]) {
  const viewModules = moduleIds(startupFiles(manifest, 'src/legends-' + view + '.jsx'))
  for (const name of deferredViews) {
    const path = 'src/legends-' + name + '.jsx'
    if (viewModules.some(id => id.endsWith('/' + path))) unexpected.push(view + ' → ' + path)
  }
}

const directories = {}
const sourceFiles = []
for (const dir of ['src', 'shared', 'api', 'server', 'scripts', 'tests', 'supabase/migrations']) {
  const stats = directories[dir] = { files: 0, lines: 0 }
  for (const file of await readdir(dir, { recursive: true })) {
    if (!/\.(?:[mc]?jsx?|tsx?|css|sql)$/.test(file)) continue
    const path = dir + '/' + file
    const text = await readFile(path, 'utf8')
    const lines = text.split('\n').length - Number(text.endsWith('\n'))
    stats.files++
    stats.lines += lines
    sourceFiles.push({ path, lines })
  }
}
const largest = sourceFiles.filter(f => !f.path.startsWith('tests/')).sort((a, b) => b.lines - a.lines).slice(0, 8)
const totals = summarizeFiles(files)
const report = { totals, files, unexpected, directories, largest }
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2))
} else {
  console.log('Simkoll · startpaket för produktionsbygget')
  for (const [type, { count, bytes, gzip }] of Object.entries(totals)) {
    console.log(`${type} · ${count} filer · ${(bytes / 1000).toFixed(1)} kB · ${(gzip / 1000).toFixed(1)} kB gzip`)
  }
  console.log('\nKod per katalog')
  for (const [dir, stats] of Object.entries(directories)) {
    console.log(`${dir} · ${stats.files} filer · ${stats.lines} rader`)
  }
  console.log('\nStörsta källfilerna utanför testerna')
  for (const { path, lines } of largest) console.log(String(lines).padStart(6), path)
  if (unexpected.length) console.error('\nOväntade moduler vid start', unexpected)
}
if (unexpected.length) process.exitCode = 1
