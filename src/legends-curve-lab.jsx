import React,{useId,useMemo,useState} from 'react'
import { initial,presets,strokeName } from '../shared/legends-player.js'
import { curveAnchors,defaultSpecial,parts,savedSeconds,specialRules,speedDefaults,strokes } from '../shared/legends-special.js'
import { kmTime,trainingTime } from '../shared/legends-km-engine.js'
import { careerProgress } from './legends-graphics/development.js'
import StrokeIcon from './legends-stroke-icon.jsx'
import { Projection } from './legends-speed-panel.jsx'
import { CourseFields } from './legends-goal-picker.jsx'
import { useLevelRules } from './legends-studio-context.js'
import './legends-curve-lab.css'

// Use the same race clock as the player's comparison, holding all ordinary
// skills at their starting values to isolate changes to the draft curve.
function sample(stroke,curve){
  const model={...initial,...presets[1],raceClass:'Herr',favoriteStroke:stroke}
  const progress=careerProgress({},{strokeCurve:curve})
  return Array.from({length:50},(_,i)=>{
    const special={[stroke]:Object.fromEntries(parts.map(id=>[id,i*100/parts.length]))}
    return trainingTime(stroke,50,25,model,{...progress,special})
  })
}

function Plot({draft,live,level}){
  const id=useId()
  const top=Math.max(4,Math.ceil(Math.max(draft.at(-1).saved,live.at(-1).saved)/400)*4)
  const x=i=>42+i*444/49,y=n=>158-n*1.44/top
  const path=series=>'M'+series.map(({saved},i)=>x(i)+','+y(saved)).join(' L')
  const selected=level-1
  return <svg className="sl-curve-plot" viewBox="0 0 506 189" role="img"
    aria-label={'Tidsvinst i sekunder från nivå 1 till 50. På nivå '+level+' ger förslaget '+savedSeconds(draft[selected].saved)+' och nuvarande regler '+savedSeconds(live[selected].saved)+'.'}>
    <defs>
      <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#44ffde" stopOpacity=".33"/><stop offset="1" stopColor="#33bafa" stopOpacity=".04"/>
      </linearGradient>
    </defs>
    {[0,1,2,3,4].map(t=><g key={t}>
      <text x="34" y={y(t*top*25)+5} textAnchor="end">{t*top/4} s</text>
      <path d={'M42 '+y(t*top*25)+'h444'} stroke="#9cdaf533" strokeDasharray={t?'4 5':undefined}/>
    </g>)}
    <path d={path(draft)+'L486 158H36Z'} fill={'url(#'+id+')'}/>
    <path d={path(live)} fill="none" stroke="#ffd277" strokeWidth="2.5" strokeDasharray="5 6"/>
    <path d={path(draft)} fill="none" stroke="#64ffe1" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round"/>
    <line x1={x(selected)} x2={x(selected)} y1={y(draft[selected].saved)} y2="158" stroke="#70ffe5" strokeDasharray="4 4"/>
    {curveAnchors.map(([n])=><g key={n}>
      <circle cx={x(n-1)} cy={y(draft[n-1].saved)} r={level===n?6:3.5} fill={level===n?'white':'#0b3452'} stroke="#64ffe1" strokeWidth="2.5"/>
      <text x={x(n-1)} y="181" textAnchor="middle" fill={level===n?'#74ffe5':undefined}>{n}</text>
    </g>)}
  </svg>
}

