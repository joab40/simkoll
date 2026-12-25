import React, { useLayoutEffect, useRef, useState } from 'react'
import { initial, options, presets } from '../shared/legends-player.js'
import { Illustration, paintLook, requestArtist } from './legends-illustration.jsx'
import { eyes } from './legends-graphics/materials.js'
import { Icon, Shape } from './legends-graphics/face/icons.jsx'
import { applyFace, playerFace, applyStyle, beginDraft, browColors, editDraft, faceValues, groups, limit, randomFace, sameFace, subjects } from './legends-graphics/face/model.js'
import { browPalette } from './legends-graphics/face/render.js'
import './legends-face-studio.css'

const thumbnails=subjects.map(avatar=>({...initial,...presets[avatar],cap:0,goggles:0,position:1}))
const storageKey = (accountId,id)=>'simkoll-legends-face-v1-'+accountId+'-'+id
function readDraft(accountId,id){
  let saved
  try {
    if(accountId)saved=JSON.parse(localStorage.getItem(storageKey(accountId,id)))
  }catch{ /* Storage may be disabled or a previous draft damaged. */ }
  return beginDraft(id,saved)
}

function FaceCanvas({avatar,gear,values,view,zoom,player}){
  const [cuts,setCuts]=useState({})
  const cut=cuts[avatar]??(avatar===4?64:50)
  const [attempt,retry]=useState(0)
  const [status,setStatus]=useState('loading')
  const before=useRef(null), after=useRef(null)
  const latest=useRef(values)
  const draw=useRef(null)
  useLayoutEffect(()=>{
    const base=player ?? thumbnails.find(m=>m.avatar===avatar)
    const model=gear ? player ?? {...base,cap:avatar===1?13:14,goggles:avatar===1?5:4} :
      {...base,cap:0,goggles:0}
    setStatus('loading')
    const release=requestArtist(model,paint=>{
      // Preview and account avatars use exactly the same renderer. Keep
      // the original immutable and coalesce drag events into one redraw.
      draw.current=(canvas,face)=>paintLook(paint,canvas,applyFace(model,face),'face')
      paintLook(paint,before.current,model,'face')
      draw.current(after.current,latest.current)
      setStatus('ready')
    },()=>setStatus('error'))
    return ()=>{
      release()
      draw.current=null
    }
  },[avatar,gear,attempt,player])
  useLayoutEffect(()=>{
    latest.current=values
    if(!draw.current)return
    const frame=requestAnimationFrame(()=>draw.current?.(after.current,values))
    return ()=>cancelAnimationFrame(frame)
  },[values])

  const split=view==='split'
  const value=split?cut:view==='original'?100:0
  return <div className="fs-frame" data-zoom={zoom} data-avatar={avatar} style={{'--cut':value+'%'}}>
    <div className="fs-layers" role="img" aria-label={options.avatar[avatar]+' · '+(player&&view==='original'?'Före':views[view])} data-ready={status==='ready'}>
      <div className="fs-after"><canvas width="480" height="480" ref={after}/></div>
      <div className="fs-before"><canvas width="480" height="480" ref={before}/></div>
    </div>
    {status==='loading' && <span role="status">Hämtar porträtt…</span>}
    {status==='error' && <button type="button" onClick={()=>retry(n=>n+1)}>Porträttet kunde inte visas. Försök igen</button>}
    {split && <div className="fs-divider">
      <input type="range" min="0" max="100" value={cut} aria-label={player?"Andel före ändring":"Andel original"} aria-valuetext={cut+(player?' procent före ändring':' procent original')}
        onChange={event=>setCuts({...cuts,[avatar]:event.currentTarget.valueAsNumber})}/>
      <span><Icon name="handle"/></span>
    </div>}
  </div>
}

const views={original:'Original',edit:'Min version',split:'Jämför'}

