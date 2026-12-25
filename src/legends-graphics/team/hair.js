import { drawHair } from '../nova/hair.js'
import { hairShape } from '../../../shared/legends-hair.js'
import { materials } from '../nova/materials.js'
import { tools } from '../nova/render.js'

// Registration at the ear line in the original 1024 × 1536 illustrations.
// A negative X scale turns the haircut with Leo's three-quarter view.
const temples=[
  [513,173,5,2.56,2.94],
  [478,116,-10,-2.46,2.02],
  [512,117,15,2.53,2.01],
  [494,116,8,2.48,2.01],
  [517,139,0,2.99,2.38],
]

// Preserve the original ear and brow shapes in front of the sideburns.
const ears=[
  'M458 205Q433 164 424 202Q422 230 457 239Z',
  'M537 143Q548 102 568 124Q580 151 547 167L535 166Z',
  'M456 139Q444 105 432 132Q428 169 458 171Z',
  'M455 143Q434 108 419 135Q416 163 454 174Z',
  'M484 153Q461 115 442 153Q438 183 484 194Z',
]

export function styleHair(ctx,model){
  const [x,y,angle,sx,sy]=temples[model.avatar]
  const art=tools(ctx)
  // The head tilts, loose lengths still fall along the vertical axis.
  art.gravity=Math.tan(angle*Math.PI/180)*sy/sx
  const {hair,skin}=materials(model)
  ctx.save()
  ctx.clip(new Path2D('M0 -100H1024V600H0Z'+ears[model.avatar]),'evenodd')
  if(model.avatar===1){
    // Leo's original sideburn extends below the scalp mask.
    art.fill('M519 81L568 85L572 127Q550 102 538 146Q535 112 519 103Z',
      art.gradient(523,88,564,116,[hair[1],hair[0],hair[1]]))
    art.fill('M410 91L443 54L490 70L465 90L420 99Z',
      art.gradient(427,64,433,98,[skin.mid,skin.tone,skin.tone+'00']))
    art.line('M530 107Q539 115 538 133M565 91Q571 101 570 119',hair[0],2.35)
  }
  if(model.avatar===3){
    // Ren's long fringe normally crosses his eyebrows. Restore the brow
    // line beneath the new cut, stopping just above the upper eyelids.
    const forehead=art.gradient(503,82,506,120,[skin.tone,skin.tone,skin.tone,skin.light,skin.light+'00'])
    art.fill('M456 86L481 57L543 67L561 90L556 110L540 111L529 120L503 121L495 103L465 101Z',forehead)
    art.fill('M462 100Q476 80 505 92L506 98Q480 90 462 100ZM538 104Q556 90 568 111Q556 101 538 104Z',hair[0],1.6)
  }
  art.at(x,y,angle,()=>{
    ctx.scale(sx,sy)
    // Underpaint the forehead behind gaps between locks of the old fringe.
    const base=art.gradient(0,-28,0,-9,[skin.mid,skin.tone,skin.tone+'00'])
    art.fill('M-26 -4Q-31 -37 1 -40Q30 -37 30 -9L10 -10L-6 -9Z',base)
    const cropped=[1,4,5,6,8,25].includes(model.hair)||hairShape(model.hair).close
    if(cropped){
      const fade=art.gradient(-14,-24,-10,5,[hair[0],hair[1]+'bc',hair[1]+'00'])
      art.fill('M-36 13Q-40 -12 -30 -24L1 -24L-1 -14Q-14 -12 -17 10L-24 11L-28 3Z',fade)
    }else art.fill('M-34 5Q-39 -14 -31 -24L-24 -5L-30 6Z',hair[0])
    drawHair(art,model.hair,hair,model.avatar===4)
  })
  ctx.restore()
}
