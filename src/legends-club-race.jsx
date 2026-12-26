import React,{useEffect,useMemo,useRef,useState} from 'react'
import { LiveSplit } from './legends-splits.jsx'
import { resultTrack,trainingTrack } from './legends-arena/splits.js'
import { clubMarker, phases, replayAt, standings } from '../shared/legends-club.js'
import { strokeName } from '../shared/legends-player.js'
import { Pool } from './legends-relay.jsx'
import { relayTime,strokeForLeg } from './legends-relay.js'

const prompts=['Tryck för en snabb start.','Bryt vattenytan i rätt ögonblick.','Tajma sista armtaget.']
const stops=[0,.35,.82,1]
export function ClubLeg({round,person,event,leg,attempt,finish,busy,error}){
  const [taps,setTaps]=useState([])
  const pointer=useRef(null)
  const progress=useRef(null)
  const elapsed=useRef(null)
  const step=taps.length
  const done=step===3
  const stroke=strokeForLeg(event,leg)
  useEffect(()=>{
    let frame,start
    function draw(now){
      start??=now
      const ms=now-start
      if(!done){
        elapsed.current=ms % (2*(round.pace-step*90))
        pointer.current.style.left=clubMarker(elapsed.current,round.pace,step)*100+'%'
      }
      const f=step?Math.min(1,ms/430):1
      progress.current.style.left=(stops[Math.max(0,step-1)]*(1-f)+stops[step]*f)*100+'%'
      if(!done||f<1)frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return ()=>cancelAnimationFrame(frame)
  },[step,round,done])
  function hit(){
    if(elapsed.current===null||done)return
    const next=[...taps,Math.round(elapsed.current)]
    elapsed.current=null
    setTaps(next)
    if(next.length===3)finish(next)
  }
  return <section className="sl-relay lc-leg" aria-label="Kör min sträcka">
    <div className="sl-relay-top">
      <div><small>STRÄCKA {leg+1} · FÖRSÖK {attempt} / 3</small><h2>{person.nickname} · 25 m {strokeName(stroke).toLowerCase()}</h2></div>
      {round.bonus>0&&<b>Bonus −{relayTime(round.bonus)}</b>}
    </div>
    <div className="lc-stages">{phases.map((label,i)=><span key={label} aria-current={step===i?'step':undefined}>
      {step>i?'✓':i+1} {leg&&i===0?'Växling':label}</span>)}</div>
    <Pool techniques={round.techniques} model={{...person.model,careerGrowth:person.growth}} progress={progress} moving={step>0&&!done} stroke={stroke} leg={leg}/>
    <div className="sl-timing" aria-hidden="true"><i ref={pointer}/></div>
    <p role="status">{done?(busy?'Sparar din tid…':'I mål!'):(leg&&step===0?'Tajma växlingen.':prompts[step])+' Sikta på mitten av det gröna fältet.'}</p>
    {error&&<p role="alert">{error}</p>}
    <button type="button" className="sl-race-button" disabled={busy}
      onClick={done?()=>finish(taps):hit}>{done?(busy?'Sparar…':'Försök spara igen'):leg&&step===0?'Växla!':['Starta!','Upp till ytan!','Sätt handen i väggen!'][step]}</button>
  </section>
}

function ReplayLane({row,people,tick,event,playing,lane}){
  const {leg,progress}=replayAt(row.times,tick)
  const track=useMemo(()=>row.person?trainingTrack(row,lane):
    row.swimmers&&event&&resultTrack(event,row.pool,row,row.swimmers,row.techniques),[row,event,lane])
  const passed=tick>=row.total?row.times.length:leg
  const member=row.swimmers?.[leg]||row.person||people.get(row.team.ids[leg])
  const stroke=row.strokes?.[leg]||strokeForLeg(event,leg)
  const position=useRef(null)
  useEffect(()=>{position.current.style.left=progress*100+'%'},[progress,leg])
  return <div className="lc-replay-lane">
    <div className="lc-line"><b>{row.title||row.person?.nickname||row.team.name}</b>
      <span>{row.swimmers?(leg+1)*row.pool+' m · '+member.nickname:row.person?(leg+1)+' / '+row.times.length+' längder':(leg+1)+' · '+member.nickname} · {strokeName(stroke)}</span>
      <strong>{relayTime(Math.min(row.total,tick))}</strong>
    </div>
    <div className={leg%2?'lc-return':''}>
      <Pool techniques={row.legTechniques?.[leg]??row.techniques} model={{...member.model,careerGrowth:member.growth}} progress={position} moving={playing&&row.total>tick} stroke={stroke} leg={leg}/>
    </div>
    {track&&<LiveSplit track={track} time={tick/100}/>}
    {row.team&&passed>0&&<small>{people.get(row.team.ids[passed-1]).nickname} · {relayTime(row.times[passed-1])}
      {' · '}{passed===4?'Mål':'Växling'} {relayTime(row.times.slice(0,passed).reduce((a,b)=>a+b,0))}</small>}
  </div>
}

export function FinishBoard({board,people,past,demo=false}){
  const order=standings(board.teams,board.splits)
  const ready=order.filter(row=>row.total)
  const lanes=ready.filter(row=>row.team.ids.every(id=>people.has(id))).map(row=>{
    if(demo)return row
    const legTechniques=row.team.ids.map(id=>board.techniqueVersions?.[board.techniqueRevisions?.[id]]||{})
    return {...row,legTechniques}
  })
  if(!order.length)return null
  return <div className="lc-score">
    <h3>{demo?'Testresultat':board.simulated?'Simulerat resultat':past?'Slutresultat':'Ställning just nu'}</h3>
    {lanes.length>0&&<Playback lanes={lanes} people={people} event={board.event}/>}
    {order.map(row=><React.Fragment key={row.index}><div className="lc-standing">
      <b>{row.total?order.findIndex(r=>r.total===row.total)+1:'–'}</b>
      <strong>{row.team.name}</strong>
      <span>{row.done} / 4</span>
      <b>{row.total?relayTime(row.total):past?'Ej fullföljt':'Väntar'}</b>
    </div>
    {row.total&&row.team.ids.every(id=>people.has(id))&&<details>
      <summary>Sträcktider · {row.team.name}</summary>
      {row.times.map((time,i)=><div key={i} className="lc-line">
        <b>{i+1} · {people.get(row.team.ids[i]).nickname}</b><span>{relayTime(time)}</span>
        <span>{i===3?'Mål':'Växling'} · {relayTime(row.times.slice(0,i+1).reduce((a,b)=>a+b,0))}</span>
      </div>)}
    </details>}</React.Fragment>)}
    {ready.length>0&&lanes.length<ready.length&&<p>Repris visas för färdiga lag där alla fyra är med i Klubbrummet.</p>}
  </div>
}

export function Playback({lanes,people,event,individual=false,championship=false}){
  const [tick,setTick]=useState(individual?0:null)
  const [playing,setPlaying]=useState(individual)
  const fast=Math.max(5,Math.round(lanes[0].total/1400))
  const [speed,setSpeed]=useState(fast)
  const end=Math.max(0,...lanes.map(r=>r.total))
  const first=Math.min(...lanes.map(r=>r.total))
  useEffect(()=>{
    if(!playing)return
    let frame,then
    const draw=now=>{
      if(!then||now-then>=33){
        const dt=then?Math.min(150,now-then):0
        then=now
        setTick(old=>Math.min(end,old+dt*speed/10))
      }
      frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return ()=>cancelAnimationFrame(frame)
  },[playing,speed,end])
  useEffect(()=>{if(tick===end)setPlaying(false)},[tick,end])
  return <>
    <div className="lc-line">
      <span>{individual?'Simulering':championship?'Repris i 2D':'Repris'} · {lanes.length} {championship?'banor':individual?'simmare':'lag'}</span>
      <button type="button" onClick={()=>{
        if(tick===null||tick===end)setTick(0)
        setPlaying(!playing)
      }}>{playing?'Ⅱ Pausa':tick===null?'▷ Se repris':tick===end?'↻ Se igen':'▷ Fortsätt'}</button>
      {tick!==null&&<button type="button" onClick={()=>setSpeed(speed===1?fast:1)}>Hastighet {speed}×</button>}
    </div>
    {tick!==null&&lanes.map((row,i)=><ReplayLane key={row.index??i} row={row} lane={i+1} tick={tick} people={people} event={event} playing={playing}/>)}
    {individual&&tick===end&&<div className="lc-success" role="status">
      {lanes.length>1?'Först i mål · ': 'I mål · '}
      {lanes.filter(row=>row.total===first).map(row=>row.person.nickname).join(' & ')} · {relayTime(first)}
    </div>}
  </>
}
