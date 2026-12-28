import { roundLimits } from '../shared/legends-training.js'
import { usePublished } from './legends-studio-context.js'
import { gamePortrait } from './legends-illustration.jsx'
import React, { useLayoutEffect, useRef, useState } from 'react'
import { drills } from '../shared/legends-academy.js'
import { degrees } from '../shared/legends-entry.js'
import { level, tiers } from '../shared/legends-shop.js'
import { poolArtist } from './legends-graphics/index.js'
import { runDrill } from './legends-academy-play.js'
import './legends-academy.css'

const decimal=(n,digits=2)=>n.toFixed(digits).replace('.',',')
const valueLabel=(mode,n)=>mode==='launch'?n+' p':decimal(n/100)+(mode==='glide'?' m':' s')
const how={
  launch:'Tryck på signalen. Tryck igen när vinkeln är i grönt.',
  glide:'Håll in för att glida. Släpp när markören når den gröna zonen.',
  fifteen:'Tryck på signalen. Håll in vid grönt i luften och släpp vid grönt i vattnet.',
}
const effects=[
  ['rope','Spänst','Hopprep'],['jump','Explosivitet','Upphopp'],['squat','Benstyrka','Knäböj'],
  ['core','Bålstyrka','Bålbalans'],...Object.entries(drills).map(([id,d])=>[id,d.skill,d.title]),
]

function Preview({model,mode}){
  const technique=usePublished('technique')?.value.freestyle
  const scene=useRef(null)
  useLayoutEffect(()=>{
    const head={}
    const draw=poolArtist(scene.current,model,head,technique)
    const preview={preview:true,...(mode==='glide'?{air:1,angle:0,push:true,flight:0,distance:.85}:{})}
    draw(preview)
    return gamePortrait(model,true,portrait=>{head.current=portrait;draw(preview)})
  },[mode,model,technique])
  return <div className="sa-pool">
    <canvas ref={scene} aria-hidden="true"/>
    <span className="sa-badge">{mode==='glide'?'Frånskjut':'Pall 4'} · {mode==='fifteen'?'15 m':'Teknik'}</span>
  </div>
}

export function Academy({model,center,mode,choose,limit,setLimit,tier,pending,play,children,no3d}){
  const {energy}=center
  const best=center.bests?.[mode]
  const reward=Math.min(limit,energy)
  return <div className="sa">
    <div className="sa-heading"><h2>Startakademin</h2><strong>ϟ {energy} energi</strong></div>
    <div className="sa-modes" role="group" aria-label="Välj övning i Startakademin">
      {Object.entries({...drills,breakout:{title:'Uppgången 3D'},finish:{title:'Målgången 3D'},exchange:{title:'Växlingsjakten 3D'}}).map(([id,d],i)=>
        <button key={id} type="button" disabled={pending} aria-pressed={id===mode} onClick={()=>choose(id)}>
          <i>0{i+1}</i><span>{d.title}</span>
        </button>)}
    </div>
    {children||<>
    {no3d&&mode==='launch'&&<p role="status">3D är inte tillgängligt just nu. Du kan träna starter i Startjakten här.</p>}
    {no3d&&mode==='fifteen'&&<p role="status">3D är inte tillgängligt just nu. Du kan köra 15-metersjakten här.</p>}
    <div className="sa-setup">
      <div className="sa-hero">
        <Preview model={model} mode={mode}/>
        <div className="sa-stats">
          <div><small>{drills[mode].skill}</small><b>Nivå {level(center.gainz[mode]||0)}</b></div>
          <div><small>Gainz</small><b>{center.gainz[mode]||0}</b></div>
          <div><small>Bäst i övningen</small><b>{best?valueLabel(mode,best.value):'–'}</b></div>
        </div>
      </div>
      <div className="sc-panel sa-panel">
        <h3>{drills[mode].goal}</h3>
        <p>{how[mode]}</p>
        {energy>0&&<div className="sa-spend" role="group" aria-label="Energi per försök">
          {roundLimits(energy).map(n=>
            <button type="button" key={n} disabled={pending} onClick={()=>setLimit(n)}
              aria-pressed={reward===Math.min(n,energy)}>{n?Math.min(n,energy)+' ϟ':'Öva fritt'}</button>)}
        </div>}
        <button type="button" className="sc-primary" disabled={pending} onClick={play}>
          {pending?'Gör dig redo…':reward?'Starta · '+reward+' energi →':'Starta fritt →'}</button>
        <small>{reward?'Du får '+reward+' Gainz i '+drills[mode].skill.toLowerCase()+(tier?' och upp till '+tiers[tier].bonus+' % extra från glasögonen.':'.'):
          'Du kan slå rekord även utan energi. Fritt spel ger inga Gainz.'}</small>
      </div>
    </div>
    <details className="sa-skills">
      <summary>Så påverkar din träning starten</summary>
      <p>Trycktid är tiden från signalen till ditt tryck. Reaktionstiden räknas från samma signal tills avatarens fötter lämnar pallen. Startteknik, spänst och träning på 15 m kan förkorta tiden på pallen.</p>
      <p>Spänst, explosivitet och benstyrka ger ett kraftigare frånskjut. Startteknik gör det lättare att träffa rätt vinkel. Bålstyrka och streamline hjälper dig att behålla farten. Övergång ger en snabbare första simning på 15 m.</p>
      <div>{effects.map(([id,skill,exercise])=><div key={id}><b>{skill}</b> · nivå {level(center.gainz[id]||0)}<small>{exercise}</small></div>)}</div>
      <p>Glidmästaren börjar alltid med samma fart. Längst effektivt glid vinner. Om du håller kvar för länge tappar du fart och får ett kortare resultat.</p>
    </details>
    </>}
  </div>
}

