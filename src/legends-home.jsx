import React, { useEffect, useState } from 'react'
import { StageBadge } from './legends-stages.jsx'
import { levelAt,stageNames,careerStage } from '../shared/legends-levels.js'
import { GoalFigure } from './legends-real-goals.jsx'
import { goalGear,goalKinds } from '../shared/legends-goal-rewards.js'
import { Crest } from './legends-career-state.jsx'
import { rewardChanges, rewardReceipt } from './legends-home.js'
import './legends-home.css'

const number=n=>n==null?'–':n.toLocaleString('sv-SE')

function readReceipt(key,lastRewards){
  try { if(key)return JSON.parse(localStorage.getItem(key)) }
  catch { /* Use the open game if storage is blocked. */ }
  return lastRewards.current
}

function Rewards({now,levels,balances,recordId,demoKey,lastRewards,nickname,go,goals,model,day}){
  const key=demoKey?demoKey+'-rewards':recordId && 'simkoll-legends-rewards-'+recordId
  const [receipt]=useState(()=>rewardReceipt(now,balances,goals))
  const [changes]=useState(()=>rewardChanges(receipt,readReceipt(key,lastRewards),levels))
  const [dismissed,dismiss]=useState(false)
  const {coins,energy}=balances
  const available=energy
  const first=!changes
  const promoted=changes?.levelUp&&now.stage!=='youth'&&careerStage((receipt.levelThrough??now.level)-(changes.levelThrough||1),levels)!==now.stage
  const refund=first?receipt.shopRefund:changes.shopRefund
  const delta=first?receipt:changes
  const bonus=!!(delta.goalCount||delta.goalSteps)
  const latest=bonus&&goals.awards.find(row=>!delta.goalCount||row.kind==='goal_complete')
  const title=latest&&goals.items.find(g=>g.id===latest.id)?.title
  const unlocks=bonus?goalGear.filter(g=>g.at<=goals.count&&g.at>goals.count-delta.goalCount):[]
  const highlights=[]
  // A new device can see lifetime totals that were already spent elsewhere.
  const showEnergy=!first||(balances.energyToday===delta.dailyEnergy&&available>=delta.welcomeEnergy+delta.dailyEnergy+delta.weeklyEnergy)
  if(showEnergy&&delta.welcomeEnergy)highlights.push('+'+number(delta.welcomeEnergy)+' i startenergi')
  if(showEnergy&&delta.dailyEnergy)highlights.push('+'+number(delta.dailyEnergy)+' i dagsenergi')
  if(showEnergy&&delta.weeklyEnergy)highlights.push('+'+number(delta.weeklyEnergy)+' energi från veckobonusar')
  if(showEnergy&&delta.welcomeEnergy&&available>=25)highlights.push('Använd 25 energi i Träningscenter för 25 Gainz och 15 XP.')
  if(delta.goalXp)highlights.push('+'+number(delta.goalXp)+' XP från mål')
  if(delta.goalEnergy)highlights.push('+'+number(delta.goalEnergy)+' energi från mål')
  if(unlocks.length)highlights.push('Upplåst · '+unlocks.map(g=>g.name).join(', '))
  if(changes?.points)highlights.push('+'+number(changes.points)+' poäng i Min nivå → +'+number(changes.points)+' mynt')
  if(changes?.prizeCoins)highlights.push('+'+number(changes.prizeCoins)+' mynt från tävlingsresor')
  if(changes?.gifts)highlights.push('+'+number(changes.gifts)+' mynt från tränaren')
  if(changes?.giftEnergy)highlights.push('+'+number(changes.giftEnergy)+' energi från tränaren')
  if(changes?.training)highlights.push('+'+number(changes.training)+' energi från dina pass')
  if(changes?.xp>(delta.goalXp||0))highlights.push('+'+number(changes.xp-(delta.goalXp||0))+' XP')
  const levelBonus=[delta.levelCoins&&'+'+number(delta.levelCoins)+' mynt',delta.levelEnergy&&'+'+number(delta.levelEnergy)+' energi'].filter(Boolean)
  const celebrate=changes?.levelUp || bonus || refund>0 || (first ? Boolean(coins||available||now.xp) : highlights.length>0)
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
  const xp=count(now.xp,first?now.xp-levelAt(now.xp,levels).start:changes.xp)
  const currentCoins=count(coins,first?coins:changes.points+changes.gifts+(changes.levelCoins||0)+(changes.prizeCoins||0)+(refund||0))
  const currentEnergy=count(available,first?available:changes.training+(changes.levelEnergy||0)+(changes.welcomeEnergy||0)+(changes.dailyEnergy||0)+(changes.weeklyEnergy||0)+(changes.giftEnergy||0)+(changes.goalEnergy||0))
  const {level}=levelAt(xp,levels)
  return <>
    <Balances {...{now,levels,balances,go,level,xp,currentCoins,currentEnergy,day}}/>
    {celebrate && !dismissed && <div className="sl-home-reward" data-refund={refund>0} data-level={!!changes?.levelUp}>
      {promoted?<StageBadge id={now.stage}/>:bonus?<GoalFigure model={model} result={now}/>:<span className="sl-home-star" aria-hidden="true">★</span>}
      <div role="status">
        {promoted&&<><strong>Välkommen till {stageNames[now.stage]}, {nickname}!</strong>
          <span className="slc-prize">★ Ny lagjacka i Avatarstudion · Ombyte</span></>}
        {latest&&<div className="gr-celebrate">
          <strong>{delta.goalCount?'Du klarade '+(delta.goalCount===1?'ditt mål':delta.goalCount+' mål'):goalKinds[latest.kind].label}, {nickname}!</strong>
          {title&&<span>{title}</span>}
          <button type="button" onClick={()=>go('goals')}>Mina verkliga mål →</button>
        </div>}
        {refund>0 ? <>
          <strong>Simbutiken · +{number(refund)} mynt</strong>
          <span>Du har fått tillbaka mellanskillnaden för dina tidigare köp och behåller all utrustning. Tack för att du testar, {nickname}!</span>
          {changes?.levelUp && <strong>Nivå {now.level}! Bra jobbat!</strong>}
        </> : <>
          {!promoted&&(!latest||changes?.levelUp)&&<strong>{first?'Välkommen':changes.levelUp?'Nivå '+now.level+'! Bra jobbat':'Bra jobbat'}, {nickname}!</strong>}
          {first && !latest && <span>{recordId?'Här ser du vad du har med dig från Simkoll.':'Här ser du exempelveckans saldon.'}</span>}
        </>}
        {levelBonus.length>0&&<span className="sl-level-prize">
          <span>{first?'Nivåbonusar hittills':changes.levelThrough>1?'Bonus för '+changes.levelThrough+' nivåer':'Nivåbonus'}</span>
          {levelBonus.map(text=><b key={text}>{text}</b>)}
        </span>}
        {highlights.map(text=><span key={text}>{text}</span>)}
      </div>
      <button type="button" aria-label="Stäng gratulationen" onClick={()=>dismiss(true)}>×</button>
    </div>}
  </>
}

