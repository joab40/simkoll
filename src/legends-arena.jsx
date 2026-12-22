import React, { useEffect, useRef, useState } from 'react'
import { kmTime } from '../shared/legends-km-engine.js'
import { Illustration } from './legends-illustration.jsx'
import { intro, duel, studio, raceFromHeat, phaseAt, lengthAt, cameraSwimmer } from './legends-arena/race.js'
import { buildScene } from './legends-arena/scene.js'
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

function Lanes({time,race,camera,switchTo}){
  return <div className={'ar-lanes'+(race.swimmers.length>5?' ar-many':'')} aria-label="Följ en simmare">
    {race.swimmers.map(p=>{
      const selected=camera===p.lane
      const done=time>=p.finish
      const place=1+race.sorted.findIndex(a=>a.total===p.total)
      const i=lengthAt(p,time)
      const label=done?(race.partial?'I mål':place+' · Mål'):time<0?'Bana '+p.lane:
        !i?'Reaktion':i*p.pool+' m'
      const result=done?p.total:i?Math.round(p.marks[i-1]*100):time>=p.reaction?p.reactions[0]:null
      return <button type="button" className="ar-lane" key={p.lane} aria-pressed={selected}
        aria-label={'Följ '+p.name+' på bana '+p.lane} title={selected?'Till TV-kameran':'Följ '+p.name}
        onClick={()=>switchTo(selected?'tv':p.lane)}>
        <span className="ar-portrait"><Illustration model={p.model} view="face"/><i>{p.lane}</i></span>
        <span className="ar-id"><strong>{p.name}</strong>
          <span>{label}{result!=null&&<b>{kmTime(result)}</b>}</span>
        </span>
      </button>
    })}
  </div>
}

function Winner({race}){
  const {winner,sorted,partial}=race
  const tied=sorted.filter(p=>p.total===winner.total)
  const shared=tied.length>1
  const gap=sorted[1]&&!shared&&((sorted[1].total-winner.total)/100).toFixed(2).replace('.',',')
  return <div className="ar-win" role="status">
    <small>{partial?'Synliga banor':shared?'Delad seger':sorted.length>1?'Heatsegrare':'I mål'} · {shared?'Banor '+tied.map(p=>p.lane).join(', '):'Bana '+winner.lane}</small>
    <strong>{tied.length>2?tied.length+' simmare':shared?tied.map(p=>p.name).join(' & '):winner.name} <b>{kmTime(winner.total)}</b></strong>
    {gap&&!partial&&<span>{gap} s före {sorted[1].name}</span>}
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

export default function ArenaStudio({heat}){
  const [duo,setDuo]=useState(false)
  const [official]=useState(()=>heat?raceFromHeat(heat):null)
  if(official)return <Player race={official}/>
  return <>
    <div className="arena-picker">
      <div><b>Arenastudio</b><span>Testlopp · 50 m frisim · 25 m</span></div>
      <div role="group" aria-label="Startfält">
        <button type="button" aria-pressed={!duo} onClick={()=>setDuo(false)}>Alla fem</button>
        <button type="button" aria-pressed={duo} onClick={()=>setDuo(true)}>David mot Leo</button>
      </div>
    </div>
    <Player key={String(duo)} race={duo?duel:studio}/>
  </>
}

const cameras=[['tv','TV-kamera'],['under','Under vatten'],['wide','Översikt']]
function Player({race}) {
  const {swimmers,finish,end,chapters}=race
  const markers=useRef([])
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
      engine.current=buildScene(node,redraw,race,markers.current)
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
  },[retry,race])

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
  },[playing,speed,failed,end])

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
  const follow=cameraSwimmer(race,camera,time)
  const phase=phaseAt(follow,time)
  const focused=typeof camera==='number'
  const raceName=race.event+' · '+race.round
  const readout=poster?race.pool+' m':clock.includes(':')?clock:'00:'+clock
  return <section ref={root} className={'arena3d'+(full?' ar-full':'')} aria-label="Arenastudio">
    <div className="ar-screen">
      <canvas key={retry} ref={canvas} aria-label={raceName+'. '+swimmers.map(p=>p.name+' på bana '+p.lane).join(', ')}/>
      {failed?<div className="ar-error" role="alert">
        <b>3D-vyn kunde inte visas</b>
        <span>Kontrollera att WebGL 2 är aktiverat i webbläsaren.</span>
        <button type="button" onClick={()=>{setFailed(false);setRetry(v=>v+1)}}>Försök igen</button>
        {full&&<button type="button" onClick={toggleFull}>Avsluta helskärm</button>}
      </div>:<>
        {swimmers.map((p,i)=><span key={p.lane} aria-hidden="true" className="ar-marker" ref={el=>{markers.current[i]=el}}>{p.lane}</span>)}
        <div className="ar-brand"><b>Swim Legends</b><span>{raceName}</span></div>
        <div className="ar-clock"><b>{readout}</b><span>{poster?race.pool===25?'Kortbana':'Långbana':phase}</span></div>
        {time<0&&<div className="ar-ready">{time< -1.6?(race===duel?'David mot Leo':race.event):'På era platser'}</div>}
        {time<finish&&(focused||camera==='under'||camera==='tv'&&time>=1.68)&&
          <div className="ar-tracking"><b>{follow.lane}</b>{follow.name}</div>}
        {time>=0&&time<.48&&<div className="ar-ready">Start!</div>}
        {time>=finish&&<Winner race={race}/>}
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
          {(race.distance>100?[.25,.5,1,2,5,10,20]:[.25,.5,1,2]).map(rate=><option key={rate} value={rate}>{String(rate).replace('.',',')}×</option>)}
        </select>
        <button className="ar-zoom" type="button" onClick={toggleFull} aria-label={full?'Avsluta helskärm':'Helskärm'}><Icon name={full?'exit':'full'}/></button>
      </div>
      <input type="range" min={intro} max={end} step=".01" aria-label="Spola i loppet" aria-valuetext={poster?'Före start':phase+' · '+clock}
        value={poster?intro:time} onChange={e=>seek(Number(e.target.value))} />
      <div className="ar-chapters" role="group" aria-label="Hoppa till">
        {chapters.map(([t,label],i)=><button type="button" key={t} onClick={()=>seek(t,playing)}
          aria-current={!poster&&time>=t&&time<(chapters[i+1]?.[0]??Infinity)?'step':undefined}>{label}</button>)}
      </div>
      <div className="ar-caption">{race.partial?'Endast synliga banor visas · ':''}Välj en simmare för att följa banan</div>
      <Lanes {...{race,camera,switchTo}} time={poster?intro:time}/>
    </div>}
  </section>
}
