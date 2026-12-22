import React, { useEffect, useRef, useState } from 'react'
import { kmTime } from '../shared/legends-km-engine.js'
import { intro, end, finish, swimmers, phaseAt, chapters, winner } from './legends-arena/race.js'
import { buildScene, cameras } from './legends-arena/scene.js'
import './legends-arena.css'

const openingShot = 5.38
const paths = {
  play: 'M6 3l14 9-14 9Z',
  pause: 'M7 5v14M17 5v14',
  replay: 'M4 11a8 8 0 1 1 1 5M4 4v7h7',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  exit: 'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
}
function Icon({name}) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21">
    <path d={paths[name]} stroke="currentColor" strokeWidth={name==='pause'?4:2.3} strokeLinecap="round" strokeLinejoin="round" fill={name==='play'?'currentColor':'none'}/>
  </svg>
}

function Lanes({time}) {
  return <div className="ar-lanes">
    {swimmers.map(p=><div key={p.name} className="ar-lane" data-lane={p.lane}>
      <strong><i aria-label={'Bana '+p.lane}>{p.lane}</i>{p.name}</strong>
      <span>25 m <b>{kmTime(time>=p.split?p.times[0]:null)}</b></span>
      <span>50 m <b>{kmTime(time>=p.finish?p.total:null)}</b></span>
    </div>)}
  </div>
}

function useScreen(root) {
  const [full,setFull] = useState(false)
  useEffect(()=>{
    function changed(){ setFull(document.fullscreenElement===root.current) }
    function key(e){ if(e.key==='Escape')setFull(false) }
    document.addEventListener('fullscreenchange',changed)
    document.addEventListener('keydown',key)
    return ()=>{
      document.removeEventListener('fullscreenchange',changed)
      document.removeEventListener('keydown',key)
    }
  },[root])

  async function toggle(){
    if(document.fullscreenElement===root.current)await document.exitFullscreen()
    else if(full)setFull(false)
    else {
      try { await root.current.requestFullscreen() }
      catch { setFull(true) } // In-page view for phones without element fullscreen.
    }
  }
  return [full,toggle]
}

