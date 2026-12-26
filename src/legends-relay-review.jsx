import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { clubColors } from '../shared/legends-club.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { strokeName } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import { buildScene } from './legends-arena/scene.js'
import { mountViewport } from './legends-arena/viewport.js'
import { clipStart, clipEnd, clipPosition, clipFrame, relayAnalysis, seconds, exchangeQuestion } from './legends-arena/relay.js'
import './legends-relay-review.css'
import { laneTrack } from './legends-arena/telemetry.js'
import { SplitTable } from './legends-splits.jsx'

function Camera({team,race,change,position,compare,frameTime}){
  const canvas=useRef(null)
  const engine=useRef(null)
  const [failed,setFailed]=useState(false)
  const [attempt,retry]=useState(0)
  const {stamp,phase}=clipFrame(change,position)
  useLayoutEffect(()=>{
    const node=canvas.current
    // Keep the real lane and pool geometry, isolating the two swimmers at this wall.
    const viewport=mountViewport(node,draw=>buildScene(node,draw,{...race,review:true,swimmers:[team]},[]),
      ()=>setFailed(true))
    engine.current=viewport
    return ()=>{
      viewport.dispose()
      engine.current=null
    }
  },[race,team,attempt])
  useLayoutEffect(()=>{
    engine.current?.render(stamp/100,team.lane,frameTime.current)
  },[stamp,race,team,attempt])
  return <div className="lr-movie" style={{'--lr-accent':clubColors[team.color]}}>
    <canvas key={attempt} ref={canvas} aria-label={team.name+' · '+change.incoming.name+' till '+change.outgoing.name}/>
    <div className="lr-stamp"><b>{compare?team.name:'Växling '+(change.outgoing.number-1)}</b> {kmTime(stamp)}</div>
    {failed?<div className="lr-failed" role="alert">3D-vyn kunde inte visas. Tiderna finns kvar.
      <button type="button" onClick={()=>{setFailed(false);retry(i=>i+1)}}>Försök igen</button>
    </div>:<div className="lr-phase">{phase}</div>}
  </div>
}

function Moments({team,change,position,seek,compare}){
  return <div className="lr-moments" role="group" aria-label={'Pausa vid en tid för '+team.name} style={{'--lr-accent':clubColors[team.color]}}>
    <button type="button" aria-pressed={position===0} onClick={()=>seek(0)}>
      <span>Hand i väggen</span><strong>{kmTime(change.touch)}</strong>
    </button>
    <div><b>{seconds(change.delay)}</b><span>{compare?team.name:'växlingstid'}</span></div>
    <button type="button" aria-pressed={position===change.delay} onClick={()=>seek(change.delay)}>
      <span>Fötterna lämnar pallen</span><strong>{kmTime(change.release)}</strong>
    </button>
  </div>
}

const percent=x=>(x-clipStart)/(clipEnd-clipStart)*100+'%'
export function Clip({race,views,selection}){
  const [speed,setSpeed]=useState(.5)
  const [stop,setStop]=useState(false)
  const [position,setPosition]=useState(0)
  const [playing,setPlaying]=useState(false)
  // null shows a still at the wall. Play starts with the approach unless
  // the user has scrubbed or explicitly selected a particular moment.
  const cursor=useRef(null)
  const frameTime=useRef(0)
  const compare=views.length>1
  // Rewind without recreating the WebGL contexts when switching legs.
  useLayoutEffect(()=>{
    cursor.current=null
    setPlaying(false)
    setPosition(0)
  },[selection])
  function seek(t){
    frameTime.current=0
    cursor.current=t
    setPosition(t)
    setPlaying(false)
  }
  function replay(){
    frameTime.current=0
    cursor.current=clipStart
    setPosition(clipStart)
    setPlaying(true)
  }
  useEffect(()=>{
    if(!playing)return
    let frame,start,previous
    const origin=cursor.current
    function tick(now){
      start??=now
      // Both cameras use the same real frame duration, independent of slow motion.
      frameTime.current=now-(previous??now)
      previous=now
      const next=clipPosition(origin,now-start,speed,stop)
      cursor.current=next.position
      setPosition(next.position)
      if(next.paused)setPlaying(false)
      else frame=requestAnimationFrame(tick)
    }
    const hide=()=>{if(document.hidden)setPlaying(false)}
    document.addEventListener('visibilitychange',hide)
    frame=requestAnimationFrame(tick)
    return ()=>{
      frameTime.current=0
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',hide)
    }
  },[playing,speed,stop])
  return <section className={'lr-clip'+(compare?' lr-compare':'')} aria-label="Växlingsrepris">
    <div className="lr-cameras">{views.map(({team,change,race:pool=race,key})=>
      <Camera key={key??team.lane} race={pool} {...{team,change,position,compare,frameTime}}/>)}</div>
    <div className="lr-console">
      {compare&&<p>Växling {views[0].change.outgoing.number-1} · Repriserna är synkade vid väggkontakten.</p>}
      <div className="lr-readouts">{views.map(({team,change,key})=>
        <Moments key={key??team.lane} {...{team,change,position,seek,compare}}/>)}</div>
      <div className="lr-scrub" style={{'--hand':percent(0),'--toe':percent(views[0].change.delay)}}>
        <input aria-label="Spola i växlingen" type="range" min={clipStart} max={clipEnd} step="1" value={position}
          aria-valuetext={position===0?'Hand i väggen':seconds(Math.abs(position))+(position<0?' före väggkontakt':' efter väggkontakt')}
          onChange={e=>seek(Number(e.target.value))}/>
      </div>
      <div className="lr-controls">
        <button type="button" className="lr-primary" onClick={()=>{
          if(playing)setPlaying(false)
          else if(cursor.current===null||position===clipEnd)replay()
          else setPlaying(true)
        }}>{playing?'Ⅱ Pausa':position===clipEnd?'↻ Igen':'▶ Spela'}</button>
        <button type="button" onClick={replay}>↻ Från början</button>
        <select value={speed} aria-label="Hastighet för växlingen" onChange={e=>setSpeed(Number(e.target.value))}>
          <option value="0.25">0,25×</option><option value="0.5">0,5×</option><option value="1">1×</option>
        </select>
        <label><input type="checkbox" checked={stop} onChange={e=>setStop(e.target.checked)}/> Stanna vid väggen</label>
      </div>
    </div>
  </section>
}

