// Follow static imports only. Vite can share a stylesheet or dependency
// between multiple chunks, but the browser only downloads each URL once.
export function startupFiles(manifest, entry) {
  const visited = new Set()
  const files = new Set()
  function visit(key) {
    if (visited.has(key)) return
    visited.add(key)
    const chunk = manifest[key]
    if (!chunk?.file) throw new Error(`Saknar ${key} i Vites manifest`)
    files.add(chunk.file)
    for (const css of chunk.css || []) files.add(css)
    for (const imported of chunk.imports || []) visit(imported)
  }
  visit(entry)
  return [...files]
}

export function summarizeFiles(files) {
  const totals = {}
  for (const { name, bytes, gzip } of files) {
    const type = name.endsWith('.css') ? 'CSS' : 'JS'
    const total = totals[type] ??= { count: 0, bytes: 0, gzip: 0 }
    total.count++
    total.bytes += bytes
    total.gzip += gzip
  }
  return totals
}
