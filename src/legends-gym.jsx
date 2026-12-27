import { figureLabel } from '../shared/legends-special.js'
import React,{useLayoutEffect,useRef} from 'react'
import { gymMetrics,gymModes,gymMetric,gymLoad,gymValue,gymNumber,gymWindow,gymGreenMs,repMetric } from '../shared/legends-gym.js'
import GymTotal from './legends-gym-total.jsx'
import { strengthProgress } from '../shared/legends-strength.js'
import { product } from '../shared/legends-shop.js'
import './legends-gym.css'

function Cup(){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d="M7 3H17V10A5 5 0 0 1 7 10ZM7 5H3Q3 11 8 11M17 5H21Q21 11 16 11M12 15V20M8 21H16"/>
  </svg>
}

// Keep the playable 2D portrait underneath while WebGL loads or if unavailable.
// The timing loop belongs to Play and never depends on the renderer.
export function GymStage({model,mode,venue,tier,extra,artist,lift,best,Canvas}){
  const scene=useRef(null),board=useRef(null),flat=useRef(null)
  const kg=lift.kg,metric=gymMetric(mode,kg)
  const weight=useRef(kg)
  useLayoutEffect(()=>{
    weight.current=kg
    scene.current?.()
  },[kg])
  useLayoutEffect(()=>{
    // A released WebGL context cannot be reused when the exercise changes.
    const canvas=document.createElement('canvas')
    canvas.className='gym-gl'
    board.current.appendChild(canvas)
    let disposed=false,studio,frame={effort:0}
    const fallback=()=>{
      delete canvas.dataset.ready
      studio?.dispose()
      studio=null
      flat.current?.(frame)
    }
    const draw=()=>{
      if(!studio||disposed||!canvas.clientWidth)return
      try{
        studio.draw(frame.effort,weight.current,performance.now())
        if(!canvas.hasAttribute('data-ready'))canvas.dataset.ready=''
      }catch{fallback()}
    }
    if(artist)artist.current=next=>{
      if(next.effort===frame.effort)return
      frame=next
      if(!studio)flat.current?.(next)
      else draw()
    }
    scene.current=draw
    const resize=window.ResizeObserver&&new ResizeObserver(draw)
    resize?.observe(board.current.parentElement)
    canvas.addEventListener('webglcontextlost',fallback)
    if(window.WebGL2RenderingContext)import('./legends-arena/gym-scene.js').then(({gymScene})=>{
      if(disposed||!canvas.getContext('webgl2',{antialias:true}))return
      studio=gymScene(canvas,model,mode,product(extra),venue)
      draw()
    }).catch(()=>{if(!disposed)fallback()})
    return ()=>{
      disposed=true
      delete canvas.dataset.ready
      resize?.disconnect()
      canvas.removeEventListener('webglcontextlost',fallback)
      studio?.dispose()
      canvas.remove()
      scene.current=null
    }
  },[model,mode,extra,artist,venue])
  return <div className="gym-stage">
    <Canvas mode={mode} model={model} extra={extra} tier={tier} artist={flat} kg={kg} venue={venue}/>
    <div ref={board} aria-hidden="true"/>
    {lift&&<div className="gym-hud">
      <strong>{gymLoad(mode,kg)}</strong>
      <span><Cup/>{best?'PB '+gymValue(metric,best):lift.pb?'PB-försök':'Inget PB än'}</span>
    </div>}
  </div>
}

export function GymCards({center,model,select,mode,Canvas,history,pending}){
  return <div className="gym-menu">
    <div><h2>Styrkegymmet</h2>
      {history&&<button type="button" disabled={pending} onClick={history}>Mina kurvor ↗</button>}</div>
    <GymTotal bests={center.bests}/>
    <div className="gym-cards" role="group" aria-label="Övning">
      {Object.entries(gymModes).map(([id,{title,base}])=>{
        const current=strengthProgress(id,center,center.gym)
        const pb=center.bests[id]?.value
        const weighted=id==='pullup'&&center.bests.weighted?.value
        return <button type="button" key={id} onClick={()=>select(id)} disabled={pending} aria-pressed={id===mode}>
          <Canvas model={model} mode={id} kg={weighted||current.max||base}/>
          <span><strong>{title}</strong><em>{current.rank}</em><small>{pb?'★ '+gymValue(id,pb):weighted?'Utan vikt · –':'Inget PB än'}</small>
            {!!weighted&&<small>★ {gymValue('weighted',weighted)}</small>}</span>
        </button>
      })}
    </div>
  </div>
}

