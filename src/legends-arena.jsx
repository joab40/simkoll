import { RelayHistory,HistoryContext } from './legends-history-entry.jsx'
import { studioHistory } from './legends-history-demo.js'
import { resultKey } from '../shared/legends-relay-history.js'
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { eventChoices, eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { clubColors } from '../shared/legends-club.js'
import { strokeName } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import { intro, duel, studio, relayExample, raceFromHeat, phaseAt, lengthAt, cameraSwimmer, legAt, exchangeAt, chaptersFor, laneTime } from './legends-arena/race.js'
import { usePublished } from './legends-studio-context.js'
import { Analysis,BroadcastControls,TvData,useBroadcast } from './legends-arena/broadcast.jsx'
import { LiveSplit } from './legends-splits.jsx'
import { Guides } from './legends-arena/guides.jsx'
import { buildScene } from './legends-arena/scene.js'
import { mountViewport } from './legends-arena/viewport.js'
import { Presentation, TeamPicker } from './legends-relay-intro.jsx'
import RelayReview from './legends-relay-review.jsx'
import './legends-arena.css'

const paths = {
  play: 'M6 3l14 9-14 9Z',
  pause: 'M7 5v14M17 5v14',
  replay: 'M4 11a8 8 0 1 1 1 5M4 4v7h7',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  exit: 'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
}
function Icon({name}) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21">
    <path d={paths[name]} stroke="currentColor" strokeWidth={name==='pause'?4:2.3} strokeLinecap="round" strokeLinejoin="round" fill={name==='play'?'currentColor':'none'}/>
  </svg>
}

// The race clock advances every frame. Lane cards change only at a split,
// a takeover, a camera switch or the finish.
const Lane=React.memo(function Lane({p,current,label,result,selected,switchTo,relay}){
  return <button type="button" className="ar-lane" aria-pressed={selected}
    style={p.legs?{'--team':clubColors[p.color]}:undefined}
    aria-label={'Följ '+p.name+' på bana '+p.lane} title={selected?'Till TV-kameran':'Följ '+p.name}
    onClick={()=>switchTo(selected?'tv':p.lane)}>
    <span className="ar-portrait"><Illustration model={current.model} view="face"/><i>{p.lane}</i></span>
    <span className="ar-id"><strong>{p.name}</strong>
      <span>{relay&&<b>{current.number}/4</b>}<span>{label}</span>{result!=null&&<b>{kmTime(result)}</b>}</span>
    </span>
  </button>
})

function Lanes({time,race,camera,switchTo}){
  return <div className={'ar-lanes'+(race.swimmers.length>5?' ar-many':'')} aria-label={race.relay?'Följ ett lag':'Följ en simmare'}>
    {race.swimmers.map(p=>{
      const selected=camera===p.lane
      const local=laneTime(race,p,time)
      const current=legAt(p,local)
      const done=local>=p.finish
      const place=1+race.sorted.findIndex(a=>a.total===p.total)
      const i=lengthAt(p,local)
      const label=done?(race.partial||race.chase?'I mål':place+' · Mål'):race.relay?current.name:time<0?'Bana '+p.lane:
        !i?'Reaktion':(p.chase&&i%p.chase.step?'≈ ':'')+i*p.pool+' m'
      const result=done?p.total:race.relay?null:i?Math.round(p.marks[i-1]*100):local>=p.reaction?p.reactions[0]:null
      return <Lane key={p.lane} {...{p,current,label,result,selected,switchTo}} relay={race.relay&&!done}/>
    })}
  </div>
}

function TeamFocus({team,time,poster}){
  const next=exchangeAt(team,time)
  const active=legAt(team,time)
  const first=next?team.legs[next.number-2]:active
  const exchanged=next&&!poster&&time>=next.start+next.reaction
  const stroke=leg=>strokeName(leg.strokes[0])
  return <div className="ar-team-focus" style={{'--team':clubColors[team.color]}}>
    <span className="ar-portrait"><Illustration model={first.model} view="face"/><i>{team.lane}</i></span>
    <div>
      <small>{team.name} · {next?'Växling '+(next.number-1):'Sträcka '+active.number+' av 4'}</small>
      <strong>{first.name}{next&&<> <b>→</b> {next.name}</>}</strong>
      <span>{stroke(first)}{next&&' → '+stroke(next)}</span>
    </div>
    {next&&<span className="ar-portrait"><Illustration model={next.model} view="face"/></span>}
    {exchanged&&<em>{next.reaction.toFixed(2).replace('.',',')} s</em>}
  </div>
}

