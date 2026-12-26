import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import Cabinet from './legends-tour-cabinet.jsx'
import { lookupRecord } from './legends-arena/records.js'
import { recordsFor,trialKey } from '../shared/legends-trials.js'
import { stageNames } from '../shared/legends-levels.js'
import { seniorLimit,raceWeek, feeFor, raceBand, distancesByBand } from '../shared/legends-competition.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { calendarPhase, coinsLeft, shortDate, tourHeadline } from '../shared/legends-tour-season.js'
import { classes, maxStarts, meetById, programme, tourMeets } from '../shared/legends-tour.js'
import { eventLabel, eventCode, kmTime } from '../shared/legends-km-engine.js'
import { playerCategory,strokeName } from '../shared/legends-player.js'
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
      <b>{r.place}.</b><span>{eventLabel(r)}{r.simulated&&' · Simulerat'}</span><strong>{kmTime(r.total)}</strong>
    </div>)}
  </div>
}

function Trip({career,book,player,changes,stage,setStage,meet,pending,start,rows,busy,price,energy,week}){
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
          {pending.length>0&&<b>{week.left?'⚡ '+energy+' energi · '+week.left+' belönade lopp kvar':'Veckans belöningar är klara. Du kan tävla gratis om tider och medaljer.'}</b>}
          {pending.map(e=>{
            const {energy:cost,gainz,xp}=price(e)
            const low=cost>energy
            const key=trialKey(meet.pool,e)
            const qualified=career?.stage==='junior'&&recordsFor(book,key).best?.total<=seniorLimit(
              lookupRecord(key,playerCategory(player.model),'SR',changes)?.total,career.career.qualify)
            return <div key={eventCode(e)} className="tw-start">
              <strong>{eventLabel(e)}{career&&' · '+stageNames[career.stage]}</strong>
              {qualified&&<b>★ Kvalad för både junior- och seniorrekord</b>}
              <span>{cost?cost+' energi · +'+gainz+' Gainz · +'+xp+' XP':'Gratis · inga poäng eller mynt'}</span>
              <button type="button" className="sc-primary" disabled={busy||low}
                onClick={()=>start(meet,e,cost)}>{low?'Du saknar '+(cost-energy)+' energi':'Simma '+eventLabel(e)+' →'}</button>
            </div>
          })}
          {!!pending.length&&!!week.left&&<small>Energi dras i mål. Avbryter du kostar det ingenting.</small>}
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
  useEffect(()=>{if(props.cabinet)go('medals')},[props.cabinet])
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

function Calendar({career,book,changes,ledger,energy,start,busy,player,tour,test,request,initialMeet}){
  const {today,plans,config,log}=tour
  const week=raceWeek(ledger,today,config)
  const [openOnly,toggleOpen]=useState(false)
  const [first]=useState(()=>meetById(initialMeet)||meetById(tourHeadline(ledger,plans,today,config).meetId)||tourMeets.at(-1))
  const [month,changeMonth]=useState(monthOf(first))
  const [query,search]=useState('')
  const [level,filter]=useState(0)
  const [selected,select]=useState(first.id)
  const [stage,setStage]=useState('choose')
  const [choices,setChoices]=useState([])
  const root=useRef(null),list=useRef(null)
  const all=Object.values(ledger).flat()
  const visible=tourMeets.filter(m=>(openOnly?calendarPhase(m,today,config).canRace:month===-1||monthOf(m)===month)&&(!level||m.level===level)&&
    indexFor(m).includes(query.trim().toLocaleLowerCase('sv-SE')))
  const meet=visible.find(m=>m.id===selected)||visible[0]
  const rows=ledger[meet?.id]||[]
  const events=meet?programme(meet):[]
  const done=e=>rows.some(r=>eventCode(r)===eventCode(e))
  const pending=choices.filter(e=>!done(e))
  const phase=meet&&calendarPhase(meet,today,config)
  const price=e=>week.left?feeFor(phase.rules,e.distance):{energy:0,gainz:0,xp:0}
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
  },[month,level,query,openOnly])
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
    {stage!=='choose'&&phase?.canRace?<Trip {...{career,book,player,changes,stage,setStage,meet,rows,pending,start,busy,price,energy,week}}/>:<>
      <header><div><span className="pb-eyebrow">Sverigetouren · {shortDate(today)} {today.slice(0,4)}</span><h2>Tävlingskalender</h2></div>
        <div className="tour-totals"><b>{all.length} lopp</b><b>+{all.reduce((a,r)=>a+r.coins,0)} mynt</b></div>
      </header>
      <section className="tw-week" aria-label="Tävlingsveckan">
        <div><span className="pb-eyebrow">Tävlingsveckan</span><strong>{shortDate(week.monday)} – {shortDate(planningAddDays(week.monday,6))}</strong></div>
        <div><strong>{week.left} av {week.limit} belönade lopp kvar</strong>
          <div className="tw-meter">{Array.from({length:week.limit},(_,i)=><i key={i} data-used={i<week.count}/>)}</div></div>
        <div><strong>⚡ {energy} energi</strong><small>{week.bonusLeft} bonus-XP och {coinsLeft(log,today,config)} prismynt kvar</small></div>
        <button type="button" aria-pressed={openOnly} onClick={()=>{toggleOpen(!openOnly);select(null);search('');filter(0)}}>
          {openOnly?'Visa alla datum':'Öppet nu'} · {tourMeets.filter(m=>calendarPhase(m,today,config).canRace).length}</button>
      </section>
      <div className="tour-layout">
        <aside>
          <div className="tour-months" role="group" aria-label="Månad">
            {['Alla',...months].map((name,i)=><button key={name} type="button" aria-pressed={!openOnly&&i===month+1}
              onClick={()=>{toggleOpen(false);if(i-1!==month){changeMonth(i-1);select(null)}}}>{name}</button>)}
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
              <span>Anmälan {shortDate(phase.opens)} · Lopp {shortDate(phase.first)} – {shortDate(phase.closes)}</span>
            </div>
            {week.left?<div className="tw-fees">
              {[...new Set(events.map(e=>raceBand(e.distance)))].map(id=>{
                const f=price(events.find(e=>raceBand(e.distance)===id))
                return <div key={id}><b>{distancesByBand[id]}</b><span>⚡ {f.energy}</span><span>+{f.gainz} Gainz</span><span>+{f.xp} XP</span></div>
              })}
            </div>:<b className="tour-benefit">Veckans belöningar är klara. Tävla gratis om tider och medaljer.</b>}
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
                  :<b role="status">✓ Anmäld · Första start {shortDate(phase.first)}</b>}
              {saved.length>0&&<button type="button" disabled={busy} onClick={()=>setChoices(dirty?events.filter(e=>saved.includes(eventCode(e))):[])}>{dirty?'Ångra':'Avanmäl'}</button>}
            </div>:<small>Tryck på en gren för ett fritt testlopp. Det påverkar bara Mina PB.</small>}
            {phase.canPlan&&pending.length>0&&<div className="tour-prep">
              <b>Inför loppet · {pending.slice(0,week.left).reduce((sum,e)=>sum+price(e).energy,0)} energi i vald ordning</b>
              <small>{pending.some(e=>e.distance>=200)?'Håll jämn fart och jämför dina längder.':pending.some(e=>e.distance>meet.pool)?'Öva på att tajma vändningen när signalen blir grön.':'Testa din reaktion vid startsignalen.'}</small>
              {pending.map(e=><button type="button" key={eventCode(e)} disabled={busy} onClick={()=>test(meet,e)}>Provsimma {eventLabel(e)} →</button>)}
            </div>}
            <small>Speltävling för {player.nickname} · Ingen riktig anmälan</small>
            <details><summary>Om tävlingen och priserna</summary>
              <p>Enligt listan · {scopeText[meet.scope]} · {statusText[meet.status]} · {meet.ages}.</p>
              <p>Grenarna, hallen och motståndet är skapade för spelet. Vi uppskattar nivån från tävlingens namn, typ och målgrupp. Alla nivåer är öppna.</p>
              {meet.assumed&&<p>Bassänglängden saknas i listan. Spelet använder {meet.pool} m.</p>}
              <p>Varje gren kan simmas en gång här. Energi dras i mål när du simulerar loppet eller trycker vid start eller vändning. Veckans första {week.limit} sådana lopp ger Gainz och XP. Därefter kostar det inget. Guld, silver och brons ger upp till {phase.rules.prizes[meet.level-1].join(', ').replace(/, (\d+)$/,' respektive $1')} spelmynt. Första tid eller nytt PB kan ge bonus en gång per vecka, gren och bassäng. Passerar du flera rekordlinjer ger den högsta nivån bonus. Du kan få högst {config.weeklyCoins} prismynt per vecka, måndag till söndag. Resan är gratis. Du kan stå över utan att förlora något.</p>
            </details>
          </div>
        </article>:<div className="pb-empty"><h3>Ingen träff</h3><button type="button" onClick={()=>{search('');filter(0);changeMonth(-1)}}>Visa alla tävlingar</button></div>}
      </div>
    </>}
  </section>
}
