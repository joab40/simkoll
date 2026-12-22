import { fittings } from '../leo/render.js'
import { fill, gradient, ink, line, skin } from './ink.js'

// The legs form the planted base for these poolside exercises. Keep the
// printed jammers and feet intact. Extra contours sit under the original ink.
export function legs(c,art,build,kit) {
  const d=build.thighs*12, s=build.calves*10
  if(d>0){
    fill(c,`M352 695Q${297-d*2} 840 341 948L433 943L478 758L548 941L640 945Q${671+d*2} 837 623 690Z`,kit.shorts,5)
  }
  if(s>0){
    fill(c,`M358 1043C${303-s} 1160 ${364-s*3} 1224 347 1342L395 1332L423 1034Z
      M583 1049L620 1332H666C${682+s} 1224 ${695+s*2} 1134 642 1044Z`,skin,5)
  }
  c.drawImage(art,210,688,525,848,210,688,525,848)
}

export function torso(c,pose,kit,print) {
  const {chest:{x,y},arms,build}=pose
  const w=build.width*14
  const left=arms[0].shoulder, right=arms[1].shoulder
  const lx=x-135-w+arms[0].reach*17, rx=x+126+w-arms[1].reach*21
  // The neckline rides the ribcage. Tension lines terminate at the fixed
  // waist instead of lifting the legs with the arms.
  const shape=new Path2D(`M${x-54} ${y-85} Q${x-89} ${y-63} ${left.x} ${left.y-64}
    L${lx-12} ${y+28} C${lx} ${y+96} ${lx+24} 494 382 560
    L386 573L342 701 Q447 731 631 705 L601 561 Q588 544 600 515
    C${rx} 438 ${rx+15} ${y+68} ${rx+15} ${y+25}
    L${right.x} ${right.y-64} Q${x+89} ${y-70} ${x+50} ${y-95}Z`)
  fill(c,shape,kit.shirt,6)
  c.save()
  c.clip(shape)
  if(print){
    c.globalAlpha=.89
    c.drawImage(print,x-210,y-82)
    c.globalAlpha=1
  }
  fill(c,shape,gradient(c,350,380,644,438,'#02083355','#143a8c11','#03092f99'))
  c.save()
  c.translate(x-510,y-332)
  fill(c,'M373 386Q383 414 454 396Q464 416 396 433L384 451Z M473 396Q550 414 618 384Q613 408 554 433L491 418Z','#01042577')
  fill(c,'M402 547Q425 465 463 437Q487 444 414 541L468 507Q455 550 390 572L422 534Z M435 615Q502 539 529 451L549 465L521 518L562 479Q549 566 435 615M544 564L576 449L568 536L594 513L571 557Z','#040b346e')
  fill(c,'M392 510L408 472L438 450L402 525ZM394 551L403 522L414 511Z','#0105264d')
  c.restore()
  fill(c,'M369 657Q483 643 552 533L516 607L433 663L531 630L593 567L563 633L471 689L537 639L431 680Z','#02052566')
  line(c,`M${lx+7} ${y+60} Q${lx+40} 504 390 559L395 569L350 701 M${rx-5} ${y+67}Q577 527 593 554L600 569L622 701`,'#a5c2ffac',6)
  line(c,'M340 683Q465 704 637 681',ink,2.4)
  c.restore()
}

