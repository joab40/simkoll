import { drawCapPrint } from '../caps.js'
import { tools } from '../nova/render.js'

// David faces further to the side. The far lens foreshortens almost to a
// sliver and the strap meets the hem of the cap just above the near ear.
export function drawDavidHeadgear(ctx,kit,lens) {
  const {at,fill,line,gradient}=tools(ctx)
  if(kit.cap){
    const shell='M421 167C357 69 432 -6 512 10Q585 20 611 95Q526 94 433 180Z'
    if(kit.cap===8)fill('M415 79L402 49L436 45L440 13L477 22L499 0L516 24L553 13L560 46L592 49L582 70Z','#fb6c42',4)
    ctx.save()
    ctx.clip(new Path2D(shell))
    at(473,85,-21,()=>{
      ctx.scale(kit.cap===14?1.55:2,1.58)
      ctx.translate(-50,-37)
      drawCapPrint(ctx,kit.cap)
    })
    fill(shell,gradient(407,58,453,159,['#fff4','#fff0','#02102918','#040412aa']))
    fill('M402 114Q391 19 482 11Q526 6 563 32Q487 -1 433 40Q409 62 402 114M488 16Q542 4 569 33Q531 16 488 16M521 38Q560 22 588 57Q553 29 521 38','#ffffffab')
    line('M425 165Q524 79 609 86','#080b2090',3)
    ctx.restore()
    line(shell,'#080a18',4)
  }
  if(!lens)return
  at(0,kit.position?0:-51,0,()=>{
    const glass=gradient(535,134,586,149,kit.goggles===4?
      ['#042369','#00bdde','#078550','#93fdf3','#006dff','#091482']:lens)
    fill(kit.position?'M452 141L464 129L543 136L538 154Z':'M416 164L425 147L539 133L538 149Z','#f0f3ff',3)
    fill('M574 144L604 137L608 145L574 157Z','#f4faff',3)
    fill('M527 138Q531 132 578 135Q594 136 586 155Q581 171 562 169L529 154ZM603 140Q615 123 621 135L615 156Q608 167 602 151Z','#d4e4ff',4)
    fill('M532 139L575 138Q589 138 582 156Q574 172 552 162L530 152Z',glass,2)
    fill('M606 142L619 134L613 155Q609 160 604 152Z',glass,2)
    fill('M535 137L578 137L582 141L539 141ZM552 141L556 140L549 157L546 156ZM564 140H571L561 165L557 163ZM614 135H617L610 151Z','#ffffffab')
  })
}
