import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { loadTeam } from './legends-wardrobe.jsx'
import { options, strokeName } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import { techniqueSwimmer, phaseAt } from './legends-arena/race.js'
import { groupsFor, defaultTechniques } from '../shared/legends-technique.js'
import { StudioBar, useStudioEditor } from './legends-studio-editor.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import { breakoutTime, breathMarker, freestyleProfile, pulloutTime } from './legends-arena/technique.js'
import { techniqueScene } from './legends-arena/technique-scene.js'
import { mountViewport } from './legends-arena/viewport.js'
import './legends-technique.css'

const Arena=deferredPanel(()=>import('./legends-arena.jsx'),'Laddar provlopp…')
const order=[4,1,0,2,3]
const strokes=['freestyle','breaststroke','butterfly','backstroke']
const cameras={side:'Sida',under:'Under vatten',front:'Framifrån',above:'Ovanifrån',free:'Fri vy'}
const speeds=[.25,.5,1]
const decimal=(v,digits=2)=>v.toFixed(digits).replace('.',',')
const seconds=v=>decimal(v)+' s'
const icons={
  play:'M7 4L20 12L7 20Z',pause:'M8 5V19M16 5V19',
  back:'M5 5V19M19 5L8 12L19 19Z',next:'M19 5V19M5 5L16 12L5 19Z',
  loop:'M3 11V8Q3 5 7 5H20M17 2L20 5L17 8M21 13V16Q21 19 17 19H4M7 16L4 19L7 22',
  reset:'M4 10A8.3 8.3 0 1 1 6 18M4 4V10H10',
  rig:'M12 9V16M4 9L12 12L20 9M6 22L12 16L18 22M15 5A3 3 0 1 1 9 5A3 3 0 1 1 15 5Z',
  compare:'M3 5H21V19H3ZM12 3V21M6 9L9 12L6 15M18 9L15 12L18 15',
}
function Icon({id}){
  return <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill={id==='play'?'currentColor':'none'}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[id]}/></svg>
}

function clipsFor(p,stroke,settings){
  const {reaction:r,split:t,finish:f}=p
  const back=stroke==='backstroke',breast=stroke==='breaststroke',crawl=stroke==='freestyle'
  const flip=crawl||back
  const cycle=1/(p.tempo*(breast?.69:back?.9:crawl?1:.82))
  const from=r+settings.glide+(breast?2.8:breakoutTime(p.avatar,false))+cycle*2
  const breath=r+settings.glide+breakoutTime(p.avatar,false)+breathMarker(settings,freestyleProfile(p.pool*p.strokes.length))/p.tempo
  const pull=r+settings.glide+pulloutTime(false,settings)+.78
  return {
    all:['Hela loppet',-2.2,f+.65,-1.9,'Följ hela loppet eller välj ett moment för att granska det i detalj.'],
    start:['Start',-1.6,r+1.25,r+.45,back?'Följ höften och ryggen när simmaren lämnar väggen.':'Följ fötterna från pallen och se hur händerna bryter vattenytan.'],
    line:[breast?'Svaldrag':'Streamline',r+.64,r+3.57,breast?pull:r+1.55,breast?
      'Följ händerna ned mot låren och tillbaka nära kroppen. Se hur sparken avslutar draget.':
      'Se hur armarna ramar in huvudet och hur vågen går från bröstryggen ut till fötterna.'],
    up:['Uppgång',r+1.92,r+4.42,r+2.86,crawl?
      'Följ huvudets linje genom de första armtagen. Granska när den första andningen kommer.':
      'Följ övergången från glidet under vattnet till det första armtaget vid ytan.'],
    swim:[crawl?'Andning':'Ytsimning',r+2.7,t-1.2,crawl?breath:r+4.7,crawl?
      'Se hur huvudet vrids med kroppen. Använd kameran framifrån för att granska andningssidan.':
      'Granska samspelet mellan armtag, ben och kroppsläge under en hel cykel.'],
    cycle:['Ett simtag',from,from+cycle,from+.28*cycle,'Granska en hel cykel. Aktivera spåren för att följa handen, foten och höften.'],
    turn:[flip?'Voltvändning':'Vändning',t-1.23,t+.45,t-(flip?.36:.43),flip?
      'Följ hakan in mot bröstet och knäna mot magen. Stega vidare till fötternas kontakt med väggen.':
      'Pausa vid isättningen av båda händerna. Följ sedan hur kroppen vrids och fötterna sätts i väggen.'],
    push:['Frånskjut',t-.08,t+3.96,t+(flip?.36:.95),breast?
      'Följ frånskjutet och det andra svaldraget från väggen.':'Se när fötterna lämnar väggen och hur kroppen sträcks ut i glidet.'],
    end:['Målgång',f-(crawl?4:1.75),f+.5,crawl?f-1.5:f,crawl?
      'Fem meter kvar. Simmaren ökar armtempot utan att andas och sträcker sig in i mål.':
      'Stega fram till handens kontakt med väggen och kontrollera den sista sträckningen.'],
  }
}

