import React, { useState } from 'react'
import { hairGroup, hairGroups, nordicCuts, modernCuts } from '../shared/legends-hair.js'
import { options } from '../shared/legends-player.js'
import { hairTones } from './legends-graphics/nova/materials.js'
import { skin,eyes } from './legends-graphics/materials.js'
import { Icon, Shape } from './legends-graphics/face/icons.jsx'
import { applyFace, applyStyle, groups, playerFace, sameFace } from './legends-graphics/face/model.js'
import { Illustration } from './legends-illustration.jsx'
import { FaceButton } from './legends-face-editor.jsx'
import './legends-salon.css'

const tabs={face:'Ansikte',hair:'Hår',details:'Detaljer',body:'Kropp',clothes:'Kläder'}
const pigments={hairColor:hairTones,skin,eyes}
const collections={Nordiskt:nordicCuts,Modernt:modernCuts,...hairGroups}

function Swatches({model,change,field,label}){
  return <div role="group" aria-label={label} className="sal-inks">
    <div className="sal-label">{label}<span>{options[field][model[field]]}</span></div>
    <div style={{'--columns':field==='hairColor'?6:options[field].length}}>
      {options[field].map((name,i)=>{
        const palette=pigments[field][i]
        const background=Array.isArray(palette)?'linear-gradient(125deg,'+[...palette].reverse().join(',')+')':palette
        return <button type="button" key={name} title={name} aria-label={name} aria-pressed={model[field]===i}
          onClick={()=>change({...model,[field]:i},field)}><i style={{background}}/></button>
      })}
    </div>
  </div>
}

function PortraitChoices({model,change,field,ids}){
  return <div className="sal-cuts" data-field={field} role="group" aria-label={field==='hair'?'Frisyr':'Skägg'}>
    {ids.map(i=>{
      const name=options[field][i]
      const next={...model,[field]:i}
      return <button type="button" key={field+i} aria-pressed={(model[field]??0)===i} title={name} aria-label={name}
        onClick={()=>change(next,field)}>
        <Illustration model={{...next,cap:0,goggles:0}} view="face"/>
        <span>{name}</span>
      </button>
    })}
  </div>
}
export function Beard({model,change}){
  return <PortraitChoices field="beard" {...{model,change}} ids={options.beard.map((_,i)=>i)}/>
}
export function Salon({model,change}){
  const [category,setCategory]=useState(null)
  const group=category??(model.hair<10||nordicCuts.includes(model.hair)?'Nordiskt':
    modernCuts.includes(model.hair)?'Modernt':hairGroup(model.hair))
  return <div className="salon" aria-label="Frisörsalongen" role="group">
    <div className="sal-label">Frisörsalongen <span>{options.hair[model.hair]}</span></div>
    <div className="sal-filter" role="group" aria-label="Hårtyp och längd">
      {Object.keys(collections).map(key=><button type="button" key={key} aria-pressed={group===key}
        onClick={()=>setCategory(key)}>{key}</button>)}
    </div>
    <PortraitChoices field="hair" ids={collections[group]} model={model} change={change}/>
    <Swatches field="hairColor" label="Hårfärg" {...{model,change}}/>
    <div role="group" aria-label="Färgeffekt" className="sal-effect">
      {options.hairFinish.map((name,i)=><button type="button" key={name} aria-pressed={(model.hairFinish??0)===i}
        onClick={()=>{const next={...model,hairFinish:i};if(!i)delete next.hairFinish;change(next,'hairFinish')}}>{name}</button>)}
    </div>
    {!!model.cap&&<button className="sal-cap" type="button" onClick={()=>change({...model,cap:0})}>Ta av badmössan även i simhallen</button>}
  </div>
}

function Shapes({model,change,group}){
  const values=playerFace(model)
  return <div className="sal-presets" role="group" aria-label={group.title}>
    {Object.entries({Original:{},...group.styles}).map(([name,style])=>{
      const next=applyStyle(values,group,style)
      return <button key={name} type="button" aria-pressed={sameFace(next,values)} onClick={()=>change(applyFace(model,next))}>
        <Shape part={group.id} name={name}/>{name}
      </button>
    })}
  </div>
}

export function LookStudio({model,change,onView,mode,bases,body,clothes,initialPart='face'}){
  const [part,setPart]=useState(initialPart)
  const [history,setHistory]=useState([])
  const values=playerFace(model)
  const portrait=part!=='body'&&part!=='clothes'
  function apply(next){
    if(model===next)return
    setHistory(items=>[...items.slice(-24),model])
    change(next)
    if(portrait)onView('look')
  }
  return <div className="sal-studio">
    <div role="group" aria-label="Min stil" className="sal-tabs">
      {Object.entries(tabs).map(([id,label])=>id==='clothes'&&!clothes?null:<button type="button" key={id}
        aria-pressed={part===id} onClick={()=>{setPart(id);onView(id==='clothes'?'stage':id==='body'?'motion':'look')}}>
        <Icon name={id}/>{label}</button>)}
    </div>
    {part==='face'&&<>
      {bases&&bases(apply)}
      <FaceButton model={model} change={apply} mode={mode}/>
      <div className="sal-label">Ansiktsform</div>
      <Shapes model={model} change={apply} group={groups[0]}/>
      <div className="sal-pair">
        <Swatches field="skin" label="Hudton" model={model} change={apply}/>
        <Swatches field="eyes" label="Ögon" model={model} change={apply}/>
      </div>
    </>}
    {part==='hair'&&<Salon model={model} change={apply}/>}
    {part==='details'&&<>
      <div className="sal-label">Ögonbryn</div>
      <Shapes model={model} change={apply} group={groups[2]}/>
      <div className="sal-filter" role="group" aria-label="Ansiktsdetaljer">
        {Object.entries(groups[5].extras).map(([key,label])=><button type="button" key={key} aria-pressed={values[key]}
          onClick={()=>apply(applyFace(model,{...values,[key]:!values[key]}))}>{label}</button>)}
      </div>
      <div className="sal-label">Skägg<span>Följer hårfärgen</span></div>
      <Beard model={model} change={apply}/>
    </>}
    {part==='body'&&body(apply)}
    {part==='clothes'&&clothes(apply)}
    <div className="sal-footer">
      <small>{portrait&&(model.cap||model.goggles)?'Porträtt utan mössa och glasögon':'Utseendet påverkar inte farten'}</small>
      <button type="button" disabled={!history.length} onClick={()=>{
        change(history.at(-1))
        if(portrait)onView('look')
        setHistory(history.slice(0,-1))
      }}><Icon name="undo"/>Ångra</button>
    </div>
  </div>
}
