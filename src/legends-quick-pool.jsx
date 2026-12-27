import React,{useEffect,useRef} from 'react'
import { usePublished } from './legends-studio-context.js'
import './legends-relay.css'
import './legends-quick-start.css'
import './legends-quick-turn.css'

// A drill owns a single viewport across retries and replays. Only changing
// stroke or leaving the drill tears it down.
export function useQuickPool({stroke,model,classic,setStage,load,reset,finish}){
  const canvas=useRef(null),scene=useRef(null),game=useRef(null)
  const frame=useRef(0),preparing=useRef(false),handlers=useRef(null)
  const technique=usePublished('technique')?.value?.[stroke]
  handlers.current={model,technique,reset,finish,classic}
  function stop(){
    cancelAnimationFrame(frame.current)
    game.current=null
  }
  useEffect(()=>{
    let closed=false
    const fail=()=>{
      if(closed)return
      stop()
      scene.current=null
      handlers.current.classic(true)
    }
    load().then(mount=>{
      if(closed)return
      const {model,technique}=handlers.current
      const pool=mount(canvas.current,model,stroke,technique,fail)
      if(pool){scene.current=pool;setStage('idle')}
    }).catch(fail)
    const hide=()=>{if(document.hidden)game.current?.pause(performance.now())}
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      closed=true
      document.removeEventListener('visibilitychange',hide)
      stop()
      scene.current?.dispose()
      scene.current=null
    }
  },[stroke])

  function animate(){
    cancelAnimationFrame(frame.current)
    const tick=()=>{
      if(game.current?.frame(performance.now()))frame.current=requestAnimationFrame(tick)
    }
    frame.current=requestAnimationFrame(tick)
  }
  return {canvas,scene,game,preparing,handlers,animate,stop}
}

export function QuickAction({press,loading,waiting,children}){
  return <button className="sl-race-button" type="button" disabled={loading}
    aria-disabled={waiting} onContextMenu={e=>e.preventDefault()}
    onPointerDown={e=>{if(e.isPrimary&&e.button===0)press()}}
    onKeyDown={e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)press()}}}
    onClick={e=>{if(!e.detail)press()}}>
    {children}
  </button>
}

export function PracticeCost({price,energy,locked,setPaid}){
  return <label className="qt-price"><input type="checkbox" disabled={locked||energy<5} checked={!!price}
    onChange={e=>setPaid(e.target.checked)}/>
    <span>Träna för 5 energi · Saldo {energy}<small>{price?'Ger 5 Gainz och 3 XP.':'Öva fritt utan att använda energi.'}</small></span>
  </label>
}