function promptFor(stage,mode){
  switch(stage){
    case 'ready':return ['Håll in för att glida','Håll kvar tills markören når grönt.']
    case 'wait':return ['Vänta på signalen…','På era platser']
    case 'signal':return ['Hoppa!','Nu!']
    case 'drive':return ['Frånskjut','Gör dig redo att välja vinkel.']
    case 'aim':return mode==='launch'?['Tryck i grönt','Tajma ingången i vattnet']:['Håll in vid grönt','Håll kvar tills du är i vattnet.']
    case 'dive':return mode==='launch'?['Ingång','Se hur du träffar vattnet.']:['Håll kvar','Snart börjar glidet.']
    case 'land':return ['Glid','Bra jobbat!']
    case 'hold':return ['Släpp i grönt','Håll streamline']
    case 'swim':return ['Bra jobbat!',mode==='fifteen'?'Mot 15 meter!':'Glidet är klart.']
    case 'false':return ['Försök igen','Tjuvstart! Vänta tills det står Hoppa!']
    case 'miss':return ['Försök igen','Du hann inte trycka. Ingen energi använd.']
    case 'early':return ['Försök igen','Håll kvar lite längre, ända till grönt i vattnet.']
    default:return ['Börja om','Paus · Ingen energi använd']
  }
}
export function AcademyPlay({model,id,mode,center,onComplete}){
  const technique=usePublished('technique')?.value.freestyle
  const [stage,setStage]=useState('wait')
  const ctl=useRef(null),button=useRef(null),scene=useRef(null),gauge=useRef(null),readout=useRef(null)
  const finish=useRef(onComplete)
  useLayoutEffect(()=>{finish.current=onComplete})
  const best=center.bests?.[mode]
  useLayoutEffect(()=>{
    const head={}
    const release=gamePortrait(model,true,portrait=>{head.current=portrait})
    const control=runDrill({mode,id,gainz:center.gainz,entry:center.startEntry,ghost:best?.replay,change:setStage,
      draw:poolArtist(scene.current,model,head,technique),gauge:gauge.current,readout:readout.current,
      reduced:window.matchMedia('(prefers-reduced-motion: reduce)').matches,finish:moves=>finish.current(moves)})
    ctl.current=control
    button.current.focus({preventScroll:true})
    return ()=>{release();control.stop();ctl.current=null}
  },[mode,id,model,center,best,technique])
  const [tap,hint]=promptFor(stage,mode)
  const move=(e,down)=>{
    if(!['Space','Enter'].includes(e.code))return
    e.preventDefault()
    if(!e.repeat)ctl.current?.[down?'down':'up']()
  }
  return <div className="sa sa-live" data-stage={stage}>
    <div className="sa-heading"><h2>{drills[mode].title}</h2>
      {best&&<strong>Bäst · {valueLabel(mode,best.value)}</strong>}</div>
    <div className="sa-pool"><canvas ref={scene} aria-hidden="true"/><span className="sa-badge" ref={readout}/></div>
    <div className="sa-hud">
      <div role="status">{hint}</div>
      <div className="sa-track" ref={gauge} aria-hidden="true"><i/><b/></div>
      <button type="button" ref={button} className="sc-primary" onContextMenu={e=>e.preventDefault()}
        onPointerDown={e=>{if(e.isPrimary&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);ctl.current?.down()}}}
        onPointerUp={e=>{if(e.isPrimary)ctl.current?.up()}}
        onPointerCancel={()=>ctl.current?.cancel()} onBlur={()=>ctl.current?.cancel()}
        onKeyDown={e=>move(e,true)} onKeyUp={e=>move(e,false)}
        onClick={e=>{if(!e.detail){if(['dive','hold'].includes(stage))ctl.current?.up();else ctl.current?.down()}}}>
        {tap}
      </button>
    </div>
  </div>
}

