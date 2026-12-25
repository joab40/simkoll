import React, { useState } from 'react'
import { bodyParts, neutralPart, options } from '../shared/legends-player.js'
import { Salon, Beard } from './legends-salon.jsx'
import './legends-appearance.css'

const sections = { hair:'Frisyr', beard:'Skägg', body:'Kropp' }

export function AppearancePicker({model,change,onView,body,colors}){
  const [section,setSection]=useState('hair')
  const current=model[section]??0
  const hair=section==='hair'
  return <div className="sl-look">
    <div className="sl-look-tabs" role="group" aria-label="Anpassa utseende">
      {Object.entries(sections).map(([id,label])=>id==='body'&&!body ? null :
        <button type="button" key={id} aria-pressed={section===id} onClick={()=>{
          setSection(id)
          onView?.(id==='body'?'motion':'face')
        }}>{label}</button>)}
    </div>
    {section==='body'?body:hair?<Salon model={model} change={next=>{change({...next,cap:0});onView?.('face')}}/>:<>
      <div className="sl-look-current"><strong>{options.beard[current]}</strong><span>Följer hårfärgen</span></div>
      <Beard model={model} change={change}/>
      {colors?.(section)}
    </>}
  </div>
}

export function BodyControls({model,change}){
  const changed=Object.keys(bodyParts).some(key=>(model[key]??neutralPart)!==neutralPart)
  function reset(){
    const next={...model}
    for(const key of Object.keys(bodyParts))delete next[key]
    change(next)
  }
  return <div className="sl-shape" role="group" aria-label="Proportioner">
    <div className="sl-look-current">
      <strong>Proportioner</strong>
      <button type="button" disabled={!changed} onClick={reset} aria-label="Återställ proportioner">Återställ</button>
    </div>
    {Object.entries(bodyParts).map(([key,label])=>{
      const value=model[key]??neutralPart
      const update=n=>change({...model,[key]:n})
      const last=options[key].length-1
      return <div className="sl-shape-row" key={key}>
        <span>{label}<small>{options[key][value]}</small></span>
        <button type="button" aria-label={'Minska '+label.toLowerCase()} disabled={!value} onClick={()=>update(value-1)}>−</button>
        <input type="range" min="0" max={last} step="1" value={value}
          aria-label={label} aria-valuetext={options[key][value]} onChange={event=>update(event.target.valueAsNumber)}/>
        <button type="button" aria-label={'Öka '+label.toLowerCase()} disabled={value===last} onClick={()=>update(value+1)}>+</button>
      </div>
    })}
    <small>Reglagen ändrar bara utseendet. Fart och poäng påverkas inte.</small>
  </div>
}
