import { createHash } from 'node:crypto'

// Stable filenames satisfy the existing level/UUID.webp library format. Only
// these six filenames resolve locally. Uploaded art still uses Supabase.
const collection = [
  ['background', 'aurora', 'norrsken', 'Rosa norrsken', 'e23e9fea-9775-46fa-a992-5239a3e586ef'],
  ['background', 'pool', 'bassang', 'Kvällsbad', '302dd959-d380-40e4-92f6-fc8659119b76'],
  ['background', 'glacier', 'kristall', 'Kristallnatt', 'd52c1636-f1ea-427f-94e3-7ac1c0cfd718'],
  ['emblem', 'glacier', 'pink-star', 'Pink Star', '7957151a-958e-40be-9245-cf29bdcf12af'],
  ['emblem', 'pool', 'simvag', 'Simvåg', 'ee626b49-b72c-4564-9557-f0a1a0742417'],
  ['emblem', 'champion', 'roseguld', 'Roséguld', '5fee2b17-0d9c-438a-ace3-19d6b7b3d39c'],
].map(([kind, style, file, label, id]) => ({ kind, style, url:'/pink-star/' + file + '.webp', label, filename:id + '.webp' }))

export function pinkStarAsset(path) {
  const match = typeof path === 'string' && /^\d+\/([^/]+)$/.exec(path)
  return match ? collection.find(item => item.filename === match[1]) : undefined
}

// A background is shared. Each emblem belongs to a specific level and
// emoji revision. Repeat saves must always reference the same row.
export function pinkStarRows(level) {
  if (!/pink[\s-]*star/i.test(level.name)) return []
  return collection.map(({kind, style, filename}) => {
    const shared = kind === 'background'
    const scope = shared ? 'shared' : level.id + ':' + level.emoji
    const hex = createHash('sha256').update('simkoll:' + filename + ':' + scope).digest('hex')
    const id = [hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-')
    return {
      id, kind, style, level_id:shared ? null : level.id, source_emoji:shared ? '💎' : level.emoji,
      storage_path:(shared ? 0 : level.id) + '/' + filename, status:'ready',
    }
  })
}
