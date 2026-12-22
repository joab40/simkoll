import { useLayoutEffect, useRef, useState } from 'react'
import { useMotionArtist } from './legends-motion.js'
import { clips } from './legends-graphics/animation/motion.js'

// A single clock keeps comparisons in phase across swimming poses and body changes.
export function useComparisonClock(id,playing,slow=false){
  const [clock]=useState(()=>({id,time:clips[id].preview,views:new Set()}))
  useLayoutEffect(()=>{
    let token,previous
    if(clock.id!==id){
      clock.id=id
      clock.time=playing?0:clips[id].preview
      for(const draw of clock.views)draw()
    }
    function frame(now){
      if(previous==null || now-previous>=30){
        if(previous!=null)clock.time=(clock.time+Math.min(now-previous,80)/(clips[id].seconds*(slow?2500:1000)))%1
        previous=now
        for(const draw of clock.views)draw()
      }
      token=requestAnimationFrame(frame)
    }
    if(playing)token=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(token)
  },[clock,id,playing,slow])
  return clock
}

export function useComparisonFigure(clock,model,result){
  const [artist,retry]=useMotionArtist(model)
  const ref=useRef(null)
  const render=useRef(null)
  useLayoutEffect(()=>{
    if(!artist)return
    const draw=()=>artist(ref.current,{id:clock.id,time:clock.time,build:result.build,growth:result.growth})
    if(render.current)draw()
    render.current=draw
    clock.views.add(draw)
    return ()=>clock.views.delete(draw)
  },[result,artist,clock])
  useLayoutEffect(()=>{
    if(!artist)return
    const node=ref.current
    function resize(){
      const ratio=Math.min(2,Math.max(1.5,window.devicePixelRatio || 1))
      const width=Math.max(1,Math.round(node.clientWidth*ratio))
      const height=Math.max(1,Math.round(node.clientHeight*ratio))
      if(node.width!==width)node.width=width
      if(node.height!==height)node.height=height
      render.current()
    }
    const observer=new ResizeObserver(resize)
    observer.observe(node)
    return ()=>observer.disconnect()
  },[artist])
  return {ref,artist,retry}
}
