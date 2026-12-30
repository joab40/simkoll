import { useLayoutEffect, useState } from 'react'
import { requestArtist } from './legends-illustration.jsx'
import { animationArtist } from './legends-graphics/animation/render.js'

export const gameFrame=[848,1200]

// The card stays mounted under the game. Share its prepared drawing only
// for the same immutable model and decoded source. Each view owns its clock.
const prepared=new WeakMap()
function motionArtist(paint,model){
  let models=prepared.get(paint)
  if(!models){models=new WeakMap();prepared.set(paint,models)}
  if(!models.has(model))models.set(model,animationArtist(paint,model))
  return models.get(model)
}

// Keep the prepared textures through pauses, camera cuts and changes to
// the training profile. A late decode must never replace a newer swimmer.
export function useMotionArtist(model,enabled=true){
  const [loaded,setLoaded]=useState(null)
  const [attempt,setAttempt]=useState(0)
  useLayoutEffect(()=>{
    if(!enabled)return
    return requestArtist(model,
      paint=>setLoaded({model,draw:motionArtist(paint,model)}),
      ()=>setLoaded({model,draw:false}))
  },[enabled,model,attempt])
  const artist=enabled && loaded?.model===model?loaded.draw:null
  return [artist,()=>{setLoaded(null);setAttempt(n=>n+1)}]
}
