import React,{useEffect,useMemo,useRef,useState} from 'react'
import { breakoutRules } from '../shared/legends-rhythm.js'
import { breakoutPose,drillFlow } from './legends-arena/breakout.js'
import { practiceLane } from './legends-arena/practice-lane.js'
import { mountViewport } from './legends-arena/viewport.js'
import './legends-start-playback.css'
import './legends-underwater.css'

// Two views of the same lane and clock, using just one renderer and rig.
// Both swimmers make four perfect taps to isolate the effect of training.
export default function UnderwaterPlayback({model,stroke,settings,level,against,label,studio=false}){
  const swimmer=useMemo(()=>practiceLane(model,stroke,undefined,'Min uppgång').winner,[model,stroke])
  const rules=useMemo(()=>breakoutRules(stroke,false),[stroke])
  const {targets,duration,breast}=rules
  const [time,seek]=useState(targets[2]+200),[playing,play]=useState(false)
  const [viewport,setViewport]=useState(null),[failed,fail]=useState(false)
  const canvas=useRef(null),resume=useRef(0)
  const disabled=!viewport||failed
  const positions=[[breast?'Fjärilskick':'Kick 1',targets[0]+370],[breast?'Svaldrag':'Kick 2',targets[1]+370],
    [breast?'Benspark':'Kick 3',targets[2]+200],['Uppgång',targets[3]],['Första taget',duration-190]]
  const breakouts=useMemo(()=>{
    const moves=targets.filter(t=>t<=time)
    return [level,against].map(n=>breakoutPose(rules,time,moves,n,settings))
  },[rules,targets,time,level,against,settings])
  const cm=Math.round((breakouts[0].distance-breakouts[1].distance)*100)
  useEffect(()=>{
    let closed=false,player
    fail(false)
    setViewport(null)
    const unavailable=()=>{if(!closed)fail(true)}
    import('./legends-arena/technique-scene.js').then(({techniqueScene})=>{
      if(closed)return
      const node=canvas.current
      player=mountViewport(node,()=>techniqueScene(node,swimmer),unavailable)
      setViewport(player)
    }).catch(unavailable)
    return ()=>{closed=true;player?.dispose()}
  },[swimmer])
  useEffect(()=>{
    if(disabled)return
    viewport.render(swimmer.split+breakouts[0].since,{view:'side',compare:true,settings,live:settings,breakouts})
  },[swimmer,settings,breakouts,viewport,disabled])
  useEffect(()=>{
    if(disabled||!playing)return
    let frame,last
    const tick=now=>{
      resume.current+=(now-(last??now))*(studio?.5:.25)
      last=now
      if(resume.current>=duration){
        resume.current=0
        seek(duration)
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
  },[disabled,playing,studio,duration])
  function jump(at){
    play(false)
    resume.current=at>=duration?0:at
    seek(at)
  }
  const clock=(time/1000).toFixed(2).replace('.',',')+' s'
  function lane(name,n){
    return <div className="under-lane"><b>{name} · {n} p</b>
      <b>{drillFlow(rules,targets,n,settings).kept} % kvar</b></div>
  }
  return <div className="start-playback under-player">
    <div className="start-viewport">
      <canvas ref={canvas} aria-label="Två synkroniserade uppgångar i 3D från sidan"/>
      {disabled?<span role="status">{failed?'3D-vyn är inte tillgänglig på den här enheten.':'Laddar bassängen…'}</span>:<>
        {lane(studio?'Testnivå':'Idag',level)}
        {lane(label,against)}
        <span className="under-gap">{cm===0?'Sida vid sida':(studio?'Testnivån':'Idag')+' '+Math.abs(cm)+' cm '+(cm>0?'före':'efter')}</span>
      </>}
    </div>
    <div className="start-transport">
      <button type="button" disabled={disabled} onClick={()=>play(!playing)}>{playing?'Pausa':studio?'Spela ½×':'Spela ¼×'}</button>
      <input aria-label="Spola i uppgången" aria-valuetext={clock} type="range" min={0} max={duration} step="any"
        disabled={disabled} value={time} onChange={e=>jump(Number(e.target.value))}/>
      <output>{clock}</output>
    </div>
    <div className="start-marks" role="group" aria-label="Pausa i en fas av uppgången">
      {positions.map(([name,at])=><button type="button" key={name} disabled={disabled}
        aria-pressed={!playing&&Math.abs(time-at)<1} onClick={()=>jump(at)}>{name}</button>)}
    </div>
  </div>
}
