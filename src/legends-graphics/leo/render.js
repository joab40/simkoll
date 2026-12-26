import { fitSwimmer } from '../proportions.js'
import { drawRaceCap } from '../team/cap.js'
import { drawGoggles } from '../team/goggles.js'
import { headCrop, headMask } from '../team/head.js'
import { details, shapeFace } from '../face/render.js'
import { drawBeard } from '../team/beard.js'
import { styleHair } from '../team/hair.js'
import { leoHairMask } from './headgear.js'
import { createJersey } from './fabric.js'
import { clubColors, kitFor } from '../../../shared/legends-outfit.js'
import { bodyParts, neutralPart, presets } from '../../../shared/legends-player.js'
import { poolKit, fin } from '../nova/gear.js'
import { tools } from '../nova/render.js'

export { lenses } from '../goggle-styles.js'
const ink='#080f28'

function paint(ctx,path,fill,width=0) {
  const shape = new Path2D(path)
  ctx.fillStyle=fill
  ctx.fill(shape)
  if (width) {
    ctx.strokeStyle=ink
    ctx.lineWidth=width
    ctx.stroke(shape)
  }
}
function gradient(ctx,x,y,colors) {
  const value=ctx.createLinearGradient(-x,-y,x,y)
  colors.forEach((c,i)=>value.addColorStop(i/(colors.length-1),c))
  return value
}
function place(ctx,x,y,angle,draw) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  draw()
  ctx.restore()
}

export function wrist(ctx,kit,fit) {
  if (kit.band) place(ctx,...fit.band,()=>{
    ctx.scale(.95, kit.band===1?.46:1)
    paint(ctx,'M-28 -18Q-1 -12 30 -18L31 16Q0 24 -30 16Z',kit.cuff,4)
    paint(ctx,'M-28 -18Q-1 -12 30 -18L31 16Q0 24 -30 16Z',gradient(ctx,30,0,['#06102c80','#fff4','#fff0','#03091766']))
    if (kit.band===2) paint(ctx,'M-28 -10Q0 -4 30 -10V-6Q1 0 -28 -6Z','#fff9')
  })
  if (kit.watch) place(ctx,...fit.watch,()=>{
    paint(ctx,'M-27 -11Q1 -18 26 -11L26 11Q-2 17 -27 11Z',kit.strap,4)
    paint(ctx,'M-26 -8L25 -10L25 -7L-26 -4Z','#fff6')
    ctx.beginPath()
    ctx.arc(-4,0,22,0,2*Math.PI)
    ctx.fillStyle=gradient(ctx,0,21,['#e2f5ff','#617896','#18223d'])
    ctx.fill()
    ctx.lineWidth=3.5
    ctx.strokeStyle=ink
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(-4,0,17,0,2*Math.PI)
    ctx.fillStyle=ink
    ctx.fill()
    if (kit.watch===1) {
      ctx.fillStyle='#87fff6'
      ctx.font='bold 10px monospace'
      ctx.textAlign='center'
      ctx.fillText('12:08',-4,3)
    } else {
      paint(ctx,'M-15 -4L-13 -7L-5 -2L4 -11L6 -8L-5 4Z','#fff')
      paint(ctx,'M-5 0L-3 -1L4 13Z','#1ce3ff')
    }
  })
}

// Screen-space anchors follow the hands, the tilt of each face and the
// visible ear. Cap outlines are registered separately in team/cap.js.
export const fittings=[
  {watch:[691,784,-.11],band:[364,644,-.9],
    clip:'M0 293H455L455 242Q413 235 421 188L457 142L559 90L593 148L594 159L591 203L602 294H1024V1536H0Z',
    face:[323,0,358,358],feet:[[373,1387],[604,1387]]},
  {watch:[667,594,.9],band:[316,577,-.43],
    clip:leoHairMask,
    face:[318,-12,316,316],feet:[[372,1387],[641,1387]]},
  {watch:[478,465,1.26],band:[567,495,-1.23],
    clip:'M0 254H378Q392 195 423 176L428 147L431 112L544 42L598 114Q603 134 587 171Q582 199 553 214L553 243H1024V1536H0Z',
    face:[335,-10,334,334],feet:[[345,1387],[614,1387]]},
  {watch:[658,599,-.68],band:[386,614,.32],
    clip:'M0 201H448L448 172L427 166L416 146L416 111L518 55L560 79L573 99L576 151L569 168L557 209H1024V1536H0Z',
    face:[325,-12,324,324],feet:[[365,1387],[596,1387]]},
  {watch:[767,773,.04],band:[247,775,.05],
    bounds:'M364 0H645V214L813 330V963L800 1536H233L200 960V398L364 235Z',
    clip:'M0 236H407L421 193L412 154L489 66L568 55L590 80L613 124H1024V1536H0Z',
    face:[331,-8,344,344],feet:[[342,1390],[608,1390]]},
]
export function poolside(ctx,model,fit) {
  const art={...tools(ctx),model}
  ctx.save()
  ctx.translate(512,-20)
  ctx.scale(3,3)
  poolKit(art)
  if(model.paddles)for(const side of [-1,1])art.at(-109+side*17,477,side*9,()=>{
    art.fill('M-16 0Q-26 -45 0 -47Q24 -42 15 0Q0 -6 -16 0','#15192b',2)
    art.line('M-11 -12H11M-8 -25H8','#637795',3)
    for(let i=0;i<5;i++)art.oval(i*5-10,-33-(i%2)*4,1.5,1.5,'white')
  })
  ctx.restore()
  if(model.fins)fit.feet.forEach(([x,y],i)=>place(ctx,x,y,0,()=>{
    const near=(model.avatar===1)===(i===1)
    ctx.scale((i?1:-1)*3.1,3)
    fin(art,near)
  }))
}

