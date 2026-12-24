import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import Cabinet from './legends-tour-cabinet.jsx'
import { gameXp } from './legends-graphics/development.js'
import { calendarPhase, coinsLeft, shortDate, tourHeadline } from '../shared/legends-tour-season.js'
import { classes, maxStarts, meetById, programme, tourMeets } from '../shared/legends-tour.js'
import { eventLabel, eventCode, kmTime } from '../shared/legends-km-engine.js'
import { strokeName } from '../shared/legends-player.js'
import TourMap from './legends-tour-map.jsx'
import './legends-tour.css'

const months=['Dec','Jan','Feb','Mar']
const monthOf=m=>Number(m.start.slice(5,7))%12
const day=text=>Number(text.slice(-2))
const dates=m=>day(m.start)+(m.start===m.end?'':'–'+day(m.end))+' '+months[monthOf(m)].toLowerCase()
const styleFor=m=>({'--venue':'url(/swim-tour/'+m.venue+'.jpg)'})
const indexFor=m=>[m.city,m.name].join(' ').toLocaleLowerCase('sv-SE')
const statusText={Registred:'Registrerad','Sanction confirmed':'Sanktionerad','Federation weekend':'Förbundshelg'}
const scopeText={District:'Distrikt',National:'Nationell',International:'Internationell'}

function Stamp({meet}){
  return <div className="tour-stamp"><span>{dates(meet)} · {meet.city}</span>
    <h3>{meet.name}</h3>
    <div><b>{meet.pool} m{meet.assumed?' i spelet':''}</b><b>{meet.level}/4 · {classes[meet.level-1]}</b></div></div>
}

function Finishes({rows}){
  if(!rows.length)return null
  return <div className="tour-results">
    {rows.map(r=><div key={eventCode(r)}>
      <b>{r.place}.</b><span>{eventLabel(r)}</span><strong>{kmTime(r.total)}</strong>
    </div>)}
  </div>
}

function Trip({stage,setStage,meet,pending,start,rows,busy}){
  const flying=stage==='flight'
  useEffect(()=>{
    if(!flying)return
    const id=setTimeout(()=>setStage('arrived'),2700)
    return ()=>clearTimeout(id)
  },[flying,setStage])
  return <div className="tour-trip" style={styleFor(meet)}>
    <div className="tour-route">
      <TourMap city={meet.city} flying={flying}/>
      <div>
        <span className="pb-eyebrow">{flying?'På väg från Sundsvall':meet.city==='Sundsvall'?'På hemmaplan':'På plats'}</span>
        <h2>{meet.city==='Ort saknas'?'Tävlingshallen':meet.city}</h2>
        <p>{meet.name} · {meet.pool} m</p>
        {flying?<button type="button" onClick={()=>setStage('arrived')}>Hoppa över resan →</button>:<>
          <Finishes rows={rows}/>
          {pending.map((e,i)=><button type="button" key={eventCode(e)} className={i===0?'sc-primary':''} disabled={busy}
            onClick={()=>start(meet,e)}>Simma {eventLabel(e)} →</button>)}
          {!pending.length&&<p role="status">Alla valda lopp är klara! Du hittar tiderna i Mina PB.</p>}
          <button type="button" disabled={busy} onClick={()=>setStage('choose')}>← Till kalendern</button>
        </>}
      </div>
    </div>
  </div>
}

export default function Tour(props){
  const {book,tour,panel}=props
  const [tab,go]=useState(panel||'calendar')
  const [season,setSeason]=useState('')
  return <>
    <nav className="tour-tabs" aria-label="Sverigetouren">
      {Object.entries({calendar:'Kalender',medals:'Prisskåp',career:'Karriär',goals:'Säsongsmål'}).map(([id,label])=>
        <button type="button" key={id} disabled={props.busy} aria-pressed={tab===id} onClick={()=>go(id)}>{label}</button>)}
    </nav>
    {tour.temporary&&<small role="status">Testet sparas bara medan spelet är öppet.</small>}
    <div hidden={tab!=='calendar'}><Calendar {...props} ledger={book.ledger||{}}/></div>
    {tab!=='calendar'&&<Cabinet key={tab} {...props} {...{tab,go,season,setSeason}}/>}
  </>
}

