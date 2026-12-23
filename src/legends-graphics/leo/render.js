import { fitSwimmer } from '../proportions.js'
import { drawCapPrint } from '../caps.js'
import { drawDavidHeadgear } from '../david/headgear.js'
import { headCrop, headMask } from '../team/head.js'
import { drawBeard } from '../team/beard.js'
import { styleHair } from '../team/hair.js'
import { drawLeoGoggles, drawLeoHeadgear, leoHairMask } from './headgear.js'
import { createJersey } from './fabric.js'
import { clubColors, kitFor } from '../../../shared/legends-outfit.js'
import { bodyParts, neutralPart, presets } from '../../../shared/legends-player.js'
import { poolKit, fin } from '../nova/gear.js'
import { tools } from '../nova/render.js'

export const lenses = [
  null,
  ['#15285c','#087bff','#39efff','#affffe'],
  ['#ba174c','#ff7042','#ffb611','#fff599'],
  ['#292179','#9645fe','#ff4ca6','#ffb8ed'],
  ['#024976','#03b196','#44efa2','#aeffce'],
  ['#5576ad99','#6588b52e','#b5deff11','#cbefff40'],
]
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

// Map the wardrobe's cap designs to the tilted forehead and visible ear.
function cap(ctx,id,mirror,closedEar) {
  const edge=closedEar?'Q566 162 549 154L532 138':'Q568 164 550 171L548 162Q566 150 561 133Q556 116 532 138'
  const shell='M402 124C376 56 424 5 485 8C553 10 592 67 574 146'+edge+'Q524 87 496 81Q440 80 402 124Z'
  if (id===8) paint(ctx,'M403 75L396 45L422 47L435 18L462 25L490 2L504 19L551 16L549 42L584 59L568 85Z','#fb6c42',4)
  ctx.save()
  ctx.clip(new Path2D(shell))
  place(ctx,483,53,-.13,()=>{
    ctx.scale(1.59,1.29)
    ctx.translate(-50,-37)
    drawCapPrint(ctx,id,mirror)
  })
  const sheen=ctx.createRadialGradient(458,49,22,472,47,114)
  sheen.addColorStop(0,'#ffffff0a')
  sheen.addColorStop(.63,'#05123411')
  sheen.addColorStop(1,'#021031a8')
  ctx.fillStyle=sheen
  ctx.fillRect(370,0,230,180)
  paint(ctx,'M399 76Q410 25 477 14Q423 29 399 76','#ffffff91')
  ctx.restore()
  ctx.lineWidth=4
  ctx.strokeStyle=ink
  ctx.stroke(new Path2D(shell))
}

