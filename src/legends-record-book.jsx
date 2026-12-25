import React,{useEffect,useRef,useState} from 'react'
import { classes, levels, recordEvents, recordLevels } from '../shared/legends-record-book.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { recordsFor } from '../shared/legends-trials.js'
import { lookupRecord, snapshotDate, sources } from './legends-arena/records.js'
import { usePublished } from './legends-studio-context.js'
import './legends-record-book.css'

const events=Object.values(recordEvents)
const seconds=n=>(Math.abs(n)/100).toFixed(2).replace('.',',')
const yearLabel=date=>{
  const today=new Date().toLocaleDateString('sv-SE')
  const years=Number(today.slice(0,4))-Number(date.slice(0,4))-Number(today.slice(5)<date.slice(5))
  return years>0?years+' år sedan':date===today?'Idag':'Under det senaste året'
}
export function RecordFilters({selection,select,changes,locked}){
  const [query,search]=useState('')
  const {code,category}=selection
  const {pool}=recordEvents[code]
  const set=update=>{search('');select({...selection,...update})}
  const needle=query.trim().toLocaleLowerCase('sv')
  const matches=needle&&events.flatMap(event=>{
    if(event.pool!==pool)return []
    if(event.label.toLocaleLowerCase('sv').includes(needle))return [{event}]
    const level=levels.find(id=>lookupRecord(event.code,category,id,changes)?.holder.toLocaleLowerCase('sv').includes(needle))
    return level?[{event,level}]:[]
  })
  return <div className="rb-filters">
    <div className="rb-switch" role="group" aria-label="Bassänglängd">{[25,50].map(n=>
      <button type="button" key={n} disabled={locked} aria-pressed={pool===n} onClick={()=>{
        const next=n+code.slice(2)
        set({code:recordEvents[next]?next:code.includes('4x')?next.replace('4x25','4x50'):'50-200-medley'})
      }}>{n} m <small>{n===25?'Kortbana':'Långbana'}</small></button>)}</div>
    <div className="rb-switch" role="group" aria-label="Rekordklass">{classes.map(c=>
      <button type="button" key={c} disabled={locked} aria-pressed={category===c} onClick={()=>set({category:c})}>{c==='Dam'?'Damer':'Herrar'}</button>)}</div>
    <select aria-label="Gren i rekordboken" value={code} disabled={locked} onChange={e=>set({code:e.target.value})}>
      {[false,true].map(relay=><optgroup key={String(relay)} label={relay?'Lagkapp':'Individuellt'}>
        {events.filter(e=>e.pool===pool&&e.relay===relay).map(e=><option key={e.code} value={e.code}>{e.label}</option>)}
      </optgroup>)}
    </select>
    <div className="rb-search"><input type="search" aria-label="Sök gren eller rekordhållare" placeholder="Sök gren eller namn" disabled={locked} value={query} onChange={e=>search(e.target.value)}
      onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();search('')}}}/>
      {needle&&<div>{matches.length?matches.map(({event,level})=><button type="button" key={event.code}
        onClick={()=>set({code:event.code,level:level??selection.level})}>{event.label}{level&&' · '+level}</button>):
        <span>Ingen träff i den här klassen och bassängen.</span>}<button type="button" onClick={()=>search('')}>Stäng sökningen</button></div>}
    </div>
  </div>
}

export function RecordListButtons({items,selected,choose,disabled}){
  function pick(button,id){
    const grid=button.closest('.rb-grid')
    choose(id)
    if(grid.clientWidth<=680){
      requestAnimationFrame(()=>grid.lastElementChild?.scrollIntoView({block:'nearest'}))
    }
  }
  return <div className="rb-stack" role="group" aria-label="Välj rekord">
    {items.map(row=><button key={row.id} type="button" aria-pressed={row.id===selected} disabled={disabled}
      style={{'--rk':row.color}} onClick={e=>pick(e.currentTarget,row.id)}>
      <b>{row.id}</b><span>{row.label}</span><strong>{kmTime(row.total)}</strong>
    </button>)}
  </div>
}

export function RecordDetail({event,row,children}){
  const {total,holder,date,meet,label,color,source,url,splits}=row
  return <section className="rb-detail" style={{'--rk':color}} aria-live="polite">
    <div className="rb-kicker"><i/>{label}</div>
    <h3>{event.label}</h3>
    {total?<><div className="rb-time">{kmTime(total)}</div>
      <div className="rb-holder">{holder||'Tid utan namn'}</div>
      <div>{[meet,date,date&&yearLabel(date)].filter(Boolean).join(' · ')}</div>
      <div className="rb-metrics">
        <span>Snittfart<b>{(event.meters*100/total).toFixed(2).replace('.',',')} m/s</b></span>
        <span>Per längd<b>{kmTime(Math.round(total*event.pool/event.meters))}</b></span>
        <span>Längder<b>{event.meters/event.pool} × {event.pool} m</b></span>
      </div>
      {!!splits?.length&&<details><summary>{splits.length===1?'1 mellantid':splits.length+' mellantider'}</summary>
        {splits.map((t,i)=><div key={i}>{event.meters*(i+1)/(splits.length+1)} m · {kmTime(t)}</div>)}</details>}
      <small>{url?<a href={url} target="_blank" rel="noreferrer">{source} ↗</a>:source}
        {url&&' · Inläst '+snapshotDate} · {row.id==='PB'?'Sparat lopp':splits?.length?'Linje med mellantider':'Linje med jämn fart'}</small>
    </>:<p>{['KR','KJR'].includes(row.id)?'Här visas klubbens tid när tränarna har publicerat den.':'Ingen tid i den här grenen och klassen ännu.'}</p>}
    {children}
  </section>
}