function Settings({stroke,settings,change,busy,live,profile}){
  const groups=groupsFor(stroke)
  function field([id,label,,min,max,step,unit]){
    if(id==='interval' && profile?.interval)return <label key={id}>{label}<b>2-takt · Galopp</b></label>
    const value=settings[id]
    const formatted=value.toLocaleString('sv-SE')+(unit==='°'||unit==='-takt'?'':' ')+unit
    const set=e=>change({...settings,[id]:Number(e.target.value)},stroke+id)
    const changed=live[id]!==value
    if(id==='side'||id==='interval')return <label key={id} data-changed={changed}>{label}
      <select aria-label={label} disabled={busy} value={value} onChange={set}>
        {id==='side'?<><option value="1">Höger</option><option value="-1">Vänster</option></>:
          [2,3,4].map(n=><option key={n} value={n}>{n}-takt</option>)}
      </select>
    </label>
    return <label key={id} className="st-slider" data-changed={changed}><span>{label}</span><b>{formatted}</b>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        disabled={busy} aria-valuetext={formatted} onChange={set}/></label>
  }
  return <aside className="st-settings">
    <div><h3>{strokeName(stroke)}</h3><button type="button" disabled={busy}
      onClick={()=>change(defaultTechniques[stroke])}><Icon id="reset"/>Återställ simsätt</button></div>
    {groups.map(([name,...fields],i)=><details key={name} open={i===0}>
      <summary>{name}{fields.some(([id])=>settings[id]!==live[id])&&<b aria-label="Ändrad"> •</b>}</summary>
      {fields.map(field)}
      <button type="button" disabled={busy} onClick={()=>change({...settings,...Object.fromEntries(fields.map(([id,,v])=>[id,v]))})}>
        <Icon id="reset"/>Återställ moment</button>
    </details>)}
    <p>Varje simsätt har egna inställningar för alla fem avatarer. Tider, poäng och energi påverkas inte.</p>
  </aside>
}

