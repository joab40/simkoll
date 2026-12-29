import { CareerPath } from './legends-journey.jsx'
import StrokeBars from './legends-stroke-bars.jsx'
import SpeedPanel from './legends-speed-panel.jsx'
import StartReview from './legends-start-review.jsx'
import { specialRules,strokeTotals } from '../shared/legends-special.js'
import { strokeSavings } from '../shared/legends-km-engine.js'
import { levelAt,defaultLevels } from '../shared/legends-levels.js'
import { useLevelRules,usePublished } from './legends-studio-context.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { careerProgress, disciplines, skills, trainingXp } from './legends-graphics/development.js'
import { useComparisonClock, useComparisonFigure } from './legends-comparison.js'
import { demoDevelopment, openDemoTraining, readDemoTraining } from './legends-demo.js'
import { useEnergyDay } from './legends-energy-day.js'
import { exercises, homeBalances } from '../shared/legends-training.js'
import { GoalsLink } from './legends-real-goals.jsx'
import { drills } from '../shared/legends-academy.js'
import './legends-progress.css'

const exerciseList=Object.entries({...exercises,...drills})

const origin=careerProgress()
const number=n=>n.toLocaleString('sv-SE')
const periods={week:'I veckan',month:'4 veckor',quarter:'12 veckor',start:'Från start'}
const labels={week:'Veckans start',month:'För 4 veckor sedan',quarter:'För 12 veckor sedan',start:'Vid start'}
const modes={strength:'M4 6v12m16-12v12M1 9v6m22-6v6M4 12h16M8 4v16m8-16v16',
  power:'M14 2L4 14h7l-1 8 10-13h-7z',
  endurance:'M12 21L3 12C-3 4 7 0 12 7c5-7 15-3 9 5ZM5 13h4l2-4 3 7 2-4h4',
  line:'M2 9q2-3 5 0t5 0 5 0 5 0M2 15q2-3 5 0t5 0 5 0 5 0',
  start:'M4 5l7 7-7 7m9-14 7 7-7 7',
  technique:'M21 12a9 9 0 1 1-9-9m4 9a4 4 0 1 1-4-4m0 4 9-9m-4 0v4h4',
  trend:'M3 18l6-6 4 4 8-10m-7 0h7v7',
  play:'M7 4v16l13-8Z',pause:'M8 5v14m8-14v14'}
function Icon({id}){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={modes[id]}/></svg>
}

// A read is independent of wardrobe saves, in-flight rounds and coin purchases.
// Discard stale reads on leave or reset. Refresh when returning from training.
export function useCareerProgress({screen,player,recordId,demo,demoKey,demoMemory,save,onRevoked,inRace}){
  const [history,setHistory]=useState(null)
  const [error,setError]=useState('')
  const [request,reload]=useState(0)
  const [loading,setLoading]=useState(false)
  const preference='simkoll-legends-fixed-'+recordId
  const [show,setShow]=useState(()=>{
    try{return localStorage.getItem(preference)!=='1'}catch{return true}
  })
  const gameId=player?.gameId
  const day=useEnergyDay(inRace)
  const visible=screen==='welcome'||screen==='home'||screen==='progress'||screen==='goals'||screen==='start'||screen==='relay'||screen==='trial'||screen==='tour'||screen==='records'
  // A shortcut can open a training game before home has loaded. Let the
  // centre settle the wallet there, and only read the missing career data.
  const needSkills=(screen==='special'||screen==='center'||screen==='academy'||screen==='replay')&&!history
  // Parent renders can recreate both callbacks without changing the account.
  const api=useRef()
  useEffect(()=>{api.current={save,onRevoked}},[save,onRevoked])
  useEffect(()=>{
    if(demo || (!visible&&!needSkills))return
    let current=true
    setLoading(true)
    setError('')
    api.current.save({action:'development',gameId,home:visible}).then(data=>{
      if(!current)return
      if(!data.development?.now)throw new Error()
      setHistory(data.development)
    }).catch(e=>{
      if(!current)return
      if(e.status===403 || e.status===409)setHistory(null)
      if(e.status===403)api.current.onRevoked?.()
      setError(e.status===409?'Spelet har ändrats. Öppna Swim Legends igen.':'Kunde inte hämta din utveckling.')
    }).finally(()=>{if(current)setLoading(false)})
    return ()=>{current=false}
  },[visible,needSkills,request,gameId,demo,recordId,day])
  const rules=usePublished('energy')?.value||defaultEnergyRules
  const published=useLevelRules()
  const levels=history?.levels||published
  const publishedCurve=specialRules(usePublished('special')?.value).curve
  const strokeCurve=history?.strokeCurve||publishedCurve
  const local=demo&&!!player&&visible
  useEffect(()=>{
    if(local)openDemoTraining(demoKey&&demoKey+'-training',demoMemory,rules,levels)
  },[local,demoKey,demoMemory,rules,levels,day])
  const data=useMemo(()=>demo
    ? demoDevelopment(player?.gainz,demoMemory?.current?.state??readDemoTraining(demoKey && demoKey+'-training')?.state,rules,levels)
    : history,[demo,demoKey,demoMemory,player,history,rules,levels,day])
  const now=useMemo(()=>data?careerProgress(data.now,{levels,strokeCurve}):null,[data,levels,strokeCurve])
  function played(center){
    // TrainingCenter returns confirmed lifetime totals after a round. Use
    // them immediately when the player opens the editor from the shop.
    if(!demo)setHistory(prev=>prev && {...prev,hunt:center.hunt??prev.hunt,raceWeek:center.raceWeek||prev.raceWeek,specialPrices:center.specialPrices||prev.specialPrices,strokeCurve:center.specialPrices?.curve||prev.strokeCurve,
      balances:homeBalances(center),now:{...prev.now,played:center.gainz,raceXp:center.raceXp,raceGainz:center.raceGainz,
        special:center.special,techniquePasses:center.techniquePasses,strokeGoals:center.strokeGoals,gearBonus:center.gearBonus,poolKickGainz:center.poolKickGainz,
        ambition:center.ambition,strokeRemainders:center.strokeRemainders}})
  }
  function toggle(){
    try{localStorage.setItem(preference,show?'1':'0')}catch{ /* Session only. */ }
    setShow(!show)
  }
  const daily=!data?.energyUnavailable&&data?.balances?.energyDay?(data.dailyRate??rules.daily):null
  return {data,day,daily,now,levels,show,toggle,error,loading,played,display:show && now?now:origin,refresh:()=>reload(n=>n+1)}
}