function goggles(ctx,kit,fit) {
  const onEyes=kit.position===1
  const lens=lenses[kit.goggles]
  const [x,y,angle]=onEyes?fit.eyes:fit.brow
  place(ctx,x,y,angle,()=>{
    if(fit.flip)ctx.scale(-1,1)
    const band=onEyes?'M-64 4L-53 -9L52 -10L105 -11L102 0L45 4L-59 11Z':
      'M-75 7L-59 -4L56 -8L112 16L114 25L50 5L-68 17Z'
    paint(ctx,band,'#253254',3)
    paint(ctx,'M-13 -6Q0 -11 14 -6V2Q0 -3 -12 3Z','#eeeeff',3)
    for (const side of [-1,1]) {
      place(ctx,side*33,0,side*-.13,()=>{
        ctx.scale(side*(side<0?.85:1.06),1)
        paint(ctx,'M-28 3Q-27 -20 -6 -20L31 -15Q36 17 7 20Q-21 25 -28 3Z','#18254b',3.5)
        paint(ctx,'M-24 2Q-22 -15 -5 -15L27 -11Q27 14 6 16Q-19 20 -24 2Z',gradient(ctx,5,15,lens))
        paint(ctx,'M-23 -4Q-19 -16 -4 -16L27 -12L27 -8L2 -12Q-15 -14 -23 -4','#ffffffad')
        paint(ctx,'M7 -12L14 -11L-3 10H-8ZM-3 -13H1L-14 3Z','#ffffffcb')
      })
    }
  })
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
// visible ear. The cap itself is mirrored, but the national prints stay readable.
export const fittings=[
  {flip:true,cap:[508,60,1.05],eyes:[531,192,.085],brow:[532,126,.08],watch:[691,784,-.11],band:[364,644,-.9],
    clip:'M0 293H455L455 242L426 226L421 189L457 142L559 90L594 159L591 203L602 294H1024V1536H0Z',
    face:[323,0,358,358],feet:[[373,1387],[604,1387]]},
  {flip:false,cap:[483,0,1],eyes:[466,131,-.18],brow:[459,66,-.18],watch:[667,594,.9],band:[316,577,-.43],
    clip:leoHairMask,
    face:[318,-12,316,316],feet:[[372,1387],[641,1387]]},
  {flip:true,cap:[510,0,1.07],eyes:[536,137,.29],brow:[548,79,.24],watch:[478,465,1.26],band:[567,495,-1.23],
    clip:'M0 254H378Q392 195 423 176L428 147L438 116L544 42L599 131L582 176L553 214L553 243H1024V1536H0Z',
    face:[335,-10,334,334],feet:[[345,1387],[614,1387]]},
  {flip:true,cap:[492,10,1.04],eyes:[517,128,.16],brow:[522,65,.14],watch:[658,599,-.68],band:[386,614,.32],
    clip:'M0 201H448L448 172L427 166L416 146L424 113L518 55L573 110L569 163L557 209H1024V1536H0Z',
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
    const ctx=canvas.getContext('2d')
    const preset=presets[id]
    // The animation layers are sampled in original artwork coordinates.
    const raw=view==='source'
    const full=raw||view==='stage'||view==='team'
    const crop=(view==='head'||view==='glasses')?headCrop:view==='face'?fit.face:view==='torso'?[176,192,672,808]:
      view==='garment'?[264,595,480,480]:view==='team'?[200,0,624,1540]:[0,0,1024,1540]
    let [x,y,w,h]=crop
    if(view==='face'&&!kit.cap&&model.hair>=6){
      const margin=model.hair===7?48:20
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
      if(id===1)drawLeoGoggles(ctx,kit,fit,lenses[kit.goggles])
      else if(id===4)drawDavidHeadgear(ctx,{...kit,cap:0},lenses[kit.goggles])
      else goggles(ctx,kit,fit)
      ctx.restore()
      return
    }
    if(full && !raw)fitSwimmer(ctx,model,view==='team')
    ctx.save()
    const restyled=!kit.cap && model.hair!==preset.hair
    // Keep only the swimmer's texture region, excluding the unused margins.
    if(fit.bounds)ctx.clip(new Path2D(fit.bounds))
    if(view==='head')ctx.clip(headMask(model))
    if(kit.cap || restyled)ctx.clip(new Path2D(fit.clip))
    if(full&&model.fins)ctx.clip(new Path2D('M0 0H1024V1400H0Z'))
    // Hats, goggles and accessories are separate layers. Trying them on with
    // the original colours needs no pixel readback or fabric classification.
    // The replacement hair carries its own dye. Recolouring the hidden
    // original would also brighten stray pixels around the ear and brow.
    const textureModel=restyled?{...model,hairColor:preset.hairColor}:model
    const custom=kit.pattern!=='plain' || kit.shirt!==shirt || kit.shorts!==shorts || kit.trim!==trim ||
      model.skin!==preset.skin || textureModel.hairColor!==preset.hairColor || model.eyes!==preset.eyes
    if(custom && !jersey)jersey=createJersey(image,id)
    ctx.drawImage(custom?jersey(kit,textureModel):image,0,0)
    ctx.restore()
    if(restyled)styleHair(ctx,model)
    if(model.beard)drawBeard(ctx,model)
    if(id===4)drawDavidHeadgear(ctx,kit,lenses[kit.goggles])
    else if(id===1)drawLeoHeadgear(ctx,kit,fit,lenses[kit.goggles])
    else {
      if(kit.cap){
        const [cx,cy,scale]=fit.cap
        ctx.save()
        ctx.translate(cx,cy)
        ctx.scale(fit.flip?-scale:scale,scale)
        ctx.translate(-483,0)
        cap(ctx,kit.cap,fit.flip,id===3)
        ctx.restore()
      }
      if(kit.goggles)goggles(ctx,kit,fit)
    }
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
