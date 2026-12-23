import React, { useLayoutEffect, useRef } from 'react'
import { drawGoggleProduct } from './legends-graphics/team/goggles.js'

export function GoggleIcon({id,product=false}){
  const ref=useRef(null)
  useLayoutEffect(()=>{
    drawGoggleProduct(ref.current.getContext('2d'),id)
  },[id,product])
  return <canvas className={product?'gear-art gear-goggles':'leo-goggle-icon'}
    width={product?608:228} height={product?344:129} ref={ref} aria-hidden="true"/>
}
