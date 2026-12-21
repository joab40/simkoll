import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { groups, Icon } from './legends-design.jsx'
import { baseBuild, programs, programBuild } from './legends-graphics/nova/build.js'
import { original } from './legends-graphics/leo/kit.js'
import leo from './legends-graphics/leo/leo.png'
import { clips, fps } from './legends-graphics/animation/motion.js'
import { animationArtist } from './legends-graphics/animation/render.js'
import './legends-animation.css'

const symbols={
  play:'M7 4L20 12L7 20Z',pause:'M8 5H10V19H8ZM15 5H17V19H15Z',
  prev:'M5 5V19M19 5L9 12L19 19Z',next:'M19 5V19M5 5L15 12L5 19Z',
  rig:'M12 7V14M7 10L12 8L17 10M12 14L7 20M12 14L17 20M14 4A2 2 0 1 1 10 4A2 2 0 1 1 14 4M3 8L6 10M21 8L18 10',
  compare:'M3 5H9V19H3ZM15 5H21V19H15ZM12 3V21',
  film:'M3 5H21V19H3ZM3 10H7M3 14H7M17 10H21M17 14H21M7 5V19M17 5V19',
  zoom:'M15 15L21 21M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M7 10H13M10 7V13',
}
function SymbolIcon({name}) {
  return <svg viewBox="0 0 24 24" fill={['play','pause'].includes(name)?'currentColor':'none'}
    stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={symbols[name]}/>
  </svg>
}

function Thumbnail({artist,id,kit,build}){
  const ref=useRef(null)
  useLayoutEffect(()=>{
    artist?.(ref.current,{id,kit,build,time:clips[id].preview,thumbnail:true})
  },[artist,id,kit,build])
  return <canvas aria-hidden="true" ref={ref} width="214" height="206"/>
}

function BodySettings({program,setProgram,amount,setAmount}){
  return <div className="motion-body">
    <h3>Träningsprofil</h3>
    <div role="group" aria-label="Träningsprofil">
      {Object.entries({base:{label:'Grundform'},...programs}).map(([id,{label}])=>
        <button type="button" key={id} aria-pressed={id===program} onClick={()=>setProgram(id)}>{label}</button>)}
    </div>
    <label>Simulerade Gainz <b>{program==='base'?0:amount}</b>
      <input type="range" min="0" max="1200" step="25" value={program==='base'?0:amount}
        disabled={program==='base'} onChange={e=>setAmount(e.target.valueAsNumber)}/>
    </label>
    <p>Välj ett träningssätt och dra i reglaget för att se hur Leos kroppsform förändras. Pausa rörelsen för att jämföra samma pose.</p>
  </div>
}

function KitSettings({kit,setKit}){
  const [tab,setTab]=useState(1)
  const Panel=groups[tab][2]
  return <div className="kit-editor">
    <div className="kit-tabs" role="group" aria-label="Välj utrustning">
      {groups.map(([name,icon],i)=><button type="button" key={name}
        aria-pressed={i===tab} onClick={()=>setTab(i)}><Icon name={icon}/>{name}</button>)}
    </div>
    <div className="leo-items"><Panel kit={kit} change={patch=>setKit(k=>({...k,...patch}))}/></div>
    <button type="button" onClick={()=>setKit(original)} disabled={kit===original}><Icon name="reset"/>Återställ utrustning</button>
  </div>
}

function TransportButton({name,label,onClick,primary=false}){
  return <button type="button" className={primary?'motion-play':''} aria-label={label} title={label} onClick={onClick}>
    <SymbolIcon name={name}/>
  </button>
}