function Player({swimmer,stroke,settings,change,chapter,setChapter,view,selectView,live,busy}){
  const clips=useMemo(()=>clipsFor(swimmer,stroke,settings),[swimmer,stroke,settings])
  const [speed,setSpeed]=useState(.5)
  const [playing,setPlaying]=useState(false)
  const [loop,setLoop]=useState(true)
  const {camera,compare,rig,trails,orbit,zoom}=view
  const drag=useRef(null)
  const orbitBy=(yaw,tilt)=>selectView({...view,orbit:{yaw,tilt:Math.max(-1.35,Math.min(1.35,tilt))}})
  function pointerDown(e){
    if(camera!=='free')return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={x:e.clientX,y:e.clientY,...orbit}
  }
  function pointerMove(e){
    const from=drag.current
    if(!from||!e.currentTarget.hasPointerCapture(e.pointerId))return
    orbitBy(from.yaw+(from.x-e.clientX)*.013,from.tilt+(e.clientY-from.y)*.012)
  }
  const setCamera=camera=>selectView({...view,camera})
  const setCompare=compare=>selectView({...view,compare})
  const setRig=rig=>selectView({...view,rig})
  const [failed,setFailed]=useState(false)
  const [attempt,setAttempt]=useState(0)
  const [label,start,end,,description]=clips[chapter]
  const [time,setTime]=useState(clips[chapter][3])
  const canvas=useRef(null),viewport=useRef(null)
  const clock=useRef(time)
  const sceneOptions=useRef(null)
  useLayoutEffect(()=>{
    if(failed)return
    const node=canvas.current
    const mounted=mountViewport(node,()=>techniqueScene(node,swimmer),()=>{
      setPlaying(false)
      setFailed(true)
    })
    viewport.current=mounted
    return ()=>{mounted.dispose();viewport.current=null}
  },[swimmer,attempt,failed])
  useLayoutEffect(()=>{
    // Moving the breakout can shift a single-stroke loop past the playhead.
    if(clock.current<start||clock.current>end){
      clock.current=Math.max(start,Math.min(end,clock.current))
      setTime(clock.current)
    }
  },[start,end])
  useLayoutEffect(()=>{
    sceneOptions.current={view:camera,compare,rig,trails,orbit,zoom,settings,live}
    viewport.current?.render(clock.current,sceneOptions.current)
  },[camera,compare,rig,trails,orbit,zoom,settings,live,attempt,failed,swimmer])
  useEffect(()=>{
    if(!playing)return
    let frame,last,readout=0
    function tick(now){
      const dt=last==null?0:Math.min(now-last,100)
      last=now
      let t=clock.current+speed*dt/1000
      if(t>=end)t=loop?start+(t-end):end
      clock.current=t
      if(!viewport.current?.render(t,sceneOptions.current,dt))return
      if(now-readout>45||t===end){
        setTime(t)
        readout=now
      }
      if(t===end)setPlaying(false)
      else frame=requestAnimationFrame(tick)
    }
    const observer=new IntersectionObserver(([entry])=>{
      cancelAnimationFrame(frame)
      last=undefined
      if(entry.isIntersecting)frame=requestAnimationFrame(tick)
    })
    observer.observe(canvas.current)
    return ()=>{observer.disconnect();cancelAnimationFrame(frame)}
  },[playing,start,end,speed,loop])
  function seek(t,play=false){
    clock.current=t
    setTime(t)
    setPlaying(play)
    viewport.current?.render(t,sceneOptions.current)
  }
  function step(n){
    seek(Math.max(start,Math.min(end,clock.current+n/60)))
  }
  return <div className="st-grid">
    <div className="st-view">
      <div className="st-tools">
        <div role="group" aria-label="Kamera">{Object.entries(cameras).map(([id,name])=>
          <button type="button" key={id} aria-pressed={camera===id} onClick={()=>setCamera(id)}>{name}</button>)}</div>
        <div role="group" aria-label="Visning">
          <button type="button" aria-pressed={rig} onClick={()=>setRig(!rig)}><Icon id="rig"/>Leder</button>
          <button type="button" aria-pressed={!!trails} onClick={()=>selectView({...view,trails:!trails})}>Spår</button>
          <button type="button" aria-pressed={compare} onClick={()=>setCompare(!compare)}><Icon id="compare"/>Jämför</button>
        </div>
      </div>
      {camera==='free'&&<div className="st-orbit">
        <label>Vrid<input type="range" aria-label="Vrid" min={-3.15} max={3.15} step=".01" value={Math.atan2(Math.sin(orbit.yaw),Math.cos(orbit.yaw))} onChange={e=>orbitBy(Number(e.target.value),orbit.tilt)}/></label>
        <label>Luta<input type="range" aria-label="Luta" min={-1.35} max={1.35} step=".01" value={orbit.tilt} onChange={e=>orbitBy(orbit.yaw,Number(e.target.value))}/></label>
        <label>Zoom<input type="range" aria-label="Zoom" min=".65" max="2.25" step=".05" value={zoom} onChange={e=>selectView({...view,zoom:Number(e.target.value)})}/></label>
      </div>}
      <div className="st-stage" data-compare={compare} data-free={camera==='free'}>
        {failed?<div role="alert">3D-vyn kunde inte starta.<button type="button" onClick={()=>{setFailed(false);setAttempt(n=>n+1)}}>Försök igen</button></div>:
          <><canvas ref={canvas} onPointerDown={pointerDown} onPointerMove={pointerMove} onLostPointerCapture={()=>{drag.current=null}} aria-label={swimmer.name+' · '+label+' · '+cameras[camera]}/>
            <span>{compare?'Utkast':chapter==='all'?phaseAt(swimmer,time):label}</span>
            {compare&&<span className="st-old">I spelet</span>}
            <b>{seconds(time)}</b>
          </>}
      </div>
      {trails&&<div className="st-key"><span>● Hand</span><span>● Fot</span><span>● Höft</span></div>}
      <div className="st-clock">
        <span>{seconds(start)}</span>
        <input aria-label="Spola i momentet" type="range" min={start} max={end} step="any"
          value={time} aria-valuetext={seconds(time)} onChange={e=>seek(Number(e.target.value))}/>
        <span>{seconds(end)}</span>
      </div>
      <div className="st-controls">
        <button className="st-play" type="button" disabled={failed} onClick={()=>seek(clock.current>=end?start:clock.current,!playing)}>
          <Icon id={playing?'pause':'play'}/>{playing?'Pausa':'Spela'}</button>
        <button type="button" aria-label="Föregående bildruta" onClick={()=>step(-1)}><Icon id="back"/></button>
        <button type="button" aria-label="Nästa bildruta" onClick={()=>step(1)}><Icon id="next"/></button>
        <button type="button" aria-label="Upprepa momentet" title="Upprepa momentet" aria-pressed={loop} onClick={()=>setLoop(!loop)}><Icon id="loop"/></button>
        <select value={speed} aria-label="Hastighet" onChange={e=>setSpeed(Number(e.target.value))}>
          {speeds.map(n=><option key={n} value={n}>{n*100} %</option>)}</select>
      </div>
      <div className="st-clips" role="group" aria-label="Moment">
        {Object.entries(clips).map(([id,[name,from,,sample]])=>
          <button type="button" key={id} aria-pressed={chapter===id} onClick={()=>{setChapter(id);seek(playing?from:sample,playing)}}>{name}</button>)}
      </div>
      <p className="st-hint">{description}</p>
    </div>
    <Settings {...{stroke,settings,change,busy,live}} profile={stroke==='freestyle'?freestyleProfile(swimmer.pool*swimmer.strokes.length):null}/>
  </div>
}