export function Crest({level}){
  return <span className="lp-crest" aria-hidden="true"><b>{level}</b></span>
}

function Swimmer({clock,model,result,label}){
  const {ref,artist,retry}=useComparisonFigure(clock,model,result)
  return <div className="lp-figure">
    <canvas ref={ref} role="img" aria-label={label}/>
    <strong>{label}</strong>
    {!artist && <div role="status">{artist===false?<button type="button" onClick={retry}>Försök igen</button>:'Hämtar…'}</div>}
  </div>
}
function Compare({player,show,now,previous,period,toggle}){
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const clock=useComparisonClock('idle',playing)
  return <div className="lp-compare">
    <div className="lp-deck">
      {show && <Swimmer clock={clock} model={player.model} result={previous} label={labels[period]}/>}
      <Swimmer clock={clock} model={player.model} result={show?now:origin} label={show?'Nu':'Min grundform'}/>
    </div>
    <div className="lp-controls">
      <button type="button" aria-label={playing?'Pausa rörelsen':'Spela rörelsen'} onClick={()=>setPlaying(!playing)}>
        <Icon id={playing?'pause':'play'}/>
      </button>
      <label><input type="checkbox" checked={show} onChange={toggle}/> Visa kroppens utveckling</label>
    </div>
  </div>
}

function Skills({now,previous,period}){
  const changed=now.scores.filter(s=>s.adjustment)
  return <div className="lp-skills">
    <div className="lp-heading"><h3>Egenskaper</h3><span>{periods[period]}</span></div>
    {now.scores.map(({id,label,value,progress,earned=progress},i)=>{
      const before=previous.scores[i].value
      const trained=Math.round(earned)
      const increased=earned>previous.scores[i].progress+1e-8 && trained<100
      return <div className="lp-stat" key={id} data-skill={id}>
        <Icon id={id}/><span>{label}</span>
        <div className="lp-track" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
          <div style={{width:value+'%'}}/><i style={{width:before+'%'}}/>
        </div>
        <b>{value}</b><small>{trained>before?'+'+(trained-before):increased?
          <span title="Närmare nästa poäng">↗<span className="lp-sr"> Närmare nästa poäng</span></span>:'–'}</small>
      </div>
    })}
    {changed.length>0&&<div>
      <p>Tränarens justeringar i spelet</p>
      <b>{changed.map(s=>s.label+' '+(s.adjustment>0?'+':'')+s.adjustment).join(' · ')}</b>
      <p>Förändringen längst till höger visar bara det du har tränat ihop.</p>
    </div>}
  </div>
}