export default function CurveLab({rules,live,edit,busy}){
  const {curve}=rules
  const levels=useLevelRules()
  const [category,change]=useState('Dam')
  const [course,setCourse]=useState({stroke:'breaststroke',distance:50,pool:25})
  const {stroke,pool,distance}=course
  const context=useMemo(()=>({data:{},model:{...initial,...presets[category==='Dam'?0:1],raceClass:category,favoriteStroke:stroke},
    pool,event:{stroke,distance},rules:specialRules(rules),levels}),[rules,stroke,distance,pool,category,levels])
  const [level,choose]=useState(10)
  const draft=useMemo(()=>sample(stroke,curve),[stroke,curve])
  const published=useMemo(()=>sample(stroke,live),[stroke,live])
  const {baseline,current,saved}=draft[level-1]
  function control(key,label,min,max,hint){
    return <label className="sl-curve-control">
      <span>{label}<b>{curve[key]} %</b></span>
      <input type="range" min={min} max={max} value={curve[key]} aria-label={label} aria-valuetext={curve[key]+' %'}
        onChange={e=>edit({...curve,[key]:+e.target.value},key)} disabled={busy}/>
      <small>{hint}</small>
    </label>
  }
  return <section className="bal-panel sl-curve" aria-label="Utvecklingskurva">
    <div className="bal-head"><h3>Utvecklingskurva</h3><span>50 m · 25 m bassäng</span></div>
    <div className="sl-curve-tabs" role="group" aria-label="Välj simsätt för tidsvinst">
      {strokes.map(id=><button type="button" key={id} aria-pressed={id===stroke} onClick={()=>setCourse({...course,stroke:id,distance:id===stroke?distance:Math.min(distance,200)})}>
        <StrokeIcon stroke={id}/><span>{strokeName(id)}</span><b>{curve[id]} %</b>
      </button>)}
    </div>
    <div className="sl-curve-layout">
      <div className="sl-curve-settings">
        {control('pace','Utvecklingstakt',50,150,'Gäller alla simsätt. Högre takt ger tidigare effekt av samma antal Gainz. Nivåerna och XP är oförändrade.')}
        {control(stroke,'Tidsvinst i '+strokeName(stroke).toLowerCase(),0,125,'Gäller bara valt simsätt. 100 % ger grundkurvan. Vid 0 % ger träningen ingen extra fart.')}
        <button type="button" disabled={busy||(curve.pace===100&&curve[stroke]===100)}
          onClick={()=>edit({...curve,pace:defaultSpecial.curve.pace,[stroke]:defaultSpecial.curve[stroke]})}>Återställ takt och {strokeName(stroke).toLowerCase()}</button>
      </div>
      <div className="sl-curve-results">
        <div className="sl-curve-summary" aria-live="polite">
          <div><small>Nivå {level} · {((level-1)*100).toLocaleString('sv-SE')} Gainz</small>
            <strong>{kmTime(baseline)} → {kmTime(current)}</strong></div>
          <div><small>Tidsvinst</small><strong>{savedSeconds(saved)}</strong></div>
        </div>
        <Plot draft={draft} live={published} level={level}/>
        <div className="sl-curve-key">
          <span>Ditt förslag · {savedSeconds(saved)}</span>
          <span>I spelet · {savedSeconds(published[level-1].saved)}</span>
        </div>
        <div className="sl-curve-levels" role="group" aria-label="Jämför nivåer">
          {curveAnchors.slice(1).map(([n])=><button key={n} type="button" aria-pressed={level===n} onClick={()=>choose(n)}>
            Nivå {n}<b>{savedSeconds(draft[n-1].saved)}</b>
          </button>)}
        </div>
      </div>
    </div>
    <p>Exemplet visar en ny avatar med {strokeName(stroke).toLowerCase()} som favorit och jämnt fördelade Gainz i fem moment. Efter nivå 50 fortsätter vinsten att växa allt långsammare. Nya lopp följer den publicerade kurvan även för tidigare intjänade Gainz. Sparade PB ligger kvar.</p>
    <div className="bal-head sf-studio-title"><h3>Fart och mål</h3>
      <select aria-label="Klass för prognos" value={category} onChange={e=>change(e.target.value)}>
        <option value="Dam">Tjejer</option><option value="Herr">Killar</option>
      </select>
    </div>
    <div className="sl-curve-layout">
      <div className="sl-curve-settings">
        {Object.entries({focus:'Fokus på ett simsätt',gym:'Gym',land:'Landträning',transfer:'Överföring till andra simsätt'}).map(([id,label])=>
          <label key={id} className="sl-curve-control"><span>{label}<b>{curve.speed[id]} %</b></span>
            <input type="range" min="0" max={id==='transfer'?25:200} step="1" value={curve.speed[id]} disabled={busy}
              aria-label={label} aria-valuetext={curve.speed[id]+' %'} onChange={e=>edit({...curve,speed:{...curve.speed,[id]:+e.target.value}},id)}/>
          </label>)}
        <small>Reglagen styr extra fart utöver grundträningen. Överföring hjälper andra simsätt utan att flytta Gainz. Gym och land ger mest på sprint.</small>
        <button type="button" disabled={busy} onClick={()=>edit({...curve,speed:speedDefaults})}>Återställ fartbonusar</button>
      </div>
      <div className="sl-curve-results">
        <CourseFields course={course} change={setCourse}/>
        <Projection context={context} stage="youth" studio/>
      </div>
    </div>
    <p>Ny avatar · {distance} m {strokeName(stroke).toLowerCase()} i {pool} m bassäng. Jämför tiderna med klubbens publicerade rekord. Saknade tider kan läggas in i Rekordcentralen.</p>
  </section>
}
