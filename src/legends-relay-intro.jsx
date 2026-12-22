import React, { useEffect, useRef, useState } from 'react'
import { clubColors } from '../shared/legends-club.js'
import { strokeName } from '../shared/legends-player.js'
import { teamBadges } from './legends-team-badges.js'
import { Illustration } from './legends-illustration.jsx'
import { useMotionArtist } from './legends-motion.js'
import { clips } from './legends-graphics/animation/motion.js'
import './legends-relay-intro.css'

export function TeamPicker({teams,team,onPick}){
  if(teams.length<2)return <b className="lr-only">Bana {team.lane} · {team.name}</b>
  if(teams.length===2)return <div className="lr-teams" role="group" aria-label="Välj lag">
    {teams.map(t=><button type="button" key={t.lane} aria-pressed={team===t} onClick={()=>onPick(t.lane)}
      style={{'--lr-accent':clubColors[t.color]}}>
      <Crest team={t}/><span>{t.name}</span>
    </button>)}
  </div>
  const i=teams.indexOf(team)
  return <div className="lr-teams">
    <button type="button" aria-label="Föregående lag" onClick={()=>onPick(teams[(i+teams.length-1)%teams.length].lane)}>←</button>
    <select aria-label="Välj lag" value={team.lane} onChange={e=>onPick(Number(e.target.value))}>
      {teams.map(t=><option key={t.lane} value={t.lane}>Bana {t.lane} · {t.name}</option>)}
    </select>
    <button type="button" aria-label="Nästa lag" onClick={()=>onPick(teams[(i+1)%teams.length].lane)}>→</button>
  </div>
}

function Crest({team}){
  return <svg viewBox="0 0 32 30" fill="currentColor" aria-hidden="true"><path d={teamBadges[team.crest??0]}/></svg>
}

function Swimmer({leg,index}){
  const canvas=useRef(null)
  const [draw]=useMotionArtist(leg.model)
  useEffect(()=>{
    if(!draw)return
    const id=index%2?'glasses':'wave'
    const paint=time=>draw(canvas.current,{id,time,lineup:true,build:leg.build??undefined,growth:leg.growth})
    paint(0)
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    // A single short greeting, staggered in relay order. Stop drawing when
    // everyone is back in their starting pose.
    let frame,start
    function tick(now){
      start??=now+index*360
      const t=(now-start)/(clips[id].seconds*1000)
      if(t>=0)paint(Math.min(t,1))
      if(t<1)frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[draw,index,leg])
  return <li>
    <div className="lr-figure">
      {draw===false?<Illustration model={leg.model} view="team"/>:
        <canvas aria-hidden="true" ref={canvas} width="660" height="720"/>}
    </div>
    <div className="lr-name"><b>{index+1}</b><strong>{leg.name}</strong></div>
    <span>{strokeName(leg.strokes[0])}</span>
  </li>
}

export function Presentation({team,children}){
  return <section className="lr-intro" key={team.lane} style={{'--lr-accent':clubColors[team.color]}}>
    <small>Bana {team.lane} · Lagpresentation</small>
    <h3><Crest team={team}/><span>{team.name}</span></h3>
    <ol>{team.legs.map((leg,i)=><Swimmer key={i} leg={leg} index={i}/>)}</ol>
    {children}
  </section>
}

// A start list has no saved times. Its presentation never loads the 3D
// renderer and cannot run a simulation or reveal any results.
export default function StartingTeams({teams,preferred}){
  const [lane,pick]=useState(preferred)
  const team=teams.find(t=>t.lane===lane)??teams[0]
  return <div className="lr-studio">
    <div className="lr-top"><b>Startfält</b><TeamPicker {...{teams,team}} onPick={pick}/></div>
    <Presentation team={team}/>
  </div>
}
