import { drawHair } from '../nova/hair.js'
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
  const {hair,skin}=materials(model)
  ctx.save()
  ctx.clip(new Path2D('M0 -100H1024V600H0Z'+ears[model.avatar]),'evenodd')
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
    if(model.hair>=4){
      art.fill('M-34 9Q-40 -12 -30 -24L-20 -9L-19 7Q-27 -4 -34 9Z',hair[0],1)
      if(model.avatar===4)art.fill('M-26 1L-22 -19L4 -23L-6 -13L-13 3L-15 18Q-19 6 -26 1Z',
        art.gradient(-10,-18,-9,10,[hair[1],hair[1]+'90',hair[0]+'00']))
    }else art.fill('M-36 11Q-41 -17 -31 -23L-24 -5L-29 17Z',hair[0])
    drawHair(art,model.hair,hair)
  })
  ctx.restore()
}
