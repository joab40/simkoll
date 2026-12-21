import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { initial, options, presets } from '../shared/legends-player.js'
import { Cap } from './legends-wardrobe.jsx'
import { capNames, capOrder } from './legends-graphics/caps.js'
import { novaArtist } from './legends-graphics/nova/render.js'
import { original, palette, patterns, watches, bands, randomKit, wardrobe } from './legends-graphics/leo/kit.js'
import { leoArtist, lenses } from './legends-graphics/leo/render.js'
import illustration from './legends-graphics/leo/leo.png'
import './legends-leo.css'

const icons = {
  mix:'M3 6H5C11 6 13 18 19 18H21M18 15L21 18L18 21M3 18H5Q7 18 9 15M15 9Q17 6 19 6H21M18 3L21 6L18 9',
  undo:'M9 5L3 11L9 17M3 11H15Q21 11 21 18',
  reset:'M4 5V11H10M4 11A8 8 0 1 1 6 18',
  check:'M4 12L9 17L20 6',
  none:'M5 5L19 19M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12',
  expand:'M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14',
  close:'M5 5L19 19M5 19L19 5',
  shirt:'M8 3Q12 10 16 3L22 7L19 12L17 11V21H7V11L5 12L2 7Z',
  cap:'M2 17C2 1 22 1 22 17V19Q12 17 2 19ZM6 13Q7 10 10 9',
  watch:'M8 6L9 2H15L16 6M8 18L9 22H15L16 18M19 12A7 7 0 1 1 5 12A7 7 0 1 1 19 12M12 9V12L14 13',
}
function Icon({name}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={icons[name]} />
  </svg>
}

function Illustration({kit}) {
  const ref = useRef(null)
  const [artist,setArtist] = useState(null)
  const [failed,setFailed] = useState(false)
  const [retry,setRetry] = useState(0)
  useEffect(()=>{
    let active = true
    const img = new Image()
    img.src = illustration
    img.decode().then(()=>{
      if (active) setArtist(()=>leoArtist(img))
    }).catch(()=>{ if (active) setFailed(true) })
    return ()=>{ active=false }
  },[retry])
  useLayoutEffect(()=>{ if (artist) artist(ref.current,kit) },[artist,kit])
  if (failed) return <div role="alert">Leo kunde inte laddas.
    <button type="button" onClick={()=>{setFailed(false);setRetry(n=>n+1)}}>Försök igen</button></div>
  if (!artist) return <span role="status">Hämtar Leo…</span>
  return <div className="leo-pose"><canvas ref={ref} width="1024" height="1536" role="img"
    aria-label="Leo med dina val i den nya illustrationen" /></div>
}

function StudioLeo() {
  const ref = useRef(null)
  useLayoutEffect(()=>{
    novaArtist()(ref.current,'idle',0,{model:{...initial,...presets[1]},view:'stage'})
  },[])
  return <div className="leo-pose"><canvas className="leo-old" ref={ref} width="1272" height="1800"
    role="img" aria-label="Leo i Avatarstudions grundform" /></div>
}

const cover = '/swim-legends-studio.jpg'
function Scene({kit,zoom,setZoom}) {
  const [compare,setCompare] = useState('')
  const dialog = useRef(null)
  return <div className="leo-preview">
    <div className="leo-stage" data-zoom={zoom} data-compare={compare}>
      {!compare && <div className="leo-name"><h2>Leo</h2><span><i/>Finland</span></div>}
      {compare && <div className="leo-frame">
        {compare==='cover' ? <>
          <div className="leo-pose"><div className="leo-print">
            <img src={cover} alt="Leo på omslaget" />
          </div></div>
          <button type="button" className="leo-label" onClick={()=>dialog.current.showModal()} aria-haspopup="dialog">
            Omslaget <Icon name="expand"/></button>
        </> : <><StudioLeo/><span className="leo-label">Avatarstudion</span></>}
      </div>}
      <div className="leo-frame">
        <Illustration kit={kit}/>
        {compare && <span className="leo-label">Prototyp</span>}
      </div>
    </div>
    <div className="leo-tools">
      <div role="group" aria-label="Utsnitt">
        {['Helfigur','Halvfigur','Ansikte'].map((text,index)=>
          <button type="button" key={text} aria-pressed={zoom===index} onClick={()=>setZoom(index)}>{text}</button>)}
      </div>
      <div role="group" aria-label="Jämför med">
        <span>Jämför med</span>
        {Object.entries({cover:'Omslag',studio:'Avatarstudio'}).map(([id,text])=>
          <button type="button" key={id} aria-pressed={compare===id} onClick={()=>setCompare(compare===id?'':id)}>
            {text}{compare===id && <Icon name="close"/>}
          </button>)}
      </div>
    </div>
    <dialog ref={dialog} aria-label="Omslaget till Swim Legends" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div><strong>Leo står längst till höger</strong>
        <button type="button" onClick={()=>dialog.current.close()}>Stäng <Icon name="close"/></button>
      </div>
      {compare==='cover' && <img src={cover} alt="Nova, Ren, Lia och Leo i simhallen" />}
    </dialog>
  </div>
}

function Colors({label,value,change}) {
  const custom = !palette[value]
  return <div className="leo-field" role="group" aria-label={label}>
    <h4>{label}<small>{palette[value] || value.toUpperCase()}</small></h4>
    <div className="leo-colors">
      {Object.entries(palette).map(([color,name])=>
        <button key={color} type="button" aria-label={name} title={name} className="leo-color"
          aria-pressed={value===color} style={{'--tone':color}} onClick={()=>change(color)}>
          {value===color && <Icon name="check"/>}
        </button>)}
      <label className="leo-color" title="Egen färg" data-custom={custom} style={{'--tone':value}}>
        <input type="color" aria-label={'Egen färg för '+label.toLowerCase()} value={value}
          onChange={event=>change(event.currentTarget.value)} />
        {custom && <Icon name="check"/>}
      </label>
    </div>
  </div>
}