export default function TechniqueStudio({accountId}){
  const [team]=useState(()=>loadTeam(accountId && 'simkoll-legends-avatar-v1-'+accountId))
  const [wardrobe,setWardrobe]=useState(false)
  const [chapter,setChapter]=useState('swim')
  const [view,selectView]=useState({camera:'side',compare:false,rig:false,orbit:{yaw:.55,tilt:.1},zoom:1})
  const [avatar,setAvatar]=useState(4)
  const [stroke,setStroke]=useState('freestyle')
  const [meters,setMeters]=useState(50)
  const distance=stroke==='freestyle'?meters:50
  const profile=freestyleProfile(distance)
  const editor=useStudioEditor('technique',defaultTechniques)
  const [arena,setArena]=useState(false)
  const settings=editor.value[stroke]
  const change=(next,field)=>editor.change({...editor.value,[stroke]:next},field)
  const swimmers=useMemo(()=>order.map(id=>techniqueSwimmer(id,stroke,wardrobe?team.members[id]:null,distance)),[stroke,team,wardrobe,distance])
  const swimmer=swimmers.find(p=>p.avatar===avatar)
  const heat=useMemo(()=>({
    pool:25,laneCount:8,round:'Provlopp',event:{stroke,distance,relay:false},techniques:editor.value,
    lanes:swimmers.map(({lane,times,total,reactions,name,model})=>({lane,times,total,reactions,swimmers:[{nickname:name,model}]})),
  }),[swimmers,stroke,distance,editor.value])
  return <section className="st" aria-label="Simteknikstudion">
    <div className="st-top">
      <div><small>{distance} m · 25-metersbassäng</small><h2>Simteknikstudion</h2></div>
      <div role="group" aria-label="Grundfigur">
        {swimmers.map(p=><button type="button" key={p.avatar} aria-pressed={avatar===p.avatar} onClick={()=>setAvatar(p.avatar)}>
          <Illustration model={p.model} view="face"/>{options.avatar[p.avatar]}</button>)}
      </div>
      <div className="st-choices">
      <select aria-label="Simsätt" value={stroke} onChange={e=>setStroke(e.target.value)}>
        {strokes.map(id=><option key={id} value={id}>{strokeName(id)}</option>)}
      </select>
      <select aria-label="Utrustning" value={wardrobe?'studio':'race'} onChange={e=>setWardrobe(e.target.value==='studio')}>
        <option value="race">Tävlingsställ</option>
        <option value="studio">Avatarstudion</option>
      </select>
      </div>
    </div>
    {stroke==='freestyle' && <div className="st-distance">
      <div role="group" aria-label="Distans i frisim">
        {[50,100,200,400].map(m=><button type="button" key={m} aria-pressed={distance===m}
          onClick={()=>setMeters(m)}>{m} m</button>)}
      </div>
      <div aria-live="polite"><strong>{profile.name}</strong> {profile.hint}</div>
    </div>}
    <StudioBar editor={editor}/>
    <div className="st-demo">
      <span>{arena?'Provlopp med utkastet · Alla fem avatarer':'Jämför utkastet med rörelsen i spelet'}</span>
      <button type="button" onClick={()=>setArena(!arena)}>{arena?'← Tillbaka till reglagen':'Prova i 3D-arenan →'}</button>
    </div>
    {arena?<Arena key={stroke+distance+wardrobe} heat={heat}/>:<Player key={avatar+stroke+distance} busy={editor.busy} live={editor.live[stroke]}
      {...{swimmer,stroke,settings,change,chapter,setChapter,view,selectView}}/>}
  </section>
}
