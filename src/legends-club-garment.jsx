import React, { useLayoutEffect, useRef } from 'react'
import { garmentPreview } from './legends-graphics/animation/club-wear.js'

export function ClubGarment({id,club}){
  const ref=useRef(null)
  useLayoutEffect(()=>garmentPreview(ref.current.getContext('2d'),id,club),[id,club])
  return <canvas aria-hidden="true" ref={ref} width={300} height={260}/>
}
