import { drawCapPrint } from '../caps.js'
import { createJersey } from './fabric.js'

export const lenses = [
  null,
  ['#15285c','#087bff','#39efff','#affffe'],
  ['#ba174c','#ff7042','#ffb611','#fff599'],
  ['#292179','#9645fe','#ff4ca6','#ffb8ed'],
  ['#024976','#03b196','#44efa2','#aeffce'],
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
function cap(ctx,id) {
  const shell='M402 124C376 56 424 5 485 8C553 10 592 67 574 146Q568 164 550 171L548 162Q566 150 561 133Q556 116 532 138Q524 87 496 81Q440 80 402 124Z'
  if (id===8) paint(ctx,'M403 75L396 45L422 47L435 18L462 25L490 2L504 19L551 16L549 42L584 59L568 85Z','#fb6c42',4)
  ctx.save()
  ctx.clip(new Path2D(shell))
  place(ctx,483,53,-.13,()=>{
    ctx.scale(1.59,1.29)
    ctx.translate(-50,-37)
    drawCapPrint(ctx,id)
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

function goggles(ctx,kit) {
  const onEyes=kit.position===1
  const lens=lenses[kit.goggles]
  place(ctx, onEyes?467:459, onEyes?131:62,-.18,()=>{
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

function wrist(ctx,kit) {
  if (kit.band) place(ctx,316,577,-.43,()=>{
    ctx.scale(.95, kit.band===1?.46:1)
    paint(ctx,'M-28 -18Q-1 -12 30 -18L31 16Q0 24 -30 16Z',kit.cuff,4)
    paint(ctx,'M-28 -18Q-1 -12 30 -18L31 16Q0 24 -30 16Z',gradient(ctx,30,0,['#06102c80','#fff4','#fff0','#03091766']))
    if (kit.band===2) paint(ctx,'M-28 -10Q0 -4 30 -10V-6Q1 0 -28 -6Z','#fff9')
  })
  if (kit.watch) place(ctx,667,594,.9,()=>{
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

// The unmodified illustration is the base pose. Each accessory is drawn
// in pose coordinates so zoom, high DPI and comparison use identical anchors.
export function leoArtist(image) {
  const jersey=createJersey(image)
  return (canvas,kit)=>{
    const ctx=canvas.getContext('2d')
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.lineJoin='round'
    ctx.save()
    if (kit.cap) ctx.clip(new Path2D('M0 214H392L392 154L401 140L403 112L488 38L563 92L568 147L546 163L547 197H1024V1536H0Z'))
    ctx.drawImage(jersey(kit),0,0)
    ctx.restore()
    if (kit.cap) cap(ctx,kit.cap)
    if (kit.goggles) goggles(ctx,kit)
    wrist(ctx,kit)
  }
}
