import { clubColors } from '../../../shared/legends-outfit.js'
import { presets } from '../../../shared/legends-player.js'
import { techSuit } from '../../../shared/legends-tech-suits.js'
import { printTech } from '../tech-fabric.js'
import { eyes, hair, skin, skinTones } from '../materials.js'

const region={x:192,y:0,width:624,height:1536}

// Material zones are in the 1024 × 1536 pose's texture coordinates.
// Classify once on load. The shading, seams, crest and line art belong to
// this pose, while the chosen colours are independent of the illustration.
export function fabricAt(x,y,r,g,b) {
  if (y<228 || y>=967 || x<278 || x>=755 || (x>=510 && x<=578 && y>=335 && y<=383)) return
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
      // On very dark fabrics keep the reflected light instead of clipping to white.
      const highlight = midpoint<50 ? Math.max(0,light-midpoint)/(255-midpoint) : Math.max(0,t-1)*.42
      values[3*light+channel] = target*shade + highlight*(255-target)
    }
  }
  return values
}

// Screen prints are applied only to the two fabric zones, so that the
// hands, emblem, piping and shadows stay in front of every pattern.
function printMask(pattern,texture,avatar) {
  const sheet=document.createElement('canvas')
  sheet.width=texture.width
  sheet.height=texture.height
  const ctx=sheet.getContext('2d')
  ctx.translate(-region.x,-region.y)
  ctx.fillStyle='white'
  drawFabricPattern(ctx,pattern,avatar)
  return ctx.getImageData(0,0,sheet.width,sheet.height).data
}

