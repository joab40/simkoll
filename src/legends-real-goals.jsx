import React,{useEffect,useMemo,useState} from 'react'
import { defaultGoalRules,goalGear,goalKinds,wearGoalGear } from '../shared/legends-goal-rewards.js'
import { goalCap,goalLens } from '../shared/legends-player.js'
import { careerProgress } from './legends-graphics/development.js'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import { usePublished } from './legends-studio-context.js'
import { Cap,Sprite } from './legends-wardrobe.jsx'
import { GoggleIcon } from './legends-goggle-icon.jsx'
import './legends-real-goals.css'

const baseline=careerProgress()
const labels={planned:'Planerat',active:'Pågår',paused:'Pausat',complete:'Klart i Simkoll'}
const date=day=>new Date(day+'T12:00:00').toLocaleDateString('sv-SE',{day:'numeric',month:'short',year:'numeric'})
const extra=({xp,energy})=>[xp&&'+'+xp+' XP',energy&&'+'+energy+' energi'].filter(Boolean).join(' · ')
export const demoGoals={
  count:3,xp:170,energy:85,steps:5,
  items:[
    {id:1,title:'Hålla farten genom sista vändningen',status:'active'},
    {id:2,title:'Hitta rytmen i fjärilsim',status:'complete'},
    {id:3,title:'Planera veckan med min tränare',status:'complete'},
    {id:4,title:'Bli tryggare på startpallen',status:'complete'},
  ],
  awards:[
    {id:1,kind:'milestone',day:'2027-01-21'},{id:1,kind:'progress',day:'2027-01-19'},
    {id:2,kind:'goal_complete',day:'2027-01-12'},{id:3,kind:'goal_complete',day:'2026-12-19'},
    {id:4,kind:'goal_complete',day:'2026-12-06'},
  ].map(row=>({...row,...defaultGoalRules[row.kind]})),
}

export function GoalFigure({model,result=baseline}){
  const [playing,play]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const clock=useComparisonClock('cheer',playing)
  const {ref,artist,retry}=useComparisonFigure(clock,model,result)
  useEffect(()=>{
    if(playing&&artist){
      const id=setTimeout(()=>play(false),3050)
      return ()=>clearTimeout(id)
    }
  },[playing,artist])
  return <div className="gr-figure">
    <i aria-hidden="true">✦</i><i aria-hidden="true">✦</i><i aria-hidden="true">✦</i>
    <canvas ref={ref} aria-label="Din avatar firar" role="img"/>
    {artist===false&&<button type="button" onClick={retry}>Visa igen</button>}
  </div>
}

function GearIcon({at}){
  if(at===1)return <Cap id={goalCap}/>
  if(at===3)return <GoggleIcon id={goalLens}/>
  return <svg viewBox="0 0 110 86" fill="none" stroke="#010f28" strokeLinejoin="round" strokeWidth="2" aria-hidden="true">
    {at===5?<g transform="translate(4 1) rotate(7 53 40)">
      <path fill="#143a80" d="M37 5L46 3Q51 22 64 3L73 5Q67 15 75 29L69 45Q79 55 74 79L57 80L55 61L53 80L35 79Q31 58 41 45L35 29Q44 16 37 5Z"/>
      <path fill="#0c2252" stroke="none" d="M44 21L59 27L68 16L64 42L71 76H60L55 59L50 73L44 51L54 43Z"/>
      <path stroke="#64edea" d="M37 27L46 44L38 75M73 27L65 44L72 75"/>
      <path stroke="none" fill="#ffda54" d="M36 60L57 38L51 48L73 26L56 52L57 47Z M59 62L69 52L59 71Z M49 18L51 23L56 24L52 27L53 32L49 29L45 32L46 27L42 24L47 23Z"/>
    </g>:<g transform="rotate(-6 55 42)">
      <path fill="#103672" d="M39 10L42 3H68L71 10L90 18L104 69L90 75L76 35L79 81H31L34 35L20 75L6 69L20 18Z"/>
      <path fill="#081e42" stroke="none" d="M43 5H67L55 19Z M33 37L43 50L40 74L31 77Z M77 38L66 59L75 76Z"/>
      <path stroke="#ffda59" strokeWidth="3" d="M18 29L26 36L31 33M92 29L84 36L79 33M33 35L55 47L77 35M42 6L55 18L68 6M55 18V81"/>
      <path stroke="#5af8eb" d="M32 40L55 52L78 40M9 62L22 68M101 62L88 68"/>
      <path fill="#ffda59" stroke="none" d="M67 18L69 23L75 24L70 28L72 33L67 30L62 33L64 28L59 24L65 23Z"/>
    </g>}
  </svg>
}