function Training({now,previous,areas,period,train}){
  const earned=now.xp-previous.xp
  const playing=now.gainz-previous.gainz
  const share=playing?Math.min(earned,Math.round(trainingXp(now.training-previous.training))+now.goalXp-previous.goalXp):earned
  const activities=exerciseList.map(([id,item])=>({
    id,title:item.title,delta:(now.played[id]||0)-(previous.played[id]||0),
    focus:Object.values(skills).filter(s=>s.weights[id]).sort((a,b)=>b.weights[id]-a.weights[id])
      .slice(0,2).map(s=>s.label.toLowerCase()).join(' och '),
  })).filter(a=>a.delta>0).sort((a,b)=>b.delta-a.delta)
  const total=Object.values(now.points).reduce((a,b)=>a+b,0)
  const mix=Object.entries(now.points).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1])
  return <div className="lp-training">
    <div>
      <div className="lp-heading"><h3>{periods[period]}</h3><strong>+{number(earned)} XP</strong></div>
      <div className="lp-sources">
        <div><span>Simkoll</span><b>+{number(share)} XP</b></div>
        <div><span>Swim Legends</span><b>+{number(earned-share)} XP</b></div>
      </div>
      {playing?<details className="lp-exercises">
        <summary>{number(playing)} Gainz från spelet</summary>
        {activities.map(({id,title,delta,focus})=><div key={id}>
          <div className="lp-heading"><b>{title}</b><strong>+{number(delta)}</strong></div>
          <span>Utvecklar {focus}</span>
        </div>)}
      </details>:<p>Använd energi i träningscentret för att få Gainz och välja vad din avatar ska bli bättre på.</p>}
    </div>
    <div>
      <div className="lp-heading"><h3>Veckans pass</h3><span>Simkoll</span></div>
      {areas.swim.rest?<p>Vila / ledigt. Du behåller dina framsteg och kan använda sparad energi.</p>:
        Object.entries({swim:'Simning',strength:'Styrka',dryland:'Landträning'}).map(([id,title])=>{
          const {done,target,earned}=areas[id]
          return <div className="lp-session" key={id}>
            <span>{title}</span><b>{target?done+' av '+target:'Inget mål'}</b>
            <strong>{earned} <Icon id="power"/><span className="lp-sr">energi</span></strong>
          </div>
        })}
    </div>
    <div>
      <div className="lp-heading"><h3>Min träningsprofil</h3><span>Totalt</span></div>
      {total?<><div className="lp-mix">{mix.map(([id,n])=>
        <span key={id} data-area={id} style={{width:100*n/total+'%'}}/>)}</div>
        <div className="lp-legend">{mix.map(([id,n])=><span key={id} data-area={id}>
          {disciplines[id].label} {Math.round(100*n/total)} %</span>)}</div></>:
        <p>Registrera ett pass mot ditt veckomål för att komma igång.</p>}
      <button className="sc-primary" type="button" onClick={train}>Till träningscentret →</button>
    </div>
  </div>
}

function LevelPath({levels,stage,paid=1}){
  const {level,next,reward}=stage
  const last=levels.steps.length+1
  const prize=row=>[row.coins&&'+'+number(row.coins)+' mynt',row.energy&&'+'+number(row.energy)+' energi'].filter(Boolean).join(' · ')
  return <details className="lp-levels">
    <summary>
      <span>Nivå {level+1} <small>vid {number(next)} XP</small></span>
      <b>{paid>level?'Bonus redan hämtad':prize(reward)||'Se nivåerna'}</b>
    </summary>
    <div>
      {levels.steps.map((row,i)=><div key={i} data-next={level===i+1}>
        <strong>{i+2<=paid?'✓ ':''}Nivå {i+2}</strong>
        <span>{number(row.xp)} XP</span><b>{prize(row)||'–'}</b>
      </div>)}
      <div data-next={level>=last}>
        <strong>Från nivå {last+1}</strong>
        <span>+{number(levels.repeat.xp)} XP</span><b>{prize(levels.repeat)||'–'}</b>
      </div>
      <p>Du får varje nivåbonus en gång. Från nivå {last+1} behöver du ytterligare {number(levels.repeat.xp)} XP för varje ny nivå.{paid>level?' Du har redan fått bonus till och med nivå '+paid+'.':''}</p>
    </div>
  </details>
}