export function StrengthProfile({center,mode,select,pending}){
  return <details className="gym-profile">
    <summary>Min styrkeprofil <span>{figureLabel(center.gymProfile)} · 4 övningar</span></summary>
    <p>Varje stapel visar din högsta upplåsta vikt på vägen från Nybörjare till Legend. Dina PB sätter du själv.</p>
    {Object.entries(gymModes).map(([id,{title}])=>{
      const {rank,max,level}=strengthProgress(id,center,center.gym)
      return <button type="button" key={id} disabled={pending} aria-pressed={mode===id} onClick={()=>select(id)}>
        <span>{title} <small>{rank}</small></span><b>{gymLoad(id,max)}</b>
        <span className="gym-rail"><i style={{width:100*level+'%'}}/></span>
      </button>
    })}
  </details>
}

export function startLoad(mode,center,config,metric){
  const {loads}=strengthProgress(mode,center,config)
  const best=center.bests[metric||mode]?.value
  const target=mode==='pullup'?(metric==='weighted'?best||loads[1]?.kg:0):best??loads.at(-1)?.kg
  return {kg:loads.findLast(row=>row.kg<=target)?.kg||gymModes[mode].base,pb:false}
}

function WeightProgress({mode,progress,config,earned}){
  const {profile,rank,remaining,next,sets}=progress
  const factor=Math.round(100*(config.progression.repeat/100)**sets)
  const pct=Math.min(99,Math.floor(progress.progress*100))
  return <div className="gym-track">
    <div><b>{rank} · {figureLabel(profile)}</b><strong>{next?pct+' %':'Alla vikter upplåsta'}</strong></div>
    {next&&<>
      <div className="gym-rail"><i style={{width:pct+'%'}}/></div>
      <div><strong>Nästa · {gymLoad(mode,next.kg)}</strong><span>{Math.ceil(remaining/100)} {remaining<=100?'perfekt serie':'perfekta serier'} kvar</span></div>
      <small>Räknat på 5 träffar i dagens första serie. {!sets?'Upprepningar samma dag ger mindre.':factor?'Nästa serie idag ger '+factor+' % effekt.':'Du kan fortsätta samla Gainz. Nästa vikt kan du träna mot igen i morgon.'}</small>
      {earned!=null&&<b>Den här serien gav {earned} % av en perfekt serie.</b>}
    </>}
  </div>
}

function LoadTiming({rules}){
  const percent=Math.round(100*rules.loadRatio)
  const label=percent>=95?'Nära max':percent>=80?'Tungt':percent>=60?'Medeltungt':'Lätt'
  return <div className="gym-timing" aria-live="polite">
    <div><b>{rules.streak?'Jämnt tempo i '+rules.steady+' reps':label+' · '+percent+' %'}</b><span>Tid i grönt</span></div>
    {(rules.streak?[0,14,39]:[0,rules.count-1]).map(i=>{
      const zone=gymWindow(rules,i)
      return <div key={i}>
        <span>Rep {i+1}</span>
        <div aria-hidden="true"><i style={{left:(rules.target-zone)*100+'%',width:zone*200+'%'}}/></div>
        <strong>{gymGreenMs(rules,i)} ms</strong>
      </div>
    })}
  </div>
}

export function PushupLoad({rules,change,best,pending,history}){
  const pb=!!rules.streak
  return <>
    <div className="gym-tabs" role="group" aria-label="Träningsform">
      <button type="button" disabled={pending} aria-pressed={!pb} onClick={()=>change(null)}>Träna <small>6 reps</small></button>
      <button type="button" disabled={pending} aria-pressed={pb} onClick={()=>change({kg:0,pb:true})}><Cup/> PB-försök <small>I rad</small></button>
    </div>
    <div className="gym-chase">
      <b><Cup/>{best?'Ditt PB är '+gymValue('pushup',best):'Hur många klarar du i rad?'}</b>
      {pb?'När du blir trött krymper zonen och tempot ökar. Träna armhävningar för att hålla längre. Även bänkpress och karriärnivå hjälper.':
        'Träna med energi för att bygga pressuthållighet inför nästa PB-försök.'}
    </div>
    {pb&&<LoadTiming rules={rules}/>}
    {history&&best>0&&<button type="button" disabled={pending} onClick={history}>Se min utvecklingskurva ↗</button>}
  </>
}