export function GoalCollection({model,count,wear,busy,preview=false,result}){
  const [selection,select]=useState(null)
  const item=goalGear.find(g=>g.at===selection)||goalGear.filter(g=>g.at<=count).at(-1)||goalGear[0]
  const next=goalGear.find(g=>g.at>count)
  const look=useMemo(()=>wearGoalGear(model,item),[model,item])
  const active=item.on(model)&&(item.at!==5||(!model.design.clubTop&&!model.design.clubBottom&&model.suit===0))
  const [whole,showWhole]=useState(false)
  const head=item.at===1||item.at===3
  const locked=count<item.at
  return <div className="gr-showcase">
    <div className="gr-deck" data-close={head&&!whole}>
      {head&&!whole?<div className="gr-portrait"><Sprite model={look} view="face"/></div>:
        <GoalFigure key={item.at} model={look} result={result}/>}
      {head&&<button type="button" className="gr-zoom" onClick={()=>showWhole(!whole)}>{whole?'Närbild':'Helfigur'}</button>}
      <div className="gr-detail">
        <small>{item.type} · {item.at} mål</small>
        <strong>{item.name}</strong>
        {preview?<span>Förhandsvisning</span>:locked?<span>{item.at-count} mål kvar</span>:
          active?<span role="status">✓ På din avatar</span>:
          <button type="button" className="sc-primary" disabled={busy} onClick={()=>wear(look)}>{busy?'Sparar…':'Ta på & spara'}</button>}
      </div>
    </div>
    <div className="gr-shelf">
      <div className="gr-label">Exklusiv samling <span>{goalGear.filter(g=>count>=g.at).length} / 4</span></div>
      <h3>{next?'Nästa · '+(next.at-count)+' mål till '+next.name:'Hela samlingen är din!'}</h3>
      <div className="gr-track"><span style={{width:Math.min(100,count*100/(next?.at||10))+'%'}}/></div>
      <div className="gr-cards" role="group" aria-label="Prova målbelöningar">
        {goalGear.map(g=><button type="button" key={g.at} aria-pressed={g===item} onClick={()=>select(g.at)}>
          <span><GearIcon at={g.at}/></span>
          <strong>{g.name}</strong>
          <small>{g.at<=count?'✓ Upplåst':g.at+' mål'}</small>
        </button>)}
      </div>
      <p>Prova allt här. Varje bekräftat utvecklingsmål ger ett målmärke. Utrustningen går bara att låsa upp med märken och påverkar inte dina tider.</p>
    </div>
  </div>
}

export function GoalsLink({goals,onClick}){
  return <button type="button" className="gr-link" onClick={onClick}>
    <b aria-hidden="true">★</b> Mina verkliga mål <span>{goals?.count>0?goals.count+' ★ ':''}→</span>
  </button>
}

function MyGoals({data}){
  const [all,show]=useState(false)
  const rows=data.items.map(g=>({...g,events:data.awards.filter(a=>a.id===g.id)}))
  return <div className="gr-list">
    <h3>Mål i Simkoll</h3>
    <p>Bara du ser dina mål i spelet. Din tränare bekräftar framstegen i Simkoll.</p>
    {!rows.length&&<p>Lägg upp ditt första utvecklingsmål i Simkoll tillsammans med din tränare.</p>}
    {(all?rows:rows.slice(0,4)).map(g=>{
      const done=g.events.some(a=>a.kind==='goal_complete')
      return <details key={g.id}>
        <summary><b data-done={done}>{done?'★':'◎'}</b>
          <span>{g.title}<small>{done?'Målmärke intjänat':labels[g.status]}{!done&&g.date?' · '+date(g.date):''}</small></span>
        </summary>
        {g.events.length?g.events.map(a=><div key={a.kind} className="gr-log">
          <span>{goalKinds[a.kind].label}<small>{date(a.day)}</small></span>
          <strong>{a.historic?'Tidigare målmärke':extra(a)||'Bekräftat'}</strong>
        </div>):<p>Ingen bekräftad målbonus ännu. En ändrad målstatus ger ingen bonus i sig.</p>}
      </details>
    })}
    {rows.length>4&&<button type="button" onClick={()=>show(!all)}>{all?'Visa färre':'Visa alla '+rows.length+' mål'}</button>}
  </div>
}

export default function RealGoals({player,progress,back,demo,busy,wear,problem}){
  const rules=usePublished('goals')?.value||defaultGoalRules
  const {error,loading,refresh}=progress
  const data=demo?demoGoals:progress.data?.goals
  return <section className="gr-page" aria-label="Mina verkliga mål">
    <div className="sc-top">
      <button type="button" onClick={back} disabled={busy}>← Simhallen</button>
      {!demo&&<button type="button" disabled={loading||busy} onClick={refresh}>{loading?'Hämtar…':'Uppdatera ↻'}</button>}
    </div>
    <div className="gr-body">
      <div className="gr-header">
        <div><div className="gr-label">{demo?'Tränartest · Exempelmål':'Simkoll · Min utveckling'}</div><h2>Mina verkliga mål</h2></div>
        {data&&<div className="gr-totals" aria-label="Intjänat från mål">
          <strong>★ {data.count} {data.count===1?'målmärke':'målmärken'}</strong><b>+{data.xp} XP</b><b>+{data.energy} energi</b>
        </div>}
      </div>
      {error&&<p role="alert">{error}</p>}
      {data?.unavailable&&<p role="alert">Dina mål kunde inte hämtas. Du behåller dina belöningar. Prova att uppdatera.</p>}
      {!data&&loading&&<p role="status">Hämtar dina mål…</p>}
      {data&&<>
        <GoalCollection model={player.model} result={progress.display} count={data.count} wear={wear} busy={busy}/>
        {problem}
        <div className="gr-columns">
          {!data.unavailable&&<MyGoals data={data}/>}
          <div className="gr-list">
            <h3>Så får du målbonus</h3>
            <p>Varje steg kan ge extra XP och energi en gång per mål. Du behöver inte ta stegen i någon viss ordning.</p>
            {Object.entries(goalKinds).map(([id,k])=><div className="gr-log" key={id}>
              <span>{k.label}<small>{k.points} poäng i Min nivå → {k.points} mynt</small></span>
              <strong>{extra(rules[id])}{id==='goal_complete'?' ★':''}</strong>
            </div>)}
            <p>Äldre mål ger märken. XP och energi räknas från veckan du började spela. Du förlorar inget vid en paus.</p>
          </div>
        </div>
      </>}
    </div>
  </section>
}
