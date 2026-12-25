import React,{useLayoutEffect,useRef} from 'react'
import { squatProgress } from '../shared/legends-squat.js'
import { product } from '../shared/legends-shop.js'
import './legends-gym.css'

function Cup(){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d="M7 3H17V10A5 5 0 0 1 7 10ZM7 5H3Q3 11 8 11M17 5H21Q21 11 16 11M12 15V20M8 21H16"/>
  </svg>
}

// Keep the playable 2D portrait underneath while WebGL loads or if unavailable.
// The timing loop belongs to Play and never depends on the renderer.
export function GymStage({model,mode,tier,extra,artist,squat,best,Canvas}){
  const scene=useRef(null),board=useRef(null),flat=useRef(null)
  const kg=squat?.kg??(35+tier*5)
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
    {squat&&<div className="gym-hud">
      <strong>{kg} kg</strong>
      <span><Cup/>{squat.pb&&kg>best?'PB-försök':best?'PB '+best+' kg':'Inget PB än'}</span>
    </div>}
  </div>
}

export function SquatLoad({squat,change,gainz,best,pending}){
  const {kg,pb}=squat
  const {max,next}=squatProgress(gainz)
  return <>
    <div className="gym-tabs" role="group" aria-label="Träningsform">
      <button type="button" disabled={pending} aria-pressed={!pb} onClick={()=>change({kg,pb:false})}>Träning <small>5 lyft</small></button>
      <button type="button" disabled={pending} aria-pressed={pb} onClick={()=>change({kg:Math.min(max,Math.max(kg,best+5)),pb:true})}><Cup/> PB-försök <small>3 lyft</small></button>
    </div>
    <div className="gym-weight" role="group" aria-label="Vikt på stången">
      <button type="button" disabled={kg<=20||pending} aria-label="Minska med 5 kg" onClick={()=>change({kg:kg-5,pb})}>−</button>
      <div aria-live="polite"><strong>{kg} <span>kg</span></strong><small>Spelvikt · max {max} kg</small></div>
      <button type="button" disabled={kg>=max||pending} aria-label="Öka med 5 kg" onClick={()=>change({kg:kg+5,pb})}>+</button>
    </div>
    <div className="gym-target">{next?<><b>{next.gainz-gainz} Gainz</b> i benstyrka kvar till {next.kg} kg</>:'Alla vikter är upplåsta!'}</div>
    {pb&&<div className="gym-chase">
      <b><Cup/>{best?'Ditt PB är '+best+' kg':'Sätt ditt första PB'}</b>
      {best>=kg&&(best>=max?(next?'Träna benstyrka för att låsa upp en tyngre vikt.':'Du har klarat den tyngsta vikten!'):'Välj mer än '+best+' kg för att slå ditt PB.')}
    </div>}
  </>
}

export function SquatResult({result,best,gainz,pending,onAttempt}){
  const {pb,kg}=result.squat
  const {max,next}=squatProgress(gainz)
  const unlocked=max>squatProgress(gainz-result.energy-result.bonus).max
  const target=best<max?Math.max(best+5,unlocked?max:kg):null
  return <div className="gym-outcome">
    {pb&&<>
      <div className="gym-lifts" aria-label={result.hits+' av 3 godkända lyft'}>{result.scores.map((n,i)=>
        <span key={i} data-hit={!!n}>{n?'✓':'×'} Lyft {i+1}</span>)}</div>
      <b>{result.record?(result.previous?'+'+(kg-result.previous)+' kg över ditt förra PB!':'Ditt första PB i knäböj!'):
        result.hits<3?'Sikta på tre gröna lyft i rad.':kg===best?'Du tangerade ditt PB!':'Tre godkända lyft!'}</b>
      {best>0&&<span><Cup/> Ditt PB · {best} kg × 3</span>}
    </>}
    {unlocked&&<b>Ny vikt upplåst · {max} kg!</b>}
    {target?<button type="button" disabled={pending} onClick={()=>onAttempt({kg:target,pb:true})}>
      <Cup/>{pb&&target===kg?'Försök igen':'Testa PB'} · {target} kg × 3
    </button>:<span>{next?next.gainz-gainz+' Gainz i benstyrka kvar till '+next.kg+' kg':'Du har klarat den tyngsta vikten!'}</span>}
  </div>
}