export function GymLoad({mode,venue,lift,config,change,progress,rules,best,pending}){
  const {kg,pb}=lift,metric=gymMetric(mode,kg),reps=metric==='pullup'
  const {max,next,loads}=progress
  const i=loads.findIndex(row=>row.kg===kg)
  const heavier=loads.find(row=>row.kg>best)
  const move=(pos)=>change({kg:loads[pos].kg,pb})
  const skill=gymModes[mode].skill.toLowerCase()
  return <>
    <div className="gym-tabs" role="group" aria-label="Träningsform">
      <button type="button" disabled={pending} aria-pressed={!pb} onClick={()=>change({kg,pb:false})}>Träna <small>5 reps</small></button>
      <button type="button" disabled={pending} aria-pressed={pb} onClick={()=>change({kg:reps||kg>best?kg:heavier?.kg??max,pb:true})}><Cup/> PB-försök <small>{reps?'I rad':'3 reps'}</small></button>
    </div>
    {venue?<p>Pullups och chins utan extra vikt delar PB i alla tre gym.</p>:<>
    <div className="gym-weight" role="group" aria-label={mode==='pullup'?'Extravikt':'Vikt på stången'}>
      <button type="button" disabled={i<=0||pending} aria-label="Minska vikten" onClick={()=>move(i-1)}>−</button>
      <div aria-live="polite">
        <strong>{reps?'Utan vikt':<>{mode==='pullup'&&'+'}{gymNumber(kg)} <span>kg</span></>}</strong>
        <small>{max===0?'Extravikt låst':'Upplåst till '+gymLoad(mode,max)}</small>
      </div>
      <button type="button" disabled={i>=loads.length-1||pending} aria-label="Öka vikten" onClick={()=>move(i+1)}>+</button>
    </div>
    {rules.loadRatio!=null&&<LoadTiming rules={rules}/>}
    <WeightProgress {...{mode,progress,config}}/>
    </>}
    {pb&&<div className="gym-chase">
      <b><Cup/>{best?'Ditt PB är '+gymValue(metric,best):'Sätt ditt första PB i '+(venue==='outdoor'?'pullups':gymMetrics[metric].toLowerCase())}</b>
      {reps?'Med mer dragstyrka och högre karriärnivå håller du längre innan det blir svårt.':best>=kg&&(best>=max?(next?'Träna '+skill+' för att låsa upp en tyngre vikt.':'Du har klarat den tyngsta vikten!'):'Välj mer än '+gymNumber(best)+' kg för att slå ditt PB.')}
    </div>}
  </>
}

export function GymResult({result,mode,venue,config,best,center,pending,onAttempt,history}){
  const {pb,kg}=result.gym,metric=gymMetric(mode,kg),reps=repMetric(metric)
  const progress=mode==='pushup'?{}:strengthProgress(mode,center,config)
  const {max,loads}=progress
  const unlocked=result.strength?.unlocked
  const target=reps?0:loads.find(row=>row.kg>best&&row.kg>=(unlocked?max:kg))?.kg
  const value=reps?result.hits:kg
  const title=venue==='outdoor'?'pullups':gymMetrics[metric].toLowerCase()
  return <div className="gym-outcome">
    {pb&&<>
      {!reps&&<div className="gym-lifts" aria-label={result.hits+' av 3 godkända'}>{result.scores.map((n,i)=>
        <span key={i} data-hit={!!n}>{n?'✓':'×'} Rep {i+1}</span>)}</div>}
      <b>{result.record?(result.previous?'+'+gymNumber(value-result.previous)+(reps?' reps':' kg')+' över ditt förra PB!':'Ditt första PB i '+title+'!'):
        !reps&&result.hits<3?'Sikta på tre gröna i rad.':best&&value===best?'Du tangerade ditt PB!':reps?'Ta en ny chans och sikta på grönt!':'Tre godkända!'}</b>
      {best>0&&<span><Cup/> Ditt PB · {gymValue(metric,best)}{!reps&&' × 3'}</span>}
    </>}
    {result.total&&<div className="gym-total-win">{result.total.previous?'Ny gymtotal':'Din första gymtotal'} · {gymNumber(result.total.kg)} kg
      {result.total.previous?' (+'+gymNumber(result.total.kg-result.total.previous)+' kg)':''}</div>}
    {unlocked&&<b>Ny vikt upplåst{venue?' i styrkegymmet':''} · {gymLoad(mode,unlocked)}!</b>}
    {!venue&&!pb&&<WeightProgress {...{mode,progress,config}} earned={result.strength?.earned}/>}
    {target!=null?<button type="button" disabled={pending} onClick={()=>onAttempt({kg:target,pb:true})}>
      <Cup/>{pb&&target===kg?'Försök igen':'Testa PB'} · {reps?(venue==='outdoor'?'Pullups':gymMetrics[metric])+' i rad':gymLoad(mode,target)+' × 3'}
    </button>:pb?<WeightProgress {...{mode,progress,config}}/>:null}
    {!venue&&reps&&max>0&&<button type="button" disabled={pending} onClick={()=>onAttempt({kg:max,pb:true})}>Viktade chins · {gymLoad(mode,max)} × 3</button>}
    {history&&<button type="button" disabled={pending} onClick={history}>Se min utvecklingskurva ↗</button>}
  </div>
}
