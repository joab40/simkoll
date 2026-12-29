import React,{useEffect,useRef,useState} from 'react'
import { options,playerCategory,strokeName } from '../shared/legends-player.js'
import { classLabel } from '../shared/legends-special.js'
import { levelAt,careerStage,stageNames } from '../shared/legends-levels.js'
import { careerProgress } from './legends-graphics/development.js'
import { proportions } from './legends-graphics/proportions.js'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import { reactions } from './legends-graphics/animation/motion.js'
import { CardCoach,CardReceipt } from './legends-card-coach.jsx'
import { swimmerTips } from './legends-tips.js'
import { EnergyClock,Speech } from './legends-speech.jsx'
import { Wallet,WalletDetails } from './legends-wallet.jsx'
import './legends-avatar-card.css'

const number=value=>value==null?'–':value.toLocaleString('sv-SE')
const base=careerProgress()

const replies={
  tickle:'Hahaha! Det kittlas!',
  flex:'Kolla musklerna!',
  snack:'Mums! Nu fick jag ny energi!',
  grumpy:'Hmpf… där är du ju!',
}

// Keep the tap targets on the swimmer even when height, growth or zoom changes.
function fitButtons(canvas,{a,d,f}){
  const stage=canvas.parentElement
  stage.style.setProperty('--arm-span',640*a*canvas.clientWidth/canvas.width+'px')
  stage.style.setProperty('--chest-height',375*d*canvas.clientHeight/canvas.height+'px')
  stage.style.setProperty('--waist',(1-(f+704*d)/canvas.height)*canvas.clientHeight+'px')
}

function Swimmer({card,profileId,active,gesture,react,result}){
  const [motion,setMotion]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [visible,setVisible]=useState(false)
  const stage=useRef(null)
  const resting=card.energy===0
  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(stage.current)
    return ()=>observer.disconnect()
  },[])
  const id=gesture?.id||'idle'
  const clock=useComparisonClock(id,active&&motion&&visible,resting&&!gesture,gesture?30:65,gesture)
  const key='simkoll-legends-fixed-swimmer-'+profileId+(card.gameId?'-'+card.gameId:'')
  let figure=card
  try{if(localStorage.getItem(key)==='1')figure=base}catch{ /* Match the game's default. */ }
  const {ref,artist,retry}=useComparisonFigure(clock,card.model,figure,resting,fitButtons)
  const seen='simkoll-legends-seen-'+profileId+'-'+(card.gameId||'')
  useEffect(()=>{
    if(!active||!visible||!artist)return
    // Only visits to the visible card count. A background prefetch is not a visit.
    function visit(){
      if(document.hidden)return
      try{
        const last=Number(localStorage.getItem(seen))
        const now=Date.now()
        localStorage.setItem(seen,String(now))
        if(last>0&&now-last>=72*3600000)react({id:'grumpy'})
      }catch{ /* Storage is optional. */ }
    }
    visit()
    document.addEventListener('visibilitychange',visit)
    window.addEventListener('pageshow',visit)
    return ()=>{
      document.removeEventListener('visibilitychange',visit)
      window.removeEventListener('pageshow',visit)
    }
  },[active,visible,artist,seen,react])
  useEffect(()=>{
    if(active&&result)react({id:result.action==='card-feed'?'snack':'flex'})
  },[active,result,react])
  useEffect(()=>{
    if(!gesture)return
    if(!active){react(null);return}
    if(!artist||!visible)return
    const timer=setTimeout(()=>react(null),reactions[gesture.id].seconds*1000)
    return ()=>clearTimeout(timer)
  },[active,artist,visible,gesture,react])
  // Leave room for the tallest hairstyles below the tip, even at XL.
  const zoom=Math.min(1.23,1.1/proportions(card.model).height)/figure.growth.height
  return <div ref={stage} className="sl-profile-pool" style={{'--profile-zoom':zoom}}>
    <canvas ref={ref} role="img" aria-label={card.nickname+(resting?' vilar vid bassängen':' vid bassängen')}/>
    {artist&&<span className="sl-poke">
      <button type="button" aria-label="Flexa med armarna" title="Flexa!" onClick={()=>react({id:'flex'})}/>
      <button type="button" aria-label="Kittla på magen" title="Kittla!" onClick={()=>react({id:'tickle'})}/>
      <button type="button" aria-label="Spänn biceps" title="Flexa!" onClick={()=>react({id:'flex'})}/>
    </span>}
    {!artist&&<div role="status">{artist===false?<button type="button" onClick={retry}>Ladda om avatar</button>:<span className="sl-profile-loading" aria-label="Hämtar avatar">•••</span>}</div>}
    <button className="sl-profile-motion" type="button" aria-label={motion?'Pausa avataren':'Starta avatarens rörelse'} onClick={()=>setMotion(!motion)}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={motion?'M5 4h5v16H5zm9 0h5v16h-5z':'M6 4v16l14-8z'}/></svg>
    </button>
  </div>
}