export function recordRows({code,category},changes){
  return levels.map(id=>lookupRecord(code,category,id,changes)||{id,...recordLevels[id]})
}

export default function RecordBook({selection,select,book,player,save,locked,challenge}){
  const changes=usePublished('records')?.value
  const {code,category,level}=selection
  const event=recordEvents[code]
  const best=recordsFor(book,code).best
  const [club,update]=useState(null)
  const request=useRef(save)
  useEffect(()=>{
    if(!player.joined||!request.current)return
    let cancelled=false
    request.current({action:'club-records'}).then(data=>{if(!cancelled)update(data)})
      .catch(()=>{if(!cancelled)update({failed:true})})
    return ()=>{cancelled=true}
  },[player.joined])
  const age=level==='KJR'||level==='SJR'?'junior':level==='KR'?'senior':level==='SPEL'?selection.gameAge:player.model.raceClass?.split('-')[1]
  const byClass=age&&club?.classRecords?.[category+'-'+age]
  const classResult=byClass?.find(row=>row.key===code)
  const game=classResult||club?.records?.find(row=>row.key===code)
  const gameRows=event.relay?[]:[
    {id:'PB',label:'Avatarens PB',holder:player.nickname,color:'#4dffa1',total:best?.total,date:best?.date,source:best?.simulated?'Swim Legends · Simulerat':'Swim Legends'},
    ...(game?[{id:'SPEL',label:classResult?'Spelrekord · '+category+' '+age:'Spelrekord',color:'#67b4ff',total:game.total,holder:game.holders.map(h=>h.nickname).join(' · '),
      date:game.holders[0]?.date,source:club.recordsFrom?'Swim Legends':'Swim Legends · Preliminär tid'}]:[]),
  ]
  const real=recordRows(selection,changes)
  const row=[...real,...gameRows].find(r=>r.id===level)??real.find(r=>r.total)??real[0]
  const choose=id=>select({...selection,level:id,gameAge:age})
  const gap=best&&row.total?best.total-row.total:null
  return <div className="rb-shell">
    <RecordFilters {...{selection,select,changes,locked}}/>
    <div className="rb-grid">
      <div>
        <h3>Rekord i bassängen</h3>
        <RecordListButtons items={real} selected={row.id} choose={choose} disabled={locked}/>
        {!!gameRows.length&&<><h3>Swim Legends</h3>
          <RecordListButtons items={gameRows} selected={row.id} choose={choose} disabled={locked}/>
          {club?.failed&&<small>Spelrekordet kunde inte hämtas.</small>}</>}
      </div>
      <RecordDetail {...{event,row}}>
        {row.total&&<div className="rb-challenge">
          {gap!=null&&row.id!=='PB'&&<span>Ditt spel-PB är {gap===0?'lika snabbt':seconds(gap)+' s '+(gap>0?'efter':'före')}.</span>}
          <button type="button" disabled={locked} onClick={()=>challenge(event,{...row,category,code})}>
            {event.relay?'Simulera lagkapp':'Utmana '+row.id} i 3D <span aria-hidden="true">→</span>
          </button>
          <small>{event.relay?'Din avatar och tre övningssimmare · Sparas inte':'Gratis testlopp · Kan ge ett nytt spel-PB'}</small>
        </div>}
      </RecordDetail>
    </div>
    <details className="rb-sources"><summary>Om rekorden och källorna</summary>
      <p>25 m och 50 m har skilda listor. Verkliga tider är jämförelser. Ditt spel-PB och klubbens spelrekord påverkar aldrig de verkliga rekorden.</p>
      <p>Grundlistan är ett utdrag från {snapshotDate}. Svenska och nordiska tider hämtades från <a href={sources.SR} target="_blank" rel="noreferrer">Tempus Open</a> och kompletterades med rekordsammanställningar på Wikipedia. Junior avser där klassen 14–18 år för svenska individuella rekord. Internationella tider kommer från Wikipedia. Se även <a href={sources.ER} target="_blank" rel="noreferrer">European Aquatics</a> och <a href={sources.VR} target="_blank" rel="noreferrer">World Aquatics</a>.</p>
      <p>Tryck på en tid för att se källan. Listorna kan ha ändrats. Tränarna publicerar klubbens rekord och rättelser i Rekordcentralen.</p>
    </details>
  </div>
}
