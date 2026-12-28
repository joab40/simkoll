import React,{useEffect,useRef,useState} from 'react'
import { angleScale,forearmAngle } from '../shared/legends-entry.js'
import { EntryGuide } from './legends-entry-guide.jsx'
import './legends-start-playback.css'

const ready=-.30
const lift=.124
const arch=.16
// One camera and one release-relative clock. Changing the level redraws
// the same instant, or the selected water contact if its timing changes.
export default function StartPlayback({model,stroke,settings,level,angle,studio=false}){
  const back=stroke==='backstroke'
  const scale=angleScale(back,settings)
  const entry=angle??scale.target
  const canvas=useRef(null),guide=useRef(null),markers=useRef(null)
  const [scene,setScene]=useState(null)
  const [failed,fail]=useState(false)
  const [contacts,setContacts]=useState(null)
  const contact=contacts?.hands??null
  const [playing,play]=useState(false)
  const [cursor,seek]=useState(back?arch:lift)
  const resume=useRef(ready)
  const disabled=!scene||contact==null||failed
  const end=contact+(studio||back?1.12:0)
  const time=cursor==null?contact:cursor==='feet'?contacts.feet:Math.min(cursor,end)
  const atEntry=Math.abs(time-contact)<.001
  useEffect(()=>{
    let closed=false,view
    const unavailable=()=>{if(!closed)fail(true)}
    import('./legends-arena/start-scene.js').then(({startScene})=>{
      if(closed)return
      view=startScene(canvas.current,model,stroke,settings,guide.current,unavailable,markers.current)
      if(view)setScene(view)
    }).catch(unavailable)
    return ()=>{closed=true;view?.dispose()}
  },[model,stroke])
  useEffect(()=>{
    if(scene&&!failed){
      const hands=scene.lock(entry,settings,level)
      setContacts({hands,feet:scene.feetTime(),spread:scene.spread()})
    }
  },[scene,failed,settings,level,entry])
  useEffect(()=>{
    if(!disabled)scene.render(time,0)
  },[disabled,scene,time,level,settings,entry])
  useEffect(()=>{
    if(!playing||disabled)return
    let frame,last
    const tick=now=>{
      resume.current+=(now-(last??now))*(studio?.0005:.00025)
      last=now
      if(resume.current>=end){
        resume.current=ready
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
    return ()=>{
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',pause)
    }
  },[playing,disabled,end,studio])
  function jump(next){
    play(false)
    resume.current=next==null||next>=end?ready:next
    seek(back&&next!=null&&next===contacts?.feet?'feet':next)
  }
  const clock=Math.round((time||0)*1000)
  const marks=back?[['Frånskjut',0],['Båge',arch],['Händer',null],['Fötter',contacts?.feet]]:
    [['Frånskjut',0],['Bensvep',lift],['Samling',.302],['Ingång',null]]
  return <div className="start-playback">
    <div className="start-viewport">
      <canvas ref={canvas} aria-label="Start i 3D från sidan"/>
      {disabled&&<span role="status">{failed?'3D-vyn är inte tillgänglig på den här enheten.':'Laddar startbanan…'}</span>}
      <EntryGuide guide={guide} hidden={disabled||!atEntry} target={scale.target} angle={entry}
        clean={Math.abs(entry-scale.target)<=scale.zone} arm={back?forearmAngle(scale,entry):null}/>
      {back&&<div className="start-contacts" ref={markers} hidden={disabled||time<contact-.001} aria-hidden="true">
        <i className="start-hand"/><i className="start-foot" hidden={time<contacts?.feet-.001}/>
      </div>}
    </div>
    <div className="start-transport">
      <button type="button" disabled={disabled} onClick={()=>{
        if(cursor==='feet')resume.current=time
        play(!playing)
      }}>
        {playing?'Pausa':studio?'Spela ½×':'Spela ¼×'}</button>
      <input type="range" min={ready} max={end||.6} step="any" value={time??ready} disabled={disabled}
        aria-label="Spola i starten" aria-valuetext={clock===0?'Frånskjut':Math.abs(clock)+' ms '+(clock<0?'före':'efter')+' frånskjut'}
        onChange={e=>jump(Number(e.target.value))}/>
      <output aria-live="off">{clock>0?'+':''}{clock} ms</output>
    </div>
    <div className="start-marks" role="group" aria-label="Pausa i en fas av starten">
      {marks.map(([text,at])=><button type="button" key={text} disabled={disabled}
        aria-pressed={!playing&&(at==null?atEntry:time===at)} onClick={()=>jump(at)}>{text}</button>)}
    </div>
    {back&&<div className="start-distance">
      <span><i className="start-hand"/>Hand</span><span><i className="start-foot"/>Fot</span>
      <strong>Avstånd {disabled?'–':contacts.spread+' cm'}</strong>
    </div>}
  </div>
}
