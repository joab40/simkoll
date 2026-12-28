import React, { useEffect, useRef, useState } from 'react'
import { angleScale, quickStart, startTip } from './legends-quick-start.js'
import { degrees,entryRange } from '../shared/legends-entry.js'
import { EntryGuide } from './legends-entry-guide.jsx'
import { relayTime } from './legends-relay.js'
import { usePublished } from './legends-studio-context.js'
import './legends-quick-start.css'

const labels={
  loading:'Laddar bassängen…',idle:'Starta övning →',wait:'Vänta på signalen…',signal:'NU! Tryck här',
  drive:'Frånskjut…',aim:'Lås vinkeln',entry:'Ingång…',done:'Ny start ↻',replay:'Avsluta repris',
  false:'Försök igen ↻',miss:'Försök igen ↻',pause:'Börja om ↻',
}
const stopped=['false','miss','pause']
const decimal=n=>n.toFixed(2).replace('.',',')

// Unlock audio only from a gesture. The visual signal always works.
function beep(ctx){
  if(ctx?.state!=='running')return
  const tone=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime
  tone.frequency.value=880
  gain.gain.setValueAtTime(.055,now)
  gain.gain.exponentialRampToValueAtTime(.0001,now+.19)
  tone.connect(gain).connect(ctx.destination)
  tone.start(now);tone.stop(now+.2)
}

function feedback(stage,result,back,target){
  switch(stage){
    case 'false':return 'Tjuvstart! Vänta tills du ser NU. Ingen energi drogs.'
    case 'miss':return 'Tiden gick ut. Prova Lugnare tempo. Ingen energi drogs.'
    case 'pause':return 'Pausat. Ingen energi drogs.'
    case 'wait':return 'På era platser. Tryck så fort du ser NU.'
    case 'signal':return back?'Skjut ifrån väggen!':'Lämna pallen!'
    case 'drive':case 'aim':return 'Tryck igen i grönt. Sikta på '+degrees(target)+(back?' med bålen.':' från höft till fingertoppar.')
    case 'entry':return 'Följ händerna ner till vattenytan.'
    case 'done':return startTip(result,back)
    case 'replay':return back?'Följ höften och se hur händerna bryter ytan.':'Följ bakre foten uppåt och se hur benen samlas före ingången.'
    default:return 'Tryck på NU. Tryck igen i grönt för att välja vinkel.'
  }
}

