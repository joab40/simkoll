import { stills } from './legends-stills.js'
import { expressiveModel } from './legends-graphics/expression.js'
import { presets } from '../shared/legends-player.js'
import React, { useLayoutEffect, useRef } from 'react'
import { customProportions } from './legends-graphics/proportions.js'
import { animationArtist } from './legends-graphics/animation/render.js'
import { makeHead } from './legends-graphics/team/head.js'
import { teamArtist } from './legends-graphics/leo/render.js'
import { paintSwimmer } from './legends-graphics/portrait.js'
// Lossless WebP copies keep the original mask coordinates and dye colours.
import nova from './legends-graphics/team/nova.webp'
import leo from './legends-graphics/leo/leo.webp'
import lia from './legends-graphics/team/lia.webp'
import ren from './legends-graphics/team/ren.webp'
import david from './legends-graphics/david/base.webp'
import liaBase from './legends-graphics/team/lia-base.webp'

const urls=[nova,leo,lia,ren,david]
const artists=new Map()
// Allow switching tabs without decoding a new team on every click, but
// release the bitmap and recolouring buffers when a swimmer leaves the screen.
export function requestArtist(model,ready,fallback) {
  const id=model.avatar
  // Lia's braid crosses her shoulder. Use the exposed strap under shorter hair.
  const url=id===2 && (model.hair!==3 || model.cap) ? liaBase : urls[id]
  let entry=artists.get(url)
  if(!entry){
    const image=new Image()
    image.src=url
    entry={count:0,artist:image.decode().then(()=>teamArtist(image,id))}
    artists.set(url,entry)
  }
  clearTimeout(entry.timer)
  entry.count++
  let current=true
  entry.artist.then(paint=>{if(current)ready(paint)}).catch(()=>{
    if(artists.get(url)===entry)artists.delete(url)
    if(current)fallback()
  })
  return ()=>{
    current=false
    if(--entry.count===0 && artists.get(url)===entry){
      entry.timer=setTimeout(()=>artists.delete(url),30000)
    }
  }
}

// The same head layers as the studio, rasterised once per station.
// Passing a mutable canvas lets the drill keep its clock during decoding.
export function gamePortrait(model,swimming,ready){
  const look=swimming?expressiveModel({...model,position:1},'focus'):{...model,cap:0,goggles:0}
  return requestArtist(look,paint=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=224
    const ctx=canvas.getContext('2d')
    ctx.translate(112,126)
    const zoom=!look.cap&&look.hair>=6?1.69:1.95
    ctx.scale(zoom,zoom)
    makeHead(paint,look)({ctx},{blink:0,nudge:0})
    ready(canvas)
  },()=>{})
}

// The cover art includes Ren's jacket and Leo's tee, even in a face crop.
export function paintLook(paint,canvas,model,view){
  const newTop=model.design?.clubTop || model.suit!==presets[model.avatar].suit
  const layered=newTop||model.design?.clubBottom||customProportions(model)
  if((view==='face' && newTop) || (layered && ['stage','team','torso'].includes(view))){
    animationArtist(paint,model)(canvas,{id:'idle',time:0,view,zoom:view==='face'?2:view==='torso'?1:0})
  }else paint(canvas,model,view)
}

const sizes={stage:[768,1155],team:[400,987],face:[300,300],torso:[437,525],garment:[220,220]}
export function Illustration({model,view='stage'}) {
  const ref=useRef(null)
  const [width,height]=sizes[view]
  useLayoutEffect(()=>{
    const canvas=ref.current
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width
      canvas.height=height
    }
    const key=view==='face'&&JSON.stringify(['portrait',model])
    if(key&&stills.draw(key,canvas)){
      canvas.dataset.art='cover'
      return
    }
    return requestArtist(model,paint=>{
      paintLook(paint,canvas,model,view)
      if(key)stills.put(key,canvas)
      canvas.dataset.art='cover'
    },()=>{
      paintSwimmer(canvas,model,view==='face'?[29,3,54,53]:undefined)
      canvas.dataset.art='fallback'
    })
  },[model,view,width,height])
  return <canvas aria-hidden="true" ref={ref} width={width} height={height}/>
}
