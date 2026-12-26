import React,{useEffect,useRef,useState} from 'react'
import { options,playerCategory,strokeName } from '../shared/legends-player.js'
import { classLabel } from '../shared/legends-special.js'
import { levelAt,careerStage,stageNames } from '../shared/legends-levels.js'
import { careerProgress } from './legends-graphics/development.js'
import { proportions } from './legends-graphics/proportions.js'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import { swimmerTips } from './legends-tips.js'
import { EnergyClock,Speech } from './legends-speech.jsx'
import './legends-avatar-card.css'

const number=value=>value==null?'–':value.toLocaleString('sv-SE')
const base=careerProgress()

function Swimmer({card,profileId}){
  const [motion,setMotion]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [visible,setVisible]=useState(false)
  const stage=useRef(null)
  const resting=card.energy===0
  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(stage.current)
    return ()=>observer.disconnect()
  },[])
  const clock=useComparisonClock('idle',motion&&visible,resting,65)
  const key='simkoll-legends-fixed-swimmer-'+profileId+(card.gameId?'-'+card.gameId:'')
  let figure=card
  try{if(localStorage.getItem(key)==='1')figure=base}catch{ /* Match the game's default. */ }
  const {ref,artist,retry}=useComparisonFigure(clock,card.model,figure,resting)
  // Leave room for the tallest hairstyles below the tip, even at XL.
  const zoom=Math.min(1.23,1.1/proportions(card.model).height)/figure.growth.height
  return <div ref={stage} className="sl-profile-pool" style={{'--profile-zoom':zoom}}>
    <canvas ref={ref} role="img" aria-label={card.nickname+(resting?' vilar vid bassängen':' vid bassängen')}/>
    {!artist&&<div role="status">{artist===false?<button type="button" onClick={retry}>Ladda om avatar</button>:<span className="sl-profile-loading" aria-label="Hämtar avatar">•••</span>}</div>}
    <button className="sl-profile-motion" type="button" aria-label={motion?'Pausa avataren':'Starta avatarens rörelse'} onClick={()=>setMotion(!motion)}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={motion?'M5 4h5v16H5zm9 0h5v16h-5z':'M6 4v16l14-8z'}/></svg>
    </button>
  </div>
}

function Wallet({card}){
  return <dl className="sl-profile-wallet">
    <div><dt><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 1 3 14h7l-1 9 12-14h-8z"/></svg>Energi</dt><dd>{number(card.energy)}</dd></div>
    <div><dt><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path fill="none" stroke="#96530a" strokeWidth="2" d="M6 11c4-5 8 3 12-2M6 15c4-5 8 3 12-2"/></svg>Mynt</dt><dd>{number(card.coins)}</dd></div>
    <div><dt><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" d="m2 18 7-7 4 4 8-10m-8 0h8v8"/></svg>Gainz</dt><dd>{number(card.gainz)}</dd></div>
  </dl>
}

export default function AvatarCard({card,profileId,active,children,choose,disabled,duelCount}){
  const {nickname,model,level,xp,rank,scores,energy}=card
  const rest=energy===0
  const {percent,remaining}=levelAt(xp,card.levels)
  return <article className="sl-avatar-card" aria-label="Min simmare" data-resting={rest}>
    <div className="sl-profile-deck">
      {active&&<>
        <Speech key={[energy,duelCount].join('/')} tips={swimmerTips({...card,remaining,duelCount})} choose={choose} disabled={disabled}/>
        <Swimmer card={card} profileId={profileId}/>
      </>}
    </div>
    <div className="sl-profile-id">
      <small>{options.style[model.style]} · {classLabel(playerCategory(model))} · {stageNames[careerStage(level,card.levels)]}</small>
      <h3>{nickname}</h3>
      <div className="sl-profile-favorite">
        {model.favoriteStroke&&<strong><span aria-hidden="true">★ </span>{strokeName(model.favoriteStroke)}</strong>}
        {rest&&<span className="sl-profile-rest">Vilar</span>}
      </div>
      <div className="sl-profile-level">
        <b>Nivå {level} <span>{rank}</span></b><strong>{number(xp)} XP</strong>
      </div>
      <div className="sl-profile-bar"><i style={{width:percent+'%'}}/></div>
      <span>{remaining} XP till nivå {level+1}</span>
    </div>
    <div className="sl-profile-bank">
      <Wallet card={card}/>
      {active&&<EnergyClock daily={card.dailyRate}/>}
    </div>
    <div className="sl-profile-skills" role="group" aria-label="Egenskaper av 100">
      {scores.map(({label,value})=><div key={label}>
        <span>{label}</span><b>{value}</b>
        <div className="sl-profile-bar"><i style={{width:value+'%'}}/></div>
      </div>)}
    </div>
    <div className="sl-profile-footer">
      {children}
    </div>
  </article>
}
