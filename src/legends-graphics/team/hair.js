import { drawHair } from '../nova/hair.js'
import { materials } from '../nova/materials.js'
import { tools } from '../nova/render.js'

// Registration at the ear line in the original 1024 × 1536 illustrations.
// A negative X scale turns the haircut with Leo's three-quarter view.
const temples=[
  [510,177,6,2.65,3.04],
  [482,116,-9,-2.58,2.23],
  [509,121,13,2.5,2.17],
  [495,120,7,2.56,2.28],
  [519,143,-2,2.83,2.61],
]

// Preserve the original ear and brow shapes in front of the sideburns.
const ears=[
  'M458 205Q433 164 424 202Q422 230 457 239Z',
  'M537 143Q548 102 568 124Q580 151 547 167L535 166Z',
  'M456 139Q444 105 432 132Q428 169 458 171Z',
  'M455 143Q434 108 419 135Q416 163 454 174Z',
  'M484 153Q461 115 442 153Q438 183 484 194Z',
]

// Each base portrait has a different cut-out from the crown to the ear.
// Paint through that opening in illustration space, then taper the roots
// over the temple. The haircut can now end anywhere above the ear.
const roots=[
  'M422 204 C402 127 456 63 523 68 Q589 72 595 151 Q575 119 523 125 L498 132 L500 135 Q460 146 463 205 L453 192 Q437 171 422 204Z',
  'M570 131 C590 62 532 21 478 25 Q405 28 398 99 Q423 72 453 70 L472 73 L469 69 Q515 72 526 101 L532 98 L536 145 Q549 101 570 131Z',
  'M428 150 C403 70 455 20 519 27 Q584 37 598 118 Q568 72 522 73 L497 77 L500 79 Q456 86 457 140 Q437 102 428 150Z',
  'M416 140 C399 65 441 22 507 23 Q569 25 574 106 Q552 72 513 73 L493 77 L496 74 Q452 81 455 147 Q435 109 416 140Z',
  'M441 179 Q437 183 428 171 C386 117 440 34 514 39 Q592 34 610 113 Q593 88 548 92 L526 99 L528 101 Q483 111 481 152 Q449 118 441 158Z',
]

export function styleHair(ctx,model){
  const [x,y,angle,sx,sy]=temples[model.avatar]
  const art=tools(ctx)
  // The head tilts, loose lengths still fall along the vertical axis.
  art.gravity=Math.tan(angle*Math.PI/180)*sy/sx
  const {hair,skin}=materials(model)
  ctx.save()
  ctx.clip(new Path2D('M0 -100H1024V600H0Z'+ears[model.avatar]),'evenodd')
  const [ink,shade,base,light]=hair
  const scalp=roots[model.avatar]
  if(model.avatar===1){
    // Leo's original sideburn extends below the scalp mask.
    art.fill('M519 81L568 85L572 127Q550 102 538 146Q535 112 519 103Z',
      art.gradient(523,88,564,116,[hair[1],hair[0],hair[1]]))
    art.fill('M409 82Q446 52 475 78Q456 93 416 99Z',
      art.gradient(429,67,435,99,[skin.shadow,skin.mid,skin.mid,skin.mid+'00']))
    art.line('M530 107Q539 115 538 133M565 91Q571 101 570 119',hair[0],2.35)
  }
  if(model.avatar===3){
    // Ren's long fringe normally crosses his eyebrows. Restore the brow
    // line beneath the new cut, stopping just above the upper eyelids.
    const forehead=art.gradient(503,82,506,120,[skin.tone,skin.tone,skin.tone,skin.light,skin.light+'00'])
    art.fill('M453 86L481 53L543 57L561 90L556 110L540 111L529 120L503 121L495 103L465 101Z',forehead)
    art.fill('M462 101Q476 83 502 93L505 99Q478 91 462 101ZM538 104Q556 90 568 111Q556 101 538 104Z',hair[0],1.6)
  }
  art.fill(scalp,art.gradient(x,y-38*sy,x,y+7*sy,[base,shade,ink,shade]))
  art.line(scalp,ink,3)
  art.at(x,y,angle,()=>{
    ctx.scale(sx,sy)
    art.fill('M-34 5 Q-40 -16 -22 -30 L6 -27 Q-19 -16 -18 3 L-21 0 L-21 8 Q-28 -5 -34 5Z',
      art.gradient(-21,-24,-27,6,[shade,base,shade,ink]))
    art.line('M-34 2 Q-32 -11 -17 -16 M-25 -1 Q-23 -10 -10 -17 M-22 -3 L-21 6',ink+'c4',.87)
    art.line('M-32 -5 Q-27 -12 -20 -13 M-29 -2 L-26 -6',light+'87',.73)
    drawHair(art,model.hair,hair,model.avatar===4)
  })
  ctx.restore()
}
