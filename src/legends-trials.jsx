import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import { eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { strokeName, wearOutfit } from '../shared/legends-player.js'
import { beginTrial, finishTrial, recordsFor, trialEvents, trialKey } from '../shared/legends-trials.js'
import { deferredPanel } from './deferred-panel.jsx'
import { Illustration } from './legends-illustration.jsx'
import './legends-trials.css'

const Arena=deferredPanel(()=>import('./legends-trial-arena.jsx'),'Laddar 3D-arenan…')
const Replay=deferredPanel(()=>import('./legends-arena.jsx'),'Öppnar reprisen…')
const difference=n=>(Math.abs(n)/100).toFixed(2).replace('.',',')
const when=date=>new Date(date+'T12:00:00').toLocaleDateString('sv-SE',{day:'numeric',month:'short',year:'numeric'})
const source=row=>(row.km?'KM':'Testlopp')+' · '+when(row.date)
const seconds=row=>row?kmTime(row.total):'–'
const pbLabel=(row,best)=>row.total===best.total?'★ PB':'+'+difference(row.total-best.total)

function localTrials(key,store,player,progress){
  if(!store.current){
    try{store.current=key&&JSON.parse(localStorage.getItem(key+'-records'))}catch{ /* Local session. */ }
    store.current??={tests:{}}
  }
  return body=>{
    const state=store.current
    const book={tests:state.tests,km:{}}
    if(body.action==='trial-open')return {book}
    if(body.action==='trial-start'){
      const active=beginTrial(body,player.model,progress,book,crypto.randomUUID(),Date.now())
      store.current={...state,active}
      return {active,km:{},build:progress.build,growth:progress.growth}
    }
    const next=finishTrial(state,body,Date.now(),new Date().toLocaleDateString('sv-SE'))
    store.current=next
    let temporary=!key
    try{if(key)localStorage.setItem(key+'-records',JSON.stringify(next))}catch{temporary=true}
    return {result:next.last.result,tests:next.tests,temporary}
  }
}

function Splits({row,compare,pool}){
  const cumulative=times=>{
    let t=0
    return times.map(n=>t+=n)
  }
  const marks=cumulative(row.times),other=compare&&cumulative(compare.times)
  return <div className="pb-splits">
    <div className="pb-between"><strong>{row.times.length>1?'Mellantider':'Lopptid'}</strong>
      <span>Start · {difference(row.reactions[0])} s</span></div>
    <div className="pb-table"><table><thead><tr><th>Distans</th><th>Längd</th><th>Totalt</th>{other&&<th>Mot PB</th>}</tr></thead>
      <tbody>{marks.map((t,i)=>{
        const diff=other&&t-other[i]
        return <tr key={i}><th>{(i+1)*pool} m</th><td>{kmTime(row.times[i])}</td><td>{kmTime(t)}</td>
          {other&&<td className={diff<0?'pb-ahead':''}>{diff===0?'±':diff<0?'−':'+'}{difference(diff)}</td>}</tr>
      })}</tbody>
    </table></div>
  </div>
}

// Show the actual finishes, not a smoothed curve. Faster swims approach
// the gold line even when the record predates the last eight attempts.
function Trend({recent,best,row}){
  if(recent.length<2)return null
  const span=Math.max(100,...recent.map(r=>r.total-best.total))
  const points=[...recent].reverse().map((r,i)=>({
    x:3+i*94/(recent.length-1),y:10+80*(r.total-best.total)/span,r,
  }))
  const line=points.map(({x,y})=>x+','+y).join(' ')
  return <div className="pb-trend" aria-hidden="true">
    <div className="pb-between"><b>★ {seconds(best)}</b><span>Mot personbästa</span></div>
    <div className="pb-chart">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon points={'3,100 '+line+' 97,100'} fill="#39dff51a"/>
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
      </svg>
      {points.map(({x,y,r},i)=><i key={i} style={{left:x+'%',top:y+'%'}}
        data-best={r.total===best.total} data-selected={r===row}/>)}
    </div>
    <div className="pb-between"><span>{seconds(points[0].r)}</span><span>Senast · {seconds(recent[0])}</span></div>
  </div>
}

const sameTime=(a,b)=>a&&b&&a.total===b.total&&a.date===b.date&&a.km===b.km&&
  a.reactions[0]===b.reactions[0]&&a.times.every((time,i)=>time===b.times[i])

function Times({record,pool}){
  const {best,meet,test,recent}=record
  const [picked,pick]=useState(null)
  const detail=useRef(null)
  const row=picked||recent.find(r=>sameTime(r,best))||best
  if(!best)return <div className="pb-empty"><b>Här börjar din rekordresa</b>
    <p>Kör ditt första testlopp eller simma grenen i ett KM. Nästa gång kan du tävla mot din egen tid.</p></div>
  return <div className="pb-columns">
    <div>
      <div className="pb-best">
        <span className="pb-eyebrow">★ Personbästa</span>
        <strong>{seconds(best)}</strong><span>{source(best)}</span>
      </div>
      <div className="pb-pair">{[['Test-PB',test],['Tävlings-PB',meet]].map(([label,item])=>
        <button type="button" key={label} disabled={!item} aria-pressed={!!sameTime(item,row)}
          onClick={()=>pick(recent.find(r=>sameTime(r,item))||item)}>
          <span>{label}</span><b>{seconds(item)}</b>
        </button>)}</div>
      <div className="pb-selected" ref={detail} aria-live="polite">{source(row)} · {seconds(row)}</div>
      <Splits key={recent.indexOf(row)} row={row} compare={row.total!==best.total?best:null} pool={pool}/>
    </div>
    <div className="pb-history">
      <Trend recent={recent} best={best} row={row}/>
      <div className="pb-between"><h3>Senaste lopp</h3><span>Mot PB</span></div>
      {recent.map((item,i)=><button type="button" key={i} aria-pressed={row===item} onClick={()=>{
        pick(item)
        if(detail.current.getBoundingClientRect().top<80)detail.current.scrollIntoView({block:'start'})
      }}>
        <span>{item.km?'KM':'Testlopp'}<small>{when(item.date)}</small></span>
        <strong>{seconds(item)}</strong><b data-pb={item.total===best.total}>{pbLabel(item,best)}</b>
      </button>)}
      <p>Välj ett lopp för att se tiderna per längd.</p>
    </div>
  </div>
}

function Score({round,retry,records}){
  const {active,result,heat,temporary}=round
  const [replay,show]=useState(false)
  const previous=active.ghost
  const delta=previous?result.total-previous.total:0
  const record=!previous||delta<0
  return <>
    <div className="pb-finish" data-record={record} role="status">
      <span className="pb-eyebrow">{eventLabel(active.event)} · {active.pool} m bassäng</span>
      <h2>{!previous?'Ditt första PB!':delta<0?'Nytt personbästa!':delta===0?'Tangerat PB!':'I mål!'}</h2>
      <strong>{seconds(result)}</strong>
      <p>{!previous?'Nu har du en tid att utmana.':delta===0?'Du matchade ditt bästa lopp.':
        difference(delta)+' s '+(delta<0?'snabbare än ditt tidigare PB':'från ditt PB')+' · '+seconds(previous)}</p>
      {temporary&&<small>Resultatet finns kvar medan spelet är öppet.</small>}
    </div>
    <div className="pb-actions">
      <button type="button" className="sc-primary" onClick={retry}>Nytt testlopp</button>
      <button type="button" onClick={records}>★ Mina PB</button>
      <button type="button" onClick={()=>show(!replay)}>{replay?'Stäng repris':'▷ Repris i 3D'}</button>
    </div>
    {replay&&<Replay heat={heat}/>}
    <Splits row={result} compare={previous} pool={active.pool}/>
  </>
}

export default function Trials({initial,pool:initialPool,player,progress,save,demoKey,demoRecords,onRevoked,guard,back}){
  const [tab,go]=useState(initial)
  const [pool,changePool]=useState(initialPool)
  const [stroke,choose]=useState(player.model.favoriteStroke||'freestyle')
  const [distance,meters]=useState(stroke==='medley'?initialPool*4:50)
  const [book,setBook]=useState(null)
  const [round,change]=useState(null)
  const [error,fail]=useState(null)
  const [busy,wait]=useState(false)
  const revision=useRef(null),lock=useRef(false),root=useRef(null)
  const live=round&&!round.result
  const model=wearOutfit(player.model,1)
  const events=trialEvents(pool)
  const event=events.find(e=>e.stroke===stroke&&e.distance===distance)
  const key=trialKey(pool,event)
  const record=book&&recordsFor(book,key)
  const [local]=useState(()=>save?null:localTrials(demoKey,demoRecords,player,progress.now))
  const ask=async body=>{
    if(lock.current)return
    lock.current=true;wait(true);fail(null)
    try{
      const next=await (save||local)({...body,revision:revision.current})
      revision.current=next.revision
      if(next.book){setBook(next.book);change(null)}
      if(next.active){
        setBook({...book,km:next.km})
        change({active:next.active,person:{nickname:player.nickname,model,
          ...(progress.show&&{growth:next.growth,build:next.build})}})
      }
      if(next.result){
        setBook({...book,tests:next.tests})
        change(prev=>({...prev,result:next.result,temporary:next.temporary}))
      }
    }catch(e){
      if(e.status===403)onRevoked?.()
      fail({message:e.message||'Kunde inte nå simhallen.',retry:e.status===409?{action:'trial-open'}:body})
    }finally{lock.current=false;wait(false)}
  }
  useEffect(()=>{ask({action:'trial-open'})},[])
  useLayoutEffect(()=>{
    guard.current=()=>!lock.current&&(!live||window.confirm('Avbryt testloppet? Ingen tid sparas.'))
    const section=root.current
    const dialog=section.closest('dialog')
    if(dialog)dialog.scrollTop=0
    else if(section.getBoundingClientRect().top<0)section.scrollIntoView({block:'start'})
    return ()=>{guard.current=null}
  },[guard,!!live,!!round?.result])
  function chooseEvent(next){
    choose(next.stroke);meters(next.distance)
  }
  function start(){
    ask({action:'trial-start',pool,stroke,distance,avatarRevision:player.revision})
  }
  function leave(){
    if(guard.current()){change(null);fail(null)}
  }
  function complete({moves,heat}){
    change({...round,heat})
    ask({action:'trial-finish',id:round.active.id,moves})
  }
  return <section className="pb-room" ref={root} aria-label="Testlopp och personbästa">
    {!live&&<div className="pb-between pb-top">
      <button type="button" disabled={busy} onClick={back}>← Simhallen</button>
      <span>SWIM <b>LEGENDS</b></span>
    </div>}
    {error&&<div className="sc-error" role="alert">{error.message}
      <button type="button" onClick={()=>ask(error.retry)}>Försök igen</button>
      {live&&<button type="button" onClick={leave}>Avsluta</button>}</div>}
    {live&&round.heat&&busy&&<p role="status">Sparar din tid…</p>}
    {live&&!round.heat&&<Arena attempt={round.active} person={round.person} complete={complete} leave={leave}/>}
    {round?.result&&<Score round={round} retry={()=>{change(null);go('trial')}} records={()=>{change(null);go('records')}}/>}
    {!round&&<>
      <div className="pb-heading">
        <div className="pb-who"><Illustration model={model} view="face"/>
          <div><span className="pb-eyebrow">{player.nickname} · Swim Legends</span>
            <h2>{tab==='trial'?'Testlopp':'Mina PB'}</h2></div></div>
        <div className="pb-actions">{['trial','records'].map(t=>
          <button type="button" key={t} aria-pressed={tab===t} disabled={busy} onClick={()=>go(t)}>
            {t==='trial'?'Testlopp':'★ Mina PB'}</button>)}</div>
      </div>
      {!book&&!error&&<p role="status">Hämtar dina tider…</p>}
      {book&&<div className="pb-panel">
        <div className="pb-settings">
          <label>Gren<select disabled={busy} value={key} onChange={e=>chooseEvent(events.find(it=>trialKey(pool,it)===e.target.value))}>
            {events.map(it=><option key={trialKey(pool,it)} value={trialKey(pool,it)}>
              {eventLabel(it)}{recordsFor(book,trialKey(pool,it)).best?'  ★':''}</option>)}
          </select></label>
          <div>Bassäng<div className="pb-actions">{[25,50].map(n=>
            <button type="button" key={n} disabled={busy} aria-pressed={pool===n} onClick={()=>{
              changePool(n)
              if(stroke==='medley'&&distance<4*n)meters(4*n)
            }}>{n} m</button>)}</div></div>
        </div>
        {tab==='records'?<Times key={key} record={record} pool={pool}/>:<div className="pb-start">
          <div className="pb-lanes">
            <div><i>4</i><Illustration model={model} view="face"/><span>Din avatar<b>{player.nickname}</b></span></div>
            <div><i>5</i>{record.best&&<Illustration model={model} view="face"/>}<span>{record.best?'Mitt PB':'Ledig bana'}
              <b>{record.best?seconds(record.best):'Första loppet'}</b></span></div>
          </div>
          <div className="pb-how"><span className="pb-eyebrow">{strokeName(stroke)} · {distance/pool===1?'En längd':distance/pool+' längder'}</span>
            <h3>{record.best?'Utmana ditt PB':'Sätt din första tid'}</h3>
            <p>{record.best?'På bana 5 simmar din skugga med dina bästa mellantider. ':''}
              Tryck på grönt vid start{distance>pool?' och vid varje vändning':''}. Din avatar sköter resten.</p>
          </div>
        </div>}
        <button type="button" className="sc-primary pb-launch" disabled={busy||!!error} onClick={start}>
          {busy?'Förbereder loppet…':record.best?'Kör testlopp mot mitt PB':'Kör testlopp i 3D'} <span>→</span>
        </button>
        <p className="pb-disclaimer">Gratis · Inga XP, Gainz eller mynt. Speltiderna hålls skilda från dina riktiga resultat.</p>
      </div>}
      {tab==='records'&&book&&<div className="pb-index">
        <h3>Alla mina grenar</h3>
        {[25,50].map(course=>{
          const swims=trialEvents(course).filter(it=>recordsFor(book,trialKey(course,it)).best)
          if(!swims.length)return null
          return <React.Fragment key={course}>
            <span className="pb-eyebrow">{course} m bassäng</span>
            <div>{swims.map(it=>{
              const other=trialKey(course,it)
              return <button type="button" key={other} aria-pressed={key===other} disabled={busy}
                onClick={()=>{changePool(course);chooseEvent(it);root.current.scrollIntoView({block:'start'})}}>
                {eventLabel(it)} <b>{seconds(recordsFor(book,other).best)}</b></button>
            })}</div>
          </React.Fragment>
        })}
        <p>Här samlas dina testlopp och individuella KM-lopp. Lagkapp och övningar har egna resultat.</p>
      </div>}
    </>}
  </section>
}
