import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motions } from './legends-graphics/nova/motion.js'
import { baseBuild, novaBuild, programBuild, programs } from './legends-graphics/nova/build.js'
import { demoPlayerKey, readDemoTraining } from './legends-demo.js'
import { novaArtist } from './legends-graphics/nova/render.js'
import './legends-nova.css'

const icons={
  play:'M7 4L20 12L7 20Z',pause:'M6 4H10V20H6ZM14 4H18V20H14Z',
  rewind:'M3 4V10H9M3 10A9 9 0 1 1 5.5 18',
  still:'M4 8V4H8M16 4H20V8M20 16V20H16M8 20H4V16M8 12A4 4 0 1 1 16 12A4 4 0 1 1 8 12',
  zoom:'M17 17L22 22M3 10.5A7.5 7.5 0 1 1 18 10.5A7.5 7.5 0 1 1 3 10.5M7 10.5H14M10.5 7V14',
  cover:'M3 4H21V20H3ZM3 17L9 11L13 15L16 12L21 17M16 8V8.1',
  compare:'M3 5H9V19H3ZM15 5H21V19H15Z',
  pool:'M2 8Q5 5 8 8T14 8T20 8M2 13Q5 10 8 13T14 13T20 13M2 18Q5 15 8 18T14 18T20 18',
  gym:'M2 10V14M5 7V17M8 5V19M8 12H16M16 5V19M19 7V17M22 10V14',
  sprint:'M14 2L4 14H11L10 22L20 10H13Z',
  distance:'M4 7H17A5 5 0 0 1 17 17H7A3 3 0 0 1 7 11H15M8 3L4 7L8 11',
  studio:'M4 4H20V20H4ZM12 4V20M4 12H20',
}
function Icon({name}){
  return <svg viewBox="0 0 24 24" fill={['pause','play'].includes(name)?'currentColor':'none'} stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.85" aria-hidden="true"><path d={icons[name]}/></svg>
}
function Cover({close}){
  const dialog=useRef(null)
  useLayoutEffect(()=>{
    const node=dialog.current
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog ref={dialog} className="nova-cover" aria-label="Omslag till Swim Legends"
    onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
    <div><header>Nova är längst till vänster
      <button type="button" onClick={close}>Stäng ×</button></header>
      <img src="/swim-legends-studio.jpg" alt="Nova, Max, Lisa och Jon i simhallen på omslaget till Swim Legends" />
    </div>
  </dialog>
}

const seconds=s=>s.toFixed(1).replace('.',',')
function TrainingProfile({choice,change,amount,setAmount,demo}){
  const preview=programs[choice]
  const description={
    base:'Prova en träningsprofil för att se hur Novas form förändras.',
    gym:'Bänkpress, chins, marklyft och knäböj ger mer markerade axlar, armar och lår.',
    sprint:'Starter, hopp och korta lopp ger mer markerade ben och axlar.',
    distance:'Distans ligger nära Novas grundform. Silhuetten förändras bara lite.',
    demo:'Bygger på sparade Gainz i ditt lokala testspel. Ändrar inga speldata.',
  }
  return <section className="nova-training" aria-label="Träningsprofil">
    <div>
      <h3>Träningsprofil</h3>
      <div className="nova-programs" role="group" aria-label="Träningsinriktning">
        <button type="button" aria-pressed={choice==='base'} onClick={()=>change('base')}>Grundform</button>
        {Object.entries(programs).map(([id,{label}])=>
          <button key={id} type="button" aria-pressed={choice===id} onClick={()=>change(id)}>
            <Icon name={id}/>{label}
          </button>)}
        {demo.total>0 && <button type="button" aria-pressed={choice==='demo'} onClick={()=>change('demo')}>Mitt testspel</button>}
      </div>
    </div>
    <div>
      {preview && <label>Simulerad träning <strong>{amount} Gainz</strong>
        <input type="range" min="0" max="1200" step="25" value={amount} aria-label="Simulerad träning"
          aria-valuetext={amount+' Gainz'} style={{'--played':amount/12+'%'}} onChange={e=>setAmount(Number(e.target.value))}/>
      </label>}
      {choice==='demo' && <strong>{demo.total} Gainz från övningar som påverkar formen</strong>}
      <p>{description[choice]}</p>
    </div>
  </section>
}

export default function NovaPrototype({accountId}){
  const [paint]=useState(()=>novaArtist())
  const [motion,setMotion]=useState(motions[0])
  const [choice,change]=useState('base')
  const [amount,setAmount]=useState(800)
  const demo=useMemo(()=>{
    const key=demoPlayerKey(accountId)
    const saved=key ? readDemoTraining(key+'-training') : null
    return novaBuild(saved?.state?.gainz ?? {})
  },[accountId])
  const build=useMemo(()=>choice==='base'?baseBuild:choice==='demo'?demo:programBuild(choice,amount),[choice,amount,demo])
  const baseline=choice==='base'
  const label=baseline?'Grundform':choice==='demo'?'Mitt testspel':programs[choice].label
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [speed,setSpeed]=useState(1)
  const [compare,setCompare]=useState(true), [portrait,setPortrait]=useState(false)
  const [studio,setStudio]=useState(false),[cover,setCover]=useState(false)
  const scene=useRef(null), current=useRef(null), original=useRef(null), thumbs=useRef([])
  const cursor=useRef(0), progress=useRef(null), clock=useRef(null)
  const [visible,setVisible]=useState(true)
  useEffect(()=>{
    if(!('IntersectionObserver' in window))return
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(scene.current)
    return ()=>observer.disconnect()
  },[])
  useLayoutEffect(()=>{
    motions.forEach((m,i)=>paint(thumbs.current[i],m.id,m.pose,{thumb:true,build}))
  },[paint,build])
  useLayoutEffect(()=>{
    if(compare&&baseline)paint(original.current,'idle',0,{legacy:true})
  },[paint,compare,baseline])

  // The scrubber and animation share a normalized clock. Drawing a frame
  // never rerenders the rest of the coach view or updates player data.
  function show(t){
    cursor.current=t
    if(compare&&!baseline)paint(original.current,motion.id,t)
    paint(current.current,motion.id,t,{build})
    progress.current.value=String(Math.round(t*1000))
    progress.current.style.setProperty('--played',t*100+'%')
    const time=seconds(motion.duration*t)
    const spoken=time+' av '+seconds(motion.duration)+' sekunder'
    if(progress.current.getAttribute('aria-valuetext')!==spoken){
      clock.current.textContent=time
      progress.current.setAttribute('aria-valuetext',spoken)
    }
  }
  useLayoutEffect(()=>{
    show(cursor.current)
    if(!playing||!visible||cover)return
    let frame,previous=performance.now()
    function advance(now){
      const dt=now-previous
      if(dt>=1000/60-1){
        previous=now
        show((cursor.current+Math.min(dt,80)*speed/(1000*motion.duration))%1)
      }
      frame=requestAnimationFrame(advance)
    }
    frame=requestAnimationFrame(advance)
    return ()=>cancelAnimationFrame(frame)
  },[motion,playing,speed,visible,cover,build,compare])
  function choose(m){
    const t=playing?0:m.pose
    if(m===motion)show(t)
    else {cursor.current=t;setMotion(m)}
  }
  function stop(t){setPlaying(false);show(t)}

  return <section className="nova" aria-label="Nova, grafisk prototyp">
    <div className="nova-head">
      <div className="nova-name"><i aria-label="Sverige" role="img"/><h2>Nova</h2></div>
      <div className="nova-tools">
        <button type="button" onClick={()=>setCompare(!compare)} aria-pressed={compare}><Icon name="compare"/>Jämför</button>
        <button type="button" onClick={()=>setPortrait(!portrait)} aria-pressed={portrait}><Icon name="zoom"/>Närbild</button>
        <button type="button" onClick={()=>setCover(true)} aria-label="Visa omslaget" aria-haspopup="dialog"><Icon name="cover"/>Omslag</button>
      </div>
    </div>
    <div className="nova-layout">
      <div className="nova-main">
        <div ref={scene} className="nova-scene" data-motion={motion.id} data-training={!baseline} data-studio={studio} data-portrait={portrait} data-compare={compare}>
          {compare&&<div className="nova-view nova-before">
            <span>{baseline?'Tidigare':'Grundform'}</span>
            <canvas width="984" height="1440" ref={original} role="img" aria-label={baseline?'Nova med den tidigare grafiken':'Novas grundform · '+motion.label}/>
          </div>}
          <div className="nova-view nova-after">
            <span>{label}</span>
            <canvas width="984" height="1440" ref={current} role="img" aria-label={'Nova · '+label+' · '+motion.label}/>
          </div>
        </div>
        <div className="nova-player" role="group" aria-label="Uppspelning">
          <button type="button" className="nova-play" onClick={()=>setPlaying(!playing)} aria-label={playing?'Pausa':'Spela'}>
            <Icon name={playing?'pause':'play'}/></button>
          <button type="button" aria-label="Börja om rörelsen" title="Börja om" onClick={()=>{show(0);setPlaying(true)}}><Icon name="rewind"/></button>
          <input type="range" min="0" max="1000" step="1" defaultValue="0" ref={progress} aria-label="Tid i rörelsen"
            onPointerDown={()=>setPlaying(false)} onInput={e=>stop(Number(e.currentTarget.value)/1000)}/>
          <span className="nova-clock"><b ref={clock}/> / {seconds(motion.duration)} s</span>
          <button type="button" className="nova-speed" aria-label="Halvfart" aria-pressed={speed===.5}
            onClick={()=>setSpeed(speed===1 ? .5 : 1)}>0,5×</button>
        </div>
      </div>
      <aside className="nova-side">
        <div className="nova-row"><h3>Rörelser</h3>
          <button type="button" className="nova-stop" onClick={()=>stop(motion.pose)}><Icon name="still"/>Visa pose</button>
        </div>
        <div className="nova-list" role="group" aria-label="Välj rörelse">
          {motions.map((m,i)=><button type="button" key={m.id} aria-label={m.label} aria-pressed={m===motion} onClick={()=>choose(m)}>
            <canvas aria-hidden="true" ref={el=>{thumbs.current[i]=el}} width="280" height="240"/>
            <span>{m.id==='glasses'?<><span className="nova-full">Justera </span>glasögon</>:m.label}</span>
            <i aria-hidden="true"/>
          </button>)}
        </div>
        <div className="nova-bg" role="group" aria-label="Bakgrund">
          <button type="button" aria-pressed={!studio} onClick={()=>setStudio(false)}><Icon name="pool"/>Simhall</button>
          <button type="button" aria-pressed={studio} onClick={()=>setStudio(true)}><Icon name="studio"/>Studio</button>
        </div>
      </aside>
      <TrainingProfile choice={choice} change={change} amount={amount} setAmount={setAmount} demo={demo}/>
    </div>
    {cover&&<Cover close={()=>setCover(false)}/>}
  </section>
}