export default function MyProgress({player,progress,back,train,start,trainTurn,trainBreakout,demo,goals,special,session,advise}){
  const {bonus}=specialRules(usePublished('special')?.value).favorite
  const {data,now,levels=defaultLevels,show,toggle,loading,error,refresh}=progress
  const [choice,choose]=useState('start')
  const period=data?.[choice]?choice:'start'
  const previous=useMemo(()=>period==='start'?origin:careerProgress(data[period],{levels}),[period,data,levels])
  const next=now?.nextRank
  const stage=levelAt(now?.xp||0,levels)
  return <section className="lp-page" aria-label="Min utveckling">
    <div className="sc-top">
      <button type="button" onClick={back}>← Simhallen</button>
      <b>SWIM <em>LEGENDS</em></b>
    </div>
    <div className="lp-body" aria-busy={loading}>
      <div className="lp-heading">
        <h2>Min utveckling</h2>
        {!demo && <button type="button" className="sc-quiet" onClick={refresh} disabled={loading}>{loading?'Hämtar…':'Uppdatera ↻'}</button>}
      </div>
      {demo && <p>Tränartest med 16 exempelveckor. Lokala spelomgångar räknas till den här veckan.</p>}
      {error && <p role="alert">{error} {now?'Senast hämtade uppgifter visas.':''}</p>}
      {now && <>
        <div className="lp-hero">
          <div className="lp-person">
            <Crest level={now.level}/>
            <div><h3>{player.nickname}</h3><span>Nivå {now.level} · {now.rank}</span></div>
          </div>
          <div className="lp-xp">
            <div className="lp-heading"><span>{number(now.xp)} XP totalt</span><b>{number(stage.remaining)} XP till nivå {now.level+1}</b></div>
            <div className="lp-track"><div style={{width:stage.percent+'%'}}/></div>
            <small>{next?'Nästa titel · '+next[1]+' på nivå '+next[0]:'Du har nått den högsta titeln!'}</small>
          </div>
        </div>
        <LevelPath levels={levels} stage={stage} paid={data.balances?.levelRewards?.through}/>
        <GoalsLink goals={data.goals} onClick={goals}/>
        <SpeedPanel {...{player,progress,demo,session,advise}}/>
        <StrokeBars totals={strokeTotals(now.special)} savings={strokeSavings(player.model,now)} favorite={player.model.favoriteStroke} bonus={bonus} train={special}/>
        <div className="lp-period" role="group" aria-label="Jämför utveckling">
          {Object.entries(periods).map(([id,name])=><button type="button" key={id} disabled={id!=='start'&&!data[id]}
            aria-pressed={period===id} onClick={()=>choose(id)}>{name}</button>)}
        </div>
        {!now.xp && <p className="lp-start">{data.balances?.energy?
          'Du har '+number(data.balances.energy)+' energi. Välj en övning i Träningscenter för att få dina första XP.':data.areas.swim.rest?
          'Din grupp har ledigt. Du kan öva fritt i träningscentret.':
          'Registrera genomförda pass mot dina veckomål i Simkoll. Om simning är ditt enda mål ger ett av fyra simpass 25 energi och 10 XP.'}</p>}
        <div className="lp-grid">
          <Compare {...{player,show,now,previous,period,toggle}}/>
          <Skills {...{now,previous,period}}/>
        </div>
        <StartReview model={player.model} growth={progress.display?.growth} first={data.firstBlockStart} firstBack={data.firstBackStart}
          firstBreakouts={data.firstBreakouts} trainBreakout={trainBreakout}
          now={now} previous={previous} period={period} label={labels[period]} train={start} firstTurns={data.firstTurns} trainTurn={trainTurn}/>
        <CareerPath now={now} levels={levels} train={train}/>
        <Training {...{now,previous,period,areas:data.areas,train}}/>
        <details className="lp-info">
          <summary>Så fungerar min utveckling</summary>
          <p>Du får 0,4 XP per energi från genomförda pass och 0,6 XP per använd energi. Bekräftade utvecklingsmål kan också ge XP. Vi avrundar totalsumman. Extra Gainz från utrustning förbättrar dina egenskaper utan att ge extra XP.</p>
          <p>Dina aktiva mål väger lika och ger tillsammans högst 100 energi per vecka. Simpass utan känt fokus utvecklar sprint, distans och teknik lika mycket. Under en vilovecka kan du fortfarande få dagsenergi och veckobonusar.</p>
          <p>Jämförelsen använder din nuvarande avatar och utrustning. Vi räknar från måndagen i den valda veckan. En period blir valbar när det finns historik. Äldre Gainz utan datum ingår i totalsumman.</p>
          <p>En pil ↗ visar att du närmar dig nästa poäng. Öppna Gainz från spelet för att se vilka övningar du gjort. Upphopp ger till exempel explosivitet medan bålbalans förbättrar vattenläget.</p>
          <p>Utseendet är en speleffekt. Du kan stänga av den på den här enheten och behålla all utveckling.</p>
          <p>Träningsprofilen följer vad du övar på. Valet i Avatarstudion beskriver vad du gillar. Tjejer och killar får lika mycket XP och Gainz. Grundtiden beror på klass, gren och bassäng.</p>
        </details>
      </>}
    </div>
  </section>
}
