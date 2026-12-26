import { capPrints } from '../../../shared/legends-player.js'
import { drawCapPrint } from '../caps.js'
import { tools } from '../nova/render.js'

// Crown and hem follow the tilt and perspective of each cover portrait.
// A single arc crosses the temple just above the ear. The crest has its
// own tangent on the near side and is never mirrored with the head.
const fits=[
  { // Nova
    shell:'M422 204C392 155 404 104 448 83C504 56 575 80 592 142C533 116 483 125 430 206Q426 212 422 204Z',
    rim:'M422 199C478 117 535 109 591 136',
    shine:'M411 159Q409 112 459 90Q490 76 523 83Q482 81 456 99Q428 111 411 159M521 86Q559 89 578 126Q555 93 521 86',
    print:[481,114,-14],top:73,
  },
  { // Leo looks in the opposite direction
    shell:'M395 99C406 44 446 20 488 20C561 20 595 82 565 143Q561 151 556 143C515 75 466 64 395 99Z',
    rim:'M397 93C466 58 518 68 564 140',
    shine:'M402 83Q421 29 486 26Q424 36 402 83M494 29Q565 35 570 99Q559 46 511 37ZM516 33Q547 39 559 64Z',
    print:[503,54,11],top:17,
  },
  { // Lia
    shell:'M424 151C390 99 410 36 473 21C534 6 583 54 596 108C538 64 489 65 432 151Q427 158 424 151Z',
    rim:'M424 146C487 57 538 57 595 102',
    shine:'M414 113Q407 59 469 31Q432 53 425 79ZM448 45Q513 1 567 59Q521 19 467 38ZM532 42Q562 47 577 79Q555 49 532 42',
    print:[480,56,-9],top:17,
  },
  { // Ren
    shell:'M408 137C385 88 409 48 448 34C499 14 552 39 568 91C528 61 474 58 420 140Q416 146 408 137Z',
    rim:'M409 133C465 55 521 53 566 85',
    shine:'M403 114Q405 59 455 39Q480 28 511 36Q474 31 449 49Q416 66 403 114M500 38Q542 40 565 86Q540 46 500 38M521 53Q544 59 552 72Q538 59 521 53',
    print:[466,59,-18],top:24,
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

export function drawRaceCap(ctx,avatar,id,club){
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
      else {
        ctx.translate(avatar===1?9:-6,-1)
        if(avatar===3)ctx.scale(.98,.88)
        else ctx.scale(1.24,id===22?1.01:.99)
      }
    }else if(avatar===4)ctx.scale(id===14?1.55:2,1.58)
    else if(id===3)ctx.scale(2.23,2.35)
    else if(id===13){ctx.translate(0,12);ctx.scale(1.7,1.27)}
    else if(id===14){ctx.translate(avatar===1?7:-5,0);ctx.scale(.95,.83)}
    else ctx.scale(1.34,1.15)
    ctx.translate(-50,-37)
    drawCapPrint(ctx,id,false,club)
  })
  fill(shell,gradient(407,58+top,453,159+top,['#fff4','#fff0','#02102918','#040412aa']))
  at(0,[-6,-7,-6,-5,0][avatar],0,()=>fill(shine,'#ffffffab'))
  line(rim,'#040c285e',avatar===4?3:2)
  if(avatar!==4){
    const light=ctx.createRadialGradient(479,top+18,18,486,top+28,110)
    light.addColorStop(0,'#fff0')
    light.addColorStop(.52,'#06143008')
    light.addColorStop(1,'#03112e66')
    fill(shell,light)
    line(shell,'#03143733',6)
    line(rim,'#fff7',.9)
    // Reflected light follows the stretched lower edge and ends
    // before the temple. Keep the centre clear for printed graphics.
    at(0,top,0,()=>{
      if(avatar===1){ctx.translate(970,0);ctx.scale(-1,1)}
      fill('M396 89Q401 69 415 60L410 68L420 64Q406 76 396 89M403 97L429 84L411 96L414 94L401 110Z','#f1faff30')
      fill('M392 110Q413 81 427 80Q413 87 395 120M417 99Q430 84 445 79L426 93Z','#060c2536')
    })
  }
  ctx.restore()
  line(shell,'#080a18',4)
}