function Winner({race,target}){
  const {winner,sorted,partial}=race
  if(race.chase){
    const me=race.swimmers[0],delta=me.total-race.chase.total
    return <div className="ar-win" role="status">
      <small>Rekordjakten · {race.chase.id} · {kmTime(race.chase.total)}</small>
      <strong>Din tid <b>{kmTime(me.total)}</b></strong>
      <span>{delta===0?'Samma tid som rekordspöket':(Math.abs(delta)/100).toFixed(2).replace('.',',')+' s '+(delta<0?'före':'efter')+' rekordspöket'}</span>
    </div>
  }
  const tied=sorted.filter(p=>p.total===winner.total)
  const shared=tied.length>1
  const gap=sorted[1]&&!shared&&((sorted[1].total-winner.total)/100).toFixed(2).replace('.',',')
  return <div className="ar-win" role="status">
    <small>{partial?'Synliga banor':shared?'Delad seger':sorted.length>1?'Heatsegrare':'I mål'} · {shared?'Banor '+tied.map(p=>p.lane).join(', '):'Bana '+winner.lane}</small>
    <strong>{tied.length>2?tied.length+(race.relay?' lag':' simmare'):shared?tied.map(p=>p.name).join(' & '):winner.name} <b>{kmTime(winner.total)}</b></strong>
    {gap&&!partial&&<span>{gap} s före {sorted[1].name}</span>}
    {target&&<span style={{color:target.color}}>{winner.total===target.total?'Samma tid som':
      (Math.abs(winner.total-target.total)/100).toFixed(2).replace('.',',')+' s '+(winner.total<target.total?'före':'efter')} {target.id} · {kmTime(target.total)}</span>}
  </div>
}

function useScreen(root) {
  const [full,setFull] = useState(false)
  useEffect(()=>{
    function changed(){ setFull(document.fullscreenElement===root.current) }
    function key(e){ if(e.key==='Escape')setFull(false) }
    document.addEventListener('fullscreenchange',changed)
    document.addEventListener('keydown',key)
    return ()=>{
      document.removeEventListener('fullscreenchange',changed)
      document.removeEventListener('keydown',key)
    }
  },[root])

  async function toggle(){
    if(document.fullscreenElement===root.current)await document.exitFullscreen()
    else if(full)setFull(false)
    else {
      try { await root.current.requestFullscreen() }
      catch { setFull(true) } // In-page view for phones without element fullscreen.
    }
  }
  return [full,toggle]
}

export default function ArenaStudio({heat,clip,monitor=false}){
  const techniques=usePublished('technique')?.value
  const [mode,setMode]=useState(monitor?'Lagkapp':'Alla fem')
  const [pool,setPool]=useState(25)
  const [relay,setRelay]=useState({stroke:'medley',distance:50,relay:true})
  const race=useMemo(()=>{
    if(heat){
      const field=raceFromHeat(heat)
      return heat.trial?{...field,clip,followLane:4}:field
    }
    const example=mode==='Lagkapp'?relayExample(relay.stroke,relay.distance,pool):mode==='Alla fem'?studio:duel
    if(!techniques)return example
    // Keep references between the camera, lane list and results intact.
    const copy=structuredClone(example)
    for(const lane of copy.swimmers)for(const p of lane.legs||[lane])p.techniques=techniques
    return copy
  },[heat,mode,pool,relay,clip,techniques])
  if(heat)return <RaceView race={race} heat={heat} monitor={monitor}/>
  const events=eventChoices(pool).filter(e=>e.relay)
  return <>
    <div className="arena-picker">
      <div><b>{monitor?'Lagkappsmonitor':'Arenastudion 4.0'}</b><span>Testlopp · {race.event} · {race.pool} m</span></div>
      {!monitor&&<div role="group" aria-label="Startfält">
        {['Alla fem','Dave mot Jon','Lagkapp'].map(name=>
          <button type="button" key={name} aria-pressed={mode===name} onClick={()=>setMode(name)}>{name}</button>)}
      </div>}
      {race.relay&&<div className="ar-example">
        <select aria-label="Lagkappsgren" value={eventLabel(relay)} onChange={e=>setRelay(events.find(item=>eventLabel(item)===e.target.value))}>
          {events.map(item=><option key={eventLabel(item)}>{eventLabel(item)}</option>)}
        </select>
        <select aria-label="Bassäng" value={pool} onChange={e=>{
          const length=Number(e.target.value)
          setPool(length)
          if(relay.distance<length)setRelay({...relay,distance:length})
        }}>
          <option value="25">25 m bassäng</option><option value="50">50 m bassäng</option>
        </select>
        <span>Exempellag · Se dina egna lag under Tävlingar.</span>
      </div>}
    </div>
    <RaceView key={mode+race.event+race.pool} race={race} monitor={monitor}/>
  </>
}

