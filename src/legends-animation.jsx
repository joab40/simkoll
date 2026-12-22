import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { groups, Icon, Choices } from './legends-design.jsx'
import { baseBuild, programs, programBuild } from './legends-graphics/nova/build.js'
import { defaultSize, options } from '../shared/legends-player.js'
import { customize, kitFor } from '../shared/legends-outfit.js'
import { loadTeam } from './legends-wardrobe.jsx'
import { Illustration } from './legends-illustration.jsx'
import { gameFrame, useMotionArtist } from './legends-motion.js'
import { clips, fps } from './legends-graphics/animation/motion.js'
import './legends-animation.css'

const squads=['Sverige','Finland','Brasilien','Japan','Sundsvall']
const order=[4,1,0,3,2]

function Swimmers({members,selected,select}){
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
function SymbolIcon({name}) {
  return <svg viewBox="0 0 24 24" fill={['play','pause'].includes(name)?'currentColor':'none'}
    stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={symbols[name]}/>
  </svg>
}

// Extra lanes subscribe to the player's clock. Joining a paused comparison
// paints the current frame immediately, even when the image decodes later.
function Lane({model,clock,active,canvas,build,id,zoom,rig}){
  const [artist,retry]=useMotionArtist(model,!active)
  const ref=useRef(null)
  const label=options.avatar[model.avatar]
  useLayoutEffect(()=>{
    if(!artist)return
    const node=ref.current
    const draw=time=>{
      if(!clock.width)return
      if(node.width!==clock.width || node.height!==clock.height){
        node.width=clock.width
        node.height=clock.height
      }
      artist(node,{id,time,zoom,build,rig,lineup:true})
    }
    clock.lanes.set(node,draw)
    draw(clock.time)
    return ()=>{clock.lanes.delete(node)}
  },[artist,id,clock,build,zoom,rig])
  return <div className="motion-view motion-lane" data-current={active}>
    <canvas ref={active?canvas:ref} role="img" aria-label={label+' i rörelse'}/>
    {artist===false?<button type="button" onClick={retry}>Försök igen</button>:<span>{label}</span>}
  </div>
}

function Thumbnail({artist,id,build}){
  const ref=useRef(null)
  useLayoutEffect(()=>{
    if(artist)artist(ref.current,{id,build,time:clips[id].preview,thumbnail:true})
  },[artist,id,build])
  return <canvas aria-hidden="true" ref={ref} width="214" height="206"/>
}

function BodySettings({model,update,program,setProgram,amount,setAmount}){
  return <div className="motion-body">
    <h3>Avatarstorlek <small>· {options.avatar[model.avatar]}</small></h3>
    <div role="group" aria-label="Avatarstorlek" className="motion-size">
      {options.size.map((label,size)=><button type="button" key={label}
        aria-pressed={size===(model.size??defaultSize)} onClick={()=>update({...model,size})}>{label}</button>)}
    </div>
    <h3>Kroppsform</h3>
    <div role="group" aria-label="Kroppsform">
      {options.build.map((label,build)=><button type="button" key={label}
        aria-pressed={model.build===build} onClick={()=>update({...model,build})}>{label}</button>)}
    </div>
    <h3>Träningsprofil</h3>
    <div role="group" aria-label="Träningsprofil">
      {Object.entries({base:{label:'Grundform'},...programs}).map(([id,{label}])=>
        <button type="button" key={id} aria-pressed={id===program} onClick={()=>setProgram(id)}>{label}</button>)}
    </div>
    <label>Simulerade Gainz <b>{program==='base'?0:amount}</b>
      <input type="range" min="0" max="1200" step="25" value={program==='base'?0:amount}
        disabled={program==='base'} onChange={e=>setAmount(e.target.valueAsNumber)}/>
    </label>
    <p>Storlek och kroppsform gäller {options.avatar[model.avatar]}. I jämförelsen tränar alla fem med samma profil.</p>
  </div>
}

function KitSettings({model,update,original}){
  const kit=kitFor(model)
  const saved=kitFor(original)
  const changed=model.hair!==original.hair || Object.keys(kit).some(key=>kit[key]!==saved[key])
  const [tab,setTab]=useState(1)
  const Panel=groups[tab][2]
  return <div className="kit-editor">
    <div className="kit-tabs" role="group" aria-label="Välj utrustning">
      {groups.map(([name,icon],i)=><button type="button" key={name}
        aria-pressed={i===tab} onClick={()=>setTab(i)}><Icon name={icon}/>{name}</button>)}
    </div>
    <div className="leo-items">
      {tab===1 && <Choices label="Frisyr utan mössa" items={options.hair} value={model.cap?-1:model.hair}
        change={hair=>update({...model,hair,cap:0})}/>}
      <Panel kit={kit} avatar={model.avatar} change={patch=>update(customize(model,patch))}/>
    </div>
    <button type="button" onClick={()=>update({...original,build:model.build,size:model.size??defaultSize})}
      disabled={!changed}><Icon name="reset"/>Återställ utrustning</button>
  </div>
}

function TransportButton({name,label,onClick,primary=false}){
  return <button type="button" className={primary?'motion-play':''} aria-label={label} title={label} onClick={onClick}>
    <SymbolIcon name={name}/>
  </button>
}

// The playhead lives in frames, not React renders. Keep fractional frames
// when changing speed and suspend the clock in background tabs.
function Player({id,artist,model,members,build,compare,zoom,rig,playing,setPlaying,speed,setSpeed,cover,source,setSource,retry}){
  const name=options.avatar[model.avatar]
  const game=compare && source==='game'
  const team=compare && source==='team'
  const [clock]=useState(()=>({time:0,lanes:new Map()}))
  const canvas=useRef(null), reference=useRef(null)
  const seek=useRef(null)
  const frames=clips[id].seconds*fps
  const head=useRef(0)
  const previousClip=useRef(null)
  const slider=useRef(null), counter=useRef(null)
  const running=playing && !!artist
  useLayoutEffect(()=>{
    if(!artist)return
    if(previousClip.current!==id){
      previousClip.current=id
      head.current=running?0:Math.round(clips[id].preview*frames)
    }
    let token, previous, drawn
    function render(){
      const frame=Math.floor(head.current)
      if(frame===drawn)return
      drawn=frame
      const time=frame/frames
      artist(canvas.current,{id,build,time,zoom,rig,lineup:team})
      clock.time=time
      for(const draw of clock.lanes.values())draw(time)
      if(game)artist(reference.current,{id,time,build,view:'stage'})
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
      clock.width=canvas.current.width
      clock.height=canvas.current.height
      if(game){
        reference.current.width=gameFrame[0]
        reference.current.height=gameFrame[1]
      }else if(compare && !team){
        artist(reference.current,{id,time:0,build,reference:true,cover:source==='cover' && cover,zoom})
      }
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
    if(reference.current)observer.observe(reference.current)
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
      seek.current=null
      document.removeEventListener('visibilitychange',play)
      cancelAnimationFrame(token)
      observer.disconnect()
    }
  },[artist,id,frames,build,compare,zoom,rig,running,speed,setPlaying,cover,source,game,team,clock])

  function step(delta){
    seek.current?.((Math.floor(head.current)+frames+delta)%frames)
  }
  return <div className="motion-player">
    {compare && <div className="motion-reference" role="group" aria-label="Jämförelse">
      <button type="button" aria-pressed={source==='base'} onClick={()=>setSource('base')}>Grundbild</button>
      <button type="button" aria-pressed={game} onClick={()=>setSource('game')}>Spelvy</button>
      <button type="button" aria-pressed={team} onClick={()=>setSource('team')}>Alla fem</button>
      {model.avatar===1 && <button type="button" disabled={!cover} aria-pressed={source==='cover'} onClick={()=>setSource('cover')}>
        {cover===false?'Bild saknas':'Omslag'}</button>}
    </div>}
    <div className="motion-stage" data-zoom={zoom} data-compare={compare} data-team={team} aria-busy={artist===null}>
      {!artist && <div className="motion-loading" role="status">{artist===false?<>{name} kunde inte laddas.
        <button type="button" onClick={retry}>Försök igen</button></>:'Hämtar '+name+'…'}</div>}
      {!compare && !zoom && <div className="leo-name"><h2>{name}</h2><span>{squads[model.avatar]}</span></div>}
      {team?<div className="motion-team" data-id={id} data-zoom={zoom}>
        {order.map(i=><Lane key={i} active={i===model.avatar} model={members[i]}
          {...{canvas,clock,id,zoom,build,rig}}/>)}
      </div>:<>
      {compare && <div className="motion-view" data-game={game}>
        <span>{{base:'Grundbild',game:'Spelvy',cover:'Omslag'}[source]}</span>
        <canvas ref={reference} role="img" aria-label={name+({base:' i grundpose',game:' i spelet',cover:' på omslaget'})[source]}/>
      </div>}
      <div className="motion-view">{compare && <span>Animation</span>}
        <canvas ref={canvas} role="img" aria-label={name+' i rörelse, '+clips[id].title.toLowerCase()}/>
      </div>
      </>}
    </div>
    <div className="motion-transport">
      <div className="motion-status">
        <strong><i data-playing={running}/>{clips[id].title}</strong>
        <span>Bildruta <b ref={counter}/></span>
      </div>
      <input type="range" min="0" max={frames-1} step="1" defaultValue={head.current}
        ref={slider} onInput={e=>seek.current?.(e.currentTarget.valueAsNumber)} aria-label="Välj bildruta" />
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

export default function AnimationStudio({accountId}){
  const [original]=useState(()=>loadTeam(accountId?'simkoll-legends-avatar-v1-'+accountId:null).members)
  const [members,setMembers]=useState(original)
  const [selected,select]=useState(4)
  const model=members[selected]
  const update=value=>setMembers(all=>all.map((item,i)=>i===selected?value:item))
  const [artist,retry]=useMotionArtist(model)
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [speed,setSpeed]=useState(1)
  const [id,setId]=useState('idle')
  const [zoom,setZoom]=useState(0)
  const [rig,setRig]=useState(false)
  const [compare,setCompare]=useState(false)
  const [cover,setCover]=useState(null)
  const [source,setSource]=useState('base')
  const [tab,setTab]=useState(0)
  const [program,setProgram]=useState('base')
  const [amount,setAmount]=useState(800)
  const build=useMemo(()=>program==='base'?baseBuild:programBuild(program,amount),[program,amount])
  useEffect(()=>{
    if(!compare || selected!==1 || cover!==null)return
    let active=true
    const img=new Image()
    img.src='/swim-legends-studio.jpg'
    img.decode().then(()=>{if(active)setCover(img)}).catch(()=>{if(active)setCover(false)})
    return ()=>{active=false}
  },[compare,cover,selected])
  return <section className="leo motion-studio" aria-label="Animationsstudio">
    <div className="motion-top">
      <div className="motion-brand"><span>Swim Legends</span><h2>Animationsstudio</h2></div>
      <div role="group" aria-label="Granskning">
        <button type="button" aria-pressed={rig} onClick={()=>setRig(!rig)}><SymbolIcon name="rig"/>Visa leder</button>
        <button type="button" aria-pressed={compare} onClick={()=>{setCompare(!compare);if(cover===false)setCover(null)}}><SymbolIcon name="compare"/>Jämför</button>
      </div>
    </div>
    <Swimmers {...{members,selected}} select={i=>{
      if(i!==1 && source==='cover')setSource('base')
      select(i)
    }}/>
    <div className="motion-grid">
      <Player {...{id,artist,build,model,members,compare,zoom,rig,playing,setPlaying,speed,setSpeed,cover,source,setSource,retry}}/>
      <aside className="motion-sidebar" aria-label="Verktyg">
        <div className="motion-tabs" role="group" aria-label="Välj verktyg">
          {['Rörelser','Kropp','Utrustning'].map((name,i)=><button key={i} type="button" aria-pressed={tab===i}
            onClick={()=>setTab(i)}>{i===2?<Icon name="shirt"/>:<SymbolIcon name={i?'rig':'film'}/>}{name}</button>)}
        </div>
        {tab===0 && <div className="motion-list" role="group" aria-label="Välj rörelse">
          {Object.entries(clips).map(([key,clip])=>
            <button type="button" key={key} aria-pressed={id===key} onClick={()=>setId(key)}>
              <Thumbnail artist={artist} id={key} build={build}/>
              <span><strong>{clip.title}</strong><small>{clip.detail}</small></span>
              <b>{clip.seconds} s</b>
            </button>)}
        </div>}
        {tab===1 && <BodySettings {...{model,program,setProgram,amount,setAmount}}
          update={next=>{setZoom(0);update(next)}}/>}
        {tab===2 && <KitSettings model={model} update={update} original={original[selected]}/>}
        <div className="motion-camera">
          <h3><SymbolIcon name="zoom"/>Utsnitt</h3>
          <div role="group" aria-label="Utsnitt">
            {['Helfigur','Axlar','Ansikte'].map((name,i)=><button type="button" key={name}
              aria-pressed={zoom===i} onClick={()=>setZoom(i)}>{name}</button>)}
          </div>
        </div>
        <small>Dina testval påverkar inga simmarkonton.</small>
      </aside>
    </div>
  </section>
}
