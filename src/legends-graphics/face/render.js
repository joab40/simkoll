import { offsets } from '../../../shared/legends-face.js'
import { faceMap, rigs } from './rig.js'
import { paintSurface } from './sample.js'

export const browPalette = [null,'#d58d41','#ae4625','#703a28','#15131e']
const browMasks = {
  0:'M474 161Q491 139 517 143Q527 145 528 155Q498 143 474 161M561 161Q567 139 588 158L591 164Q581 154 561 161',
  1:'M410 119Q415 99 439 101L443 108Q420 111 410 119M469 95Q499 80 517 99Q500 91 473 102Z',
  2:'M486 98Q507 76 539 96Q543 99 540 104Q505 87 486 98M569 118Q574 102 594 117L596 124Q589 117 569 118',
  3:'M466 100Q479 80 512 93L512 99Q485 90 466 100M542 106Q548 92 565 106L565 110Q554 105 542 106',
  4:'M533 128Q549 116 557 115L592 125Q593 135 584 134Q553 121 533 128M606 134L613 123L610 131Z',
}

export function details(ctx,avatar,values){
  ctx.save()
  ctx.globalCompositeOperation='source-atop'
  if(values.browColor){
    ctx.save()
    ctx.fillStyle=browPalette[values.browColor]
    ctx.globalAlpha=.78
    ctx.fill(new Path2D(browMasks[avatar]))
    ctx.restore()
  }
  const {marks,freckle}=rigs[avatar]
  function dot(x,y,r,color){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
  }
  if(values.freckles){
    const [x,y,dir,slope=-.14]=freckle
    const points=[[-22,2],[-16,-3],[-13,4],[-8,2],[-4,-3],[0,6],[3,0],[7,4],[12,-2],[17,2],[9,-4],[-6,8]]
    points.forEach(([u,v],i)=>{
      dot(x+u*dir,y+v+u*slope,1+i%3*.25,'#65271096')
      if(avatar===1)dot(434+u*.72,158+v*.78-u*.15,1+i%3*.18,'#8e3b1a99')
    })
  }
  const [x,y,d]=marks
  if(values.mole)dot(x+d*5,y-6,2.1,'#441e16da')
  if(values.dimple){
    ctx.translate(x,y+5)
    ctx.scale(d,1)
    ctx.fillStyle='#752b1677'
    ctx.fill(new Path2D('M-3 -4Q5 -1 0 7Q1 -1 -3 -4'))
  }
  ctx.restore()
}

// The same pass handles portraits, static figures and the animated head
// texture. Sample only the face rectangle, before adding rigid equipment.
// The turn, blink and swim loops reuse the result without pixel reads.
export function shapeFace(ctx,avatar,values,cap){
  if(!offsets.some(key=>values[key]))return
  const {center,top,chin}=rigs[avatar]
  const {a,d,e,f}=ctx.getTransform()
  const x=Math.max(0,Math.floor((center-150)*a+e))
  const y=Math.max(0,Math.floor((top-16)*d+f))
  const w=Math.min(ctx.canvas.width,Math.ceil((center+150)*a+e))-x
  const h=Math.min(ctx.canvas.height,Math.ceil((chin+44)*d+f))-y
  if(w<=0 || h<=0)return
  const source=ctx.getImageData(x,y,w,h)
  const frame=ctx.createImageData(w,h)
  paintSurface(source,frame,[(x-e)/a,(y-f)/d,w/a,h/d],faceMap(avatar,values,cap))
  ctx.putImageData(frame,x,y)
}
