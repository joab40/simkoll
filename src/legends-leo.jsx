import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { initial, presets } from '../shared/legends-player.js'
import { Icon, groups } from './legends-design.jsx'
import { novaArtist } from './legends-graphics/nova/render.js'
import { original, randomKit, wardrobe } from './legends-graphics/leo/kit.js'
import { leoArtist } from './legends-graphics/leo/render.js'
import illustration from './legends-graphics/leo/leo.png'
import './legends-leo.css'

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