function Preview({avatar,values,view,setView,player}){
  const [gear,setGear]=useState(false)
  const [zoom,setZoom]=useState(false)
  const before=player?'Före':'Original'
  return <div className="fs-stage">
    <div className="fs-orbit" aria-hidden="true"/>
    <FaceCanvas {...{avatar,values,gear,view,zoom,player}}/>
    <div className="fs-camera">
      {(!player || !!player.cap || !!player.goggles) && <button type="button" aria-pressed={gear} aria-label="Badmössa och simglasögon" title="Badmössa och simglasögon" onClick={()=>setGear(!gear)}>
        <Icon name="goggles"/><span>Utrustning</span>
      </button>}
      <button type="button" aria-pressed={zoom} aria-label="Närbild" title="Närbild" onClick={()=>setZoom(!zoom)}><Icon name={zoom?'shrink':'zoom'}/></button>
    </div>
    {view==='split' && <div className="fs-legend"><span>{before}</span><span>Min version</span></div>}
    <div className="fs-views" role="group" aria-label="Jämförelse">
      {Object.entries(views).map(([id,name])=><button type="button" key={id} aria-pressed={view===id} onClick={()=>setView(id)}>
        {id==='split' && <Icon name="split"/>}{id==='original'?before:name}
      </button>)}
    </div>
  </div>
}

function Slider({label,value,onChange}){
  const gesture=useRef(null)
  const valueText=value>0?'+'+value:String(value)
  return <div className="fs-slider">
    <span>{label}</span>
    <button type="button" aria-label={'Minska '+label.toLowerCase()} disabled={value===-limit} onClick={()=>onChange(value-1)}><Icon name="minus"/></button>
    <input type="range" min={-limit} max={limit} step="1" value={value} aria-label={label}
      style={{'--value':50+value/limit*50+'%'}} aria-valuetext={value?valueText:'Original'}
      onPointerDown={()=>{gesture.current=Symbol()}}
      onPointerUp={()=>{gesture.current=null}} onPointerCancel={()=>{gesture.current=null}}
      onKeyDown={()=>{gesture.current=null}}
      onChange={event=>onChange(event.currentTarget.valueAsNumber,gesture.current)}/>
    <button type="button" aria-label={'Öka '+label.toLowerCase()} disabled={value===limit} onClick={()=>onChange(value+1)}><Icon name="plus"/></button>
    <strong>{valueText}</strong>
  </div>
}

function Palette({field,value,onChange}){
  const iris=field==='iris'
  const names=iris?options.eyes:browColors
  const colors=iris?eyes:browPalette
  const label=iris?'Ögonfärg':'Brynfärg'
  return <div className="fs-palette" role="group" aria-label={label}>
    <span>{label}<small>{names[value]}</small></span>
    {names.map((name,i)=><button type="button" key={name}
      aria-label={name==='Original'?label+' i original':name} title={name} aria-pressed={value===i} style={{'--paint':colors[i]}}
      onClick={()=>onChange(i)}>
      {i===value?<Icon name="check"/>:!colors[i] && <Icon name="reset"/>}
    </button>)}
  </div>
}

function Controls({avatar,values,change}){
  const [group,select]=useState(groups[0])
  const {id,title,styles,controls,color,extras}=group
  const reset={...applyStyle(values,group)}
  if(color)reset[color]=faceValues(avatar)[color]
  if(extras)for(const key of Object.keys(extras))reset[key]=false
  return <div className="fs-panel">
    <div className="fs-tabs" role="group" aria-label="Ansiktsdel">
      {groups.map(g=><button key={g.id} type="button" aria-pressed={g===group} onClick={()=>select(g)}>
        <Icon name={g.id}/>{g.label}
      </button>)}
    </div>
    <div className="fs-settings">
      <div className="fs-subhead">
        <h3>{title}</h3>
        <button type="button" onClick={()=>change(reset)} disabled={sameFace(values,reset)}>
          <Icon name="reset"/>Återställ del
        </button>
      </div>
      {styles && <div className="fs-shapes" role="group" aria-label={title} style={{'--count':1+Object.keys(styles).length}}>
        {Object.entries({Original:{},...styles}).map(([name,style])=>{
          const next=applyStyle(values,group,style)
          return <button type="button" key={name} aria-label={name==='Original'?title+' i original':name} aria-pressed={sameFace(values,next)} onClick={()=>change(next)}>
            <Shape part={id} name={name}/>{name}
          </button>
        })}
      </div>}
      {extras && <div className="fs-extras">
        {Object.entries(extras).map(([key,name])=><button type="button" key={key} aria-pressed={values[key]}
          onClick={()=>change({...values,[key]:!values[key]})}>
          {name}<span aria-hidden="true"/>
        </button>)}
      </div>}
      <div className="fs-sliders">
        {Object.entries(controls).map(([key,label])=><Slider key={key} label={label} value={values[key]}
          onChange={(v,gesture)=>change({...values,[key]:v},gesture)}/>)}
      </div>
      {color && <Palette field={color} value={values[color]} onChange={v=>change({...values,[color]:v})}/>}
    </div>
  </div>
}

