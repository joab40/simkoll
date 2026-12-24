import { materials } from '../nova/materials.js'
import { tools } from '../nova/render.js'

// Anchored to the cheek, smile and underside of each drawn jaw before
// applying the user's face adjustments. Long beards have their own contour.
const faces=[
  {lip:[529,232,7],chin:[532,263,7],
    cheek:'M458 211Q472 239 489 244L496 244Q516 272 548 258Q556 255 564 241L578 225',
    edge:'Q572 263 547 281Q540 290 525 287Q479 272 459 234Z',
    long:'Q582 273 552 300L553 295Q540 310 512 303L517 300Q466 287 458 237Z'},
  {lip:[477,166,-12],chin:[476,198,-8],
    cheek:'M411 153Q419 170 432 174C443 206 480 201 500 186Q518 185 537 148',
    edge:'Q536 184 504 207L484 222Q467 232 435 208Q415 193 411 153Z',
    long:'Q539 196 511 220L512 215Q490 242 467 242L471 239Q443 242 425 213L426 219Q411 198 411 153Z'},
  {lip:[527,175,17],chin:[523,209,14],
    cheek:'M458 148Q477 183 496 184Q529 227 555 193Q569 188 580 165',
    edge:'Q577 196 541 222Q527 236 509 225Q466 198 458 171Z',
    long:'Q583 210 553 237L556 230Q540 252 514 249L521 246Q490 244 475 218L476 224Q458 205 458 148Z'},
  {lip:[513,165,10],chin:[515,195,10],
    cheek:'M452 141Q472 176 488 176Q517 212 542 179L554 173L562 158',
    edge:'Q561 185 534 208Q522 223 507 216Q460 196 452 165Z',
    long:'Q565 200 539 223L542 217Q528 239 508 236L513 233Q480 231 466 205L466 210Q453 194 452 141Z'},
  {lip:[595,204,-11],chin:[592,228,-4],
    cheek:'M482 159C497 193 522 202 545 204Q562 204 575 222Q586 236 609 224L612 221',
    edge:'L609 240Q602 259 569 251Q505 231 494 220Q483 209 482 159Z',
    long:'Q618 262 596 277L598 272Q583 282 562 273L567 272Q518 260 500 232L500 237Q483 213 482 159Z'},
]

export function drawBeard(ctx,model){
  const {lip,chin,cheek,edge,long}=faces[model.avatar]
  const profile=model.avatar===4
  const {fill,line,at,gradient}=tools(ctx)
  const [root,shadow,base,light]=materials(model).hair
  const full=model.beard===5,stubble=model.beard===2
  if(stubble||model.beard>=4){
    const jaw=cheek+(full?long:edge)
    const [x,y]=chin
    ctx.save()
    fill(jaw,gradient(x,y-34,x,y+(full?47:23),stubble?[root+'11',root+'52',root+'74']:
      [shadow+'54',base+'ed',shadow,root]),0)
    ctx.clip(new Path2D(jaw))
    // Fine, irregular strokes turn in towards the chin and get longer
    // under the jaw. Keep identical texture on every frame and thumbnail.
    let seed=2417
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    for(let i=1;i<=950;i++){
      const dx=random()*216-137
      const u=x+dx,v=y-71+random()*123
      const length=stubble?1.6+i%3:4+i%5+(full?6:1)
      const shift=-dx*.008*length+Math.sin(i*4)
      const ink=i%7?root+(stubble?'79':'65'):light+(stubble?'54':'81')
      line('M'+u+' '+v+'q'+(shift*.2)+' '+length*.58+' '+shift+' '+length,ink,stubble?.95:1.42)
    }
    ctx.restore()
    if(!stubble)line(jaw,root+'73',1.25)
  }
  if(!stubble){
    at(...lip,()=>{
      if(profile)ctx.scale(.66,.84)
      else if(model.avatar===1)ctx.scale(-1,1)
      const size=full?1.07:model.beard===1?1:.86
      ctx.scale(size,size)
      for(const side of [-1,1]){
        ctx.save()
        ctx.scale(side*(side===1?(profile?.78:.86):1),1)
        fill('M-1 -3C-12 -10 -23 0 -33 7L-29 5L-33 10Q-21 7 -14 4L-16 6Q-3 3 -1 -3Z',
          gradient(0,-6,2,8,[shadow,base,shadow,root]),.96)
        line('M-6 -3Q-10 1 -21 3M-12 -3Q-17 -2 -22 2',light+'90',.95)
        ctx.restore()
      }
    })
  }
  if(model.beard===3||full){
    at(...chin,()=>{
      if(profile)ctx.scale(.76,1)
      if(!full)fill('M-20 1Q-13 8 -6 3L0 4L8 3Q15 7 19 2Q21 27 4 32L6 28L-1 33Q-18 29 -21 15Z',
        gradient(0,0,0,31,[base+'9e',base,shadow,root]),1.2)
      fill('M-10 -2Q-2 2 9 -3Q6 10 1 11L2 8L-2 13Q-7 11 -10 -2Z',shadow+'cb')
      line('M-14 10L-9 22M-9 9L-4 18M12 9L8 19M3 16L1 23',light+'80',1.24)
    })
  }
}
