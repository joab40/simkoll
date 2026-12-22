import { useLayoutEffect, useState } from 'react'
import { requestArtist } from './legends-illustration.jsx'
import { animationArtist } from './legends-graphics/animation/render.js'

export const gameFrame=[848,1200]

// Keep the prepared textures through pauses, camera cuts and changes to
// the training profile. A late decode must never replace a newer swimmer.
export function useMotionArtist(model,enabled=true){
  const [loaded,setLoaded]=useState(null)
  const [attempt,setAttempt]=useState(0)
  useLayoutEffect(()=>{
    if(!enabled)return
    return requestArtist(model,
      paint=>setLoaded({model,draw:animationArtist(paint,model)}),
      ()=>setLoaded({model,draw:false}))
  },[enabled,model,attempt])
  const artist=enabled && loaded?.model===model?loaded.draw:null
  return [artist,()=>{setLoaded(null);setAttempt(n=>n+1)}]
}