export default function FaceStudio({accountId,visible=true,player,onApply,onCancel,hint}){
  const [avatar,select]=useState(player?.avatar??subjects[0])
  const [drafts,setDrafts]=useState(()=>player ?
    {[avatar]:beginDraft(avatar,playerFace(player))} :
    Object.fromEntries(subjects.map(id=>[id,readDraft(accountId,id)])))
  const [view,setView]=useState('edit')
  const [notice,setNotice]=useState('')
  const draft=drafts[avatar]
  const {current,saved,past,future}=draft
  const dirty=!sameFace(current,saved)
  const name=options.avatar[avatar]

  function update(action,values,gesture){
    setDrafts(previous=>({...previous,[avatar]:editDraft(previous[avatar],action,values,gesture)}))
    if(action!=='save'){
      if(view==='original')setView('edit')
      setNotice('')
    }
  }
  function change(values,gesture){update('edit',values,gesture)}
  function save(){
    if(player){
      onApply(applyFace(player,current))
      return
    }
    try{
      localStorage.setItem(storageKey(accountId,avatar),JSON.stringify(current))
      update('save')
      setNotice('Utkastet för '+name+' är sparat i den här webbläsaren.')
    }catch{
      setNotice('Kunde inte spara. Kontrollera att webbläsaren tillåter lokal lagring.')
    }
  }

  if(!visible)return null
  return <section className="fs-root" aria-label="Ansiktsstudio">
    <div className="fs-shell">
      <header className="fs-header">
        <h2><Icon name="scan"/>{player?'Mitt ansikte':'Ansiktsstudio'}</h2>
        {!player && <div className="fs-people" role="group" aria-label="Grundfigur">
          {thumbnails.map(model=><button type="button" key={model.avatar} aria-pressed={model.avatar===avatar}
            onClick={()=>{ select(model.avatar); setNotice('') }}>
            <Illustration model={model} view="face"/>{options.avatar[model.avatar]}
            {!sameFace(drafts[model.avatar].current,drafts[model.avatar].saved) && <i title="Osparade ändringar" aria-hidden="true"/>}
          </button>)}
        </div>}
        <div className="fs-actions">
          <button type="button" title="Ångra" aria-label="Ångra" disabled={!past.length} onClick={()=>update('undo')}><Icon name="undo"/></button>
          <button type="button" title="Gör om" aria-label="Gör om" disabled={!future.length} onClick={()=>update('redo')}><Icon name="redo"/></button>
          {player && <button type="button" className="fs-cancel" onClick={onCancel} aria-label="Avbryt ansiktsändringar">Avbryt</button>}
        </div>
      </header>
      <Preview avatar={avatar} values={current} view={view} setView={setView} player={player}/>
      <Controls avatar={avatar} values={current} change={change}/>
      <div className="fs-footer">
        <div className="fs-try">
          <button type="button" onClick={()=>change(randomFace(avatar))}><Icon name="shuffle"/>Slumpa ansikte</button>
          <button type="button" disabled={sameFace(current,faceValues(avatar))} onClick={()=>change(faceValues(avatar))}><Icon name="reset"/>Återställ allt</button>
        </div>
        <p role="status">{player ? hint : notice || (accountId ? 'Tränartest · Utkast sparas bara i den här webbläsaren.' : 'Tränartest · Logga in för att spara utkast.')}</p>
        <button type="button" className="fs-save" onClick={save} disabled={(!player&&!accountId) || !dirty}>
          <Icon name={player || (notice && !dirty)?'check':'save'}/>{player?'Använd ansikte':notice && !dirty?'Sparat':'Spara utkast'}
        </button>
      </div>
    </div>
  </section>
}
