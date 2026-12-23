import { collarGoggles } from '../../../shared/legends-outfit.js'
import { drawNeckGoggles } from '../team/goggles.js'
import { clubLegs, clubTorso } from './club-wear.js'
import { jacket } from './jacket.js'
import { wearsJammers } from '../portrait.js'
import { flag, top } from '../nova/kit.js'
import { fill, gradient, ink, line } from './ink.js'

// Mask out the original hands, even when they extend below the waist.
// The knees and ankles stay planted in the illustration's coordinate space.
const bases=[
  ['M320 686L487 686L493 606H606L667 804V970H766V1540H221V1020H318Z',385,594,978],
  ['M220 682H802V1540H220Z',390,595,962],
  ['M280 572H730V1540H234Z',406,600,948],
  ['M270 728H737V1540H245Z',409,587,965],
  ['M370 645H652L687 824V1010H785V1540H228V1010H338Z',403,583,995],
]

// Register the two thigh and calf contours independently between the hip,
// knee and ankle. The resulting material is cached until the build changes.
export function legLayer(sheet,build,model,skin,kit) {
  const [cut,left,right,hem]=bases[model.avatar]
  const layer=document.createElement('canvas')
  layer.width=1024
  layer.height=1540
  const c=layer.getContext('2d')
  c.save()
  c.clip(new Path2D(cut))
  c.drawImage(sheet,0,0)
  c.restore()
  c.globalCompositeOperation='source-atop'
  for(const [x,side] of [[left,-1],[right,1]]){
    c.save()
    c.translate(x,hem)
    c.scale(side,1)
    if(!kit.clubBottom && model.suit===1){
      fill(c,'M-86 -97Q0 -88 97 -103V20L-86 15Z',gradient(c,-60,0,66,0,skin.deep,skin.light,skin.mid,skin.shadow))
      fill(c,'M-68 -92L-19 -83L-45 -63L-34 -8Z',skin.deep+'88')
      line(c,'M-86 -97Q0 -88 97 -103',ink,6)
    }
    const seams=['','M34 -202L20 -113M46 -205L33 -113','M-30 -192Q20 -178 58 -138M-37 -181Q20 -167 55 -127','M50 -209L42 -116']
    if(!kit.clubBottom && model.raceSuit)line(c,seams[model.raceSuit],kit.trim,6)
    c.restore()
  }
  if(kit.clubBottom)clubLegs(c,kit.clubBottom,model.avatar,hem,skin)
  if(!build.thighs && !build.calves)return layer
  const base=document.createElement('canvas')
  base.width=layer.width
  base.height=layer.height
  const ctx=base.getContext('2d')
  const axis=[528,482,517,505,512][model.avatar]
  const hip=hem-216,ankle=hem+344
  ctx.drawImage(layer,0,0,1024,hip,0,0,1024,hip)
  ctx.drawImage(layer,0,ankle,1024,1540-ankle,0,ankle,1024,1540-ankle)
  for(let y=hip;y<ankle;y+=4){
    const thigh=y<hem
    const u=thigh?(y-hip)/216:(y-hem)/344
    const radius=(thigh?build.thighs*11:build.calves*8)*Math.sin(Math.PI*u)**2
    for(const side of [-1,1]){
      const x=axis+(side===1?0:-256)
      ctx.drawImage(layer,x,y,256,4,x-(side===1?0:radius),y,256+radius,4)
    }
  }
  return base
}

// Render the centre panel of David's chest and Ren's jacket as rigid artwork.
// The moving side panels bridge to the fixed waistband below.
function centre(c,sheet,pose,art,kit){
  const david=art.model.avatar===4
  const {x,y}=pose.offset
  const {mid,shadow}=art.skin
  const band=david?
    `M${402+x} ${526+y}L${613+x} ${525+y}Q${627+x} 605 630 657Q529 685 404 653L${405+x} 588Z`:
    `M${405+x} ${484+y}H${603+x}L643 729Q510 738 379 728Z`
  if(david){
    fill(c,band,gradient(c,395,570,645,570,shadow,mid,mid,mid,shadow))
    line(c,band,art.skin.ink,4)
  }else fill(c,band,kit.shirt,5)
  c.save()
  c.translate(x,y)
  const cut=david?
    'M347 298L384 255L433 217L441 176L468 183L497 225L544 251L568 245L646 287Q667 327 666 410L653 456L639 487L628 523L634 580L622 643Q501 689 406 644L394 595L394 559Q356 520 358 490L372 426Q420 353 347 298Z':
    'M402 265L407 218L446 190L450 168L492 213L518 220L550 200L589 237L570 269L633 294L648 363L632 454L620 544L633 635L650 740H364L384 653L392 567L366 450L365 352L356 305Z'
  c.clip(new Path2D(cut))
  c.drawImage(sheet,0,0)
  c.restore()
  if(david){
    c.save()
    c.translate(x,y)
    c.globalCompositeOperation='source-atop'
    fill(c,'M376 402Q391 388 412 360Q395 386 387 414L367 431ZM653 364Q675 388 666 421L658 443Q665 386 653 364Z',art.skin.deep+'90')
    line(c,'M394 388Q383 410 374 428M661 388Q667 411 653 437',art.skin.ink+'c4',3.3)
    c.restore()
  }
}