function RaceView({race,heat,monitor}){
  const source=useContext(HistoryContext)
  if(!race.relay)return <Player race={race} source={source} heat={heat} autoplay={!!race.clip&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches}/>
  return <RelayStudio race={race} heat={heat} monitor={monitor}/>
}

function RelayStudio({race,heat,monitor}){
  const context=useContext(HistoryContext)
  const demo=useMemo(()=>heat?null:studioHistory(race),[race,heat])
  const source=heat?context:demo
  const [lane,setLane]=useState(heat?.preferred)
  const [screen,setScreen]=useState(monitor?1:0)
  const [autoplay,setAutoplay]=useState(false)
  const [analysis,analyze]=useState(monitor)
  const [change,choose]=useState(0)
  const bookmark=useRef(null)
  const team=race.swimmers.find(p=>p.lane===lane)??race.swimmers[0]
  function show(index,play=false){
    if(play)bookmark.current=null
    if(screen===1&&index===2&&bookmark.current){
      const {time,camera}=bookmark.current
      const followed=cameraSwimmer(race,camera,time)
      const next=exchangeAt(followed,time)
      if(next){
        setLane(followed.lane)
        choose(next.number-2)
      }
    }
    if(play)analyze(false)
    setScreen(index)
    setAutoplay(play)
  }
  return <div className="lr-studio" style={{'--lr-accent':clubColors[team.color]}}>
    <div className="lr-top">
      <div className="lr-tabs" role="group" aria-label="Lagkapp">
        {['Lagpresentation','Hela loppet','Växlingar',...(source?['Utveckling']:[])].map((label,i)=>
          <button type="button" key={label} aria-pressed={i===screen} onClick={()=>show(i)}>
            <i aria-hidden="true">0{i+1}</i>{label}
          </button>)}
      </div>
      {screen!==1&&<TeamPicker teams={race.swimmers} team={team} onPick={setLane}/>}
    </div>
    {screen===0&&<Presentation team={team}>
      <div className="lr-actions">
        <button type="button" className="lr-primary" onClick={()=>show(1,true)}>▶ Se hela loppet</button>
        <button type="button" onClick={()=>{analyze(true);show(1)}}>Lagkappsmonitor →</button>
        <button type="button" onClick={()=>show(2)}>Granska växlingar →</button>
      </div>
    </Presentation>}
    {screen===1&&<Player race={race} source={source} heat={heat} monitor={analysis} initialLane={team.lane} onFollow={setLane} autoplay={autoplay} bookmark={bookmark}/>}
    {screen===2&&<RelayReview race={race} team={team} index={change} choose={choose}/>}
    {screen===3&&<RelayHistory source={source} anchor={resultKey(heat?.meetId??'history-5',heat?.heatIndex??0,team.lane)}/>}
  </div>
}

const cameras=[['tv','TV-kamera'],['under','Under vatten'],['wide','Översikt']]

// The marks use raw input milliseconds, independent of lane reaction and
// playback speed. Both lanes share a zero at the wall (or the signal).
function TapMeter({clip,time}){
  const start=clip.kind==='start'
  const elapsed=(time-clip.at)*1000
  const position=ms=>Math.max(0,Math.min(100,(ms+(start?100:500))/(start?8:10)))+'%'
  return <div className="ar-taps" aria-hidden="true" style={{'--zero':position(0),'--now':position(elapsed)}}>
    {clip.taps.map((tap,i)=>tap!==undefined&&<div key={i} data-past={tap!=null&&elapsed+.001>=tap}>
      <b>{i?'PB':'Du'}</b>
      <span>{tap!=null&&<i style={{left:position(tap)}}/>}</span>
      <b>{tap==null?'Miss':(tap>0&&!start?'+':'')+tap+' ms'}</b>
    </div>)}
  </div>
}

