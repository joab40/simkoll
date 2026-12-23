import React, { useState } from 'react'
import { bodyParts, neutralPart, options } from '../shared/legends-player.js'
import { Sprite } from './legends-wardrobe.jsx'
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
    {section==='body'?body:<>
      <div className="sl-look-current">
        <strong>{options[section][current]}</strong>
        <span>{hair&&model.cap?'Hårval tar av mössan':hair?'Välj frisyr':'Följer hårfärgen'}</span>
      </div>
      <div className="sl-look-grid" data-style={section} role="group" aria-label={sections[section]}>
        {options[section].map((label,i)=>{
          const next={...model,[section]:i,...(hair&&{cap:0})}
          return <button type="button" key={section+i} aria-pressed={i===current}
            title={label} aria-label={label} onClick={()=>change(next)}>
            <Sprite model={{...next,goggles:0,cap:0}} view="face"/>
            <span>{label}</span>
          </button>
        })}
      </div>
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
