import React,{useEffect,useRef,useState} from 'react'
import coach from './legends-graphics/coach.webp'

const holdMs=650

// Commit on release, never on a timer. A carousel swipe, lost capture or
// change of quote during a hold must never spend a swimmer's energy.
export function CardCoach({offer,act,disabled,busy}){
  const {half,all}=offer
  const press=useRef(null)
  const [phase,set]=useState('')
  const [hint,explain]=useState(false)
  function cancel(){
    clearTimeout(press.current?.timer)
    press.current=null
    set('')
  }
  useEffect(()=>{
    const hide=()=>cancel()
    window.addEventListener('blur',hide)
    document.addEventListener('visibilitychange',hide)
    if(disabled)cancel()
    return ()=>{
      clearTimeout(press.current?.timer)
      window.removeEventListener('blur',hide)
      document.removeEventListener('visibilitychange',hide)
    }
  },[disabled])
  function start(id,point){
    if(press.current||disabled||!all)return
    explain(false)
    set('holding')
    press.current={id,point,time:performance.now(),timer:setTimeout(()=>set('all'),holdMs)}
  }
  function finish(id){
    if(press.current?.id!==id)return
    const full=performance.now()-press.current.time>=holdMs
    cancel()
    if(!full&&!half)explain(true)
    else act(full?'all':'half')
  }
  function move(e){
    if(press.current?.id!==e.pointerId)return
    const {x,y}=press.current.point
    const box=e.currentTarget.getBoundingClientRect()
    if(Math.hypot(e.clientX-x,e.clientY-y)>14||
      e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)cancel()
  }
  const tip=!all?'För lite energi':phase==='all'?'Släpp för allt · '+all.energy+' energi':
    !half?(hint?'Håll kvar lite längre':'Håll för allt · '+all.energy+' energi'):
    'Tryck '+half.energy+' · Håll '+all.energy
  const label=!all?'För lite energi':(half?'Tryck för halva saldot, '+half.energy+' energi. ':'')+
    'Håll inne för allt, '+all.energy+' energi. Släpp för att träna. Dra bort för att avbryta.'
  return <button type="button" className="sl-quick-coach" disabled={disabled||!all}
    aria-label={'Träna med coach. '+label} title={label} data-press={phase} style={{'--hold':holdMs+'ms'}}
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return
      // The carousel owns mouse capture when dragging. Touch captures implicitly.
      start(e.pointerId,{x:e.clientX,y:e.clientY})
    }} onPointerMove={move} onPointerUp={e=>{move(e);finish(e.pointerId)}}
    onPointerLeave={e=>{if(press.current?.id===e.pointerId)cancel()}}
    onLostPointerCapture={cancel} onPointerCancel={cancel} onContextMenu={e=>e.preventDefault()} onBlur={cancel}
    onKeyDown={e=>{
      if(e.key==='Escape')cancel()
      if(e.key!==' '&&e.key!=='Enter')return
      e.preventDefault()
      if(!e.repeat)start(e.key)
    }} onKeyUp={e=>finish(e.key)}
    onClick={e=>{if(e.detail===0&&!press.current){if(half)act('half');else explain(true)}}}>
    <img alt="" src={coach} draggable="false" width="36" height="36"/>
    <span><b>{busy?'Tränar…':'Träna med coach'}</b>
      <small>{!!all&&<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 1 3 14h7l-1 9 12-14h-8z"/></svg>}{tip}</small>
    </span>
  </button>
}

export function CardReceipt({activity}){
  const {result,error}=activity||{}
  return <div className="sl-card-receipt" role="status" aria-atomic="true">
    {error?<span>{error}</span>:result?.action==='card-train'?<>
      <strong>+{result.gainz} Gainz · +{result.xp} XP</strong>
      <span>−{result.energy} energi</span>
      {!!result.lessonBonus&&<b>Teknikminne +{result.lessonBonus.toLocaleString('sv-SE')} Gainz i simsättet</b>}
      {result.level&&<b>★ Nivå {result.level}!{result.coins>0&&' +'+result.coins+' mynt'}{result.bonusEnergy>0&&' +'+result.bonusEnergy+' energi'}</b>}
    </>:result&&<strong>+{result.energy} energi · Dagens mellanmål</strong>}
  </div>
}