// Only changes to the body geometry need the articulated preview.
export function needsMotionPreview(previous,next){
  return previous.avatar===next.avatar &&
    (previous.suit!==next.suit || previous.build!==next.build || previous.raceSuit!==next.raceSuit ||
      Object.keys(bodyParts).some(key=>(previous[key]??neutralPart)!==(next[key]??neutralPart)))
}

export function teamArtist(image,id) {
  const fit=fittings[id]
  const [shirt,shorts,trim]=clubColors[id]
  let jersey
  return (canvas,model,view='stage',kit=kitFor(model))=>{
    const ctx=canvas.getContext('2d', {willReadFrequently:view==='face' && (canvas.width===480 || !!model.face)})
    const preset=presets[id]
    // The animation layers are sampled in original artwork coordinates.
    const raw=view==='source'
    const full=raw||view==='stage'||view==='team'
    const crop=(view==='head'||view==='glasses')?headCrop:view==='face'?fit.face:view==='torso'?[176,192,672,808]:
      view==='garment'?[264,595,480,480]:view==='team'?[200,0,624,1540]:[0,0,1024,1540]
    let [x,y,w,h]=crop
    if(view==='face'&&!kit.cap&&model.hair>=6){
      const margin=model.hair===7?32:model.hair===6||model.hair>=10?30:18
      x-=margin+(model.hair===7?(id===1?-32:32):0)
      y-=margin
      w+=margin*2
      h=w
    }
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.save()
    ctx.lineJoin='round'
    const height=full&&model.fins?1570:h
    ctx.scale(canvas.width/w,canvas.height/height)
    ctx.translate(-x,-y)
    if(view==='glasses'){
      drawGoggles(ctx,model,kit)
      ctx.restore()
      return
    }
    if(full && !raw)fitSwimmer(ctx,model,view==='team')
    ctx.save()
    const restyled=!kit.cap && (model.hair!==preset.hair || (id===4 && (model.hairFinish || model.hairColor!==preset.hairColor)))
    // Keep only the swimmer's texture region, excluding the unused margins.
    if(fit.bounds)ctx.clip(new Path2D(fit.bounds))
    if(view==='head')ctx.clip(headMask(model))
    if(kit.cap || restyled)ctx.clip(new Path2D(fit.clip))
    if(full&&model.fins)ctx.clip(new Path2D('M0 0H1024V1400H0Z'))
    // Hats, goggles and accessories are separate layers. Trying them on with
    // the original colours needs no pixel readback or fabric classification.
    // The replacement hair carries its own dye. Recolouring the hidden
    // original would also brighten stray pixels around the ear and brow.
    const textureModel=restyled?{...model,hairColor:preset.hairColor,hairFinish:0}:model
    const custom=(id===1&&model.suit<2&&full) || kit.pattern!=='plain' || kit.shirt!==shirt || kit.shorts!==shorts || kit.trim!==trim ||
      model.skin!==preset.skin || textureModel.hairFinish || textureModel.hairColor!==preset.hairColor || model.eyes!==preset.eyes
    if(custom && !jersey)jersey=createJersey(image,id)
    const texture=custom?jersey(kit,textureModel):image
    ctx.drawImage(texture,0,0)
    if(id===1 && (kit.cap||restyled)){
      // Continue Leo's forehead under the hem where the original curl
      // falls between the eyebrows, retaining the chosen skin palette.
      ctx.clip(new Path2D('M411 71H468L457 89L441 94L418 94Z'))
      ctx.drawImage(texture,451,96,12,10,411,71,57,23)
    }
    if(id===3 && kit.cap){
      // Ren's fringe covers the brow. Continue the portrait's own skin
      // tone and texture below the silicone, including custom skin tones.
      ctx.clip(new Path2D('M441 60L446 95Q452 98 456 111Q475 77 511 92Q514 101 503 113L519 114L544 98L565 97L571 89L562 60Z'))
      ctx.drawImage(texture,483,143,41,17,440,59,130,57)
    }
    ctx.restore()
    if(restyled)styleHair(ctx,model)
    const adjust=model.face && view!=='garment'
    if(adjust)details(ctx,id,model.face)
    if(model.beard)drawBeard(ctx,model)
    if(adjust)shapeFace(ctx,id,model.face,!!kit.cap)
    if(kit.cap)drawRaceCap(ctx,id,kit.cap,model.swimClub)
    drawGoggles(ctx,model,kit)
    if(view!=='face' && view!=='head')wrist(ctx,kit,fit)
    if((raw||view==='stage') && (model.board||model.fins||model.paddles||model.resistance||model.buoy))poolside(ctx,model,fit)
    if(view==='team' && model.fins)poolside(ctx,{avatar:id,fins:1,finColor:model.finColor},fit)
    ctx.restore()
  }
}

export function leoArtist(image) {
  const paint=teamArtist(image,1)
  return (canvas,kit,view='stage')=>paint(canvas,{...presets[1],design:true},view,kit)
}
