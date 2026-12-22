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
  art.at(x,y,angle,()=>{
    ctx.scale(sx,sy)
    // Underpaint the forehead behind gaps between locks of the old fringe.
    const base=art.gradient(0,-28,0,-9,[skin.mid,skin.tone,skin.tone+'00'])
    art.fill('M-26 -4Q-31 -37 1 -40Q30 -37 30 -9L10 -10L-6 -9Z',base)
    if(model.avatar===3){
      // Ren's original fringe dips between his brows.
      art.fill('M-2 -19L11 -19L7 -9L3 -3H-1Z',art.gradient(-3,-8,8,-8,[skin.tone,skin.light,skin.tone]))
    }
    art.fill('M-36 11Q-41 -17 -31 -23L-24 -5L-29 17Z',hair[0])
    drawHair(art,model.hair,hair)
  })
  ctx.restore()
}
