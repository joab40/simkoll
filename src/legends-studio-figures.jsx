import React, { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { options } from '../shared/legends-player.js'
import { demoPlayerKey, readDemoTraining } from './legends-demo.js'
import { novaArtist } from './legends-graphics/nova/render.js'
import { motions } from './legends-graphics/nova/motion.js'
import { baseBuild, novaBuild, programs, programBuild } from './legends-graphics/nova/build.js'
import { face, torso } from './legends-wardrobe.jsx'
import { gameFrame, useMotionArtist } from './legends-motion.js'
import { clips } from './legends-graphics/animation/motion.js'
import { sceneScale } from './legends-graphics/resolution.js'
import { Illustration } from './legends-illustration.jsx'
import './legends-studio-figures.css'

const StudioContext=createContext(null)
const standard={program:'base',amount:800}

// Keep each swimmer's preview independent from the persisted wardrobe and career.
export function Studio({accountId,visible,children,animated=false,gainz,development,resting=false,mood}){
  const [cover,setCover]=useState(!animated)
  const [paint]=useState(()=>novaArtist())
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [motion,setMotion]=useState(motions[0])
  const [profiles,setProfiles]=useState({})
  const trained=useMemo(()=>gainz ? novaBuild(gainz) : baseBuild,[gainz])
  const demo=useMemo(()=>{
    const key=visible && demoPlayerKey(accountId)
    return novaBuild(key ? readDemoTraining(key+'-training')?.state?.gainz : {})
  },[accountId,visible])
  return <StudioContext.Provider value={{trained,development,cover,setCover,paint,playing,setPlaying,visible,motion,setMotion,profiles,setProfiles,demo,resting,mood}}>
    {children}
  </StudioContext.Provider>
}

export function useCoverSwitch(){
  return useContext(StudioContext).setCover
}

export function PlayButton({team=false}){
  const {playing,setPlaying,cover,setCover}=useContext(StudioContext)
  if(cover)return <button type="button" className="sl-play" onClick={()=>{setCover(false);setPlaying(true)}}>
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 2L18 10L5 18Z"/></svg> Visa rörelser
  </button>
  return <div className="sl-motion-buttons"><button type="button" className="sl-play" aria-label={(playing?'Pausa':'Spela')+(team?' laget':'')} onClick={()=>setPlaying(!playing)}>
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d={playing?'M4 3H8V17H4ZM12 3H16V17H12Z':'M5 2L18 10L5 18Z'}/>
    </svg>
    {playing?'Pausa':'Spela'}{team?' laget':''}
  </button>
    <button type="button" className="sl-play" onClick={()=>setCover(true)}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2"/><path d="m3 14 4-5 4 4 2-2 4 4"/><circle cx="13" cy="7" r="1"/></svg> Omslag
    </button>
  </div>
}

function motionLabel(motion,model){
  if(motion.id!=='glasses' || model.goggles)return motion.label
  return model.cap?'Justera mössan':'Justera håret'
}

export function PortraitControls(){
  const {playing,setPlaying}=useContext(StudioContext)
  return <button type="button" className="sl-still" aria-label={playing?'Pausa porträtt':'Spela porträtt'}
    onClick={()=>setPlaying(!playing)}><svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d={playing?'M4 3H8V17H4ZM12 3H16V17H12Z':'M5 2L18 10L5 18Z'}/>
    </svg></button>
}

export function GameMotionControls({model}){
  const {motion,setMotion,playing,setPlaying}=useContext(StudioContext)
  return <div className="sc-motion-controls">
    <select aria-label="Rörelse" value={motion.id} onChange={e=>setMotion(motions.find(m=>m.id===e.target.value))}>
      {motions.map(m=><option key={m.id} value={m.id}>{motionLabel(m,model)}</option>)}
    </select>
    <button type="button" onClick={()=>setPlaying(!playing)}>{playing?'Pausa':'Spela'}</button>
  </div>
}

export function StudioControls({model}){
  const {cover,profiles,setProfiles,demo,motion,setMotion}=useContext(StudioContext)
  const {avatar}=model
  const current=profiles[avatar]??standard
  const update=change=>setProfiles(all=>({...all,[avatar]:{...current,...change}}))
  const program=current.program==='demo'&&!demo.total?'base':current.program
  if(cover)return <div className="sl-preview sl-cover-switch">
    <PlayButton/><small>Prova dräktmodeller och träningsprofiler i rörelse.</small>
  </div>
  return <div className="sl-preview" role="group" aria-label={'Förhandsvisa '+options.avatar[avatar]}>
    <label>Rörelse
      <select value={motion.id} onChange={e=>setMotion(motions.find(m=>m.id===e.target.value))}>
        {motions.map(m=><option key={m.id} value={m.id}>{motionLabel(m,model)}</option>)}
      </select>
    </label>
    <PlayButton/>
    <label>Träningsprofil
      <select value={program} onChange={e=>update({program:e.target.value})}>
        <option value="base">Grundform</option>
        {Object.entries(programs).map(([id,p])=><option value={id} key={id}>{p.label}</option>)}
        {demo.total>0 && <option value="demo">Mitt testspel</option>}
      </select>
    </label>
    {programs[program] ? <label className="sl-gainz">
      <span>Simulerad träning <strong>{current.amount} Gainz</strong></span>
      <input type="range" min="0" max="1200" step="25" value={current.amount}
        aria-valuetext={current.amount+' Gainz'} onChange={e=>update({amount:Number(e.target.value)})}/>
    </label> : <small>{program==='demo'?
      demo.total+' Gainz från övningar i ditt lokala testspel.':
      'Prova Gym, Sprint eller Distans för att se hur träningen påverkar '+options.avatar[avatar]+'.'}</small>}
  </div>
}

const sizes={team:[520,1200],stage:gameFrame,face:[480,480],torso:[256,300],garment:[220,220]}
export function StudioFigure({model,crop,animated=false,view=crop===face?'face':crop===torso?'torso':crop?'garment':'stage'}){
  const studio=useContext(StudioContext)
  if((view==='face'&&!animated) || (view==='torso' && model.suit===3) || (studio.cover && !animated && !model.garmentOnly))return <Illustration model={model} view={view}/>
  return <MovingFigure model={model} view={view} studio={studio}/>
}

function MovingFigure({model,view,studio}){
  const {paint,playing,visible,profiles,demo,motion,trained,resting,mood}=studio
  const preview=profiles[model.avatar]??standard
  const build=useMemo(()=>{
    if(preview.program==='demo')return demo
    if(programs[preview.program])return programBuild(preview.program,preview.amount)
    return studio.development?.build??trained
  },[preview,demo,trained,studio.development])
  const growth=studio.development?.growth
  const ref=useRef(null)
  const cursor=useRef({})
  const portrait=view==='face'
  const moving=view==='team'||view==='stage'||portrait
  const action=view==='stage'?motion:motions[0]
  const id=({line:'streamline',win:'cheer'})[action.id]??action.id
  const running=visible && playing && moving
  const [width,height]=sizes[view]

  const [actor]=useMotionArtist(model,moving)
  useLayoutEffect(()=>{
    if(moving && actor===null)return
    const canvas=ref.current
    const clock=cursor.current
    const team=view==='team'
    if(clock.action!==action){
      clock.action=action
      clock.time=team ? [.04,.21,.56,.73,.88][model.avatar] : running?0:clips[id].preview
    }
    const draw=()=>actor?actor(canvas,{id,time:clock.time,build,view,growth,resting,mood,zoom:portrait?2:0}):paint(canvas,action.id,clock.time,{model,build,view})
    if(moving)canvas.dataset.art=actor?'illustrated-motion':'fallback'
    // Scale only the final stage. Keep the high-resolution character textures
    // and current pose when the player rotates the phone or changes the view.
    const resize=()=>{
      const ratio=sceneScale(canvas.clientHeight,height/2,2)/2
      if(canvas.height===height*ratio)return false
      canvas.width=width*ratio
      canvas.height=height*ratio
      return true
    }
    const sizeObserver=moving?new ResizeObserver(()=>{if(resize())draw()}):null
    if(sizeObserver)resize()
    sizeObserver?.observe(canvas)
    draw()
    if(!running)return ()=>sizeObserver?.disconnect()
    let frame,then
    const duration=clips[id].seconds*(resting?1800:1000)+(team?model.avatar*330:0)
    function tick(now){
      if(then===undefined)then=now
      if(now-then>=(resting?55:team?49:portrait||id==='idle'?40:15)){
        clock.time=(clock.time+Math.min(now-then,90)/duration)%1
        then=now
        draw()
      }
      frame=requestAnimationFrame(tick)
    }
    const observer=new IntersectionObserver(([entry])=>{
      cancelAnimationFrame(frame)
      then=undefined
      if(entry.isIntersecting)frame=requestAnimationFrame(tick)
    })
    observer.observe(canvas)
    return ()=>{sizeObserver?.disconnect();observer.disconnect();cancelAnimationFrame(frame)}
  },[action,id,build,model,paint,running,view,moving,actor,growth,width,height,resting,mood,portrait])
  return <canvas aria-hidden="true" ref={ref} width={width} height={height} data-motion={action.id}/>
}