export function collar(c,art,pose,kit) {
  const {chest:{x,y},arms}=pose
  // Draw raglan inserts across the sleeve roots. The upper seam moves with
  // the shoulder blade, independent of the rotation of the sleeve hem.
  for(const {side,shoulder,reach,a} of arms){
    c.save()
    c.translate(x,y)
    c.scale(side,1)
    const u=(shoulder.x-x)*side, v=shoulder.y-y
    const outer=124+pose.build.width*12-14*reach
    const seam=`M38 -83 Q${u-28} ${v-68} ${u+4} ${v-66}
      Q${u-22} ${v-9} ${outer} 66 Q99 82 66 74L19 48L19 -40Z`
    fill(c,seam,kit.shirt)
    fill(c,seam,gradient(c,62,-75,u,40,'#597ad235','#07123940','#03081c61'))
    line(c,`M45 -88Q${u-24} ${v-68} ${u+4} ${v-66}`,ink,5)
    // Each stripe is a single curve, from the collar across the cap to
    // the cuff. Ease its control points behind the neck at full extension.
    const sin=Math.sin(a),cos=Math.cos(a)
    for(const [offset,width] of [[30,11],[48,7]]){
      const k=offset+pose.build.arms*5
      const px=u+cos*k, py=v-sin*k
      const startY=-42-offset*.8
      const bx=u-12-36*reach, by=v-21-offset*.8+reach*30
      line(c,`M48 ${startY}Q${bx-24*(1-reach)} ${by} ${bx} ${by}
        C${bx+34*(1-reach)} ${by-16*reach} ${px} ${py} ${px+sin*45} ${py+cos*45}
        L${px+sin*98} ${py+cos*98}`,kit.trim,width)
    }
    line(c,`M44 -58Q${outer-21} -19 ${outer} 66`,'#010815aa',2.4)
    c.restore()
  }
  // Keep the crest above the print while the rest of the material moves.
  c.drawImage(art,513,338,62,42,x+3,y+6,62,42)
  line(c,`M${x-102} ${y-32} Q${x-138} ${y+10} ${x-106} ${y+83}`,'#d6ecff7a',5)
  c.save()
  c.translate(x-510,y-332)
  fill(c,'M446 251Q428 267 441 286C478 324 585 259 573 241L555 229Z',kit.shirt,5)
  fill(c,'M438 269Q449 317 541 270Q449 325 438 269','#05052270')
  fill(c,'M442 177L454 251L449 261Q448 278 471 282Q530 283 563 241C543 229 547 192 541 149Z',gradient(c,445,177,544,246,'#e8814d',skin,'#ffcb94'),5)
  fill(c,'M445 186L464 240L464 219L481 251L533 189L497 212Z','#b6482b99')
  fill(c,'M457 206L468 256L467 234L482 242L520 203Z','#9f341e5c')
  fill(c,'M461 238L478 277L470 269ZM496 279L524 216L510 265Z','#cf663770')
  line(c,'M538 183Q540 228 557 240','#fff3dc',4)
  c.restore()
}

function eyelid(c,x,y,amount) {
  c.save()
  c.translate(x,y)
  c.rotate(-.16)
  const edge=-17+amount*20
  const arc=`M-19 ${edge}Q0 ${edge-14+amount*20} 19 ${edge}`
  c.clip(new Path2D('M-22 -6Q-4 -28 18 -10Q23 0 18 11Q-2 19 -16 11Z'))
  const shade=gradient(c,0,-18,0,13,'#ed935e','#ffca96','#ffc28d')
  if(amount>.5){
    c.globalAlpha=Math.min(1,(amount-.5)*2.8)
    fill(c,'M-24 18H23V-19H-24Z',shade)
    c.globalAlpha=1
  }
  fill(c,arc+'L25 -25H-28Z',shade)
  const lash=new Path2D(arc+`Q0 ${edge-24+amount*22} -19 ${edge}Z`)
  fill(c,lash,'#351610')
  line(c,arc,'#381b11',1.8)
  c.restore()
}

export function face(c,portrait,pose,kit) {
  const {head,blink}=pose
  c.save()
  c.translate(head.x,head.y)
  c.rotate(head.tilt)
  c.translate(-498,-207)
  // Rigid head pivot at the base of the skull, following the original jaw.
  c.clip(new Path2D('M335 0H620V207H548L541 169Q528 202 492 222Q476 231 459 222L421 198L390 199H335Z'))
  c.drawImage(portrait.base,...fittings[1].face)
  if(blink>0 && (portrait.glass || !kit.position || !kit.goggles)){
    eyelid(c,435,136,blink)
    eyelid(c,499,123,blink)
  }
  if(portrait.glass)c.drawImage(portrait.glass,...fittings[1].face)
  c.restore()
}
