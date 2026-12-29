import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { loadTeam } from './legends-wardrobe.jsx'
import { options, strokeName } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import { techniqueSwimmer, phaseAt, sectionPlan } from './legends-arena/race.js'
import { blockContacts, skeleton, vec } from './legends-arena/skeleton.js'
import { groupsFor, defaultTechniques } from '../shared/legends-technique.js'
import { StudioBar, useStudioEditor } from './legends-studio-editor.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import { breathMarker, firstFlyCycle, flyBreathPhase, phaseTime, strokeProfile, surfaceTempo } from './legends-arena/technique.js'
import { techniqueScene } from './legends-arena/technique-scene.js'
import { mountViewport } from './legends-arena/viewport.js'
import './legends-technique.css'

const Arena=deferredPanel(()=>import('./legends-arena.jsx'),'Laddar provlopp…')
const order=[4,1,0,2,3]
const strokes=['freestyle','breaststroke','butterfly','backstroke']
const cameras={side:'Sida',wall:'Vägg',under:'Under vatten',front:'Framifrån',above:'Ovanifrån',free:'Fri vy'}
const speeds=[.1,.25,.5,1]
const distances=stroke=>stroke==='freestyle'?[50,100,200,400]:[50,100,200]
const landmarks={
  breaststroke:[['Grepp',.26],['Inandning',.43],['Benspark',.64],['Glid',.91]],
  butterfly:[['Kick 1',.04],['Grepp',.25],['Inandning',flyBreathPhase],['Kick 2',.51],['Återföring',.74]],
  backstroke:[['Isättning',.025],['Grepp',.22],['Tryck',.405],['Återföring',.75]],
  freestyle:[['Isättning',.02],['Grepp',.2],['Tryck',.38],['Återföring',.68]],
}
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

