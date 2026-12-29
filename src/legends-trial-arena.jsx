import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import { Guides } from './legends-arena/guides.jsx'
import { laneTrack, margin, metersAt, referenceTime, referenceDistance, poolX } from './legends-arena/telemetry.js'
import { chaseTiming } from '../shared/legends-chase.js'
import { chaseLine } from './legends-arena/chase.js'
import { duelLine, recordLine } from './legends-arena/records.js'
import { buildScene } from './legends-arena/scene.js'
import { mountViewport } from './legends-arena/viewport.js'
import { strategies } from '../shared/legends-pacing.js'
import { phaseAt, lengthAt, loadAt, raceFromHeat } from './legends-arena/race.js'
import { trialRace, trialHeat } from './legends-arena/trial.js'
import { eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { hundredths } from '../shared/legends-trial-analysis.js'
import './legends-arena.css'
import { LiveSplit } from './legends-splits.jsx'

function LaneIntroduction({person}){
  const [play]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const clock=useComparisonClock('idle',play,true)
  const {ref,artist}=useComparisonFigure(clock,person.model,person)
  return <div className="pb-intro" hidden={!artist}>
    <canvas ref={ref} aria-label={'Tävlingsstil för '+person.nickname}/>
    <div><small>Bana 4</small><strong>{person.nickname}</strong></div>
  </div>
}

function DuelIntroduction({person,opponent}){
  const [play]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const clock=useComparisonClock('idle',play,true,50)
  const a=useComparisonFigure(clock,person.model,person)
  const b=useComparisonFigure(clock,opponent.model,opponent)
  return <div className="pd-intro" hidden={!a.artist||!b.artist}>
    {[a,b].map(({ref},i)=><div key={i}>
      <canvas ref={ref} aria-hidden="true"/>
      <b>{i+4} · {i?opponent.nickname:person.nickname}</b>
    </div>)}
    <span aria-hidden="true">VS</span>
  </div>
}

function liveGap(a,b,t){
  if(t>=a.p.finish)return a.p.total-b.p.total
  const point=track=>({track,p:track.p,d:metersAt(track,t),t})
  return Math.round(100*margin(point(a),point(b)))
}

export default function TrialArena({attempt,person,complete,leave,target,opponent,ghostLabel='PB'}){
  const [game]=useState(()=>trialRace(attempt,person,opponent))
  const {me,race,opening}=game
  const guides=useRef(null)
  const {chase}=race
  const pace=useMemo(()=>chase?chaseLine(laneTrack(race.swimmers[1])):
    target&&target.id!=='PB'?recordLine(target,race.distance):null,[chase,target,race])
  const [pb,setPB]=useState(!pace)
  const [guide,setGuide]=useState(!chase)
  const other=useMemo(()=>opponent&&laneTrack(race.swimmers.find(p=>p.lane===5)),[race,opponent])
  const lines=useMemo(()=>{
    const active=pace&&guide?[pace]:[]
    if(other&&guide)active.push(duelLine(other))
    if(!pb||!attempt.ghost)return active
    // In a tour final the adjacent lanes are occupied by opponents.
    // Read the PB clock without introducing a fifth athlete in the scene.
    const ghost=race.personal??race.swimmers.find(p=>p.ghost&&!p.chase)??raceFromHeat(
      trialHeat(attempt.event,attempt.pool,person,attempt.ghost)).swimmers[0]
    return [...active,{id:ghostLabel,color:'#4dffa1',track:laneTrack(ghost)}]
  },[race,pb,attempt,person,pace,guide,other,ghostLabel])
  const [time,show]=useState(opening)
  const [running,run]=useState(false)
  const [ready,setReady]=useState(false)
  const [simple,setSimple]=useState(false)
  const [feedback,tell]=useState(null)
  const [camera,choose]=useState('tv')
  const canvas=useRef(null),engine=useRef(null),clock=useRef(opening),wall=useRef(0)
  const control=useRef(null),focusControl=useRef(false)
  const callback=useRef(complete),view=useRef(camera)
  const finished=useRef(false)
  useLayoutEffect(()=>{callback.current=complete},[complete])
  useLayoutEffect(()=>{
    if(focusControl.current)control.current?.focus({preventScroll:true})
    focusControl.current=false
  },[running])
  useLayoutEffect(()=>{
    view.current=camera
    if(!simple)engine.current?.render(clock.current,camera,0)
  },[camera,simple])
  useEffect(()=>{
    const node=canvas.current
    const viewport=mountViewport(node,draw=>buildScene(node,draw,race,[],guides),()=>{
      run(false)
      setSimple(true)
    })
    engine.current=viewport
    viewport.render(clock.current,view.current)
    setReady(true)
    return ()=>{
      viewport.dispose()
      engine.current=null
    }
  },[race])
  useEffect(()=>{
    if(!running||finished.current)return
    let id
    wall.current=performance.now()-clock.current*1000
    function tick(now){
      const t=Math.max(clock.current,(now-wall.current)/1000)
      const dt=(t-clock.current)*1000
      if(!simple&&!engine.current?.render(t,view.current,dt))return
      clock.current=t
      show(t)
      if(t>=me.finish+.65){
        finished.current=true
        run(false)
        callback.current({moves:game.moves})
      }else id=requestAnimationFrame(tick)
    }
    function hide(){if(document.hidden)run(false)}
    document.addEventListener('visibilitychange',hide)
    id=requestAnimationFrame(tick)
    return ()=>{document.removeEventListener('visibilitychange',hide);cancelAnimationFrame(id)}
  },[running,simple,race,game,me])
  function tap(){
    if(!running||finished.current)return
    const t=(performance.now()-wall.current)/1000
    const hit=game.cue(t)
    if(t<0){
      focusControl.current=true
      clock.current=opening
      show(opening);run(false)
      tell({until:0,text:'Tjuvstart! Försök igen.'})
      return
    }
    if(!game.press(t)){
      if(hit.index>0)tell({until:t+.55,text:'Vänta på grönt'})
      return
    }
    const diff=Math.abs(hit.offset)
    tell({until:t+1.6,text:!hit.index?'Reaktion · '+hundredths(me.reactions[0])+' s':
      diff<100?'Perfekt vändning!':diff+' ms '+(hit.offset<0?'före väggen':'efter väggen')})
  }
  const beforeStart=!running&&time===opening
  const energy=attempt.price?.energy
  const cue=game.cue(time)
  const elapsed=Math.max(0,Math.min(time,me.finish))
  const previous=cue.index<0?game.moves.length-1:cue.index-1
  const missed=previous>=0&&game.moves[previous]===null&&time<(me.marks[previous-1]||0)+1.85
  const notice=game.moves[0]!=null&&time<me.reaction?'Frånskjut':feedback?.until>time?feedback.text:missed?previous?'Missad vändning':'Sen start':null
  const label=time>=me.finish?'I mål':cue.ready?cue.word:notice??(time<0?time< -3?'På era platser':'Klara · '+Math.ceil(-time):
    cue.index>0?'Vänd om '+(-cue.offset/1000).toFixed(1).replace('.',',')+' s':phaseAt(me,time))
  const fatigue=me.effort&&Math.round(loadAt(me,time)*100)
  const lengths=lengthAt(me,time)
  const mark=time>=me.finish?me.marks.length:lengths
  const track=useMemo(()=>laneTrack(me),[me,me.times])
  const lead=other&&liveGap(track,other,elapsed)
  const split=other||pace||attempt.tour||!attempt.ghost||!mark?null:me.marks[mark-1]-race.swimmers[1].marks[mark-1]
  const distance=pace&&metersAt(track,elapsed)
  const atWall=chase&&mark>0&&elapsed-me.marks[mark-1]<2.2
  const gap=atWall?Math.round(100*(me.marks[mark-1]-pace.track.p.marks[mark-1])):
    chase?liveGap(track,pace.track,elapsed):pace&&Math.round(100*(elapsed-referenceTime(pace,distance,race.distance)))
  return <section className="pb-live">
    <div className="pb-between"><strong>{eventLabel(attempt.event)} · {attempt.pool} m bassäng</strong>
      <button type="button" onClick={leave}>Avbryt</button></div>
    <div className="pb-water">
      <canvas ref={canvas} hidden={simple} aria-label={'Din avatar i 3D på bana 4'+(chase?' mot rekordspöket på bana 5':opponent?' mot '+opponent.nickname+' på bana 5':'')}/>
      {!simple&&<Guides {...{guides,race,lines}}/>}
      {simple&&<div className="pb-flat">{race.swimmers.map(p=>{
        const i=lengthAt(p,time),start=i?p.marks[i-1]:p.reaction
        const share=Math.max(0,Math.min(1,(time-start)/(p.marks[i]-start)))
        const x=other||chase?poolX(metersAt(p===me?track:other||pace.track,elapsed),race.pool)/race.pool:i%2?1-share:share
        return <div key={p.lane}>{p.ghost&&ghostLabel!=='PB'?ghostLabel:p.name}<div><i style={{left:x*100+'%'}}/>
          {pace&&guide&&p===me&&<b style={{position:'absolute',top:-8,height:23,width:3,background:pace.color,
            left:100*poolX(referenceDistance(pace,elapsed,race.distance),race.pool)/race.pool+'%'}}/>}
        </div></div>
      })}</div>}
      {!chase&&!simple&&time===opening&&!running&&camera==='tv'&&(opponent?<DuelIntroduction {...{person,opponent}}/>:<LaneIntroduction person={person}/>)}
      <div className="pb-clock">{kmTime(Math.round(elapsed*100))}</div>
      {other&&<div className="pb-gap pd-gap">{time<=0?'Kompisduell':lead===0?'Sida vid sida':
        hundredths(lead)+' s '+(lead<0?'före':'efter')+' bana 5'}</div>}
      {pace&&(guide||chase)&&<div className="pb-gap" style={{color:chase?'#86f5ff':pace.color}}>
        {pace.id} · {atWall&&mark*me.pool+' m · '+(mark%chase.step?'≈ ':'')}{time<=0?kmTime(pace.total):
        (gap>0?'+':gap<0?'−':'±')+(Math.abs(gap)/100).toFixed(2).replace('.',',')+' s'}</div>}
      <div className="pb-cue" data-go={cue.ready&&running}>{!ready?'Öppnar arenan…':label}</div>
      {split!=null&&<div className="pb-gap">{mark*me.pool} m · {split===0?'Lika med '+ghostLabel:Math.abs(split).toFixed(2).replace('.',',')+' s '+(split<0?'före':'efter')+' '+ghostLabel}</div>}
    </div>
    <div className="pb-between pb-line"><span>4 · {me.name}</span>
      {chase?<span className="pd-peer">5 · Rekordspöket · {chase.id} · {kmTime(chase.total)}</span>:opponent?<span className="pd-peer">5 · {opponent.nickname} · PB {kmTime(opponent.total)}</span>:
        attempt.tour?<span>Final · 4 simmare</span>:attempt.ghost?<span>5 · {ghostLabel==='PB'?'Mitt PB':ghostLabel} · {kmTime(attempt.ghost.total)}</span>:<span>Första tiden i grenen</span>}
    </div>
    {chase&&beforeStart&&<p className="pb-disclaimer">{chaseTiming(chase)}</p>}
    {!beforeStart&&<LiveSplit track={track} time={elapsed}/>}
    {me.effort&&race.distance>=100&&<div className="pb-strain">
      <strong>{strategies[me.effort.plan].label}</strong>
      <span><i style={{transform:'scaleX('+fatigue/100+')'}}/></span>
      <b>Trötthet {fatigue} %</b>
    </div>}
    {(pace||(!simple&&(other||attempt.ghost)))&&<div className="pb-actions pb-guides">
      {!simple&&other&&<button type="button" className="pb-line-toggle" aria-pressed={guide} onClick={()=>setGuide(!guide)}>
        <i style={{background:'#ff9b43'}}/>Kompisens PB · {guide?'På':'Av'}
      </button>}
      {pace&&<button type="button" className="pb-line-toggle" aria-pressed={guide} onClick={()=>setGuide(!guide)}>
        <i style={{background:pace.color}}/>{chase?pace.id+'-linje · '+(guide?'På':'Av'):<>{pace.label} · {kmTime(pace.total)} · {pace.track?'Mellantider':'Snittfart'}</>}
      </button>}
      {!simple&&attempt.ghost&&<button type="button" className="pb-line-toggle" aria-pressed={pb} onClick={()=>setPB(!pb)}>
        {other?<><i style={{background:'#4dffa1'}}/>Mitt PB</>:ghostLabel==='PB'?'PB-linje':'Passlinje'} · {pb?'På':'Av'}</button>}
    </div>}
    <div className="pb-hands">
      {!running?<button type="button" key="ready" ref={control} className="sc-primary" disabled={!ready||finished.current}
        onClick={()=>{focusControl.current=true;tell(null);run(true)}}>{!ready?'Laddar…':time===opening?'Jag är redo':'Fortsätt'}</button>:
        <button type="button" key="tap" ref={control} className="pb-hit" data-go={cue.ready} onPointerDown={e=>{if(e.isPrimary&&e.button===0)tap()}}
          onClick={e=>{if(e.detail===0)tap()}}>{time>=me.finish?'I mål':cue.ready?cue.word:time<0?'Vänta på start':cue.index>0?'Vänta på vändning':'Simma i mål'}</button>}
      {beforeStart&&<button type="button" className="pb-simulate" onClick={()=>{
        if(finished.current)return
        finished.current=true
        complete({simulate:true})
      }}>
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path d="M3 5v14l9-7zM13 5v14l9-7z" fill="currentColor" stroke="currentColor" strokeLinejoin="round"/>
        </svg>
        Simulera lopp
      </button>}
      {running&&<button type="button" onClick={()=>run(false)}>Paus</button>}
      {!simple&&<button type="button" onClick={()=>choose(camera==='tv'?'wide':'tv')}>{camera==='tv'?'Översikt':'TV-vy'}</button>}
    </div>
    <p>{simple&&'3D är inte tillgängligt. Du kör i banvyn. '}
      {beforeStart?<><b>{energy?energy+' energi':'Gratis'} oavsett val.</b> Simulera för att få tiden direkt{ghostLabel==='PB'?' och se reprisen efteråt':''}.
        {' '}Bara du kan tajma {me.times.length>1?'starten och vändningarna':'starten'} perfekt.</>:
        <>Tryck när knappen blir grön vid start{me.times.length>1?' och vid varje vändning':''}. Avataren simmar själv mellan signalerna.</>}
    </p>
  </section>
}
