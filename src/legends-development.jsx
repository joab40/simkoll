import { useLevelRules } from './legends-studio-context.js'
import React, { useEffect, useMemo, useState } from 'react'
import { options } from '../shared/legends-player.js'
import { loadTeam } from './legends-wardrobe.jsx'
import { useComparisonClock, useComparisonFigure } from './legends-comparison.js'
import { order, Swimmers, SymbolIcon } from './legends-motion-ui.jsx'
import { Icon } from './legends-design.jsx'
import { clips } from './legends-graphics/animation/motion.js'
import { disciplines, monthsMax, plans, simulate } from './legends-graphics/development.js'
import './legends-development.css'

const baseline=simulate(plans.all.week,0)
const monthText=m=>m===0?'Start':m===1?'1 månad':m+' månader'
const sameWeek=(a,b)=>Object.keys(disciplines).every(key=>a[key]===b[key])
const planFor=week=>Object.values(plans).find(plan=>sameWeek(week,plan.week))?.label??'Egen'
const symbols={
  sprint:'M14 2L4 14H11L10 22L20 9H13Z',
  distance:'M2 8q2-3 5 0t5 0 5 0 5 0M2 13q2-3 5 0t5 0 5 0 5 0M2 18q2-3 5 0t5 0 5 0 5 0',
  technique:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12L21 3',
  gym:'M1 12H3M3 9V15M6 6V18M6 12H18M18 6V18M21 9V15M21 12H23',
  land:'M11 5a2 2 0 1 1 4 0 2 2 0 1 1-4 0M4 5L12 10L20 4M12 10L10 16L5 21M10 16L16 15L19 20',
  team:'M9 10a3 3 0 1 1 6 0 3 3 0 1 1-6 0M6 21a6 6 0 0 1 12 0H6M6 5a3 3 0 0 0 0 6M18 5a3 3 0 0 1 0 6M5 14Q1 14 1 19M19 14Q23 14 23 19',
  growth:'M3 18L9 12L13 16L21 6M14 6H21V13',
}
function Mark({id}){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={symbols[id]}/></svg>
}

// One playback clock drives every canvas, even when changing the training plan
// or scrubbing through months while paused.
function Figure({clock,model,result,label,active,plan}){
  const {ref,artist,retry}=useComparisonFigure(clock,model,result)
  const name=options.avatar[model.avatar]
  return <div className="dev-figure" data-current={active}>
    <canvas ref={ref} role="img" aria-label={name+' · '+(plan??label)}/>
    <div className="dev-tag"><b>{label}</b><span>{plan??result.rank} · Nivå {result.level}</span></div>
    {!artist && <div className="motion-loading" role="status">{artist===false?
      <button type="button" onClick={retry}>Ladda {name} igen</button>:'Hämtar '+name+'…'}</div>}
  </div>
}

function Stage({members,results,month,selected,team,weeks}){
  const [id,setId]=useState('idle')
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [slow,setSlow]=useState(false)
  const clock=useComparisonClock(id,playing,slow)
  return <>
    <div className="dev-deck" data-team={team} data-clip={id}>
      {team?order.map(i=><Figure key={i} clock={clock} model={members[i]} result={results[i]}
        label={options.avatar[i]} plan={planFor(weeks[i])} active={i===selected}/>):<>
        <Figure clock={clock} model={members[selected]} result={baseline} label="Vid start"/>
        <Figure clock={clock} model={members[selected]} result={results[selected]} active
          label={month?'Efter '+monthText(month):'Vid start'}/>
      </>}
    </div>
    <div className="dev-transport">
      <button type="button" onClick={()=>setPlaying(!playing)} aria-label={playing?'Pausa rörelsen':'Spela rörelsen'}>
        <SymbolIcon name={playing?'pause':'play'}/>
      </button>
      <select aria-label="Rörelse" value={id} onChange={e=>setId(e.target.value)}>
        {Object.entries(clips).map(([key,clip])=><option key={key} value={key}>{clip.title}</option>)}
      </select>
      <button type="button" aria-pressed={slow} onClick={()=>setSlow(!slow)}>Slowmotion</button>
    </div>
  </>
}

function Timeline({month,setMonth}){
  const [running,run]=useState(false)
  useEffect(()=>{
    if(!running)return
    if(month===monthsMax){run(false);return}
    const timer=setTimeout(()=>setMonth(month+1),540)
    return ()=>clearTimeout(timer)
  },[running,month,setMonth])
  function seek(value){run(false);setMonth(value)}
  return <div className="dev-time">
    <div className="dev-row">
      <h3>Karriär <strong>{monthText(month)}</strong></h3>
      <button type="button" onClick={()=>{
        if(!running)setMonth(0)
        run(!running)
      }}><SymbolIcon name={running?'pause':'play'}/>{running?'Stoppa':'Spela 24 mån'}</button>
    </div>
    <input type="range" min="0" max={monthsMax} value={month} aria-label="Karriärlängd" aria-valuetext={monthText(month)}
      style={{'--progress':100*month/monthsMax+'%'}} onChange={e=>seek(e.target.valueAsNumber)}/>
    <div className="dev-ticks">{[0,6,12,18,24].map(m=>
      <button type="button" key={m} aria-label={monthText(m)} onClick={()=>seek(m)}>{m?m+' mån':'Start'}</button>)}</div>
  </div>
}

