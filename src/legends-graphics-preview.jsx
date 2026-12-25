import React, { useEffect, useRef, useState } from 'react'
import { options, strokeName } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import { expressiveModel } from './legends-graphics/expression.js'
import './legends-graphics-preview.css'

const views={portrait:'Närbild',block:'Startpall',hands:'Händer',start:'Start',swim:'Simning'}
const moods={auto:'Följ loppet',idle:'Lugn',focus:'Fokus',breath:'Andning',effort:'Spurt',recover:'I mål',win:'Nytt PB',rest:'Trött'}
const strokes=['freestyle','breaststroke','butterfly','backstroke']
const zoomDefault={zoom:1,yaw:null}
const clamp=v=>Math.max(-Math.PI,Math.min(Math.PI,v))

function ArenaCanvas({settings,rotate}){
  const node=useRef(null),live=useRef(settings),drag=useRef(null)
  const [status,setStatus]=useState('loading')
  const [attempt,retry]=useState(0)
  const redraw=useRef(null)
  useEffect(()=>{
    live.current=settings
    redraw.current?.()
  },[settings])
  useEffect(()=>{
    const canvas=node.current
    let cancelled=false,scene,frame,previous,seconds=0,visible=true
    function fail(){
      if(cancelled)return
      cancelAnimationFrame(frame)
      redraw.current=null
      scene?.dispose()
      scene=null
      setStatus('error')
    }
    function draw(now){
      frame=0
      if(!visible||!scene||document.hidden)return
      const elapsed=previous==null?0:Math.min(100,now-previous)
      const config=live.current
      previous=now
      seconds+=elapsed*.001*config.speed
      try{
        scene.render(seconds,config,config.speed?elapsed:0)
        if(config.speed)request()
      }catch(error){
        console.error(error)
        fail()
      }
    }
    function request(){
      if(!frame&&scene&&visible&&!document.hidden)frame=requestAnimationFrame(draw)
    }
    function refresh(){
      previous=null
      request()
    }
    const size=new ResizeObserver(refresh)
    size.observe(canvas)
    const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()})
    visibility.observe(canvas)
    document.addEventListener('visibilitychange',refresh)
    canvas.addEventListener('webglcontextlost',fail)
    import('./legends-arena/portrait-scene.js').then(({portraitScene})=>{
      if(cancelled)return
      scene=portraitScene(canvas)
      redraw.current=request
      setStatus('ready')
      request()
    }).catch(fail)
    return ()=>{
      cancelled=true
      redraw.current=null
      cancelAnimationFrame(frame)
      visibility.disconnect()
      size.disconnect()
      document.removeEventListener('visibilitychange',refresh)
      canvas.removeEventListener('webglcontextlost',fail)
      scene?.dispose()
    }
  },[attempt])
  return <div className="gp-viewport">
    <canvas key={attempt} ref={node} role="img" aria-label={'3D-vy av '+options.avatar[settings.model.avatar]}
      onPointerDown={e=>{
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={x:e.clientX,angle:settings.yaw}
      }}
      onPointerMove={e=>{
        if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return
        rotate(clamp(drag.current.angle+(e.clientX-drag.current.x)*5/e.currentTarget.clientWidth))
      }}
      onLostPointerCapture={()=>{drag.current=null}}/>
    {status==='loading'&&<small role="status">Laddar arenan…</small>}
    {status==='error'&&<div role="status">3D-vyn kunde inte starta.
      <button type="button" className="sal-toggle" onClick={()=>{setStatus('loading');retry(n=>n+1)}}>Försök igen</button>
    </div>}
  </div>
}

function Choice({title,items,value,change}){
  return <label>{title}<select aria-label={title} value={value} onChange={e=>change(e.target.value)}>
    {Object.entries(items).map(([v,name])=><option key={v} value={v}>{name}</option>)}
  </select></label>
}

export default function GraphicsPreview({model,apply}){
  const [framing,setCamera]=useState(zoomDefault)
  const camera={...framing,yaw:framing.yaw??[.4,-.31,.44,.50,.91][model.avatar]}
  const [view,setView]=useState('portrait')
  const [mood,express]=useState('auto')
  const [wet,finish]=useState('auto')
  const [stroke,choose]=useState('freestyle')
  const [speed,play]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:1)
  const pose=mood==='auto'?(view==='swim'||view==='start'?'focus':'idle'):mood
  const portrait=React.useMemo(()=>expressiveModel(model,pose),[model,pose])
  return <div className="gp">
    <div className="gp-views" role="group" aria-label="Kameravy">
      {Object.entries(views).map(([id,label])=><button type="button" key={id} aria-pressed={id===view}
        onClick={()=>{setView(id);setCamera(id==='portrait'?zoomDefault:{yaw:id==='block'?.23:0,zoom:1})}}>{label}</button>)}
    </div>
    <div className="gp-stage" data-view={view}>
      <div className="gp-source"><strong>Avatarstudion</strong><Illustration model={portrait} view={view==='portrait'?'face':'team'}/></div>
      <div className="gp-result"><strong>3D-arenan</strong>
        <ArenaCanvas settings={{model,view,mood,wet,speed,stroke,...camera}} rotate={yaw=>setCamera({...camera,yaw})}/>
      </div>
    </div>
    <div className="gp-control">
      <label>Rotera<input type="range" min={-Math.PI} max={Math.PI} step=".01" value={camera.yaw}
        onChange={e=>setCamera({...camera,yaw:Number(e.target.value)})}/></label>
      <label>Zoom<input type="range" min=".65" max="2.3" step=".01" value={camera.zoom}
        onChange={e=>setCamera({...camera,zoom:Number(e.target.value)})}/></label>
      <button type="button" onClick={()=>setCamera({zoom:1,yaw:0})}>Nollställ</button>
    </div>
    <div className="gp-options">
      <Choice title="Uttryck" items={moods} value={mood} change={express}/>
      <Choice title="Hår" items={{auto:'Följ loppet',0:'Torrt',1:'Vått'}} value={wet} change={finish}/>
      <Choice title="Tempo" items={{0:'Paus',.25:'0,25×',.5:'0,5×',1:'Normal'}} value={speed} change={v=>play(Number(v))}/>
      <Choice title="Badmössa" items={options.cap} value={model.cap} change={v=>apply({...model,cap:Number(v)})}/>
      <Choice title="Simglasögon" items={options.goggles} value={model.goggles} change={v=>apply({...model,goggles:Number(v)})}/>
      <Choice title="Simsätt" items={Object.fromEntries(strokes.map(id=>[id,strokeName(id)]))} value={stroke}
        change={id=>{choose(id);setView('swim');setCamera({zoom:1,yaw:0})}}/>
    </div>
  </div>
}