export default function QuickStart({model,name,stroke,calm,bonus,skill,level,prepare,busy,record,finish,abort,fallback}){
  const back=stroke==='backstroke'
  const [stage,setStage]=useState('loading')
  const [result,setResult]=useState(null)
  const [sound,setSound]=useState(false)
  const soundOn=useRef(false),audio=useRef(null)
  const canvas=useRef(null),guide=useRef(null),scene=useRef(null)
  const meter=useRef(null),readout=useRef(null),control=useRef(null)
  const frame=useRef(0),preparing=useRef(false)
  const technique=usePublished('technique')?.value?.[stroke]
  // The parent keys this view by stroke and pace. A new gain or an
  // energy refresh must not replace the canvas during a start or replay.
  const setup=useRef({model,stroke,technique})
  const scale=angleScale(back,setup.current.technique)
  const {min,max,target,zone}=scale
  const handlers=useRef(null)
  handlers.current={finish,abort,fallback}
  useEffect(()=>{
    let closed=false
    const fail=()=>{
      if(closed)return
      cancelAnimationFrame(frame.current)
      control.current=null
      scene.current=null
      handlers.current.fallback()
    }
    import('./legends-arena/start-scene.js').then(({startScene})=>{
      if(closed)return
      const {model,stroke,technique}=setup.current
      scene.current=startScene(canvas.current,model,stroke,technique,guide.current,fail)
      if(scene.current)setStage('idle')
    }).catch(fail)
    function pause(){if(document.hidden)control.current?.pause(performance.now())}
    document.addEventListener('visibilitychange',pause)
    return ()=>{
      closed=true
      document.removeEventListener('visibilitychange',pause)
      cancelAnimationFrame(frame.current)
      control.current=null
      scene.current?.dispose()
      scene.current=null
      audio.current?.close()
      audio.current=null
    }
  },[])

  function toggleSound(){
    soundOn.current=!soundOn.current
    setSound(soundOn.current)
    if(soundOn.current){
      try{
        audio.current??=new AudioContext()
        audio.current.resume().catch(()=>{})
      }catch{soundOn.current=false;setSound(false)}
    }
  }
  function animate(){
    cancelAnimationFrame(frame.current)
    const tick=()=>{
      if(control.current?.frame(performance.now()))frame.current=requestAnimationFrame(tick)
    }
    frame.current=requestAnimationFrame(tick)
  }
  async function press(){
    if(preparing.current||!scene.current)return
    if(stage==='replay'){control.current.pause(performance.now());return}
    if(!['idle','done',...stopped].includes(stage)){
      control.current?.press(performance.now())
      return
    }
    if(busy)return
    preparing.current=true
    const ready=await prepare()
    preparing.current=false
    if(!ready)return
    // A lost WebGL context can switch to classic while the server opens the round.
    if(!scene.current){handlers.current.abort();return}
    let last=0
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Keep this attempt's flight (including its replay) even after a reward.
    scene.current.lock(target,setup.current.technique,level)
    const game=quickStart({back,calm,skill,technique:setup.current.technique,
      change(next,score){
        if(next==='signal'&&soundOn.current)beep(audio.current)
        if(stopped.includes(next))handlers.current.abort()
        if(next==='entry')setResult({...score,level,spread:scene.current.spread()})
        else if(!score)setResult(null)
        setStage(next)
      },
      draw(time,progress,angle,freeze,replay){
        if(progress!=null){
          meter.current.style.setProperty('--pos',progress*100+'%')
          readout.current.textContent=degrees(angle)
        }
        if(reduced&&!replay&&!freeze&&time!==-.3&&time!==0)return
        const now=performance.now()
        scene.current?.render(time,last?now-last:0)
        last=now
      },
      lock:scene.current.lock,
      finish:score=>{if(scene.current)handlers.current.finish(score)},
    })
    control.current=game
    game.begin(performance.now())
    if(document.hidden)game.pause(performance.now())
    else animate()
  }
  function replay(){
    control.current.replay(performance.now())
    animate()
  }
  const done=stage==='done'
  const aiming=stage==='aim'||stage==='entry'
  const replaying=stage==='replay'
  const tip=feedback(stage,result,back,target)
  const disabled=stage==='loading'||(busy&&(stage==='idle'||done||stopped.includes(stage)))
  const hit=result?.clean
  return <div className="qs" data-stage={stage}>
    <div className="qs-stage">
      <canvas ref={canvas} aria-label={back?'Ryggstart från väggen':'Start från pallen'}
        onPointerDown={e=>{if(e.isPrimary&&e.button===0&&['wait','signal','aim'].includes(stage))press()}}/>
      {!(done||aiming||replaying)&&<div className="qs-name"><b>4</b><span>{name}</span></div>}
      {done?<button type="button" className="qs-replay" onClick={replay}>▷ Se igen</button>:
      <button type="button" className="qs-sound" aria-label="Ljudsignal" title="Ljudsignal"
        aria-pressed={sound} onClick={toggleSound}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3Z"/>
          <path d={sound?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 10l5 5m0-5-5 5'}/>
        </svg>
      </button>}
      {stage==='loading'&&<div className="qs-load">Gör i ordning bana 4…</div>}
      {['wait','signal','false','miss','pause'].includes(stage)&&
        <b className="qs-signal">{stage==='wait'?'Vänta':stage==='signal'?'NU!':stage==='false'?'Tjuvstart':stage==='miss'?'För sent':'Paus'}</b>}
      <EntryGuide guide={guide} hidden={!done} clean={hit} angle={result?.angle??target} target={target} arm={result?.arm}/>
      <div className="qs-caption">
        <span>{replaying?'Slowmotion':done?'Ingång':back?'Ryggstart':'Pallstart'}</span>
        {!done&&bonus>0&&<b>★ −{relayTime(bonus)}</b>}
      </div>
    </div>
    <div className="qs-console">
      {/* Each half-degree reading spans a quarter degree on either side. */}
      <div className="qs-meter" ref={meter} hidden={!aiming} aria-hidden="true"
        style={{'--target':100*(target-min)/(max-min)+'%','--zone':(zone+.25)*100/(max-min)+'%'}}>
        <div><span>Flack</span><strong ref={readout}/><span>Brant</span></div>
        <div><i/><b/></div>
      </div>
      {!aiming&&(result?<div className="qs-stats">
        <span>Reaktion<b>{result.tap} ms</b></span>
        <span>{back?'Väggtid':'Palltid'}<b>{decimal(result.block/100)} s</b></span>
        <span>{back?'Bål':'Ingång'}<b data-hit={hit}>{degrees(result.angle)} {hit?'✓':''}</b></span>
      </div>:<div className="qs-steps">
        <span data-active={stage!=='drive'}><i>1</i>Reaktion</span>
        <span data-active={stage==='drive'}><i>2</i>{back?'Bål':'Ingång'} · {entryRange(scale)}</span>
      </div>)}
      {done&&<div className="qs-entry-detail">
        <span>Grön zon <b>{entryRange(scale)}</b></span>
        {back&&<span>Underarm <b>{degrees(result.arm)}</b></span>}
        <span>Startnivå <b>{result.level}/100</b></span>
        <span>Hand till fot <b>{result.spread} cm</b></span>
      </div>}
      <div role="status">{done&&record&&<b>Träningsbästa! </b>}{tip}</div>
    </div>
    <button className="sl-race-button" type="button" disabled={stage==='loading'}
      aria-disabled={disabled||stage==='drive'||stage==='entry'} onContextMenu={e=>e.preventDefault()}
      onPointerDown={e=>{if(e.isPrimary&&e.button===0)press()}}
      onKeyDown={e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)press()}}}
      onClick={e=>{if(!e.detail)press()}}>
      {labels[stage]}
    </button>
    <details className="qs-help">
      <summary>Så läser du starten</summary>
      <p><b>Reaktion</b> är tiden från NU till ditt tryck. I {back?'väggtiden':'palltiden'} ingår också avatarens
        frånskjut, fram tills fötterna lämnar {back?'väggen':'pallen'}.</p>
      <p><b>Vinkeln</b> mäts mot vattenytan när fingertopparna går i.
        {' '}{back?'Följ bålen från höft till axlar. Gult visar underarmen.':'Följ linjen från höften till fingertopparna.'}
        {' '}Den streckade linjen visar spelets mål på {degrees(target)}.</p>
      <p><b>Hand till fot</b> visar hur långt det är mellan händernas och fötternas ingång längs ytan.
        Se i reprisen hur kroppen sträcks ut i streamline efter ingången.</p>
      <p><b>Startnivån</b> bygger på Starter, Explosivitet och Teknik. I Min utveckling kan du jämföra
        {back?' bågen och ingången med din första sparade ryggstart':' bensvepet med din första sparade pallstart'} i 3D.
        Välj Från start och sedan Jämför i slowmotion.</p>
      <p>Din reaktion och vinkeln påverkar tiden på 25 m. Resten av längden simuleras direkt. Repriser kostar ingen energi.</p>
    </details>
  </div>
}
