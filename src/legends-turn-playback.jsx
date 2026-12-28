import React,{useEffect,useRef,useState} from 'react'
import { flipTurn,turnProfile } from '../shared/legends-turn.js'
import { angleLabel } from './legends-quick-turn.js'
import './legends-start-playback.css'
import './legends-turn-playback.css'

export const seconds=value=>value.toFixed(2).replace('.',',')+' s'
export const speedLabel=value=>value.toFixed(2).replace('.',',')+' m/s'
export const exitLabel=angle=>angleLabel(Number(angle.toFixed(1))).replace('.',',')

export default function TurnPlayback({model,stroke,settings,level,studio=false}){
  const flip=flipTurn(stroke)
  const turn=turnProfile(flip,level,settings)
  const {rotation,release,plant,angle,target}=turn
  const canvas=useRef(null),guide=useRef(null)
  const [scene,setScene]=useState(null),[failed,fail]=useState(false)
  const [playing,play]=useState(false),[cursor,seek]=useState(null)
  const from=flip?-1.35:-.72,to=flip?.99:1.75
  const resume=useRef(from)
  const disabled=!scene||failed
  // Zero is the recorded split. Scrubbing or pausing fixes the clock
  // across comparisons, even while the selected swimmer changes level.
  const time=cursor??release+.24
  const clock=Math.round(time*1000)
  const marks=[[flip?'Volt':'Rotation',plant-rotation*.5],['Fotstöd',plant],['Frånskjut',release],['Glid',release+.24]]
  useEffect(()=>{
    let closed=false,view
    setScene(null)
    fail(false)
    const unavailable=()=>{if(!closed)fail(true)}
    import('./legends-arena/turn-scene.js').then(({turnScene})=>{
      if(closed)return
      view=turnScene(canvas.current,model,stroke,undefined,guide.current,unavailable,true)
      if(view)setScene(view)
      else unavailable()
    }).catch(unavailable)
    return ()=>{closed=true;view?.dispose()}
  },[model,stroke])
  useEffect(()=>{
    if(!disabled)scene.lock(settings,level)
  },[scene,disabled,settings,level])
  useEffect(()=>{
    if(!disabled)scene.render(time,null,0)
  },[scene,disabled,time,settings,level])
  useEffect(()=>{
    if(!playing||disabled)return
    let frame,last
    const tick=now=>{
      resume.current+=(now-(last??now))*(studio?.0005:.00025)
      last=now
      if(resume.current>=to){
        resume.current=from
        seek(null)
        play(false)
        return
      }
      seek(resume.current)
      frame=requestAnimationFrame(tick)
    }
    const pause=()=>{if(document.hidden)play(false)}
    frame=requestAnimationFrame(tick)
    document.addEventListener('visibilitychange',pause)
    return ()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',pause)}
  },[disabled,playing,studio,from,to])
  function jump(at){
    play(false)
    resume.current=at>=to?from:at
    seek(at)
  }
  return <div className="start-playback turn-playback">
    <div className="start-viewport">
      <canvas ref={canvas} aria-label="Vändning i 3D från sidan"/>
      {disabled&&<span role="status">{failed?'3D-vyn är inte tillgänglig på den här enheten.':'Laddar bassängen…'}</span>}
      <div className="turn-rays" ref={guide} aria-hidden="true" hidden={disabled||time<release-.001||time>release+.36}
        style={{'--exit':-angle+'deg','--goal':-target+'deg'}}><i/><i/></div>
    </div>
    <div className="start-transport">
      <button type="button" disabled={disabled} onClick={()=>play(!playing)}>{playing?'Pausa':studio?'Spela ½×':'Spela ¼×'}</button>
      <input type="range" min={from} max={to} step="any" value={time} disabled={disabled}
        aria-label="Spola i vändningen" aria-valuetext={Math.abs(clock)+' ms '+(clock<0?'före':'efter')+' väggkontakt'}
        onChange={e=>jump(Number(e.target.value))}/>
      <output>{clock>0?'+':''}{clock} ms</output>
    </div>
    <div className="start-marks" role="group" aria-label="Pausa i en fas av vändningen">
      {marks.map(([label,at])=><button type="button" key={label} disabled={disabled}
        aria-pressed={!playing&&Math.abs(time-at)<.001} onClick={()=>jump(at)}>{label}</button>)}
    </div>
    <div className="turn-legend"><span>Ut {exitLabel(angle)}</span><span>Mål {exitLabel(target)}</span></div>
  </div>
}
