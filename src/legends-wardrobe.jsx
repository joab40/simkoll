import React, { useLayoutEffect, useRef } from 'react'
import { eyes, fabric, hair, skin, drawCap } from './legends-graphics/index.js'
import { options, presets, initial, personalDetails, validPlayerModel } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import './legends-avatar.css'

export const palettes = { skin, hairColor:hair, eyes, color:fabric }
export const face = [29,3,54,53]
export const torso = [12,53,88,84]
export function Sprite({model,crop,view}) {
  return <Illustration model={model} view={view ?? (crop===face?'face':crop===torso?'torso':'stage')} />
}

// Preserve avatar IDs and import the original single-swimmer save into its own slot.
export function loadTeam(key) {
  let data
  try { data = key && JSON.parse(localStorage.getItem(key)) } catch { /* Local storage may be disabled. */ }
  const avatar = Number.isInteger(data?.avatar) && presets[data.avatar] ? data.avatar : 0
  const members = presets.map((preset,i) => {
    const saved = Array.isArray(data?.members) ? data.members[i] : i===avatar ? data : null
    const swimmer = {...initial,...preset}
    for (const field of Object.keys(swimmer)) {
      const value = saved?.[field]
      if (field!=='avatar' && Number.isInteger(value) && options[field][value]) swimmer[field] = value
    }
    if(saved && validPlayerModel(saved)){
      Object.assign(swimmer,personalDetails(saved))
      if(saved.design)swimmer.design=saved.design
      if(saved.outfits)swimmer.outfits=saved.outfits
    }
    return swimmer
  })
  return { avatar, pool:data?.pool===1 ? 1 : 0, members }
}

export function Item({ index }) {
  const training = index >= 16
  const side = training ? 3 : 4
  const cell = training ? index-16 : index
  const step = 100/(side-1)
  return <i className={training?'sl-item sl-training':'sl-item'} aria-hidden="true"
    style={{backgroundPosition:(cell%side)*step+'% '+Math.floor(cell/side)*step+'%'}} />
}

export function Cap({ id, club, className='sl-cap-art' }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const c = ref.current.getContext('2d')
    c.clearRect(0,0,224,176)
    c.save()
    c.scale(2,2)
    c.translate(6,10)
    drawCap(c,id,false,false,club)
    c.restore()
  },[id,club])
  return <canvas className={className} width="224" height="176" aria-hidden="true" ref={ref} />
}

export function LegendsLogo() {
  return <div className="sl-title">
    <b>SIMKOLL</b>
    <svg viewBox="0 0 360 52" aria-hidden="true">
      <path fill="#008cff" d="M1 51Q36 20 86 23L280 22C310 22 302 -4 342 2L358 13C315 0 342 34 279 34H87Q40 31 1 51"/>
      <path fill="#53f9ff" d="M3 47Q35 17 86 21L277 20C308 20 304 -3 340 1Q317 3 311 15Q299 26 279 25H83Q38 25 3 47"/>
    </svg>
    <strong>SWIM LEGENDS</strong>
  </div>
}