// The playhead lives in frames, not React renders. Keep fractional frames
// when changing speed and suspend the clock in background tabs.
function Player({id,artist,build,kit,compare,zoom,rig,playing,setPlaying,speed,setSpeed,cover,useCover,setUseCover}){
  const canvas=useRef(null), reference=useRef(null)
  const seek=useRef(null)
  const frames=clips[id].seconds*fps
  const head=useRef(playing?0:Math.round(clips[id].preview*frames))
  const slider=useRef(null), counter=useRef(null)
  const running=playing && !!artist
  useLayoutEffect(()=>{
    if(!artist)return
    let token, previous, drawn
    function render(){
      const frame=Math.floor(head.current)
      if(frame===drawn)return
      drawn=frame
      artist(canvas.current,{id,kit,build,time:frame/frames,zoom,rig})
      slider.current.value=frame
      slider.current.setAttribute('aria-valuetext','Bildruta '+(frame+1)+' av '+frames)
      slider.current.style.setProperty('--pos',frame/(frames-1)*100+'%')
      counter.current.textContent=(frame+1)+' / '+frames
    }
    function resize(){
      for(const node of [canvas.current,reference.current]){
        if(!node)continue
        const ratio=Math.min(2,Math.max(1.5,window.devicePixelRatio || 1))
        node.width=Math.max(1,Math.round(node.clientWidth*ratio))
        node.height=Math.max(1,Math.round(node.clientHeight*ratio))
      }
      if(compare)artist(reference.current,{id,time:0,reference:true,cover:useCover && cover,zoom})
      drawn=undefined
      render()
    }
    function tick(now){
      if(previous!=null)head.current=(head.current+(now-previous)*fps*speed/1000)%frames
      previous=now
      render()
      token=requestAnimationFrame(tick)
    }
    function play(){
      cancelAnimationFrame(token)
      previous=undefined
      if(running && !document.hidden)token=requestAnimationFrame(tick)
    }
    const observer=new ResizeObserver(resize)
    observer.observe(canvas.current)
    document.addEventListener('visibilitychange',play)
    resize()
    play()
    seek.current=frame=>{
      setPlaying(false)
      cancelAnimationFrame(token)
      head.current=frame
      render()
    }
    return ()=>{
      document.removeEventListener('visibilitychange',play)
      cancelAnimationFrame(token)
      observer.disconnect()
    }
  },[artist,id,frames,build,kit,compare,zoom,rig,running,speed,setPlaying,cover,useCover])

  function step(delta){
    seek.current((Math.floor(head.current)+frames+delta)%frames)
  }
  return <div className="motion-player">
    <div className="motion-stage" data-zoom={zoom} data-compare={compare}>
      {!compare && !zoom && <div className="leo-name"><h2>Leo</h2><span><i/>Finland</span></div>}
      {compare && <div className="motion-view">
        <div className="motion-reference" role="group" aria-label="Referensbild">
          <button type="button" aria-pressed={!useCover} onClick={()=>setUseCover(false)}>Grundbild</button>
          <button type="button" disabled={!cover} aria-pressed={useCover} onClick={()=>setUseCover(true)}>
            {cover===false?'Bild saknas':'Omslag'}</button>
        </div>
        <canvas ref={reference} role="img" aria-label={useCover?'Leo på omslaget':'Leos illustrerade grundpose'}/></div>}
      <div className="motion-view">{compare && <span>Animation</span>}
        <canvas ref={canvas} role="img" aria-label={'Leo i rörelse, '+clips[id].title.toLowerCase()}/>
      </div>
    </div>
    <div className="motion-transport">
      <div className="motion-status">
        <strong><i data-playing={running}/>{clips[id].title}</strong>
        <span>Bildruta <b ref={counter}/></span>
      </div>
      <input type="range" min="0" max={frames-1} step="1" defaultValue={head.current}
        ref={slider} onInput={e=>seek.current(e.currentTarget.valueAsNumber)} aria-label="Välj bildruta" />
      <div className="motion-bar">
        <div role="group" aria-label="Uppspelning">
          <TransportButton name="prev" label="Föregående bildruta" onClick={()=>step(-1)}/>
          <TransportButton name={playing?'pause':'play'} primary label={playing?'Pausa':'Spela'} onClick={()=>setPlaying(!playing)}/>
          <TransportButton name="next" label="Nästa bildruta" onClick={()=>step(1)}/>
        </div>
        <div className="motion-speed" role="group" aria-label="Hastighet">
          {[.25,.5,1].map(n=><button type="button" key={n} aria-pressed={speed===n}
            onClick={()=>setSpeed(n)}>{String(n).replace('.',',')}×</button>)}
        </div>
      </div>
    </div>
  </div>
}