export default function AvatarCard({card,profileId,active,children,choose,disabled,duelCount,act,activity}){
  const {nickname,model,level,xp,rank,energy,quick}=card
  const [detail,showDetail]=useState(null)
  const [gesture,react]=useState(null)
  useEffect(()=>{if(!active)showDetail(null)},[active])
  const rest=energy===0
  const {percent,remaining}=levelAt(xp,card.levels)
  const tips=swimmerTips({...card,remaining,duelCount,showEnergy:true})
  tips.splice(1,0,{screen:'flex',text:'Kittla mig på magen eller tryck på en arm!',label:'Visa musklerna'})
  function follow(tip){
    if(tip.screen==='flex')react({id:'flex'})
    else if(tip.screen==='energy')showDetail('energy')
    else choose(tip)
  }
  return <article className="sl-avatar-card" aria-label="Min simmare" data-resting={rest}>
    <div className="sl-profile-deck">
      <Speech active={active} reaction={replies[gesture?.id]} key={[energy,duelCount].join('/')} tips={tips}
          choose={follow} disabled={disabled}/>
      <Swimmer card={card} profileId={profileId} active={active} gesture={gesture} react={react} result={activity?.result}/>
      {quick&&<button type="button" className="sl-feed" onClick={()=>act('feed')} disabled={disabled||!active||!quick.feed}
        aria-label={quick.feed?'Feed · Mata avataren och få '+quick.feed+' energi':'Dagens mellanmål är klart'}
        title="Ett gratis mellanmål per dag">
        <span aria-hidden="true">🍎</span>
        {activity?.pending==='feed'?'Matar…':quick.feed?'Feed +'+quick.feed+' ⚡':'Mätt idag'}
      </button>}
    </div>
    <div className="sl-profile-id">
      <small>{options.style[model.style]} · {classLabel(playerCategory(model))} · {stageNames[careerStage(level,card.levels)]}</small>
      <div className="sl-profile-name">
        <div className="sl-name-label">
          <h3>{nickname}</h3>
          <div className="sl-profile-favorite">
            {model.favoriteStroke&&<strong><span aria-hidden="true">★ </span>{strokeName(model.favoriteStroke)}</strong>}
            {rest&&<span className="sl-profile-rest">Vilar</span>}
          </div>
        </div>
        {quick?.coach&&<CardCoach key={[quick.day,quick.revision,quick.coach.half?.energy,quick.coach.all?.energy].join('/')}
          offer={quick.coach} act={act} disabled={disabled||!active} busy={['half','all'].includes(activity?.pending)}/>}
      </div>
      <div className="sl-profile-level">
        <b>Nivå {level} <span>{rank}</span></b><strong>{number(xp)} XP</strong>
      </div>
      <div className="sl-profile-bar"><i style={{width:percent+'%'}}/></div>
      <span>{remaining} XP till nivå {level+1}</span>
      <CardReceipt activity={activity}/>
    </div>
    <div className="sl-profile-bank">
      <Wallet card={card} show={showDetail}/>
      {(!rest||!card.dailyRate)&&<EnergyClock active={active} daily={card.dailyRate}/>}
      {active&&detail&&<WalletDetails card={card} detail={detail} close={()=>showDetail(null)} choose={choose} disabled={disabled}/>}
    </div>
    <div className="sl-profile-footer">
      {children}
    </div>
  </article>
}
