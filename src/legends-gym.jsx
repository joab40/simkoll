import React,{useLayoutEffect,useRef} from 'react'
import { gymMetrics,gymModes,gymMetric,gymLoad,gymProgress,gymValue,gymNumber,streakLimit } from '../shared/legends-gym.js'
import { product } from '../shared/legends-shop.js'
import './legends-gym.css'

function Cup(){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d="M7 3H17V10A5 5 0 0 1 7 10ZM7 5H3Q3 11 8 11M17 5H21Q21 11 16 11M12 15V20M8 21H16"/>
  </svg>
}

// Keep the playable 2D portrait underneath while WebGL loads or if unavailable.
// The timing loop belongs to Play and never depends on the renderer.
export function GymStage({model,mode,tier,extra,artist,lift,best,Canvas}){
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
      studio=gymScene(canvas,model,mode,product(extra))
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
  },[model,mode,extra,artist])
  return <div className="gym-stage">
    <Canvas mode={mode} model={model} extra={extra} tier={tier} artist={flat} kg={kg}/>
    <div ref={board} aria-hidden="true"/>
    {lift&&<div className="gym-hud">
      <strong>{gymLoad(mode,kg)}</strong>
      <span><Cup/>{best?'PB '+gymValue(metric,best):lift.pb?'PB-försök':'Inget PB än'}</span>
    </div>}
  </div>
}

export function GymCards({center,model,select,mode,Canvas,history,pending}){
  return <div className="gym-menu">
    <div><h2>Gymmet <em>2.0</em></h2>
      {history&&<button type="button" disabled={pending} onClick={history}>Mina kurvor ↗</button>}</div>
    <div className="gym-cards" role="group" aria-label="Övning">
      {Object.entries(gymModes).map(([id,{title,base}])=>{
        const pb=center.bests[id]?.value
        const weighted=id==='pullup'&&center.bests.weighted?.value
        return <button type="button" key={id} onClick={()=>select(id)} disabled={pending} aria-pressed={id===mode}>
          <Canvas model={model} mode={id} kg={weighted||id!=='pullup'&&pb||base}/>
          <span><strong>{title}</strong><small>{pb?'★ '+gymValue(id,pb):weighted?'Utan vikt · –':'Inget PB än'}</small>
            {!!weighted&&<small>★ {gymValue('weighted',weighted)}</small>}</span>
        </button>
      })}
    </div>
  </div>
}

export function startLoad(mode,center,config,metric){
  const {loads}=gymProgress(mode,center.gainz[mode],config)
  const best=center.bests[metric||mode]?.value
  const target=mode==='pullup'?(metric==='weighted'?best||loads[1]?.kg:0):best??loads.at(-2)?.kg
  return {kg:loads.findLast(row=>row.kg<=target)?.kg||gymModes[mode].base,pb:false}
}

export function GymLoad({mode,lift,config,change,gainz,best,pending}){
  const {kg,pb}=lift,metric=gymMetric(mode,kg),reps=metric==='pullup'
  const {max,next,loads}=gymProgress(mode,gainz,config)
  const i=loads.findIndex(row=>row.kg===kg)
  const heavier=loads.find(row=>row.kg>best)
  const move=(pos)=>change({kg:loads[pos].kg,pb})
  const skill=gymModes[mode].skill.toLowerCase()
  return <>
    <div className="gym-tabs" role="group" aria-label="Träningsform">
      <button type="button" disabled={pending} aria-pressed={!pb} onClick={()=>change({kg,pb:false})}>Träna <small>5 reps</small></button>
      <button type="button" disabled={pending} aria-pressed={pb} onClick={()=>change({kg:reps||kg>best?kg:heavier?.kg??max,pb:true})}><Cup/> PB-försök <small>{reps?'I rad':'3 reps'}</small></button>
    </div>
    <div className="gym-weight" role="group" aria-label={mode==='pullup'?'Extravikt':'Vikt på stången'}>
      <button type="button" disabled={i<=0||pending} aria-label="Minska vikten" onClick={()=>move(i-1)}>−</button>
      <div aria-live="polite">
        <strong>{reps?'Utan vikt':<>{mode==='pullup'&&'+'}{gymNumber(kg)} <span>kg</span></>}</strong>
        <small>{max===0?'Extravikt låst':(mode==='pullup'?'Extravikt':'Spelvikt')+' · max '+gymNumber(max)+' kg'}</small>
      </div>
      <button type="button" disabled={i>=loads.length-1||pending} aria-label="Öka vikten" onClick={()=>move(i+1)}>+</button>
    </div>
    <div className="gym-target">{next?<><b>{next.gainz-gainz} Gainz</b> i {skill} kvar till {gymLoad(mode,next.kg)}</>:'Alla vikter är upplåsta!'}</div>
    {pb&&<div className="gym-chase">
      <b><Cup/>{best?'Ditt PB är '+gymValue(metric,best):'Sätt ditt första PB i '+gymMetrics[metric].toLowerCase()}</b>
      {reps?'Så många i rad som möjligt, upp till '+streakLimit+'.':best>=kg&&(best>=max?(next?'Träna '+skill+' för att låsa upp en tyngre vikt.':'Du har klarat den tyngsta vikten!'):'Välj mer än '+gymNumber(best)+' kg för att slå ditt PB.')}
    </div>}
  </>
}

export function GymResult({result,mode,config,best,gainz,pending,onAttempt,history}){
  const {pb,kg}=result.gym,metric=gymMetric(mode,kg),reps=metric==='pullup'
  const {max,next,loads}=gymProgress(mode,gainz,config)
  const unlocked=max>gymProgress(mode,gainz-result.energy-result.bonus,config).max
  const target=reps?0:loads.find(row=>row.kg>best&&row.kg>=(unlocked?max:kg))?.kg
  const value=reps?result.hits:kg
  const title=gymMetrics[metric].toLowerCase()
  return <div className="gym-outcome">
    {pb&&<>
      {!reps&&<div className="gym-lifts" aria-label={result.hits+' av 3 godkända'}>{result.scores.map((n,i)=>
        <span key={i} data-hit={!!n}>{n?'✓':'×'} Rep {i+1}</span>)}</div>}
      <b>{result.record?(result.previous?'+'+gymNumber(value-result.previous)+(reps?' reps':' kg')+' över ditt förra PB!':'Ditt första PB i '+title+'!'):
        !reps&&result.hits<3?'Sikta på tre gröna i rad.':best&&value===best?'Du tangerade ditt PB!':reps?'Ta en ny chans och sikta på grönt!':'Tre godkända!'}</b>
      {best>0&&<span><Cup/> Ditt PB · {gymValue(metric,best)}{!reps&&' × 3'}</span>}
    </>}
    {unlocked&&<b>Ny vikt upplåst · {gymLoad(mode,max)}!</b>}
    {target!=null?<button type="button" disabled={pending} onClick={()=>onAttempt({kg:target,pb:true})}>
      <Cup/>{pb&&target===kg?'Försök igen':'Testa PB'} · {reps?'Chins i rad':gymLoad(mode,target)+' × 3'}
    </button>:<span>{next?next.gainz-gainz+' Gainz kvar till '+gymLoad(mode,next.kg):'Du har klarat den tyngsta vikten!'}</span>}
    {reps&&max>0&&<button type="button" disabled={pending} onClick={()=>onAttempt({kg:max,pb:true})}>Viktade chins · {gymLoad(mode,max)} × 3</button>}
    {history&&<button type="button" disabled={pending} onClick={history}>Se min utvecklingskurva ↗</button>}
  </div>
}