export default function AnimationStudio(){
  const [artist,setArtist]=useState(null)
  const [retry,setRetry]=useState(0)
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [speed,setSpeed]=useState(1)
  const [id,setId]=useState('idle')
  const [zoom,setZoom]=useState(0)
  const [rig,setRig]=useState(false)
  const [compare,setCompare]=useState(false)
  const [cover,setCover]=useState(null)
  const [useCover,setUseCover]=useState(false)
  const [tab,setTab]=useState(0)
  const [program,setProgram]=useState('base')
  const [amount,setAmount]=useState(800)
  const [kit,setKit]=useState(original)
  const build=useMemo(()=>program==='base'?baseBuild:programBuild(program,amount),[program,amount])
  useEffect(()=>{
    if(!compare || cover!==null)return
    let active=true
    const img=new Image()
    img.src='/swim-legends-studio.jpg'
    img.decode().then(()=>{if(active)setCover(img)}).catch(()=>{if(active)setCover(false)})
    return ()=>{active=false}
  },[compare,cover])
  useEffect(()=>{
    let active=true
    const img=new Image()
    img.src=leo
    img.decode().then(()=>{
      if(active)setArtist(()=>animationArtist(img))
    }).catch(()=>{if(active)setArtist(false)})
    return ()=>{active=false}
  },[retry])
  return <section className="leo motion-studio" aria-label="Animationsstudio">
    <div className="motion-top">
      <div className="motion-brand"><span>Swim Legends</span><h2>Animationsstudio</h2></div>
      <div role="group" aria-label="Granskning">
        <button type="button" aria-pressed={rig} onClick={()=>setRig(!rig)}><SymbolIcon name="rig"/>Visa leder</button>
        <button type="button" aria-pressed={compare} onClick={()=>{setCompare(!compare);if(cover===false)setCover(null)}}><SymbolIcon name="compare"/>Jämför</button>
      </div>
    </div>
    {!artist ? <div className="motion-loading" role="status">{artist===false?<>Leo kunde inte laddas.
      <button type="button" onClick={()=>{setArtist(null);setRetry(n=>n+1)}}>Försök igen</button></>:'Hämtar Leo…'}</div> :
    <div className="motion-grid">
      <Player key={id} {...{id,artist,build,kit,compare,zoom,rig,playing,setPlaying,speed,setSpeed,cover,useCover,setUseCover}}/>
      <aside className="motion-sidebar" aria-label="Verktyg">
        <div className="motion-tabs" role="group" aria-label="Välj verktyg">
          {['Rörelser','Kropp','Utrustning'].map((name,i)=><button key={i} type="button" aria-pressed={tab===i}
            onClick={()=>setTab(i)}>{i===2?<Icon name="shirt"/>:<SymbolIcon name={i?'rig':'film'}/>}{name}</button>)}
        </div>
        {tab===0 && <div className="motion-list" role="group" aria-label="Välj rörelse">
          {Object.entries(clips).map(([key,clip])=>
            <button type="button" key={key} aria-pressed={id===key} onClick={()=>setId(key)}>
              <Thumbnail artist={artist} id={key} kit={kit} build={build}/>
              <span><strong>{clip.title}</strong><small>{clip.detail}</small></span>
              <b>{clip.seconds} s</b>
            </button>)}
        </div>}
        {tab===1 && <BodySettings {...{program,setProgram,amount,setAmount}}/>}
        {tab===2 && <KitSettings kit={kit} setKit={setKit}/>}
        <div className="motion-camera">
          <h3><SymbolIcon name="zoom"/>Utsnitt</h3>
          <div role="group" aria-label="Utsnitt">
            {['Helfigur','Axlar','Ansikte'].map((name,i)=><button type="button" key={name}
              aria-pressed={zoom===i} onClick={()=>setZoom(i)}>{name}</button>)}
          </div>
        </div>
        <small>Du provar lokalt. Inga simmarkonton påverkas.</small>
      </aside>
    </div>}
  </section>
}