function Calendar({ledger,start,busy,player,tour,test,request,initialMeet}){
  const {today,plans,config,log}=tour
  const [first]=useState(()=>meetById(initialMeet)||meetById(tourHeadline(ledger,plans,today,config).meetId)||tourMeets.at(-1))
  const [month,changeMonth]=useState(monthOf(first))
  const [query,search]=useState('')
  const [level,filter]=useState(0)
  const [selected,select]=useState(first.id)
  const [stage,setStage]=useState('choose')
  const [choices,setChoices]=useState([])
  const root=useRef(null),list=useRef(null)
  const all=Object.values(ledger).flat()
  const visible=tourMeets.filter(m=>(month===-1||monthOf(m)===month)&&(!level||m.level===level)&&
    indexFor(m).includes(query.trim().toLocaleLowerCase('sv-SE')))
  const meet=visible.find(m=>m.id===selected)||visible[0]
  const rows=ledger[meet?.id]||[]
  const events=meet?programme(meet):[]
  const done=e=>rows.some(r=>eventCode(r)===eventCode(e))
  const pending=choices.filter(e=>!done(e))
  const phase=meet&&calendarPhase(meet,today,config)
  const saved=plans[meet?.id]?.events||[]
  const dirty=pending.length!==saved.length||pending.some(e=>!saved.includes(eventCode(e)))
  const full=pending.length+rows.length>=maxStarts
  const away=meet&&meet.city!=='Sundsvall'&&meet.city!=='Ort saknas'
  const toggle=e=>{
    const chosen=pending.some(item=>eventCode(item)===eventCode(e))
    setChoices(chosen?pending.filter(item=>eventCode(item)!==eventCode(e)):[...pending,e])
  }
  useLayoutEffect(()=>{
    if(list.current)list.current.scrollTop=0
  },[month,level,query])
  useLayoutEffect(()=>{
    setChoices(events.filter(e=>saved.includes(eventCode(e))))
  },[meet?.id,saved.join(',')])
  useLayoutEffect(()=>{if(!phase?.canRace)setStage('choose')},[phase?.canRace])
  useLayoutEffect(()=>{
    if(root.current.getBoundingClientRect().top<0)root.current.scrollIntoView({block:'start'})
    if(stage==='choose')list.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  },[stage])
  function travel(){
    setStage(away&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches?'flight':'arrived')
  }
  return <section className="tour" ref={root}>
    {stage!=='choose'&&phase?.canRace?<Trip {...{stage,setStage,meet,rows,pending,start,busy}}/>:<>
      <header><div><span className="pb-eyebrow">Sverigetouren · {shortDate(today)} {today.slice(0,4)}</span><h2>Tävlingskalender</h2></div>
        <div className="tour-totals"><b>{coinsLeft(log,today,config)} av {config.weeklyCoins} prismynt kvar i veckan</b><b>{all.length} lopp</b><b>+{all.reduce((a,r)=>a+r.coins,0)} mynt</b></div>
      </header>
      <div className="tour-layout">
        <aside>
          <div className="tour-months" role="group" aria-label="Månad">
            {['Alla',...months].map((name,i)=><button key={name} type="button" aria-pressed={i===month+1}
              onClick={()=>{if(i-1!==month){changeMonth(i-1);select(null)}}}>{name}</button>)}
          </div>
          <div className="tour-filter">
            <input aria-label="Sök tävling eller ort" type="search" value={query} placeholder="Sök tävling eller ort" onChange={e=>{
              search(e.target.value);select(null);if(e.target.value)changeMonth(-1)
            }}/>
            <select aria-label="Spelnivå" value={level} onChange={e=>{filter(Number(e.target.value));select(null)}}>
              {['Alla nivåer',...classes].map((s,i)=><option value={i} key={s}>{s}</option>)}
            </select>
          </div>
          <div className="tour-list" ref={list} role="group" aria-label="Tävlingar">
            {visible.map(m=><button type="button" key={m.id} aria-pressed={meet===m}
              onClick={()=>select(m.id)}>
              <time dateTime={m.start}>{dates(m)}</time>
              <span>{m.name}<small>{m.city} · {m.pool} m{m.assumed?' i spelet':''} · {calendarPhase(m,today,config).status}{plans[m.id]?' · Anmäld':''}</small></span>
              {ledger[m.id]?.length?<i>✓</i>:<i>›</i>}
            </button>)}
          </div>
          <small aria-live="polite">{visible.length} av {tourMeets.length} tävlingar</small>
        </aside>
        {meet?<article style={styleFor(meet)}>
          <div className="tour-venue"><Stamp meet={meet}/><TourMap city={meet.city}/></div>
          <div className="tour-info">
            <div className="tour-window" aria-live="polite">
              <strong>{phase.status}</strong>
              <span>Anmälan {shortDate(phase.opens)} · Lopp {shortDate(meet.start)} – {shortDate(phase.closes)}</span>
            </div>
            <div className="tour-benefit"><b>+{phase.rules.gainz} Gainz · +{gameXp(phase.rules.gainz)} XP</b><b>Guld ger upp till {phase.rules.prizes[meet.level-1][0]} mynt</b></div>
            <Finishes rows={rows}/>
            <div className="pb-between"><h3>{rows.length===maxStarts?'Tävlingen är klar':!phase.canPlan?'Tävlingsprogram':saved.length&&!dirty?'Dina anmälda grenar':'Välj dina grenar'}</h3>
              <strong aria-live="polite">{rows.length+pending.length} / {maxStarts}</strong></div>
            <div className="tour-events">
              {[...new Set(events.map(e=>e.stroke))].map(s=><div key={s}>
                <b>{strokeName(s)}</b>
                <div>{events.filter(e=>e.stroke===s).map(e=>{
                  const key=eventCode(e),picked=pending.some(c=>eventCode(c)===key)
                  return <button type="button" key={key} aria-label={eventLabel(e)} aria-pressed={picked}
                    disabled={busy||(phase.canPlan&&rows.length<maxStarts&&(done(e)||(!picked&&full)))} onClick={()=>phase.canPlan&&rows.length<maxStarts?toggle(e):test(meet,e)}>
                    {done(e)?'✓ ':''}{e.distance} m</button>
                })}</div>
              </div>)}
            </div>
            {phase.canPlan&&rows.length<maxStarts?<div className="tour-register">
              {dirty||!saved.length?<button type="button" className="sc-primary" disabled={busy||!dirty}
                onClick={()=>request({action:'trial-plan',meetId:meet.id,events:pending.map(eventCode)})}>
                {saved.length?(pending.length?'Spara ändringar':'Ta bort anmälan'):'Anmäl i spelet'}</button>
                :phase.canRace?<button type="button" className="sc-primary" onClick={travel} disabled={busy}>
                  {away?'Res till '+meet.city:meet.city==='Sundsvall'?'Tävla på hemmaplan':'Till simhallen'} →</button>
                  :<b role="status">✓ Anmäld · Första start {shortDate(meet.start)}</b>}
              {saved.length>0&&<button type="button" disabled={busy} onClick={()=>setChoices(dirty?events.filter(e=>saved.includes(eventCode(e))):[])}>{dirty?'Ångra':'Avanmäl'}</button>}
            </div>:<small>Tryck på en gren för ett fritt testlopp. Det påverkar bara Mina PB.</small>}
            {phase.canPlan&&pending.length>0&&<div className="tour-prep">
              <b>Inför loppet</b>
              <small>{pending.some(e=>e.distance>=200)?'Håll jämn fart och jämför dina längder.':pending.some(e=>e.distance>meet.pool)?'Öva på att tajma vändningen när signalen blir grön.':'Testa din reaktion vid startsignalen.'}</small>
              {pending.map(e=><button type="button" key={eventCode(e)} disabled={busy} onClick={()=>test(meet,e)}>Provsimma {eventLabel(e)} →</button>)}
            </div>}
            <small>Speltävling för {player.nickname} · Ingen riktig anmälan</small>
            <details><summary>Om tävlingen och priserna</summary>
              <p>Enligt listan · {scopeText[meet.scope]} · {statusText[meet.status]} · {meet.ages}.</p>
              <p>Grenarna, hallen och motståndet är skapade för spelet. Vi uppskattar nivån från tävlingens namn, typ och målgrupp. Alla nivåer är öppna.</p>
              {meet.assumed&&<p>Bassänglängden saknas i listan. Spelet använder {meet.pool} m.</p>}
              <p>Varje gren kan simmas en gång här. Varje målgång ger {phase.rules.gainz} Gainz och {gameXp(phase.rules.gainz)} XP. Guld, silver och brons ger {phase.rules.prizes[meet.level-1].join(', ').replace(/, (\d+)$/,' respektive $1')} spelmynt. Du kan få högst {config.weeklyCoins} prismynt per vecka, måndag till söndag. Resan är gratis. Du kan stå över utan att förlora något.</p>
            </details>
          </div>
        </article>:<div className="pb-empty"><h3>Ingen träff</h3><button type="button" onClick={()=>{search('');filter(0);changeMonth(-1)}}>Visa alla tävlingar</button></div>}
      </div>
    </>}
  </section>
}