function clipsFor(p,stroke,settings,medley){
  const {reaction:r,split:t,finish:f}=p
  const back=stroke==='backstroke',breast=stroke==='breaststroke',crawl=stroke==='freestyle'
  const flip=crawl||back
  const profile=strokeProfile(stroke,p.strokeMeters)
  const cycle=1/surfaceTempo(p.tempo,profile,settings)
  const first=sectionPlan(p,0,settings),next=sectionPlan(p,1,settings)
  const origin=r+first.origin
  const from=origin+cycle*(stroke==='butterfly' ? firstFlyCycle(settings)||settings.flyEvery : 2)
  const changeAt=Math.max(1,medley.strokes.indexOf(stroke))
  const incoming=sectionPlan(medley,changeAt-1)
  const outgoing=sectionPlan(medley,changeAt)
  const breath=crawl?origin+breathMarker(settings,profile)*cycle:
    from+phaseTime((breast?.43:flyBreathPhase)+(settings.breathAt??0)/cycle,profile,settings)*cycle
  const pull=r+first.pull+.78
  return {
    all:['Hela loppet',-2.2,f+.65,-1.9,'Följ hela loppet eller välj ett moment för att granska det i detalj.'],
    start:['Start',-1.6,r+1.25,back?r+.16:r,back?'Följ höften och ryggen när simmaren lämnar väggen.':'Se när bakre foten släpper. Följ armbågarna uppåt och händerna framåt när främre benet sträcks ut.'],
    line:[breast?'Svaldrag':'Streamline',r+.64,origin+.1,breast?pull:r+first.kickoff+.4,breast?
      'En fjärilskick i streamline, sedan svaldrag till låren. Händerna går fram nära kroppen, benen sparkar ihop och simmaren glider före uppgången.':
      'Se hur armarna ramar in huvudet och hur vågen går från bröstryggen ut till fötterna.'],
    up:['Uppgång',origin-1.1,origin+1.36*cycle,origin+.19,crawl?
      'Följ huvudets linje genom de första armtagen. Granska när den första andningen kommer.':
      'Följ övergången från glidet under vattnet till det första armtaget vid ytan.'],
    swim:[back?'Ytsimning':'Andning',origin,t-1.2,back?from+.15*cycle:breath,
      back?'Välj Framifrån och följ hur axlarna roterar under huvudet. Blicken ligger kvar uppåt.':
      breast?'Se hur bröstet höjs när händerna sveper in. Följ hälarna upp och fötterna ut i sparken.':
      crawl?'Se hur huvudet vrids med kroppen. Välj Framifrån för att granska andningssidan.':
      'Följ hakan fram över ytan och ner före händerna. Välj Vartannat tag under Andning för att jämföra två simtag.'],
    cycle:['Ett simtag',from,from+cycle,from+.28*cycle,'Välj en fas i simcykeln för att pausa där. Slå på Spår för att se hur handen, foten, höften och axeln rör sig.'],
    turn:[flip?'Voltvändning':'Vändning',t-(back?2:1.23),t+next.turn.release+.22,t+next.turn.plant-next.turn.rotation/2,back?
      'Följ rotationen från rygg till mage, det sista draget in i volten och frånskjutet på rygg.':flip?
      'Följ hakan in mot bröstet och knäna mot magen. Stega vidare till fötternas kontakt med väggen.':
      'Sätt båda händerna i väggen. Dra knäna mot magen genom rotationen, sätt i fötterna och sträck ut i frånskjutet.'],
    push:['Frånskjut',t-.08,t+next.origin+.45,t+next.turn.release,breast?
      'Följ frånskjutet och det andra svaldraget från väggen.':'Se när fötterna lämnar väggen och hur kroppen sträcks ut i glidet.'],
    zone:['5 m in · 15 m ut',first.inFive,next.outFifteen,t,'Följ sista fem meterna fram till väggen och de första femton ut. Välj Vägg för en fast bild vid vändningen.'],
    medley:['Medleybyte',incoming.inFive,outgoing.outFifteen,outgoing.start,
      strokeName(medley.strokes[changeAt-1])+' → '+strokeName(medley.strokes[changeAt])+' · '+(changeAt===2?'En hand i väggen på rygg innan kroppen roterar till bröstläge.':'Båda händerna i väggen innan simmaren vrider sig till nästa simsätt.')],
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
    const formatted=id==='beats'&&!value?'Auto':value.toLocaleString('sv-SE')+(unit==='°'||unit==='-takt'?'':' ')+unit
    const set=e=>change({...settings,[id]:Number(e.target.value)},stroke+id)
    const changed=live[id]!==value
    if(id==='flyFirst')return <label key={id} data-changed={changed}>{label}
      <select aria-label={label} disabled={busy} value={value} onChange={set}>
        <option value="0">Följ rytmen</option><option value="1">Första taget</option><option value="2">Andra taget</option>
      </select>
    </label>
    if(id==='flyEvery')return <label key={id} data-changed={changed}>{label}
      <select aria-label={label} disabled={busy} value={value} onChange={set}>
        {['Varje tag','Vartannat tag','Vart tredje tag'].map((name,i)=><option key={i} value={i+1}>{name}</option>)}
      </select>
    </label>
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
    <p>Reglagen gäller alla avatarer och distanser i simsättet. Vändningar visas här på nivå 50. I Balansstudion kan du testa andra nivåer och se målvinkeln. Loppens tider och tidigare resultat behålls.</p>
  </aside>
}

function StartBand({time,swimmer,settings,jump}){
  const {reaction}=swimmer
  const entry=useMemo(()=>blockContacts({...swimmer,technique:settings}),[swimmer,settings])
  const back=swimmer.strokes[0]==='backstroke'
  const launchMarks=[[back?'Vid väggen':'På pallen',-.3],['Tryck ifrån',-.055],[back?'Väggsläpp':'Pallsläpp',0],
    back?['Båge',.16]:['Bensvep',.124],['Ingång',entry.hands.time-reaction]]
  const delta=time-reaction
  const active=launchMarks.reduce((best,[,at],i)=>Math.abs(at-delta)<Math.abs(launchMarks[best][1]-delta)?i:best,0)
  return <div className="st-cycle">
    <div><strong>{back?'Ryggstart':'Pallstart'}</strong><span>{back?'Väggtid':'Palltid'} {seconds(reaction)}</span><span>Ingång {decimal(entry.hands.x)} m</span></div>
    <div role="group" aria-label="Pausa i en fas av starten" data-five="true">
      {launchMarks.map(([label,at],i)=><button type="button" key={label} aria-pressed={i===active}
        onClick={()=>jump(reaction+at)}>{label}</button>)}
    </div>
  </div>
}

function CycleBand({pose,stroke,profile,settings,range,jump}){
  const [,start,end]=range
  const length=end-start
  const marks=useMemo(()=>landmarks[stroke].map(([label,phase])=>{
    const breathing=label==='Inandning'
    const kick=label==='Benspark'||label.startsWith('Kick')
    const at=phaseTime(phase+(breathing?settings.breathAt/length:0),profile,settings)+(kick?settings.kickDelay/length:0)
    return {label,at:at-Math.floor(at)}
  }).sort((a,b)=>a.at-b.at),[profile,settings,stroke,length])
  const position=pose.m.steadyClock-Math.floor(pose.m.steadyClock)
  const gap=at=>Math.abs(at-position-Math.round(at-position))
  const active=pose.m.swim<.8?-1:marks.reduce((best,{at},i)=>gap(at)<gap(marks[best].at)?i:best,0)
  return <div className="st-cycle">
    <div><strong>Simcykel</strong>
      <span>{Math.round(60/length)} cykler/min</span><span>{decimal(length)} s per cykel</span>
    </div>
    <div role="group" aria-label="Pausa i en fas av simtaget" data-five={marks.length===5}>
      {marks.map(({label,at},i)=><button type="button" key={label} aria-pressed={i===active}
        onClick={()=>jump(start+length*at)}>{label}</button>)}
    </div>
  </div>
}

function Player({swimmer,stroke,settings,change,chapter,setChapter,view,selectView,live,busy,draftSet,liveSet}){
  const medley=useMemo(()=>techniqueSwimmer(swimmer.avatar,'medley',swimmer.model,100,swimmer.turnLevel,50),[swimmer])
  const mixed=chapter==='medley'
  const subject=mixed?medley:swimmer
  const clips=useMemo(()=>clipsFor(swimmer,stroke,settings,medley),[swimmer,stroke,settings,medley])
  const {speed=.5}=view
  const profile=strokeProfile(stroke,swimmer.strokeMeters)
  const reference=!mixed&&distances(stroke).includes(view.reference)&&view.reference!==swimmer.strokeMeters?view.reference:0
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
    const mounted=mountViewport(node,()=>techniqueScene(node,subject),()=>{
      setPlaying(false)
      setFailed(true)
    })
    viewport.current=mounted
    return ()=>{mounted.dispose();viewport.current=null}
  },[subject,attempt,failed])
  const lastClip=useRef({chapter,start,end})
  useLayoutEffect(()=>{
    // Keep the same fraction of a stroke when adjusting the cadence
    // or moving the first breathed cycle in a paused single-stroke loop.
    const prev=lastClip.current
    lastClip.current={chapter,start,end}
    if(prev.chapter===chapter && chapter==='cycle'){
      const fraction=(clock.current-prev.start)/(prev.end-prev.start)
      clock.current=start+(end-start)*fraction
    }
    clock.current=Math.max(start,Math.min(end,clock.current))
    setTime(clock.current)
  },[chapter,start,end])
  useLayoutEffect(()=>{
    sceneOptions.current={view:camera,compare,rig,trails,orbit,zoom,settings,live,reference,
      techniques:mixed?draftSet:null,published:mixed?liveSet:null}
    viewport.current?.render(clock.current,sceneOptions.current)
  },[camera,compare,rig,trails,orbit,zoom,settings,live,reference,attempt,failed,subject,draftSet,liveSet,mixed])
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
  const swimmerView={...subject,techniques:draftSet}
  const pose=skeleton(swimmerView,time)
  const frame=pose.m
  const plan=sectionPlan(swimmerView,frame.index)
  const meter=frame.blockStart&&time<swimmer.reaction?'Startpall':decimal(frame.distance,1)+' m'
  const mouth=pose.head.clone().add(vec(-.074,-.102).applyQuaternion(pose.headRotation))
  const air=Math.round(100*(pose.center.y+mouth.applyQuaternion(pose.trunk).y*pose.scale))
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
      {compare&&<div className="st-compare">
        <label>Jämför med <select value={reference} onChange={e=>selectView({...view,reference:Number(e.target.value)})}>
          <option value="0">I spelet</option>
          {!mixed&&distances(stroke).filter(n=>n!==swimmer.strokeMeters).map(n=><option key={n} value={n}>{n} m · {strokeProfile(stroke,n).name}</option>)}
        </select></label>
        <span>{reference?'Samma lopp och reglage, annan distansrytm':'Senast publicerade teknik'}</span>
      </div>}
      {camera==='free'&&<div className="st-orbit">
        <label>Vrid<input type="range" aria-label="Vrid" min={-3.15} max={3.15} step=".01" value={Math.atan2(Math.sin(orbit.yaw),Math.cos(orbit.yaw))} onChange={e=>orbitBy(Number(e.target.value),orbit.tilt)}/></label>
        <label>Luta<input type="range" aria-label="Luta" min={-1.35} max={1.35} step=".01" value={orbit.tilt} onChange={e=>orbitBy(orbit.yaw,Number(e.target.value))}/></label>
        <label>Zoom<input type="range" aria-label="Zoom" min=".65" max="2.25" step=".05" value={zoom} onChange={e=>selectView({...view,zoom:Number(e.target.value)})}/></label>
      </div>}
      <div className="st-stage" data-compare={compare} data-free={camera==='free'}>
        {failed?<div role="alert">3D-vyn kunde inte starta.<button type="button" onClick={()=>{setFailed(false);setAttempt(n=>n+1)}}>Försök igen</button></div>:
          <><canvas ref={canvas} onPointerDown={pointerDown} onPointerMove={pointerMove} onLostPointerCapture={()=>{drag.current=null}} aria-label={swimmer.name+' · '+label+' · '+cameras[camera]}/>
            <span>{compare?(mixed?'Medley':swimmer.strokeMeters+' m')+' · Utkast':chapter==='all'?phaseAt(swimmerView,time):label}</span>
            {compare&&<span className="st-old">{reference?reference+' m · Rytm':'I spelet'}</span>}
            <b>{seconds(time)}</b>
          </>}
      </div>
      <div className="st-readout">
        <div><small>Fas</small><strong>{phaseAt(swimmerView,time)}</strong></div>
        <div><small>Från vägg</small><strong>{meter}</strong></div>
        <div><small>Höftdjup</small><strong>{Math.max(0,Math.round(-pose.center.y*100))} cm</strong></div>
        {frame.swim>.8?<div title="Ungefärligt avstånd från munnen till vattenytan i spelmodellen">
          <small>Munnen</small><strong>{air===0?'Vid ytan':Math.abs(air)+' cm '+(air>0?'över':'under')}</strong>
        </div>:<div><small>Kickar</small><strong>{plan.beats} st</strong></div>}
      </div>
      {trails&&<div className="st-key"><span>● Hand</span><span>● Fot</span><span>● Höft</span><span>● Axel</span><span>● Huvud</span></div>}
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
        <select value={speed} aria-label="Hastighet" onChange={e=>selectView({...view,speed:Number(e.target.value)})}>
          {speeds.map(n=><option key={n} value={n}>{n*100} %</option>)}</select>
      </div>
      {chapter==='start'?<StartBand {...{time,swimmer,settings}} jump={seek}/>:
        !mixed&&<CycleBand {...{pose,stroke,profile,settings}} range={clips.cycle}
        jump={t=>{setChapter('cycle');seek(t)}}/>}
      <div className="st-clips" role="group" aria-label="Moment">
        {Object.entries(clips).map(([id,[name,from,,sample]])=>
          <button type="button" key={id} aria-pressed={chapter===id} onClick={()=>{
            if(id==='zone'||id==='medley'){setLoop(true);setCamera('wall')}
            setChapter(id);seek(playing?from:sample,playing)
          }}>{name}</button>)}
      </div>
      <p className="st-hint">{description}</p>
    </div>
    <Settings {...{stroke,settings,change,busy,live,profile}}/>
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
  const distance=stroke==='freestyle'?meters:Math.min(meters,200)
  const profile=strokeProfile(stroke,distance)
  const editor=useStudioEditor('technique',defaultTechniques)
  const [arena,setArena]=useState(false)
  const settings=editor.value[stroke]
  const change=(next,field)=>editor.change({...editor.value,[stroke]:next},field)
  const swimmers=useMemo(()=>order.map(id=>techniqueSwimmer(id,stroke,wardrobe?team.members[id]:null,distance,50,50)),[stroke,team,wardrobe,distance])
  const swimmer=swimmers.find(p=>p.avatar===avatar)
  const heat=useMemo(()=>({
    pool:25,laneCount:8,round:'Provlopp',event:{stroke,distance,relay:false},techniques:editor.value,
    lanes:swimmers.map(({lane,times,total,reactions,name,model,turnLevel,underLevels})=>({lane,times,total,reactions,turnLevel,underLevels,swimmers:[{nickname:name,model}]})),
  }),[swimmers,stroke,distance,editor.value])
  return <section className="st" aria-label="Simteknikstudion">
    <div className="st-top">
      <div><small>{distance} m · 25-metersbassäng</small><h2>Simteknikstudion <em>3.0</em></h2></div>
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
    <div className="st-distance">
      <div role="group" aria-label={'Distans i '+strokeName(stroke).toLowerCase()}>
        {distances(stroke).map(m=><button type="button" key={m} aria-pressed={distance===m}
          onClick={()=>setMeters(m)}>{m} m</button>)}
      </div>
      <div aria-live="polite"><strong>{profile.name}</strong> {profile.hint}</div>
    </div>
    <StudioBar editor={editor}/>
    <div className="st-demo">
      <span>{arena?'Provlopp med utkastet · Alla fem avatarer':'Jämför utkastet med rörelsen i spelet'}</span>
      <button type="button" onClick={()=>setArena(!arena)}>{arena?'← Tillbaka till reglagen':'Prova i 3D-arenan →'}</button>
    </div>
    {arena?<Arena key={stroke+distance+wardrobe} heat={heat}/>:<Player key={avatar+stroke+distance} draftSet={editor.value} liveSet={editor.live} busy={editor.busy} live={editor.live[stroke]}
      {...{swimmer,stroke,settings,change,chapter,setChapter,view,selectView}}/>}
  </section>
}