export function drawFabricPattern(ctx,pattern,avatar=1) {
  const suit=techSuit(pattern)
  if(suit)return printTech(ctx,suit,avatar)
  ctx.save()
  switch (pattern) {
    case 'aurora':
      for(const y of [0,328]){
        ctx.save()
        ctx.translate(0,y)
        ctx.fill(new Path2D('M318 588Q381 606 471 492L453 529Q568 373 683 392Q576 394 440 578L447 550Q375 623 318 612Z M366 635Q440 626 548 475Q448 644 366 635Z M540 526L548 550L571 559L548 566L540 592L532 566L509 559L532 550Z M577 495L581 506L592 511L581 515L577 528L573 515L562 511L573 506Z'))
        ctx.globalAlpha=.44
        ctx.fill(new Path2D('M312 526Q383 518 484 424L462 461Q562 361 679 343Q560 382 420 535L431 509Q361 579 312 568Z M511 635L686 490L531 651Z'))
        ctx.restore()
      }
      break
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
    case 'graphite':
      ctx.strokeStyle=ctx.fillStyle
      ctx.lineWidth=5
      for(let y=330;y<1200;y+=68){
        ctx.stroke(new Path2D('M212 '+y+'l333 -135 -170 127 352 -124'))
      }
      break
    case 'prism':
      for(let y=276;y<1000;y+=64)for(let x=256;x<768;x+=56){
        ctx.globalAlpha=.12+.63*Math.abs(Math.sin(x*y))
        ctx.fill(new Path2D('M'+x+' '+y+'l53 24 -25 36Z'))
      }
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
  ctx.restore()
}

export function davidGarment(x,y,r,g,b) {
  if(y<646 || y>1005 || x<338 || x>680 || r>g+5 || b<10)return
  if(g>92 && g>b*.62 && b>r+55)return 'trim'
  if(b>r+34 && b>g+18)return 'panels'
  if(b<100 && b>=r-3)return 'shorts'
}

// Each illustration has different seams, piping, iris positions and base dyes.
// Keep the original ink, highlights and national patches out of the dye masks.
export function teamFabricAt(id,x,y,r,g,b) {
  if(id===4){
    const part=davidGarment(x,y,r,g,b)
    return part==='panels'?'shirt':part
  }
  if(id===1)return fabricAt(x,y,r,g,b)
  if(id===0) {
    if(y<310 || y>991 || x<338 || x>680 || (x>534 && x<608 && y>394 && y<446))return
    if(b>r+15 && g>109 && g>b*.64)return 'trim'
    if(b>r+14 && b>g+6)return y<660?'shirt':'shorts'
  }
  if(id===2) {
    if(y<258 || y>962 || x<327 || x>692 || (x>505 && x<583 && y>335 && y<385))return
    if(r>170 && b>g+6 && g>62)return 'trim'
    if(r>g+15 && b>g+4 && r>b+10)return y<585?'shirt':'shorts'
  }
  if(id===3) {
    if(y<213 || y>983 || (x>558 && x<629 && y>342 && y<395))return
    const top=y<742-.00052*(x-507)**2
    if(top && r>g*1.7 && r>40 && (y>305 || x<450 || x>528))return 'trim'
    if(b>r-8 && b>=g-6 && (b>66 || (!top && b>r+9)))return top?'shirt':'shorts'
  }
}

export const irises=[[[496,189],[564,196]],[[440,136],[502,123]],[[503,128],[567,146]],[[488,123],[545,133]],[[567,143,6.1,7.2],[606,144,3.3,5.3]]]
const brightness=[
  {shirt:94,shorts:94,trim:230,skin:230,hairColor:56,eyes:144},
  {shirt:125,shorts:222,trim:252,skin:255,hairColor:220,eyes:115},
  {shirt:172,shorts:172,trim:243,skin:255,hairColor:108,eyes:144},
  {shirt:240,shorts:65,trim:216,skin:255,hairColor:63,eyes:124},
  {shirt:144,shorts:34,trim:225,skin:202,hairColor:56,eyes:118},
]
// Key colours of David's illustrated chest, from the deepest crease to
// the narrow highlight. His articulated skin uses the same dye ramp as
// the torso texture, including the unmodified colours of the original.
const davidBase=['#130a08','#4d2717','#683417','#904f26','#c57339','#cf7c42','#e8a26c','#ffe9d5']
export function davidTones(index){
  if(index===presets[4].skin)return davidBase
  const dye=ramp(skin[index][1],brightness[4].skin)
  return davidBase.map((color,i)=>{
    if(i===0||i===7)return color
    const offset=3*parseInt(color.slice(1,3),16)
    return '#'+Array.from(dye.subarray(offset,offset+3),v=>v.toString(16).padStart(2,'0')).join('')
  })
}

// The ear shadows and the upper eyebrow in Leo's portrait have copper
// midtones too. Keep those out of the dye mask even when the cap is off.
function leoLocks(x,y) {
  if(x<407)return y<141
  if(x>535)return y<116 || (x>572 && y<149)
  return y<(x>465 ? 82 : 104-.17*(x-390))
}
export function detailAt(id,x,y,r,g,b) {
  if(y<222 && irises[id].some(([u,v,rx=10.7,ry=12.6])=>((x-u)/rx)**2+((y-v)/ry)**2<1) && r<192 && Math.max(r,g)>48)return 'eyes'
  const locks = id===4 ? (y<84 || (x<531 && y<136)) && r<94 && g>r-24 :
    id===0 ? (y<285 && (x<455 || y<103 || (x>577 && y<158)) && r<173 && r-g<56) :
    id===1 ? leoLocks(x,y) && r>g+12 && g>b+20 && (y<64 || b<78) :
    id===2 ? y<391 && (x<456 || (y<55 || x>592) && y<223) && r<196 && g<114 && b<90 && (y<260||x<461) :
    y<198 && (x<455 || y<100 || x>557) && b>g && b>r-5 && b<187
  if(locks && Math.max(r,g,b)>28)return 'hairColor'
  if(r>g+22 && g>b+8 && r>85 && (id!==3 || y<310 || y>950))return 'skin'
}

// On these two illustrations red is saturated across most of the legs.
// The green channel retains the original calf, knee and toe shading.
const legRamps=skinTones.map(colors=>{
  const stops=[0,48,82,121,154,180,212,255]
  const table=new Uint8ClampedArray(256*3)
  const rgb=colors.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)))
  for(let i=1;i<stops.length;i++)for(let g=stops[i-1];g<=stops[i];g++){
    const t=(g-stops[i-1])/(stops[i]-stops[i-1])
    for(let n=0;n<3;n++)table[3*g+n]=rgb[i-1][n]*(1-t)+rgb[i][n]*t
  }
  return table
})

