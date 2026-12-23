import { initial, presets } from '../../../shared/legends-player.js'
import { eyes } from '../materials.js'
import { fittings } from '../leo/render.js'
import { irises } from '../leo/fabric.js'
import { headCrop } from '../team/head.js'
import { faceMap, rigs } from './rig.js'
import { faceValues, sameFace } from './model.js'
import { paintSurface } from './sample.js'

export const browPalette = [null,'#d58d41','#ae4625','#703a28','#15131e']
const browMasks = {
  1:'M410 119Q415 99 439 101L443 108Q420 111 410 119M469 95Q499 80 517 99Q500 91 473 102Z',
  4:'M533 128Q549 116 557 115L592 125Q593 135 584 134Q553 121 533 128M606 134L613 123L610 131Z',
}

export function portraitModel(avatar,gear){
  return {...initial,...presets[avatar],position:1,
    cap:gear ? (avatar===1?13:14) : 0, goggles:gear ? (avatar===1?5:4) : 0}
}

function layer(width,height){
  const sheet=document.createElement('canvas')
  sheet.width=width
  sheet.height=height
  return sheet
}

// Preserve the print grain, reflections and ink. Colour only the midtones
// inside each iris, never the white of an eye or the skin around it.
function tintIrises(ctx,avatar,color,scale,left,top){
  if(color===presets[avatar].eyes)return
  const rgb=eyes[color].slice(1).match(/../g).map(channel=>parseInt(channel,16))
  const radius=Math.ceil(scale*13)
  for(const [x,y] of irises[avatar]){
    const cx=Math.round((x-left)*scale), cy=Math.round((y-top)*scale)
    const w=2*radius
    const iris=ctx.getImageData(cx-radius,cy-radius,w,w)
    for(let i=0;i<iris.data.length;i+=4){
      const u=(i/4%w-radius)/scale, v=(Math.floor(i/4/w)-radius)/scale
      const far=avatar===4 && x>600
      if((u/(far?3.5:avatar===4?6.6:9))**2+(v/(avatar===4?8:11))**2>1)continue
      const light=Math.max(iris.data[i],iris.data[i+1],iris.data[i+2])
      if(light<28 || light>190)continue
      for(let k=0;k<3;k++)iris.data[i+k]=rgb[k]*light/125
    }
    ctx.putImageData(iris,cx-radius,cy-radius)
  }
}

function details(ctx,avatar,values){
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
    const [x,y,dir]=freckle
    const points=[[-22,2],[-16,-3],[-13,4],[-8,2],[-4,-3],[0,6],[3,0],[7,4],[12,-2],[17,2],[9,-4],[-6,8]]
    points.forEach(([u,v],i)=>{
      dot(x+u*dir,y+v-u*.14,1+i%3*.25,'#65271096')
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
}

// The source stays immutable. Repaint on edits only and always sample the
// original texture, never a previous deformation. The goggle frame is rigid.
export function portraitRenderer(paint,model){
  const {avatar}=model
  const crop=fittings[avatar].face
  const [left,top,w,h]=crop
  const scale=1.5
  const size=w*scale
  const source=layer(size,size)
  paint(source,{...model,goggles:0},'face')
  const [gx,gy,gw,gh]=headCrop
  const glasses=model.goggles && layer(gw*scale,gh*scale)
  if(glasses)paint(glasses,model,'glasses')
  const texture=layer(size,size).getContext('2d',{willReadFrequently:true})
  const frame=texture.createImageData(size,size)
  const original=faceValues(avatar)
  let pixels, lastMaterial
  return (canvas,values)=>{
    if(canvas.width!==size)canvas.width=canvas.height=size
    const ctx=canvas.getContext('2d')
    if(sameFace(original,values)){
      ctx.clearRect(0,0,size,size)
      ctx.drawImage(source,0,0)
    }else{
      const material=[values.iris,values.browColor,values.freckles,values.mole,values.dimple].join()
      if(lastMaterial!==material){
        texture.clearRect(0,0,size,size)
        texture.drawImage(source,0,0)
        tintIrises(texture,avatar,values.iris,scale,left,top)
        texture.save()
        texture.setTransform(scale,0,0,scale,-left*scale,-top*scale)
        details(texture,avatar,values)
        texture.restore()
        pixels=texture.getImageData(0,0,size,size)
        lastMaterial=material
      }
      paintSurface(pixels,frame,[left,top,w,h],faceMap(avatar,values,!!model.cap))
      ctx.putImageData(frame,0,0)
    }
    if(glasses)ctx.drawImage(glasses,(gx-left)*scale,(gy-top)*scale)
  }
}