function Choices({label,items,value,change}) {
  return <div className="leo-field" role="group" aria-label={label}>
    <h4>{label}</h4>
    <div className="leo-options">{Object.entries(items).map(([id,name])=>
      <button key={id} type="button" aria-pressed={String(value)===id}
        onClick={()=>change(Array.isArray(items)?Number(id):id)}>{name}</button>)}</div>
  </div>
}

const sets = [
  ['Hav','#182f70','#0645d8','#ffffff'],
  ['Lava','#f13c53','#242735','#ffbb19'],
  ['Norrsken','#242735','#984aff','#05c7bb'],
]
function Clothes({kit,change}) {
  return <>
    <div className="leo-field" role="group" aria-label="Färgkombinationer">
      <h4>Färgkombinationer</h4>
      <div className="leo-options leo-sets">
        {sets.map(([name,shirt,shorts,trim])=>
          <button key={name} type="button" onClick={()=>change({shirt,shorts,trim})}
            aria-pressed={kit.shirt===shirt && kit.shorts===shorts && kit.trim===trim}>
            <i style={{background:'linear-gradient(120deg,'+shirt+' 42%,'+trim+' 43% 55%,'+shorts+' 56%)'}}/>{name}
          </button>)}
      </div>
    </div>
    <Colors label="Tröja" value={kit.shirt} change={shirt=>change({shirt})}/>
    <Colors label="Badbyxor" value={kit.shorts} change={shorts=>change({shorts})}/>
    <Colors label="Detaljfärg" value={kit.trim} change={trim=>change({trim})}/>
    <Choices label="Mönster" items={patterns} value={kit.pattern} change={pattern=>change({pattern})}/>
  </>
}

function Headgear({kit,change}) {
  return <>
    <div className="leo-field" role="group" aria-label="Badmössa">
      <h4>Badmössa<small>{capNames[kit.cap]}</small></h4>
      <div className="leo-caps">{[0,...capOrder].map(id=>
        <button type="button" key={id} title={capNames[id]} aria-label={capNames[id]} aria-pressed={kit.cap===id}
          onClick={()=>change({cap:id})}>{id ? <Cap id={id}/> : <Icon name="none"/>}</button>)}</div>
    </div>
    <div className="leo-field" role="group" aria-label="Simglasögon">
      <h4>Simglasögon<small>{options.goggles[kit.goggles]}</small></h4>
      <div className="leo-options leo-lenses">{lenses.map((lens,i)=>
        <button type="button" key={i} title={options.goggles[i]} aria-label={options.goggles[i]} aria-pressed={kit.goggles===i}
          onClick={()=>change({goggles:i})}>
          {lens ? <i style={{'--lens':'linear-gradient(150deg,'+lens.join(',')+')'}}/> : <Icon name="none"/>}
        </button>)}</div>
    </div>
    {!!kit.goggles && <Choices label="Placering" items={options.position} value={kit.position} change={position=>change({position})}/>}
  </>
}

function Extras({kit,change}) {
  return <>
    <Choices label="Simklocka" items={watches} value={kit.watch} change={watch=>change({watch})}/>
    <Colors label="Klockarmband" value={kit.strap} change={strap=>change({watch:kit.watch||1,strap})}/>
    <Choices label="Svettband" items={bands} value={kit.band} change={band=>change({band})}/>
    <Colors label="Svettbandets färg" value={kit.cuff} change={cuff=>change({band:kit.band||1,cuff})}/>
  </>
}

const groups = [
  ['Kläder','shirt',Clothes], ['Simprylar','cap',Headgear], ['Tillbehör','watch',Extras],
]
export default function LeoPrototype() {
  const [history,change] = useReducer(wardrobe,[original])
  const kit = history.at(-1)
  const [zoom,setZoom] = useState(0)
  const [tab,setTab] = useState(0)
  const Panel = groups[tab][2]
  return <section className="leo" aria-label="Leo, grafisk prototyp">
    <div className="leo-layout">
      <Scene kit={kit} zoom={zoom} setZoom={setZoom}/>
      <aside className="leo-kit" aria-label="Kläder och utrustning för Leo">
        <div className="leo-head">
          <h3>Leos stil</h3>
          <button type="button" onClick={()=>{change(randomKit());setZoom(0)}}><Icon name="mix"/>Slumpa</button>
        </div>
        <div className="leo-tabs" role="group" aria-label="Välj utrustning">
          {groups.map(([name,icon],i)=>
            <button type="button" key={name} aria-pressed={i===tab}
              onClick={()=>{setTab(i);setZoom([0,2,1][i])}}><Icon name={icon}/>{name}</button>)}
        </div>
        <div className="leo-items"><Panel kit={kit} change={change}/></div>
        <div className="leo-bottom">
          <div className="leo-options">
            <button type="button" disabled={history.length===1} onClick={()=>change('undo')}><Icon name="undo"/>Ångra</button>
            <button type="button" disabled={Object.keys(original).every(key=>original[key]===kit[key])}
              onClick={()=>change(original)}><Icon name="reset"/>Återställ</button>
          </div>
          <small>Prova fritt. Inga val sparas på simmarkonton.</small>
        </div>
      </aside>
    </div>
  </section>
}