function Player({race,heat,source,monitor,initialLane='tv',onFollow,autoplay=false,bookmark}) {
  const {swimmers,finish,clip}=race
  const from=clip?.from??intro,end=clip?.to??race.end
  const resume=bookmark?.current
  const openingShot=clip?.from??resume?.time??(autoplay||monitor?intro:race.relay?swimmers.find(t=>t.lane===initialLane).legs[1].start+.46:5.38)
  const guides=useRef(null)
  const markers=useRef([])
  const root=useRef(null)
  const canvas=useRef(null)
  const [full,toggleFull]=useScreen(root)
  const [retry,setRetry]=useState(0)
  const [failed,setFailed]=useState(false)
  const [poster,setPoster]=useState(!clip&&!autoplay&&!resume)
  const [time,setTime]=useState(openingShot)
  const [playing,setPlaying]=useState(autoplay)
  const [camera,setCamera]=useState(initialLane)
  const [pinned,pin]=useState(initialLane)
  const chapters=useMemo(()=>chaptersFor(race,camera),[race,camera])
  const [speed,setSpeed]=useState(clip?.speed??1)
  const frame=useRef({time:openingShot,camera:initialLane})
  const engine=useRef(null)
  useEffect(()=>{
    if(bookmark&&!poster)bookmark.current=frame.current
  },[bookmark,poster])

  useEffect(()=>{
    const node=canvas.current
    function hide(){ if(document.hidden)setPlaying(false) }
    const viewport=mountViewport(node,draw=>buildScene(node,draw,race,markers.current,guides),()=>{
      setPlaying(false)
      setFailed(true)
    })
    engine.current=viewport
    viewport.render(frame.current.time,frame.current.camera)
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      viewport.dispose()
      engine.current=null
    }
  },[retry,race])

  useEffect(()=>{
    if(!playing||failed||!engine.current)return
    let id,previous
    function tick(now){
      if(previous===undefined){
        previous=now
        id=requestAnimationFrame(tick)
        return
      }
      const dt=now-previous
      previous=now
      const t=Math.min(end,frame.current.time+speed*dt/1000)
      if(!engine.current?.render(t,frame.current.camera,dt))return
      frame.current.time=t
      setTime(t)
      if(t>=end)setPlaying(false)
      else id=requestAnimationFrame(tick)
    }
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[playing,speed,failed,end])

  const seek=useCallback((t,play=false)=>{
    setPoster(false)
    setPlaying(play)
    setTime(t)
    frame.current.time=t
    engine.current?.render(t,frame.current.camera)
  },[])
  function togglePlay(){
    if(poster||time>=end)seek(from,true)
    else setPlaying(v=>!v)
  }
  const switchTo=useCallback(id=>{
    frame.current.camera=id
    setCamera(id)
    if(id!=='wide')pin(id)
    if(typeof id==='number')onFollow?.(id)
    engine.current?.render(frame.current.time,id)
  },[onFollow])

  const follow=cameraSwimmer(race,camera==='wide'&&typeof pinned==='number'?pinned:camera,time)
  const broadcast=useBroadcast({race,heat,source,monitor,follow,time,poster,playing})
  const local=laneTime(race,follow,time)
  const clock=kmTime(Math.max(0,Math.floor(Math.min(local,finish)*100+.00001)))
  const phase=phaseAt(follow,local)
  const focused=typeof camera==='number'
  const showTaps=clip?.taps?.some(t=>t!=null)
  const raceName=race.event+' · '+race.round
  const readout=poster?race.pool+' m':clock.includes(':')?clock:'00:'+clock
  const analyzing=broadcast.mode===2&&!full&&!failed
  return <section ref={root} className={'arena3d'+(full?' ar-full':'')+(race.relay?' ar-relay':'')+(!broadcast.mode?' ar-clean':'')} aria-label="Arenastudio">
    <div className={analyzing?'ar-frame ar-analyzing':'ar-frame'}>
    <div className="ar-screen">
      <canvas key={retry} ref={canvas} aria-label={raceName+'. '+swimmers.map(p=>p.name+' på bana '+p.lane).join(', ')}/>
      {failed?<div className="ar-error" role="alert">
        <b>3D-vyn kunde inte visas</b>
        <span>Kontrollera att WebGL 2 är aktiverat i webbläsaren.</span>
        <button type="button" onClick={()=>{setFailed(false);setRetry(v=>v+1)}}>Försök igen</button>
        {full&&<button type="button" onClick={toggleFull}>Avsluta helskärm</button>}
      </div>:<>
        <Guides guides={guides} race={race} lines={broadcast.active} lane={broadcast.row.p.lane}/>
        <TvData broadcast={broadcast}/>
        {swimmers.map((p,i)=><span key={p.lane} aria-hidden="true" className="ar-marker"
          style={race.relay?{background:clubColors[p.color]}:undefined} ref={el=>{markers.current[i]=el}}>{p.lane}</span>)}
        <div className="ar-brand"><b>Swim Legends</b><span>{clip?.label??raceName}</span></div>
        <div className="ar-clock"><b>{readout}</b><span>{poster?race.pool===25?'Kortbana':'Långbana':phase}</span></div>
        {!showTaps&&time<0&&<div className="ar-ready">{time< -1.6?(race===duel?'Dave mot Jon':race.event):'På era platser'}</div>}
        {showTaps&&<TapMeter clip={clip} time={time}/>}
        {!showTaps&&time<finish&&(focused||camera==='under'||camera==='tv'&&time>=1.68)&&
          (race.relay?time>=.48&&<TeamFocus team={follow} time={time} poster={poster}/>:
            <div className="ar-tracking"><b>{follow.lane}</b>{follow.name}</div>)}
        {!showTaps&&time>=0&&time<.48&&<div className="ar-ready">Start!</div>}
        {!clip&&time>=finish&&<Winner race={race} target={race.relay&&heat?.target}/>}
      </>}
    </div>
    {!failed&&<div className="ar-desk">
      {!!broadcast.mode&&!clip&&<LiveSplit track={broadcast.row.track} time={poster?-1:time}/>}
      <div className="ar-toolbar">
        <button className="ar-play" type="button" onClick={togglePlay}>
          <Icon name={playing?'pause':time>=end?'replay':'play'}/>
          {poster?'Starta loppet':playing?'Pausa':time>=end?'Spela igen':clip&&time===from?'Spela klipp':'Fortsätt'}
        </button>
        <div role="group" aria-label="Kamera" className="ar-cameras">
          {cameras.map(([id,label])=><button type="button" key={id} aria-pressed={camera===id} onClick={()=>switchTo(id)}>{label}</button>)}
        </div>
        <select value={speed} aria-label="Uppspelningshastighet" onChange={e=>setSpeed(Number(e.target.value))}>
          {(race.relay||race.distance>100?[.25,.5,1,2,5,10,20]:[.25,.5,1,2]).map(rate=><option key={rate} value={rate}>{String(rate).replace('.',',')}×</option>)}
        </select>
        <button className="ar-zoom" type="button" onClick={toggleFull} aria-label={full?'Avsluta helskärm':'Helskärm'}><Icon name={full?'exit':'full'}/></button>
      </div>
      <input type="range" min={from} max={end} step={clip?'.001':'.01'} aria-label="Spola i loppet" aria-valuetext={poster?'Före start':phase+' · '+clock}
        value={poster?intro:time} onChange={e=>{
          const value=Number(e.target.value)
          seek(value>=end-.005?end:value)
        }} />
      <div className="ar-chapters" role="group" aria-label="Hoppa till">
        {chapters.map(([t,label],i)=><button type="button" key={label} onClick={()=>seek(t,!clip&&playing)}
          aria-current={!poster&&time>=t&&time<(chapters[i+1]?.[0]??Infinity)?'step':undefined}>{label}</button>)}
      </div>
      <BroadcastControls broadcast={broadcast}/>
      {!analyzing&&<>
      <div className="ar-caption">{race.partial?'Endast synliga banor visas · ':''}
        {clip?.kind==='turn'&&swimmers.length===2?'Synkade vid väggen'+(showTaps?' · Välj en tidpunkt för att pausa där':''):
          race.relay?focused?'Växlingarna följer '+follow.name:'Välj ett lag för att följa alla fyra simmarna':'Välj en simmare för att följa banan'}</div>
      <Lanes {...{race,camera,switchTo}} time={poster&&!race.relay?intro:time}/></>}
    </div>}
    {analyzing&&<Analysis race={race} field={broadcast.field} row={broadcast.row} active={broadcast.active} tick={broadcast.tick} seek={seek} switchTo={switchTo}/>}
    </div>
  </section>
}