export default function ArenaStudio() {
  const root=useRef(null)
  const canvas=useRef(null)
  const [full,toggleFull]=useScreen(root)
  const [retry,setRetry]=useState(0)
  const [failed,setFailed]=useState(false)
  const [poster,setPoster]=useState(true)
  const [time,setTime]=useState(openingShot)
  const [playing,setPlaying]=useState(false)
  const [camera,setCamera]=useState('tv')
  const [speed,setSpeed]=useState(1)
  const frame=useRef({time:openingShot,camera:'tv'})
  const engine=useRef(null)

  useEffect(()=>{
    let active=true
    const node=canvas.current
    function fail(){
      if(active){ setFailed(true);setPlaying(false) }
    }
    function redraw(){
      if(active)engine.current?.render(frame.current.time,frame.current.camera,0)
    }
    function hide(){ if(document.hidden)setPlaying(false) }
    const observer=new ResizeObserver(redraw)
    node.addEventListener('webglcontextlost',fail)
    document.addEventListener('visibilitychange',hide)
    try{
      engine.current=buildScene(node,redraw)
      observer.observe(node)
      redraw()
    }catch{ fail() }
    return ()=>{
      active=false
      observer.disconnect()
      node.removeEventListener('webglcontextlost',fail)
      document.removeEventListener('visibilitychange',hide)
      engine.current?.dispose()
      engine.current=null
    }
  },[retry])

  useEffect(()=>{
    if(!playing||failed)return
    let id,previous
    function tick(now){
      const dt=previous===undefined?0:now-previous
      previous=now
      const t=Math.min(end,frame.current.time+speed*dt/1000)
      frame.current.time=t
      engine.current.render(t,frame.current.camera,dt)
      setTime(t)
      if(t>=end)setPlaying(false)
      else id=requestAnimationFrame(tick)
    }
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[playing,speed,failed])

  function seek(t,play=false){
    setPoster(false)
    setPlaying(play)
    setTime(t)
    frame.current.time=t
    engine.current.render(t,frame.current.camera,0)
  }
  function togglePlay(){
    if(poster||time>=end)seek(intro,true)
    else setPlaying(v=>!v)
  }
  function switchTo(id){
    frame.current.camera=id
    setCamera(id)
    engine.current.render(frame.current.time,id,0)
  }

  const clock=kmTime(Math.max(0,Math.floor(Math.min(time,finish)*100+.00001)))
  const follow=camera==='leo'?swimmers[1]:swimmers[0]
  const phase=phaseAt(follow,time)
  const gap=Math.max(...swimmers.map(p=>p.total))-winner.total
  return <section ref={root} className={'arena3d'+(full?' ar-full':'')} aria-label="Arenastudio">
    <div className="ar-screen">
      <canvas key={retry} ref={canvas} aria-label="50 m frisim i 25-metersbassäng. David på bana 4 mot Leo på bana 5."/>
      {failed?<div className="ar-error" role="alert">
        <b>3D-vyn kunde inte visas</b>
        <span>Kontrollera att WebGL 2 är aktiverat i webbläsaren.</span>
        <button type="button" onClick={()=>{setFailed(false);setRetry(v=>v+1)}}>Försök igen</button>
        {full&&<button type="button" onClick={toggleFull}>Avsluta helskärm</button>}
      </div>:<>
        <div className="ar-brand"><b>Swim Legends</b><span>KM &nbsp;·&nbsp; 50 m frisim &nbsp;·&nbsp; Final</span></div>
        <div className="ar-clock"><b>{poster?'25 m':'00:'+clock}</b><span>{poster?'Kortbana':phase}</span></div>
        {time<0&&<div className="ar-ready">{time< -1.6?'David mot Leo':'På era platser'}</div>}
        {time>=0&&time<.48&&<div className="ar-ready">Start!</div>}
        {time>=finish&&<div className="ar-win" role="status">
          <small>Vinnare · Bana {winner.lane}</small>
          <strong>{winner.name} <b>{kmTime(winner.total)}</b></strong>
          <span>{(gap/100).toFixed(2).replace('.',',')} s före {swimmers.find(p=>p!==winner).name}</span>
        </div>}
      </>}
    </div>
    {!failed&&<div className="ar-desk">
      <div className="ar-toolbar">
        <button className="ar-play" type="button" onClick={togglePlay}>
          <Icon name={playing?'pause':time>=end?'replay':'play'}/>
          {poster?'Starta loppet':playing?'Pausa':time>=end?'Spela igen':'Fortsätt'}
        </button>
        <div role="group" aria-label="Kamera" className="ar-cameras">
          {cameras.map(([id,label])=><button type="button" key={id} aria-pressed={camera===id} onClick={()=>switchTo(id)}>{label}</button>)}
        </div>
        <select value={speed} aria-label="Uppspelningshastighet" onChange={e=>setSpeed(Number(e.target.value))}>
          {[.25,.5,1,2].map(rate=><option key={rate} value={rate}>{String(rate).replace('.',',')}×</option>)}
        </select>
        <button className="ar-zoom" type="button" onClick={toggleFull} aria-label={full?'Avsluta helskärm':'Helskärm'}><Icon name={full?'exit':'full'}/></button>
      </div>
      <input type="range" min={intro} max={end} step=".01" aria-label="Spola i loppet" aria-valuetext={poster?'Före start':phase+' · '+clock}
        value={poster?intro:time} onChange={e=>seek(Number(e.target.value))} />
      <div className="ar-chapters" role="group" aria-label="Hoppa till">
        {chapters.map(([t,label],i)=><button type="button" key={label} onClick={()=>seek(t,playing)}
          aria-current={!poster&&time>=t&&time<(chapters[i+1]?.[0]??Infinity)?'step':undefined}>{label}</button>)}
      </div>
      <Lanes time={poster?intro:time}/>
    </div>}
  </section>
}
