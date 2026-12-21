import { original } from './kit.js'

const region={x:278,y:228,width:477,height:739}

// Material zones are in the 1024 × 1536 pose's texture coordinates.
// Classify once on load. The shading, seams, crest and line art belong to
// this pose, while the chosen colours are independent of the illustration.
export function fabricAt(x,y,r,g,b) {
  if (y<region.y || y>=region.y+region.height || x<region.x || x>=region.x+region.width || (x>=510 && x<=578 && y>=335 && y<=383)) return
  const top = y < 715 - .014*(x-473) - .00044*(x-473)**2
  // The shirt's shoulder stripes and the piping on the legs share a colour.
  if (r>106 && b>=r-5 && g>105 && (!top || (y<446 && (x<448 || x>544)))) return 'trim'
  if (b>r+15 && b>g+8) return top ? 'shirt' : 'shorts'
}

function ramp(hex,midpoint) {
  const values = new Uint8ClampedArray(256*3)
  for (let channel=0;channel<3;channel++) {
    const target = parseInt(hex.slice(1+channel*2,3+channel*2),16)
    for (let light=0;light<256;light++) {
      const t = light/midpoint
      const shade = Math.min(1,t) * Math.min(1,t*1.65)
      values[3*light+channel] = target*shade + Math.max(0,t-1)*(255-target)*.42
    }
  }
  return values
}

// Screen prints are applied only to the two fabric zones, so that the
// hands, emblem, piping and shadows stay in front of every pattern.
function printMask(pattern,texture) {
  const sheet=document.createElement('canvas')
  sheet.width=texture.width
  sheet.height=texture.height
  const ctx=sheet.getContext('2d')
  ctx.translate(-region.x,-region.y)
  ctx.fillStyle='white'
  switch (pattern) {
    case 'wave':
      ctx.fill(new Path2D(
        'M338 566C444 551 475 422 583 429Q622 432 653 467Q614 443 581 460L602 464Q569 469 550 490Q540 460 570 448C493 457 469 568 338 591Z'+
        'M334 607Q436 590 517 496Q461 589 356 627Z M469 574Q576 474 632 496Q574 505 469 574Z'+
        'M478 930C541 913 588 805 639 822Q570 845 535 918Q576 849 660 857C592 871 569 943 478 951Z'))
      break
    case 'bolt':
      ctx.fill(new Path2D(
        'M657 352L502 498L565 475L370 672L464 538L408 553Z M346 566L480 451L397 543Z M550 551L620 483L608 501Z'+
        'M307 918L405 822L382 882L458 834L352 967L385 899L354 926L371 874Z M659 749L575 839L605 823L552 918L652 790L615 810Z'))
      break
    case 'pixel':
      for(let y=382;y<970;y+=18) {
        for(let x=318;x<655;x+=18) {
          const edge = (y<710?632:970) - (x-320)*.45
          const size = Math.min(16, 11 - Math.abs(y-edge)/11 + 6*Math.sin(x*11+y*7))
          if (size>2) ctx.fillRect(x-size/2,y-size/2,size,size)
        }
      }
      break
  }
  return ctx.getImageData(0,0,sheet.width,sheet.height).data
}

export function createJersey(image) {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0)
  const texture = ctx.getImageData(region.x,region.y,region.width,region.height)
  const pixels = texture.data
  const source = pixels.slice()
  const zones = {shirt:[], shorts:[], trim:[]}
  for (let y=0;y<texture.height;y++) {
    for (let x=0;x<texture.width;x++) {
      const i = (y*texture.width+x)*4
      if (source[i+3]<120) continue
      const part = fabricAt(x+region.x,y+region.y,source[i],source[i+1],source[i+2])
      if (part) zones[part].push(i)
    }
  }
  let last = original
  let mask
  return kit => {
    const changed = kit.pattern!==last.pattern
    if (changed) mask=kit.pattern===original.pattern ? null : printMask(kit.pattern,texture)
    const printChanged = changed || (mask && last.trim!==kit.trim)
    let redraw = false
    for (const [part,indices] of Object.entries(zones)) {
      if (last[part]===kit[part] && !printChanged) continue
      redraw = true
      const midpoint={shirt:125,shorts:222,trim:252}[part]
      const table = kit[part]===original[part] ? null : ramp(kit[part],midpoint)
      const print = mask && part!=='trim' ? ramp(kit.trim,midpoint) : null
      for (const i of indices) {
        const sample = 3*source[i+2]
        const alpha = print ? mask[i+3]/255*.9 : 0
        for (let n=0;n<3;n++) {
          const color = table ? table[sample+n] : source[i+n]
          pixels[i+n] = alpha ? color*(1-alpha)+print[sample+n]*alpha : color
        }
      }
    }
    if (redraw) ctx.putImageData(texture,region.x,region.y)
    last = kit
    return canvas
  }
}