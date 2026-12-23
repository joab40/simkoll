import { drawRaceCap } from '../team/cap.js'
import { tools } from '../nova/render.js'

// David faces further to the side. The far lens foreshortens almost to a
// sliver and the strap meets the hem of the cap just above the near ear.
export function drawDavidHeadgear(ctx,kit,lens) {
  const {at,fill,gradient}=tools(ctx)
  if(kit.cap)drawRaceCap(ctx,4,kit.cap)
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
