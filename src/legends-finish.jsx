import { stageNames } from '../shared/legends-levels.js'
import React,{useEffect,useState} from 'react'
import { eventCode, eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { aquaPoints } from '../shared/legends-aqua.js'
import { recordLevels } from '../shared/legends-record-book.js'
import { gainLabels,raceGains } from '../shared/legends-competition.js'
import { meetById } from '../shared/legends-tour.js'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import Medal from './legends-medal.jsx'
import './legends-finish.css'

function Winner({person,motion}){
  const [playing,play]=useState(motion)
  const clock=useComparisonClock('cheer',playing,false,40)
  const {ref,artist,retry}=useComparisonFigure(clock,person.model,person)
  useEffect(()=>{
    const end=setTimeout(()=>play(false),3100)
    return ()=>clearTimeout(end)
  },[])
  return <div className="tw-winner">
    <canvas ref={ref} aria-label={person.nickname} role="img"/>
    {artist===false&&<button type="button" onClick={retry}>Visa avatar</button>}
  </div>
}

export function FinishCredit({award,pool,motion}){
  const [fraction,set]=useState(motion?0:1)
  useEffect(()=>{
    if(!motion)return
    let frame
    const start=performance.now()
    function advance(t){
      const progress=Math.min(1,Math.max(0,(t-start)/920))
      set(1-(1-progress)**3)
      if(progress<1)frame=requestAnimationFrame(advance)
    }
    frame=requestAnimationFrame(advance)
    return ()=>cancelAnimationFrame(frame)
  },[motion])
  const {gainz,xp,coins,bonus,free}=award
  if(free)return <div className="tw-credit">{{
    limit:'Veckans belöningar är klara.',miss:'Du missade alla signaler.',balance:'Ditt energisaldo ändrades under loppet.',
  }[free]} Tiden räknas. Ingen energi drogs och inga poäng eller mynt delades ut.</div>
  const gains=raceGains(award,pool)
  const amounts=[['Gainz',gainz],['XP',xp]]
  if(!award.kind)amounts.push(['Mynt',coins])
  return <div className="tw-credit">
    <div className="tw-counts">
      <div><b>Gratis</b><span>Start</span></div>
      {amounts.map(([label,n])=>
        <div key={label} aria-label={label+' plus '+n}>
          <b aria-hidden="true">+{Math.round(n*fraction)}</b><span>{label}</span>
        </div>)}
    </div>
    <div className="tw-gains">{Object.entries(gains).map(([id,n])=><span key={id}>{gainLabels[id]} <b>+{n}</b></span>)}</div>
    <small>{xp-bonus} XP för loppet{bonus?' och '+bonus+' bonus-XP':''}. {award.capped&&'Veckotaket för mynt är nått. '}{award.xpCapped&&'Veckotaket för bonus-XP är nått.'}</small>
  </div>
}

export default function Finish({result,previous,person,event,pool,duelWin}){
  const {award,total,meetId}=result
  const meet=meetById(meetId)
  const delta=previous?previous.total-total:0
  const pb=!previous||delta>0
  const medal=award?.place<=3
  const aqua=award&&aquaPoints({key:pool+'-'+eventCode(event),total,raceClass:award.raceClass})
  const [motion]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const wonChase=result.chase&&total<result.chase.total
  const celebrate=pb||medal||!!duelWin||!!result.stagePB||!!wonChase
  const title=award?.record?recordLevels[award.record].label:!previous?'Ditt första PB!':pb?'Nytt personbästa!':
    result.stagePB==='improved'?'Nytt klassbästa!':medal?['Du vann!','Silver!','Brons!'][award.place-1]:duelWin?'Du vann duellen!':delta===0?'Tangerat PB!':'I mål!'
  return <section className="tw-finish" data-celebrate={celebrate} data-world={award?.record==='VR'}>
    {celebrate&&motion&&<div className="tw-confetti" aria-hidden="true">{Array.from({length:26},(_,i)=>
      <i key={i} style={{left:(i*37%100)+'%',animationDelay:(i*7%13)/13+'s'}}/>)}</div>}
    {celebrate&&<Winner {...{person,motion}}/>}
    <div className="tw-mark" role="status">
      <span>{result.simulated&&'Simulerat · '}{meet?.name||(result.chase?'Rekordjakten · '+result.chase.id:result.duel?'Kompisduell':'Testlopp')} · {pool} m bassäng</span>
      <h2>{title}</h2>
      <b>{eventLabel(event)}</b>
      <strong>{kmTime(total)}</strong>
      {aqua!=null&&<b>{aqua} AQUA-poäng</b>}
      <p>{!previous?'Din första tid i grenen.':delta===0?'Samma tid som ditt PB.':(Math.abs(delta)/100).toFixed(2).replace('.',',')+
        (pb?' s snabbare än ditt PB':' s från ditt PB')+' · '+kmTime(previous.total)}</p>
      {result.stage&&<b>{stageNames[result.stage]}{result.stagePB==='first'?' · Första tiden i klassen':result.stagePB?' · ★ Ditt bästa lopp i klassen':''}</b>}
      {award?.seniorStart&&<b>Även med i seniorernas rekordjakt</b>}
      {award?.record&&<b>★ Du slog rekordlinjen i spelet!</b>}
      {wonChase&&<b>★ Du slog rekordspöket!</b>}
    </div>
    {award&&<div className="tw-rank">
      {medal&&<Medal place={award.place} level={meet.level}/>}
      <b>{medal?['Guld','Silver','Brons'][award.place-1]:'I mål'} · Plats {award.place} av 4</b>
    </div>}
    {result.duel&&<FinishCredit award={result.duel} pool={pool} motion={motion}/>}
    {award?.energy!==undefined&&<FinishCredit {...{award,pool,motion}}/>}
  </section>
}
