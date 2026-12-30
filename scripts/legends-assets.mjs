// Bundle smaller versions for the game. Keep source art and the full-size
// interactive map intact. Never recompress sprite sheets or avatar masks.
import { readdir, stat, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

async function optimize(name, encode) {
  const path = 'public/' + name
  const original = await stat(path)
  const bytes = await encode(sharp(path)).toBuffer()
  if (bytes.length < original.size) await writeFile('dist/' + name, bytes)
}

for (const name of await readdir('public/swim-legends-clubs')) {
  if (!name.endsWith('.png')) continue
  // Piteå is a wide banner cropped to its left edge by the badge CSS.
  const width = name === 'pitea.png' ? 1200 : 288
  await optimize('swim-legends-clubs/' + name, image =>
    image.resize({width, height:288, fit:'inside', withoutEnlargement:true})
      .png({palette:true, quality:95, effort:6}))
}

for (const name of ['indoor','outdoor','studio','deck','pool']) {
  await optimize('swim-legends-' + name + '.jpg', image =>
    image.jpeg({quality:86, mozjpeg:true}))
}

for (const [source, tile] of [['swim-legends-himlabadet.webp','map'], ['swim-tour/norr.jpg','tour']]) {
  await sharp('public/' + source).resize({width:720, withoutEnlargement:true})
    .webp({quality:81}).toFile('dist/legends-' + tile + '-tile.webp')
}
