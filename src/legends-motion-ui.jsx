import React from 'react'
import { options } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import { lineupOrder as order } from './legends-graphics/references.js'
import './legends-leo.css'
import './legends-animation.css'

export const squads=['Sverige','Finland','Brasilien','Japan','Sundsvall']
export { order }

export function Swimmers({members,selected,select}){
  return <div className="motion-roster" role="group" aria-label="Välj simmare">
    {order.map(i=><button type="button" key={i} aria-pressed={i===selected}
      aria-label={options.avatar[i]} onClick={()=>select(i)}>
      <Illustration model={members[i]} view="face"/>
      <span>{options.avatar[i]}<small>{squads[i]}</small></span>
    </button>)}
  </div>
}

const symbols={
  play:'M7 4L20 12L7 20Z',pause:'M8 5H10V19H8ZM15 5H17V19H15Z',
  prev:'M5 5V19M19 5L9 12L19 19Z',next:'M19 5V19M5 5L15 12L5 19Z',
  rig:'M12 7V14M7 10L12 8L17 10M12 14L7 20M12 14L17 20M14 4A2 2 0 1 1 10 4A2 2 0 1 1 14 4M3 8L6 10M21 8L18 10',
  compare:'M3 5H9V19H3ZM15 5H21V19H15ZM12 3V21',
  film:'M3 5H21V19H3ZM3 10H7M3 14H7M17 10H21M17 14H21M7 5V19M17 5V19',
  zoom:'M15 15L21 21M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M7 10H13M10 7V13',
}
export function SymbolIcon({name}) {
  return <svg viewBox="0 0 24 24" fill={['play','pause'].includes(name)?'currentColor':'none'}
    stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={symbols[name]}/>
  </svg>
}
