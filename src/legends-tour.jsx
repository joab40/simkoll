import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import { classes, gainzPerStart, maxStarts, prizes, programme, tourMeets } from '../shared/legends-tour.js'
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

export default function Tour({ledger,start,busy,player}){
  const [month,changeMonth]=useState(1)
  const [query,search]=useState('')
  const [level,filter]=useState(0)
  const [selected,select]=useState('v27-002')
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
    setChoices([])
  },[meet?.id])
  useLayoutEffect(()=>{
    if(root.current.getBoundingClientRect().top<0)root.current.scrollIntoView({block:'start'})
    if(stage==='choose')list.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  },[stage])
  function travel(){
    setStage(away&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches?'flight':'arrived')
  }
  return <section className="tour" ref={root}>
    {stage!=='choose'?<Trip {...{stage,setStage,meet,rows,pending,start,busy}}/>:<>
      <header><div><span className="pb-eyebrow">Sverigetouren · 2026 / 27</span><h2>Tävlingskalender</h2></div>
        <div className="tour-totals"><b>{all.length} lopp</b><b>+{all.reduce((a,r)=>a+r.coins,0)} mynt</b></div>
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
              <span>{m.name}<small>{m.city} · {m.pool} m{m.assumed?' i spelet':''} · Nivå {m.level}</small></span>
              {ledger[m.id]?.length?<i>✓</i>:<i>›</i>}
            </button>)}
          </div>
          <small aria-live="polite">{visible.length} av {tourMeets.length} tävlingar</small>
        </aside>
        {meet?<article style={styleFor(meet)}>
          <div className="tour-venue"><Stamp meet={meet}/><TourMap city={meet.city}/></div>
          <div className="tour-info">
            <div className="tour-benefit"><b>+{gainzPerStart} Gainz per lopp</b><b>Guld ger {prizes(meet.level)[0]} mynt</b></div>
            <Finishes rows={rows}/>
            <div className="pb-between"><h3>{rows.length===maxStarts?'Tävlingen är klar':'Välj dina grenar'}</h3>
              <strong aria-live="polite">{rows.length+pending.length} / {maxStarts}</strong></div>
            {rows.length<maxStarts&&<>
              <div className="tour-events">
                {[...new Set(events.map(e=>e.stroke))].map(s=><div key={s}>
                  <b>{strokeName(s)}</b>
                  <div>{events.filter(e=>e.stroke===s).map(e=>{
                    const key=eventCode(e),picked=pending.some(c=>eventCode(c)===key)
                    return <button type="button" key={key} aria-label={eventLabel(e)} aria-pressed={picked}
                      disabled={busy||done(e)||(!picked&&full)} onClick={()=>toggle(e)}>
                      {done(e)?'✓ ':''}{e.distance} m</button>
                  })}</div>
                </div>)}
              </div>
              <button type="button" className="sc-primary" onClick={travel} disabled={!pending.length||busy}>
                {away?'Res till '+meet.city:meet.city==='Sundsvall'?'Tävla på hemmaplan':'Till simhallen'} →</button>
            </>}
            <small>Speltävling för {player.nickname} · Ingen riktig anmälan</small>
            <details><summary>Om tävlingen och priserna</summary>
              <p>Enligt listan · {scopeText[meet.scope]} · {statusText[meet.status]} · {meet.ages}.</p>
              <p>Grenarna, hallen och motståndet är skapade för spelet. Vi uppskattar nivån från tävlingens namn, typ och målgrupp. Alla nivåer är öppna.</p>
              {meet.assumed&&<p>Bassänglängden saknas i listan. Spelet använder {meet.pool} m.</p>}
              <p>Varje gren kan simmas en gång här. Varje målgång ger 5 Gainz och 3 XP. Guld, silver och brons ger {prizes(meet.level).join(', ').replace(/, (\d+)$/,' respektive $1')} spelmynt. Resan är gratis.</p>
            </details>
          </div>
        </article>:<div className="pb-empty"><h3>Ingen träff</h3><button type="button" onClick={()=>{search('');filter(0);changeMonth(-1)}}>Visa alla tävlingar</button></div>}
      </div>
    </>}
  </section>
}