// Lazily make one reusable texture per swimmer, shared between portrait and
// full-body crops. No copies of the large bitmaps are stored on the account.
export function createJersey(image,id=1) {
  const [shirt,shorts,trim]=clubColors[id]
  const preset=presets[id]
  const original={shirt,shorts,trim,pattern:'plain',skin:skin[preset.skin][1],eyes:eyes[preset.eyes],hairColor:hair[preset.hairColor][1]}
  const legs=id===1||id===3
  const levels=legs?{...brightness[id],legs:255}:brightness[id]
  const dye=createDyedTexture(image,original,levels,(x,y,r,g,b)=>{
    if(legs && y>=(id===1?963:974) && r>84 && r>g && g>b)return 'legs'
    return teamFabricAt(id,x,y,r,g,b) || detailAt(id,x,y,r,g,b)
  },id)
  return (kit,model=preset)=>dye({...kit,skin:skin[model.skin][1],eyes:eyes[model.eyes],
    legs:model.skin!==preset.skin || (id===1&&model.suit<2)?model.skin:undefined,
    hairColor:hair[model.hairColor][1],hairFinish:model.hairFinish||0})
}

export function createDyedTexture(image,original,levels,zoneAt,avatar) {
  const canvas=document.createElement('canvas')
  canvas.width=image.naturalWidth
  canvas.height=image.naturalHeight
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0)
  const texture=ctx.getImageData(region.x,region.y,region.width,region.height)
  const pixels=texture.data
  const source=pixels.slice()
  const zones=Object.fromEntries(Object.keys(levels).map(part=>[part,[]]))
  for(let y=0;y<texture.height;y++)for(let x=0;x<texture.width;x++){
    const i=(y*texture.width+x)*4
    if(source[i+3]<120)continue
    const u=x+region.x,r=source[i],g=source[i+1],b=source[i+2]
    const part=zoneAt(u,y,r,g,b)
    if(part)zones[part].push(i)
  }
  let last=original,mask
  return next=>{
    const changed=next.pattern!==last.pattern
    if(changed)mask=next.pattern==='plain'?null:printMask(next.pattern,texture,avatar)
    const printed=techSuit(next.pattern)
    let redraw=false
    for(const [part,indices] of Object.entries(zones)){
      const cloth=part==='shirt'||part==='shorts'
      const locks=part==='hairColor'
      if(!(locks&&last.hairFinish!==next.hairFinish) && last[part]===next[part] && !(cloth && (changed || (mask && last.trim!==next.trim))))continue
      redraw=true
      const midpoint=levels[part]
      const table=next[part]===original[part]?null:part==='legs'?legRamps[next.legs]:ramp(next[part],midpoint)
      // Tint the original line art in place, keeping the same cut when a
      // swimmer adds highlights to a base character's illustrated hair.
      const finish=locks&&next.hairFinish
      const print=mask && cloth?ramp(next.trim,midpoint):null
      for(const i of indices){
        const sample=3*(part==='legs'?source[i+1]:Math.max(source[i],source[i+1],source[i+2]))
        const shine=finish?Math.min(1,sample/(midpoint*3)):0
        const alpha=print?mask[i+3]/255*.9:0
        for(let n=0;n<3;n++){
          const color=table ? table[sample+n] : source[i+n]
          if(finish===2)pixels[i+n]=color*(.38+.62*shine**3)
          else if(finish)pixels[i+n]=color+(255-color)*(finish===1?.44*shine**6:.35*shine)
          else if(printed&&alpha){
            const light=sample/(3*midpoint)
            const dye=mask[i+n]*Math.min(1,light)+Math.max(0,light-1)*(midpoint<60?24:60)
            pixels[i+n]=color*(1-alpha)+dye*alpha
          }else pixels[i+n]=alpha?color*(1-alpha)+print[sample+n]*alpha:color
        }
      }
    }
    if(redraw)ctx.putImageData(texture,region.x,region.y)
    last=next
    return canvas
  }
}
