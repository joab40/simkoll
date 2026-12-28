import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import { kmTime } from '../shared/legends-km-engine.js'
import { gapText,hundredths } from '../shared/legends-trial-analysis.js'
import { chaseClip } from './legends-arena/chase.js'
import { blockContacts } from './legends-arena/skeleton.js'
import { buildScene } from './legends-arena/scene.js'
import { mountViewport } from './legends-arena/viewport.js'
import { phaseAt,ramp } from './legends-arena/race.js'

// Identical scale and side of approach in both panes, even when the
// second touch was on the other end of the pool. Stay clear of the wall.
function sideCamera(race,item){
  const start=item.kind==='start'
  const side=item.kind==='swim'?(item.index%2?-1:1):start||item.index%2?1:-1
  const wall=side>0?race.pool:0
  return (cam,m,target,mode)=>{
    const aim=start?m.x+.14:item.kind==='swim'?m.x+.14*side:wall-side*Math.max(1.13,Math.abs(m.x-wall))
    const lift=start?1-ramp(m.since,.31,.96):0
    const base=item.kind==='finish'||item.kind==='swim'?-.19:-.45
    const height=mode==='surface'?.04:base+lift*((race.back?.35:1.4)-base)
    const span=Math.max(2.12+lift*.43,3.55/cam.aspect)
    const depth=3.12
    cam.fov=Math.atan(span/(2*depth))*360/Math.PI
    // See past the near lane rope when studying the catch or recovery.
    const rise=mode==='surface'?1.16:.045*lift-.58*(1-lift)
    cam.position.set(aim,height+rise,m.z+side*depth)
    target.set(aim,height,m.z)
  }
}

function Lane({race,p,item,stamp,frame,above}){
  const canvas=useRef(null),view=useRef(null)
  const [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  useLayoutEffect(()=>{
    const node=canvas.current
    const solo={...race,review:true,swimmers:[p],practiceCamera:sideCamera(race,item)}
    const viewport=mountViewport(node,draw=>buildScene(node,draw,solo,[]),()=>fail(true))
    view.current=viewport
    return ()=>{viewport.dispose();view.current=null}
  },[race,p,item,attempt])
  useLayoutEffect(()=>{
    view.current?.render(stamp,above?'surface':p.lane,frame.current)
  },[stamp,p,frame,race,item,attempt,above])
  const name=p.chase?'Rekordspöket · '+p.chase.id:'Du'
  const clock=Math.round(Math.min(p.finish,Math.max(0,stamp))*100)
  return <div className="rc-lane">
    <div><b>{p.lane} · {name}</b><span>{phaseAt(p,stamp)}</span><strong>{kmTime(clock)}</strong></div>
    <canvas key={attempt} ref={canvas} aria-label={name+' · '+item.label+' i 3D'}/>
    {failed&&<div role="alert">3D-vyn kunde inte visas.
      <button type="button" onClick={()=>{fail(false);retry(i=>i+1)}}>Försök igen</button></div>}
  </div>
}

export default function ChaseReplay({race,item,moments,play}){
  const [sync,setSync]=useState(false)
  const [above,showAbove]=useState(false)
  const clip=useMemo(()=>chaseClip(item,race,sync),[item,race,sync])
  const [time,seek]=useState(clip.from),frame=useRef(0)
  const [running,run]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [speed,pace]=useState(clip.speed)
  const start=item.kind==='start'
  const chapters=useMemo(()=>{
    if(!start)return clip.chapters
    const entry=blockContacts(race.swimmers[1])
    return [...clip.chapters,[entry.hands.time-clip.offset,'Handisättning'],
      [entry.feet.time-clip.offset,'Fötterna i']].sort(([a],[b])=>a-b)
  },[start,race,clip])
  const end=time>=clip.to
  useEffect(()=>{
    if(!running||end)return
    let id,previous=performance.now()
    const tick=now=>{
      frame.current=Math.min(120,Math.max(0,now-previous))
      previous=now
      const step=frame.current*speed/1000
      seek(t=>Math.min(clip.to,t+step))
      id=requestAnimationFrame(tick)
    }
    function hide(){if(document.hidden)run(false)}
    document.addEventListener('visibilitychange',hide)
    id=requestAnimationFrame(tick)
    return ()=>{cancelAnimationFrame(id);document.removeEventListener('visibilitychange',hide)}
  },[clip,running,speed,end])
  function pauseAt(t){
    run(false)
    frame.current=0
    seek(t)
  }
  return <div className="rc-player">
    <div className="pb-between">
      <select aria-label="Moment i slowmotion" value={item.anchor} onChange={e=>play(moments.find(m=>m.anchor===Number(e.target.value)))}>
        {moments.map(m=><option key={m.anchor} value={m.anchor}>{m.label}</option>)}
      </select>
      {start?<div className="pb-actions" role="group" aria-label="Synka vid">
        {[false,true].map(value=><button type="button" key={String(value)} aria-pressed={value===sync}
          onClick={()=>{setSync(value);pauseAt(value?race.swimmers[0].reaction:0)}}>
          {value?'Samma frånskjut':'Samma signal'}</button>)}
      </div>:<b>Synkade vid {item.kind==='swim'?item.anchor+' m':'väggen'} · {item.estimated?'≈ ':''}{gapText(item.gap)}</b>}
      {(item.kind==='swim'||item.kind==='finish')&&<div className="pb-actions" role="group" aria-label="Kameravinkel">
        <button type="button" aria-pressed={!above} onClick={()=>showAbove(false)}>Under ytan</button>
        <button type="button" aria-pressed={above} onClick={()=>showAbove(true)}>Över ytan</button>
      </div>}
    </div>
    <div className="rc-panes">
      {race.swimmers.map(p=><Lane key={p.lane} {...{race,p,item,frame,above}}
        stamp={p.chase&&!start?item.marks[1]/100+(time-clip.at):time+(p.chase?clip.offset:0)}/>)}
    </div>
    <div className="rc-controls">
      <button type="button" className="sc-primary" onClick={()=>{
        if(end)seek(clip.from)
        run(end||!running)
      }}>{end?'Spela igen':running?'Paus':'Spela'}</button>
      <input type="range" min={clip.from} max={clip.to} step="any" value={time} aria-label="Spola i momentet"
        aria-valuetext={hundredths(Math.round((time-clip.from)*100))+' sekunder'}
        onChange={e=>pauseAt(Number(e.target.value))}/>
      <div className="pb-actions" role="group" aria-label="Hastighet">
        {[[.25,'¼'],[.5,'½'],[1,'1']].map(([value,label])=><button type="button" key={label}
          aria-pressed={speed===value} onClick={()=>pace(value)}>{label}×</button>)}
      </div>
    </div>
    <div className="pb-actions rc-chapters" role="group" aria-label="Pausa vid">
      {chapters.map(([at,label])=><button type="button" key={label}
        aria-pressed={!running&&Math.abs(time-at)<.004} onClick={()=>pauseAt(at)}>{label}</button>)}
    </div>
    <p>{item.part} · Du {hundredths(item.times[0])} s · {race.chase.id} {hundredths(item.times[1])} s · {gapText(item.delta)}.
      {' '}Momenttider och teknik är simulerade. {start&&'Välj samma frånskjut för att jämföra rörelserna oavsett reaktionstid.'}</p>
  </div>
}
