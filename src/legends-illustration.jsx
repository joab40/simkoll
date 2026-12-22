import React, { useLayoutEffect, useRef } from 'react'
import { teamArtist } from './legends-graphics/leo/render.js'
import { paintSwimmer } from './legends-graphics/portrait.js'
import nova from './legends-graphics/team/nova.png'
import leo from './legends-graphics/leo/leo.png'
import lia from './legends-graphics/team/lia.png'
import ren from './legends-graphics/team/ren.png'
import david from './legends-graphics/david/base.png'
import liaBase from './legends-graphics/team/lia-base.png'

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

const sizes={stage:[768,1155],team:[400,987],face:[300,300],torso:[437,525],garment:[220,220]}
export function Illustration({model,view='stage'}) {
  const ref=useRef(null)
  const [width,height]=sizes[view]
  useLayoutEffect(()=>{
    const canvas=ref.current
    return requestArtist(model,paint=>{
      if(canvas.width!==width||canvas.height!==height){
        canvas.width=width
        canvas.height=height
      }
      paint(canvas,model,view)
      canvas.dataset.art='cover'
    },()=>{
      paintSwimmer(canvas,model,view==='face'?[29,3,54,53]:undefined)
      canvas.dataset.art='fallback'
    })
  },[model,view,width,height])
  return <canvas aria-hidden="true" ref={ref} width={width} height={height}/>
}