function Sliders({effects,values,change}){
  return <div className="dev-sliders">{Object.entries(disciplines).map(([id,{label,area}])=>{
    const max=effects?150:area==='swim'?4:2
    const value=values[id]??100
    const text=effects?value+' %':value+' pass'
    return <label key={id} data-field={id}>
      <span><Mark id={id}/>{label}</span>
      <input type="range" min="0" max={max} step={effects?5:1} value={value}
        aria-label={effects?label+' · påverkan':label+' · pass per vecka'} aria-valuetext={text}
        style={{'--progress':100*value/max+'%'}} onChange={e=>change({...values,[id]:e.target.valueAsNumber})}/>
      <b>{effects?text:value}</b>
    </label>
  })}</div>
}

function Training({name,week,setWeek,team,copy,identical,grow,setGrow,effects,setEffects}){
  const count=Object.values(week).reduce((n,x)=>n+x,0)
  return <aside className="dev-training" aria-label="Träningsvecka">
    <div className="dev-row"><h3>{name}s vecka</h3><span>{count} pass</span></div>
    <div className="dev-presets" role="group" aria-label="Träningsupplägg">
      {Object.values(plans).map(plan=><button type="button" key={plan.label}
        aria-pressed={sameWeek(week,plan.week)}
        onClick={()=>setWeek(plan.week)}>{plan.label}</button>)}
    </div>
    <h4>Pass per vecka</h4>
    <Sliders values={week} change={setWeek}/>
    {team && <button className="dev-copy" type="button" disabled={identical} onClick={copy}>
      <Mark id="team"/>{identical?'Alla har samma vecka':'Kopiera veckan till alla'}</button>}
    <div className="dev-global">
      <h4>För alla fem</h4>
      <label className="dev-switch"><Mark id="growth"/> Väx på längden
        <input type="checkbox" checked={grow} onChange={e=>setGrow(e.target.checked)}/>
      </label>
      <details>
        <summary>Finjustera kroppsformen</summary>
        <p>Ändra hur mycket varje träningsform påverkar silhuetten. Egenskaper och nivå räknas som vanligt.</p>
        <Sliders effects values={effects} change={setEffects}/>
      </details>
      <details>
        <summary>Så räknar vi</summary>
        <p>Vi upprepar veckan fyra gånger per månad. Områden med pass räknas som aktiva mål och delar på 100 energi per vecka. Målen är fyra simpass, två gympass och två landpass. Simenergin fördelas mellan sprint, distans och teknik.</p>
        <p>En energipoäng ger en Gainz. Vi använder all energi utan utrustningsbonus. Träningspassen ger 40 % och spelet 60 % av karriärens XP. Nivåerna följer klubbens XP-kurva. Längdtillväxten planar ut och stannar under 13 %.</p>
      </details>
    </div>
  </aside>
}

function Progress({name,result}){
  const {scores,growth,gainz}=result
  return <section className="dev-progress" aria-label={'Egenskaper för '+name}>
    <div className="dev-row">
      <h3>{name}s utveckling</h3>
      <div><b>{gainz.toLocaleString('sv-SE')} Gainz</b><span>Längd +{Math.round(100*(growth.height-1))} %</span></div>
    </div>
    <div className="dev-skills">
      {scores.map(({id,label,value})=><div key={id}>
        <div className="dev-row">{label}<b>{value}</b></div>
        <meter min="0" max="100" value={value} aria-label={label}/>
      </div>)}
    </div>
  </section>
}

export default function DevelopmentStudio({accountId}){
  const [members]=useState(()=>loadTeam(accountId?'simkoll-legends-avatar-v1-'+accountId:null).members)
  const [selected,select]=useState(4)
  const [team,setTeam]=useState(false)
  const [month,setMonth]=useState(12)
  const [weeks,setWeeks]=useState(()=>members.map(()=>plans.all.week))
  const [grow,setGrow]=useState(true)
  const [effects,setEffects]=useState({})
  const levels=useLevelRules()
  const results=useMemo(()=>weeks.map(week=>simulate(week,month,{grow,effects,levels})),[weeks,month,grow,effects,levels])
  const week=weeks[selected],name=options.avatar[selected]
  const identical=weeks.every(w=>sameWeek(week,w))
  return <section className="leo motion-studio dev-studio" aria-label="Utvecklingsstudio">
    <div className="motion-top">
      <div className="motion-brand"><span>Swim Legends</span><h2>Utvecklingsstudio</h2></div>
      <div role="group" aria-label="Jämförelse">
        <button type="button" aria-pressed={!team} onClick={()=>setTeam(false)}><SymbolIcon name="compare"/>Före och efter</button>
        <button type="button" aria-pressed={team} onClick={()=>setTeam(true)}><Mark id="team"/>Alla fem</button>
      </div>
    </div>
    <Swimmers {...{members,selected,select}}/>
    <div className="dev-layout" data-team={team}>
      <div className="dev-preview">
        <Stage {...{members,results,month,selected,team,weeks}}/>
        <Timeline {...{month,setMonth}}/>
      </div>
      <Training {...{name,week,team,identical,grow,setGrow,effects,setEffects}}
        setWeek={v=>setWeeks(weeks.map((w,i)=>i===selected?v:w))}
        copy={()=>setWeeks(weeks.map(()=>week))}/>
    </div>
    <Progress name={name} result={results[selected]}/>
    <div className="dev-foot">
      <span>Simuleringen gäller bara spelavatarer. Inget sparas på simmarkonton.</span>
      <button type="button" onClick={()=>{setWeeks(members.map(()=>plans.all.week));setEffects({});setGrow(true)}}>
        <Icon name="reset"/>Återställ för alla
      </button>
    </div>
  </section>
}