function Balances({now,levels,balances,go,level=now?.level,xp=now?.xp,currentCoins,currentEnergy,day}){
  const stage=levelAt(xp||0,levels)
  const energy=balances?.energy
  const today=day&&balances?.energyDay===day?balances.energyToday:null
  const daily=today==null?'':today?'+'+today+' idag':'Ingen dagsenergi'
  return <div className="sl-home-stats">
    <button className="sl-home-progress" type="button" onClick={()=>go('progress')}
      aria-label={now?'Min utveckling, avatarnivå '+now.level+', '+number(now.xp)+' XP, '+levelAt(now.xp,levels).remaining+' XP till nästa nivå':'Min utveckling'}>
      <Crest level={level??'–'}/>
      <span>
        <span className="sl-home-line"><strong>Avatarnivå {level??'–'} <span>{now?.rank}</span></strong><b>{number(xp)} XP</b></span>
        <span className="sl-home-meter"><i style={{width:stage.percent+'%'}}/></span>
        <span className="sl-home-line"><small>Min utveckling ›</small>{now && <small>{stage.remaining} XP till nivå {level+1}</small>}</span>
      </span>
    </button>
    <button type="button" className="sl-home-coins" onClick={()=>go('shop')}
      aria-label={'Simbutiken, '+number(balances?.coins)+' mynt'}>
      <i aria-hidden="true">≈</i>
      <span><small>Mynt</small><strong>{number(currentCoins)}</strong></span>
    </button>
    <button type="button" className="sl-home-energy" onClick={()=>go('center')}
      aria-label={'Träningscenter, '+number(energy)+' energi att använda i alla övningar'+(daily?', '+(today?today+' i dagsenergi idag':daily):'')}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 1 3 14h7l-1 9 12-14h-8z"/></svg>
      <span><small>Energi</small><strong>{number(currentEnergy)}</strong>
        {daily&&<small className="sl-energy-today">{daily}</small>}</span>
      <span className="sl-home-areas"><span>Pass i veckan <b>{number(balances?.earned)}</b></span>
        <span>Sparat inkl. bonus <b>{number(balances?.reserve)}</b></span></span>
    </button>
  </div>
}

export default function HomeOverview({progress,recordId,...props}){
  const {now,data,levels,loading,error,refresh}=progress
  const balances=data?.balances
  return <section className="sl-home-overview" aria-label="Mina framsteg">
    {now && balances ? <Rewards key={[recordId,balances.levelRewards?.through,balances.points,balances.gifts,balances.prizeCoins,balances.shopRefund,balances.welcomeEnergy,balances.dailyEnergy,balances.weeklyEnergy,now.training,now.xp,data.goals?.steps,data.goals?.count].join('/')}
      {...props} day={progress.day} levels={levels} goals={data.goals} recordId={recordId} now={now} balances={balances}/> : <Balances levels={levels} now={now} go={props.go}/>}
    {!loading && data?.energyUnavailable && !error && <div className="sl-home-error" role="status">
      Dina energibonusar kunde inte hämtas.<button type="button" onClick={refresh}>Försök igen</button>
    </div>}
    {!loading && (error || (now&&!balances)) && <div className="sl-home-error" role="alert">
      {error || 'Kunde inte hämta dina saldon.'} {balances && 'Senast hämtade värden visas.'}
      <button type="button" onClick={refresh}>Försök igen</button>
    </div>}
  </section>
}