function advice(mode,run){
  const {launch,cleanRelease,delta}=run
  if(launch&&!launch.clean)return launch.offset<0?'Lite för flackt. Vänta lite längre innan du väljer vinkel.':'Lite för brant. Välj vinkeln tidigare när markören når grönt.'
  if(launch?.reaction>380)return 'Fin ingång! Tryck snabbare när du ser Hoppa! för att få mer fart.'
  if(mode!=='launch'&&!cleanRelease)return delta<0?'Du hade fart kvar. Håll streamline lite längre.':'Du hann tappa fart. Släpp lite tidigare i det gröna fältet.'
  return mode==='launch'?'Snabb reaktion och fin ingång! Ta med dig starten till 15 meter.':'Du bytte från glid till simning i precis rätt ögonblick!'
}
export function AcademyResult({mode,result,center,pending,again,back,energy,showPractice}){
  const {run,record,score,previous,bonus}=result
  const {launch,replay}=run
  const hasBlock=launch?.block!=null
  const metric=mode==='launch'?(hasBlock?'block':'reaction'):mode
  const stats=[
    ...(launch?[['Fart vid ingång',decimal(launch.speed)+' m/s'],['Flyglängd',decimal(launch.flight)+' m'],
      ['Ingång',degrees(Math.round(launch.angle*10)/10)+' · '+(launch.clean?'I zonen':launch.offset<0?'Flack':'Brant')]]:[]),
    ...(mode!=='launch'?[['Streamline',run.streamline+' %'],['Glid',decimal(replay.glide)+' m'],
      ['Släpp',run.cleanRelease?'Perfekt':run.delta<0?'Tidigt':'Sent']]:[]),
  ]
  return <div className="sa sa-result sc-panel">
    <div className="sc-caption">{drills[mode].title} · {record?'Nytt träningsbästa!':'Resultat'}</div>
    <h2 role="status">{valueLabel(mode,score)}</h2>
    <p>{mode==='glide'?'Effektivt glid':mode==='launch'?'Startpoäng':'Tid till 15 meter'}
      {previous!=null&&' · '+(record?'Tidigare bäst':'Bäst')+' '+valueLabel(mode,previous)}</p>
    {launch&&<div className="sa-start-clock">
      <span>Trycktid <b>{decimal(launch.reaction/1000,3)} s</b>Du trycker</span>
      {hasBlock&&<>
        <span aria-hidden="true">→</span>
        <span>Reaktionstid <b>{decimal(launch.block/100)} s</b>Avataren lämnar pallen</span>
      </>}
    </div>}
    <div className="sa-stats">{stats.map(([name,value])=><div key={name}><small>{name}</small><b>{value}</b></div>)}</div>
    <p className="sa-tip">{advice(mode,run)}</p>
    <strong>{result.energy?'+'+(result.energy+bonus)+' Gainz · '+drills[mode].skill+' · Nivå '+level(center.gainz[mode]):'Fritt spel · Ingen energi använd'}</strong>
    <button type="button" className="sc-primary" disabled={pending} onClick={again}>{energy?'Igen · '+energy+' energi':'Spela igen fritt'}</button>
    {showPractice&&<button type="button" disabled={pending} onClick={()=>showPractice({metric})}>
      Min resultatutveckling →</button>}
    <button type="button" className="sc-quiet" disabled={pending} onClick={back}>Välj övning →</button>
  </div>
}