function raceTop(c,pose,art,kit,print){
  const {x,y}=pose.offset
  const nova=art.model.avatar===0
  const [cx,cy]=nova?[518,385]:[502,330]
  const path=new Path2D(`M${cx-90+x} ${cy-65+y}q91 63 139 5q69 61 78 114
    C${cx+127+x} ${cy+112+y} ${cx+65+x} 515 616 582L643 674Q530 717 381 684
    L419 587Q431 556 ${cx-117+x} ${cy+84+y}q79 -71 27 -149Z`)
  fill(c,path,kit.shirt,5)
  c.save()
  c.clip(path)
  fill(c,path,gradient(c,392,377,643,476,'#070d3d8a','#ffffff14','#0610245c','#060a21aa'))
  if(print)c.drawImage(print,296+x,250+y)
  fill(c,`M${cx-125+x} ${cy+35+y}q50 55 123 26q73 34 134 -20l-24 48q-49 14 -104 5q-60 -14 -103 5Z`,'#080f353e')
  line(c,`M${cx-116+x} ${cy+72+y}Q486 520 496 685M${cx+130+x} ${cy+50+y}Q575 552 629 636`,kit.trim,nova?13:6)
  line(c,`M${cx-96+x} ${cy-68+y}q60 85 -30 154M${cx-96+x} ${cy-65+y}q91 68 152 6`,kit.trim,7)
  c.restore()
  c.save()
  c.translate(cx+x+(nova?-11:13),cy+y+8)
  c.scale(2.84,2.84)
  flag(art)
  c.restore()
}

export function trunk(c,sheet,pose,art,kit,print){
  const {model,skin}=art
  const {x,y}=pose.chest
  const {x:hx,y:hy}=pose.head
  const neck=`M${hx-54} ${hy-41}L${hx+41} ${hy-42}Q${hx+30} ${hy+51} ${x+72} ${y-50}
    Q${x+39} ${y-16} ${x} ${y+15}Q${x-40} ${y-35} ${x-76} ${y-57}Q${hx-42} ${hy+48} ${hx-54} ${hy-41}Z`
  fill(c,neck,gradient(c,hx-53,hy,hx+51,hy+69,skin.deep,skin.mid,skin.light))
  line(c,`M${hx-54} ${hy-41}Q${hx-42} ${hy+48} ${x-58} ${y-66}M${hx+41} ${hy-42}Q${hx+30} ${hy+51} ${x+72} ${y-50}`,ink,5)
  fill(c,`M${hx-43} ${hy-7}l69 8l-29 54l-14 -24l-4 12Z`,skin.deep+'a6')
  if(kit.clubTop){
    clubTorso(c,pose,model,kit.clubTop)
    if(collarGoggles(model) && model.goggles && !model.position)drawNeckGoggles(c,model.goggles,x,y)
    return
  }
  // Expose the waistband when a swimmer removes a shirt or a jacket.
  if((model.avatar===1 || model.avatar===3) && model.suit!==3){
    const y=model.avatar===3?741:716
    fill(c,`M${381+pose.offset.x} 627H${608+pose.offset.x}L639 ${y}Q487 ${y+15} 357 ${y}Z`,kit.shorts,5)
  }
  if((model.avatar===4 && model.suit===0)||(model.avatar===3 && model.suit===3)){
    centre(c,sheet,pose,art,kit)
  }else if(model.suit===0 && wearsJammers(model)){
    const waist=model.avatar===3?739:712
    const chest=`M${x-123} ${y-38}Q${x-56} ${y-67} ${x} ${y-43}Q${x+84} ${y-64} ${x+122} ${y-31}
      Q${x+140} ${y+60} ${x+96} ${y+165}L625 ${waist-30}Q500 ${waist-7} 369 ${waist-29}L${x-108} ${y+156}Z`
    fill(c,chest,gradient(c,x-128,y,x+114,y+22,skin.shadow,skin.mid,skin.light,skin.mid,skin.shadow))
    line(c,`M${x-122} ${y+87}Q${x-104} ${y+197} 369 ${waist-29}M${x+125} ${y+75}Q${x+91} ${y+195} 625 ${waist-30}`,ink,5)
    c.save()
    c.translate(x,y)
    fill(c,'M-119 60Q-64 92 -8 75Q42 95 118 63L104 99L46 110L20 99L-1 110L-36 93L-100 127Z',skin.shadow+'66')
    fill(c,'M-110 110L-46 141L-87 134L-39 212L-86 178ZM104 120L70 155L80 146L47 216L93 173ZM-31 94L-13 144L-25 168L-6 202L-18 159L1 142Z',skin.shadow+'88')
    line(c,'M-112 52Q-58 103 -8 75M5 74Q68 105 109 57M-92 -18L-21 -10M22 -13L81 -25M-11 236L-4 237',skin.deep+'a6',5)
    c.restore()
    line(c,`M369 ${waist-29}Q500 ${waist-7} 625 ${waist-30}`,ink,6)
  }else if(model.suit===3){
    jacket(c,pose,art,kit,print)
  }else if(model.suit===2){
    c.save()
    c.translate(x,y)
    // Garment width follows the rib cage, independently of shoulder span.
    const chestWidth=[108,120,112,123,136][model.avatar]
    c.scale((chestWidth+pose.build.width*12)/41,(754-y)/130)
    c.translate(0,-115)
    top(art,pose)
    c.restore()
  }else raceTop(c,pose,art,kit,print)
  if(model.suit===3 && model.goggles && !model.position){
    drawNeckGoggles(c,model.goggles,x,y)
  }
}
