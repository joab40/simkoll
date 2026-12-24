import React, { useEffect, useState } from 'react'
import { xpPerLevel } from './legends-graphics/development.js'
import { Crest } from './legends-progress.jsx'
import { rewardChanges, rewardReceipt } from './legends-home.js'
import './legends-home.css'

const number=n=>n==null?'–':n.toLocaleString('sv-SE')

function readReceipt(key,lastRewards){
  try { if(key)return JSON.parse(localStorage.getItem(key)) }
  catch { /* Use the open game if storage is blocked. */ }
  return lastRewards.current
}

function Rewards({now,balances,recordId,lastRewards,nickname,go}){
  const key=recordId && 'simkoll-legends-rewards-'+recordId
  const [receipt]=useState(()=>rewardReceipt(now,balances))
  const [changes]=useState(()=>rewardChanges(receipt,readReceipt(key,lastRewards)))
  const [dismissed,dismiss]=useState(false)
  const {coins,energy}=balances
  const available=energy
  const first=!changes
  const refund=first?receipt.shopRefund:changes.shopRefund
  const highlights=[]
  if(changes?.points)highlights.push('+'+number(changes.points)+' poäng i Min nivå → +'+number(changes.points)+' mynt')
  if(changes?.prizeCoins)highlights.push('+'+number(changes.prizeCoins)+' mynt från tävlingsresor')
  if(changes?.gifts)highlights.push('+'+number(changes.gifts)+' mynt från tränaren')
  if(changes?.giftEnergy)highlights.push('+'+number(changes.giftEnergy)+' energi från tränaren')
  if(changes?.training)highlights.push('+'+number(changes.training)+' energi från dina pass')
  if(changes?.xp)highlights.push('+'+number(changes.xp)+' XP')
  const celebrate=refund>0 || (first ? Boolean(coins||available||now.xp) : highlights.length>0)
  const [fraction,setFraction]=useState(()=>celebrate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1)
  useEffect(()=>{
    lastRewards.current=receipt
    try { if(key)localStorage.setItem(key,JSON.stringify(receipt)) }
    catch { /* No gameplay depends on this receipt. */ }
  },[key,receipt,lastRewards])
  const animate=fraction<1 && !dismissed
  useEffect(()=>{
    if(!animate)return
    const start=performance.now()
    let frame
    function count(time){
      const t=Math.max(0,Math.min(1,(time-start)/1150))
      setFraction(1-(1-t)**3)
      if(t<1)frame=requestAnimationFrame(count)
    }
    frame=requestAnimationFrame(count)
    return ()=>cancelAnimationFrame(frame)
  },[animate])

  const count=(value,delta)=>animate ? value-Math.ceil(Math.min(value,delta)*(1-fraction)) : value
  const xp=count(now.xp,first?now.xp%xpPerLevel:changes.xp)
  const currentCoins=count(coins,first?coins:changes.points+changes.gifts+(changes.prizeCoins||0)+(refund||0))
  const currentEnergy=count(available,first?available:changes.training+(changes.giftEnergy||0))
  const level=1+Math.floor(xp/xpPerLevel)
  return <>
    <Balances {...{now,balances,go,level,xp,currentCoins,currentEnergy}}/>
    {celebrate && !dismissed && <div className="sl-home-reward" data-refund={refund>0}>
      <span className="sl-home-star" aria-hidden="true">★</span>
      <div role="status">
        {refund>0 ? <>
          <strong>Simbutiken · +{number(refund)} mynt</strong>
          <span>Du har fått tillbaka mellanskillnaden för dina tidigare köp och behåller all utrustning. Tack för att du testar, {nickname}!</span>
          {changes?.levelUp && <strong>Nivå {now.level}! Bra jobbat!</strong>}
        </> : <>
          <strong>{first?'Välkommen':changes.levelUp?'Nivå '+now.level+'! Bra jobbat':'Bra jobbat'}, {nickname}!</strong>
          {first && <span>{recordId?'Här ser du vad du har med dig från Simkoll.':'Här ser du exempelveckans saldon.'}</span>}
        </>}
        {highlights.map(text=><span key={text}>{text}</span>)}
      </div>
      <button type="button" aria-label="Stäng gratulationen" onClick={()=>dismiss(true)}>×</button>
    </div>}
  </>
}

function Balances({now,balances,go,level=now?.level,xp=now?.xp,currentCoins,currentEnergy}){
  const energy=balances?.energy
  return <div className="sl-home-stats">
    <button className="sl-home-progress" type="button" onClick={()=>go('progress')}
      aria-label={now?'Min utveckling, nivå '+now.level+', '+number(now.xp)+' XP, '+(xpPerLevel-now.xp%xpPerLevel)+' XP till nästa nivå':'Min utveckling'}>
      <Crest level={level??'–'}/>
      <span>
        <span className="sl-home-line"><strong>Nivå {level??'–'} <span>{now?.rank}</span></strong><b>{number(xp)} XP</b></span>
        <span className="sl-home-meter"><i style={{width:(xp||0)%xpPerLevel*100/xpPerLevel+'%'}}/></span>
        <span className="sl-home-line"><small>Min utveckling ›</small>{now && <small>{xpPerLevel-xp%xpPerLevel} XP till nivå {level+1}</small>}</span>
      </span>
    </button>
    <button type="button" className="sl-home-coins" onClick={()=>go('shop')}
      aria-label={'Simbutiken, '+number(balances?.coins)+' mynt'}>
      <i aria-hidden="true">≈</i>
      <span><small>Mynt</small><strong>{number(currentCoins)}</strong></span>
    </button>
    <button type="button" className="sl-home-energy" onClick={()=>go('center')}
      aria-label={'Träningscenter, '+number(energy)+' energi att använda i alla övningar'}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 1 3 14h7l-1 9 12-14h-8z"/></svg>
      <span><small>Energi</small><strong>{number(currentEnergy)}</strong></span>
      <span className="sl-home-areas"><span>Intjänat i veckan <b>{number(balances?.earned)}</b></span>
        <span>Sparat sen tidigare <b>{number(balances?.reserve)}</b></span></span>
    </button>
  </div>
}

export default function HomeOverview({progress,recordId,...props}){
  const {now,data,loading,error,refresh}=progress
  const balances=data?.balances
  return <section className="sl-home-overview" aria-label="Mina framsteg">
    {now && balances ? <Rewards key={[recordId,balances.points,balances.gifts,balances.prizeCoins,balances.shopRefund,now.training,now.xp].join('/')}
      {...props} recordId={recordId} now={now} balances={balances}/> : <Balances now={now} go={props.go}/>}
    {!loading && (error || (now&&!balances)) && <div className="sl-home-error" role="alert">
      {error || 'Kunde inte hämta dina saldon.'} {balances && 'Senast hämtade värden visas.'}
      <button type="button" onClick={refresh}>Försök igen</button>
    </div>}
  </section>
}
