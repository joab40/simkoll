import { useLayoutEffect, useRef, useState } from 'react'
import { figureDensity } from './legends-stills.js'
import { useMotionArtist } from './legends-motion.js'
import { clips,reactions } from './legends-graphics/animation/motion.js'

// A single clock keeps comparisons in phase across swimming poses and body changes.
export function useComparisonClock(id,playing,slow=false,interval=30,gesture=null){
  const clip=clips[id]||reactions[id]
  const [clock]=useState(()=>({id,gesture,time:clip.preview,views:new Set()}))
  useLayoutEffect(()=>{
    let token,previous
    if(clock.id!==id||clock.gesture!==gesture){
      clock.gesture=gesture
      clock.id=id
      clock.time=playing?0:clip.preview
      for(const draw of clock.views)draw()
    }
    function frame(now){
      if(previous==null || now-previous>=interval){
        if(previous!=null){
          const next=clock.time+Math.min(now-previous,80)/(clip.seconds*(slow?2500:1000))
          clock.time=reactions[id]?Math.min(1,next):next%1
        }
        previous=now
        for(const draw of clock.views)draw()
      }
      if(clock.time<1)token=requestAnimationFrame(frame)
    }
    if(playing)token=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(token)
  },[clock,clip,id,playing,slow,interval,gesture])
  return clock
}

export function useComparisonFigure(clock,model,result,resting=false,onFit,onReady){
  const [artist,retry]=useMotionArtist(model)
  const ref=useRef(null)
  const render=useRef(null)
  useLayoutEffect(()=>{
    if(!artist)return
    let fit=onFit,ready=onReady
    const draw=(resize=false)=>{
      artist(ref.current,{id:clock.id,time:clock.time,build:result.build,growth:result.growth,resting,onFit:resize?onFit:fit})
      fit=null
      if(ready && ref.current.clientWidth && ref.current.clientHeight){ready();ready=null}
    }
    if(render.current)draw()
    render.current=draw
    clock.views.add(draw)
    return ()=>clock.views.delete(draw)
  },[result,artist,clock,resting,onFit,onReady])
  useLayoutEffect(()=>{
    if(!artist)return
    const node=ref.current
    function resize(){
      const ratio=figureDensity(node.clientWidth,node.clientHeight,window.devicePixelRatio)
      const width=Math.max(1,Math.round(node.clientWidth*ratio))
      const height=Math.max(1,Math.round(node.clientHeight*ratio))
      if(node.width!==width)node.width=width
      if(node.height!==height)node.height=height
      render.current(true)
    }
    const observer=new ResizeObserver(resize)
    observer.observe(node)
    return ()=>observer.disconnect()
  },[artist])
  return {ref,artist,retry}
}
