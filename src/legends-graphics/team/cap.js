import { capPrints } from '../../../shared/legends-player.js'
import { drawCapPrint } from '../caps.js'
import { tools } from '../nova/render.js'

// Crown and hem follow the tilt and perspective of each cover portrait.
// A single arc crosses the temple just above the ear. The crest has its
// own tangent on the near side and is never mirrored with the head.
const fits=[
  { // Nova
    shell:'M413 200C378 119 430 60 510 63Q585 66 593 154C556 114 473 118 425 212Z',
    rim:'M418 205C471 110 554 105 593 145',
    shine:'M407 162Q396 81 489 68Q533 62 562 89Q522 61 465 84Q416 102 407 162M512 71Q563 77 582 120Q564 85 512 71',
    print:[490,108,-13],top:57,
  },
  { // Leo looks in the opposite direction
    shell:'M396 110C388 47 434 7 484 7C550 7 598 65 570 133L562 142C516 74 455 65 396 110Z',
    rim:'M396 102C455 56 518 65 568 136',
    shine:'M399 83Q410 25 473 11Q415 31 399 83M426 38Q458 6 512 15Q465 9 426 38M521 18Q565 33 575 101Q565 44 521 18M548 41Q560 51 564 67Z',
    print:[494,51,9],top:0,
  },
  { // Lia
    shell:'M415 143C387 63 433 1 510 5Q585 10 598 120C544 61 482 66 425 154Z',
    rim:'M419 146C481 57 547 53 599 111',
    shine:'M412 108Q402 31 480 13Q539 1 574 43Q533 8 481 22Q425 36 412 108M504 13Q558 14 582 63Q555 23 504 13',
    print:[489,52,-7],top:0,
  },
  { // Ren
    shell:'M406 141C373 71 416 8 487 9C536 8 574 45 572 106C526 62 469 74 415 153Z',
    rim:'M409 145C468 66 526 53 573 98',
    shine:'M401 109Q390 23 474 13Q528 5 557 56Q525 13 473 22Q415 33 401 109M480 16Q530 12 552 54Q526 21 480 16',
    print:[478,55,-11],top:2,
  },
  { // David
    shell:'M421 167C357 69 432 -6 512 10Q585 20 611 95Q526 94 433 180Z',
    rim:'M425 165Q524 79 609 86',
    shine:'M402 114Q391 19 482 11Q526 6 563 32Q487 -1 433 40Q409 62 402 114M488 16Q542 4 569 33Q531 16 488 16M521 38Q560 22 588 57Q553 29 521 38',
    print:[473,85,-21],top:0,
  },
]

// The racing strap passes under the silicone at the temple.
export function clipOutsideCap(ctx,avatar){
  ctx.clip(new Path2D('M0 0H1024V1536H0Z'+fits[avatar].shell),'evenodd')
}

export function drawRaceCap(ctx,avatar,id){
  const {shell,rim,shine,print,top}=fits[avatar]
  const {fill,line,gradient,at}=tools(ctx)
  if(id===8)at(avatar===3?-11:0,top,0,()=>{
    fill('M415 79L402 49L436 45L440 13L477 22L499 0L516 24L553 13L560 46L592 49L582 70Z','#fb6c42',4)
  })
  ctx.save()
  ctx.clip(new Path2D(shell))
  const [x,y,angle]=print
  at(x,y,id===13&&avatar!==4?0:angle,()=>{
    if(capPrints.includes(id)){
      // Keep the main motif on the temple, clear of the lower edge.
      if(avatar===4){ctx.translate(7,-4);ctx.scale(1.86,1.76)}
      else {ctx.translate(avatar===1?14:-10,0);ctx.scale(1.42,1.24)}
    }else if(avatar===4)ctx.scale(id===14?1.55:2,1.58)
    else if(id===3)ctx.scale(2.23,2.35)
    else if(id===13){ctx.translate(0,12);ctx.scale(1.7,1.27)}
    else if(id===14){ctx.translate(-5,-1);ctx.scale(1.14,1.12)}
    else ctx.scale(1.34,1.15)
    ctx.translate(-50,-37)
    drawCapPrint(ctx,id)
  })
  fill(shell,gradient(407,58+top,453,159+top,['#fff4','#fff0','#02102918','#040412aa']))
  fill(shine,'#ffffffab')
  line(rim,'#080b2090',3)
  ctx.restore()
  line(shell,'#080a18',4)
}
