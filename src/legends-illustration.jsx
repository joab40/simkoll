import React, { useLayoutEffect, useRef } from 'react'
import { teamArtist } from './legends-graphics/leo/render.js'
import { paintSwimmer } from './legends-graphics/portrait.js'
import nova from './legends-graphics/team/nova.png'
import leo from './legends-graphics/leo/leo.png'
import lia from './legends-graphics/team/lia.png'
import ren from './legends-graphics/team/ren.png'

const urls=[nova,leo,lia,ren]
const artists=new Map()
// Allow switching tabs without decoding a new team on every click, but
// release the bitmap and recolouring buffers when a swimmer leaves the screen.
const references=urls.map(()=>({count:0}))
function load(id) {
  if(!artists.has(id)){
    const image=new Image()
    image.src=urls[id]
    artists.set(id,image.decode().then(()=>teamArtist(image,id)).catch(error=>{
      artists.delete(id)
      throw error
    }))
  }
  return artists.get(id)
}

const sizes={stage:[768,1155],team:[400,987],face:[300,300],torso:[437,525],garment:[220,220]}
export function Illustration({model,view='stage'}) {
  const ref=useRef(null)
  const [width,height]=sizes[view]
  useLayoutEffect(()=>{
    let current=true
    const canvas=ref.current
    const refCount=references[model.avatar]
    clearTimeout(refCount.timer)
    refCount.count++
    load(model.avatar).then(paint=>{
      if(!current)return
      if(canvas.width!==width||canvas.height!==height){
        canvas.width=width
        canvas.height=height
      }
      paint(canvas,model,view)
      canvas.dataset.art='cover'
    }).catch(()=>{
      if(!current)return
      paintSwimmer(canvas,model,view==='face'?[29,3,54,53]:undefined)
      canvas.dataset.art='fallback'
    })
    return ()=>{
      current=false
      if(--refCount.count===0)refCount.timer=setTimeout(()=>artists.delete(model.avatar),30000)
    }
  },[model,view,width,height])
  return <canvas aria-hidden="true" ref={ref} width={width} height={height}/>
}