export default function RelayReview({race,team,index,choose}){
  const [lane,setLane]=useState(0)
  const root=useRef(null)
  useEffect(()=>{
    if(team.lane===lane)setLane(0)
  },[lane,team])
  function showClip(){
    // On a phone the list is below the picture.
    if(root.current.getBoundingClientRect().top<0)root.current.scrollIntoView({block:'start'})
  }
  const other=race.swimmers.find(p=>p.lane===lane&&p!==team)
  const {changes,total,spread}=useMemo(()=>relayAnalysis(team),[team])
  const track=useMemo(()=>laneTrack(team),[team])
  const views=[{team,change:changes[index]}]
  if(other)views.push({team:other,change:relayAnalysis(other).changes[index]})
  return <div className="lr-review" ref={root}>
    <Clip selection={[team.lane,index,other?.lane].join('-')} {...{race,views}}/>
    <aside>
      <div className="lr-sum">
        <div><small>Bana {team.lane} · {team.name}</small><h3>Tre växlingar</h3></div>
        <div><b>{seconds(total)}</b><span>sammanlagt</span></div>
      </div>
      <div className="lr-changes" role="group" aria-label="Välj växling">
        {changes.map(({incoming:a,outgoing:b,delay},i)=>
          <button type="button" key={i} aria-pressed={i===index} onClick={()=>{choose(i);showClip()}}>
            <span className="lr-duo"><Illustration model={a.model} view="face"/><Illustration model={b.model} view="face"/></span>
            <span className="lr-pair"><b>{a.name} → {b.name}</b>
              <span>{strokeName(a.strokes[0])} → {strokeName(b.strokes[0])}</span>
            </span>
            <strong>{seconds(delay)}</strong>
          </button>)}
      </div>
      {race.swimmers.length>1&&<label className="lr-select">Jämför med
        <select value={other?.lane??0} onChange={e=>{setLane(Number(e.target.value));showClip()}}>
          <option value={0}>Inget annat lag</option>
          {race.swimmers.filter(t=>t!==team).map(t=>
            <option key={t.lane} value={t.lane}>Bana {t.lane} · {t.name}</option>)}
        </select>
      </label>}
      <div className="lr-steady">{other?
        <><b>{other.name}</b> · {views[1].change.incoming.name} → {views[1].change.outgoing.name} · {seconds(views[1].change.delay)}</>:
        spread===0?'Alla tre växlingar tog lika lång tid.':
          <>Det skiljer <b>{seconds(spread)}</b> mellan lagets kortaste och längsta växling.</>}</div>
      <div className="lr-learn">
        <small>Prata ihop er</small>
        <p>{other?'Vad gör lagen på samma sätt när handen når väggen?':exchangeQuestion(changes[index])}</p>
        <div>Spelet räknar från handens kontakt med väggen tills nästa simmare lämnar pallen. Startreaktionen räknas separat.</div>
      </div>
    </aside>
    <details className="lr-laps">
      <summary>Sträcktider och splittar · {team.name} · {kmTime(team.total)}</summary>
      <SplitTable track={track}/>
    </details>
  </div>
}
