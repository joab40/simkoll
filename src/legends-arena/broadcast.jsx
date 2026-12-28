import React,{useEffect,useMemo,useState} from 'react'
import { kmTime } from '../../shared/legends-km-engine.js'
import { strokeName } from '../../shared/legends-player.js'
import { clubColors } from '../../shared/legends-club.js'
import { laneTrack, telemetry, exchanges, margin, referenceTime } from './telemetry.js'
import { splitRows } from './splits.js'
import { referenceLines, relayBests, sources } from './records.js'
import { usePublished } from '../legends-studio-context.js'
import './broadcast.css'

const number=(n,d=2)=>n.toFixed(d).replace('.',',')
const diff=t=>(Math.abs(t)<.005?'±':t>0?'+':'−')+number(Math.abs(t))+' s'
const clock=t=>kmTime(Math.round(100*t))
const modes=['Ren bild','TV-sändning','Tränaranalys']

function useBests(race,heat,source){
  const [results,set]=useState(null)
  const request=source?.request,demo=source?.demo
  useEffect(()=>{
    if(heat?.trial)return
    if(!heat&&!race.relay){
      set({demo:true,club:2348,bests:{2:2492,3:2398,4:2437,5:2450,6:2418}})
      return
    }
    if(!request||(!race.relay&&demo))return
    let cancelled=false
    async function read(){
      if(race.relay){
        const {results}=await request({action:'km-history'})
        const current=heat||{meetId:'history-5',heatIndex:0,pool:race.pool,
          lanes:race.swimmers.map((p,id)=>({lane:p.lane,id})),
          event:{distance:race.distance/4,stroke:race.back?'medley':'freestyle',
            teams:race.swimmers.map(p=>results.find(r=>r.meetId==='history-5'&&r.lane===p.lane).team)}}
        return {...relayBests(results,current),demo}
      }
      if(!heat.group||!heat.meetDate)return {}
      const data=await request({action:'club-records',arena:{key:race.code,before:heat.meetDate}},heat.group)
      const bests={}
      for(const row of heat.lanes){
        const best=Math.min(row.best||Infinity,data.bests?.[row.id]||Infinity)
        if(isFinite(best))bests[row.lane]=best
      }
      return {bests,club:data.club,preview:!data.recordsFrom}
    }
    read().then(data=>{if(!cancelled)set(data)}).catch(()=>{if(!cancelled)set({error:true})})
    return ()=>{cancelled=true}
  },[race,heat,request,demo])
  return results
}

export function useBroadcast({race,heat,source,monitor,follow,time,poster,playing}){
  const [mode,setMode]=useState(monitor?2:1)
  const target=heat?.target
  const overrides=usePublished('records')?.value
  const [category,choose]=useState(target?.category??'Dam')
  const [enabled,toggle]=useState(race.duel?(race.personal?['PB 5','PB']:['PB 5']):[target?.id??'PB'])
  const refs=useBests(race,heat,source)
  const tracks=useMemo(()=>race.swimmers.map(laneTrack),[race])
  const focus=race.followLane?race.swimmers.find(p=>p.lane===race.followLane)??follow:follow
  const lines=useMemo(()=>referenceLines(race,tracks,focus,
    target?.id==='SPEL'?{...refs,club:target.total}:refs,category,overrides),[race,tracks,focus,refs,category,overrides,target])
  const visible=!!mode&&!poster
  const active=useMemo(()=>visible?enabled.map(id=>lines.find(l=>l.id===id)).filter(l=>l?.total):[],[lines,enabled,visible])
  // The clock and 3D projection run at the native frame rate. The tables
  // refresh ten times per race second, exactly at a pause or seek.
  const tick=poster?-1:playing?Math.floor(time*10)/10:time
  const data=useMemo(()=>telemetry(race,tracks,tick),[race,tracks,tick])
  const row=data.rows.find(r=>r.p===focus)
  return {race,mode,setMode,category,choose,enabled,toggle,refs,lines,active,row,rows:data.rows,field:data.field,poster,tick}
}

function fieldText(field,row){
  if(row.t<=0||field.length<2)return ''
  if(row.rank>1)return number(row.gap)+' s efter ledaren'
  if(field[1].gap<.005)return 'Delad ledning'
  return number(field[1].gap)+' s före tvåan'
}

export function TvData({broadcast}){
  const {row,field,mode,active,race,tick}=broadcast
  if(!mode||tick<.48||tick>=race.finish||race.clip?.taps)return null
  const target=active[0]
  const ghost=target?.track?.p?.chase&&broadcast.rows.find(r=>r.p===target.track.p)
  const delta=ghost?(row.done?row.p.finish-ghost.p.finish:margin(row,ghost)):
    target&&Math.min(row.t,row.p.finish)-referenceTime(target,row.d,race.distance)
  return <div className="ar-data" aria-hidden="true">
    <strong>{row.done?'I mål':number(row.speed)+' m/s'}</strong>
    <span>{Math.floor(row.d)} m{field.length>1&&<> · {row.rank}/{field.length}</>}</span>
    {mode===2&&row.pulse&&<span className="ar-pulse">♥ {row.pulse} · Simulerad puls</span>}
    {target?<b style={{color:target.color}}>{target.id} {diff(delta)}</b>:field.length>1&&<b>{fieldText(field,row)}</b>}
  </div>
}

export function BroadcastControls({broadcast}){
  const {mode,setMode,lines,enabled,toggle,category,choose,refs,race,row}=broadcast
  return <div className="ar-settings">
    <div role="group" aria-label="Grafik i bild" className="ar-modes">
      {modes.map((label,i)=><button type="button" key={label} aria-pressed={i===mode} onClick={()=>setMode(i)}>{label}</button>)}
    </div>
    {!!mode&&<div className="ar-lines" role="group" aria-label="Rekordlinjer">
      {lines.map(l=>{
        const on=!!l.total&&enabled.includes(l.id)
        return <button key={l.id} type="button" aria-pressed={on} disabled={!l.total} style={{'--line':l.color}}
          title={l.label+(l.total?' · '+kmTime(l.total):' saknas för den här grenen')}
          onClick={()=>toggle(old=>on?old.filter(k=>k!==l.id):[l.id,...old])}>
          <i/>{l.id}<small>{kmTime(l.total)}</small>
        </button>
      })}
      <select aria-label="Rekordklass" value={category} onChange={e=>choose(e.target.value)}>
        <option>Dam</option><option>Herr</option>
      </select>
    </div>}
    {!!mode&&<details className="ar-help">
      <summary>Rekordlinjer · {row.p.name} {refs?.demo?'· Exempeltider':refs?.error?'· Historiken kunde inte hämtas':refs?.preview?'· Preliminärt spelrekord':''}</summary>
      <p>{race.relay?'PB är lagets bästa tidigare tid med samma fyra simmare i samma ordning. SPEL är bästa tidigare lagtid i den synliga tävlingshistoriken.':
        race.duel?'Orange PB 5 följer kompisens lopp på bana 5. Grönt PB på bana 4 visar ditt personbästa när du startade duellen.':
        race.chase?'På bana 5 simmar rekordspöket. Rekordlinjen i vald startklass följer spökets sparade lopp. PB visar ditt eget bästa när loppet startade.':
        race.followLane?'PB följer din sparade jämförelsetid i testloppet. Vid synkade vändningar följer linjen PB-banans klocka.':
        'PB följer vald simmare. I KM används tidigare tävlingsdagar och tidigare heat i samma gren när tiden är tillgänglig. SPEL är klubbens spelrekord.'}
        {refs?.demo&&' PB och SPEL i övningsläget är exempel.'} Streck betyder att en jämförbar tid saknas.</p>
      <p>KR och KJR är klubbens senior- och juniorrekord. SJR är svenskt juniorrekord, NR nordiskt rekord och ER europarekord. Tidsskillnaden följer den senast aktiverade linjen.</p>
      <p>Välj dam- eller herrklass för <a href={sources.SR} target="_blank" rel="noreferrer">svenskt rekord (SR)</a> och <a href={sources.VR} target="_blank" rel="noreferrer">världsrekord (VR)</a>.
        {' '}Tiderna är hämtade från fasta rekordlistor och kan ha ändrats. {race.chase?
          'Spöket använder spelets teknik och simulerar saknade mellantider.':'Linjer med enbart sluttid rör sig i jämn fart över hela loppet.'} En linje kan ligga utanför kamerabilden.</p>
    </details>}
  </div>
}

function Metrics({row,field,race}){
  const {p,leg,d,t,done,speed,pulse}=row
  const gap=fieldText(field,row)
  return <div className="ar-metrics">
    <div><small>Bana {p.lane} · {race.relay?'Sträcka '+leg.number+'/4':strokeName(leg.strokes[Math.min(leg.strokes.length-1,Math.floor(d/p.pool))])}</small>
      <strong>{leg.name}</strong><span>{gap||(t<0?'Redo för start':race.pool+' m bassäng')}</span></div>
    <div><small>Distans</small><strong>{number(d,1)} <em>m</em></strong><span>av {race.distance} m</span></div>
    <div><small>Fart</small><strong>{speed>.05?number(speed):'–'} <em>m/s</em></strong><span>{speed>.3?clock(100/speed)+' /100 m':done?'I mål':t<0?'Före start':'Vid väggen'}</span></div>
    <div><small>Simulerad puls</small><strong><em aria-hidden="true">♥</em> {pulse??'–'}</strong><span>{row.fatigue==null?'slag/min · spelvärde':'Trötthet '+row.fatigue+' %'}</span></div>
  </div>
}

function Field({field,row,race,tick,switchTo}){
  return <section className="ar-board">
    <header><strong>{race.relay?'Lagkappsmonitor':'Startfält'}</strong><span>{race.partial?'Endast synliga banor':field.length<2?'Egen tid':'Avstånd till ledaren'}</span></header>
    {field.map(r=>{
      const {p,d,leg,done,rank}=r,next=p.legs?.[leg.number]
      const active=r===row
      const gap=active?null:margin(r,row)
      return <button type="button" key={p.lane} aria-pressed={active} onClick={()=>switchTo(p.lane)}
        style={{'--team':race.relay?clubColors[p.color]:'#5bdafa'}}>
        <i>{tick<=0?'–':rank}</i>
        <span><b>{p.name}</b> · Bana {p.lane}
          {race.relay&&<small>{leg.number}/4 · {leg.name}{next&&<> → {next.name}</>}</small>}
          <span className="ar-track"><i style={{width:100*d/race.distance+'%'}}/></span>
        </span>
        <span><b>{done?kmTime(p.total):tick<=0?'Klar':field.length<2?clock(r.t):rank===1?'Leder':diff(r.gap)}</b>
          <small>{done?rank===1?'I mål':diff(r.gap):number(rank===1?d:r.meters,1)+(rank===1?' m':' m efter')}</small></span>
        <span>{active?'Följer':tick<=0?'–':diff(gap)}<small>{active?'Vald bana':'mot vald'}</small></span>
      </button>
    })}
  </section>
}

function Changes({field,row,switchTo,seek}){
  const {p,leg,t}=row
  const marks=exchanges(field,row)
  return <section className="ar-board ar-changes">
    <header><strong>{p.name}</strong><span>Sträcktid · växling</span></header>
    {p.legs.map((l,i)=>{
      const change=marks[i-1]
      const at=Math.round((l.start+l.finish)*100)/100
      const done=t>=at
      return <button type="button" key={i} aria-pressed={leg===l} disabled={t<l.start}
        title={i?'Spola till växlingen':'Spola till starten'}
        onClick={()=>{switchTo(p.lane);seek(l.start-1.6)}}>
        <i>{i+1}</i><span><b>{l.name}</b><small>{strokeName(l.strokes[0])}</small></span>
        <span><b>{done?kmTime(l.total):t>=l.start?clock(t-l.start):'–'}</b>
          <small>{done?'Lag '+clock(at):leg===l?'Pågår':'Väntar'}</small></span>
        <span><b>{i?change?number(l.reaction)+' s':'–':t>=l.reaction?number(l.reaction)+' s':'–'}</b>
          <small>{!i?'Start':change?change.gained?(change.gained>0?'+':'')+change.gained+(Math.abs(change.gained)>1?' platser':' plats'):'Oförändrat':'Växling '+i}</small></span>
      </button>
    })}
  </section>
}

function Splits({row,active,race,seek,switchTo}){
  const [expanded,expand]=useState(false)
  const {track,p,t}=row
  const byDistance=useMemo(()=>new Map(splitRows(track).map(s=>[s.d,s])),[track])
  const target=active[0]
  const last=track.splits.findLastIndex(s=>s.t<=t+.000001)
  const index=Math.max(0,last)
  const rows=track.splits.slice(expanded?0:Math.max(0,index-4),index+2)
  return <section className="ar-board ar-splits">
    <header><strong>Mellantider · {p.name}</strong><span>{target?'Mot '+target.id:'Passeringar'}</span></header>
    {index>4&&<button type="button" className="ar-more" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'Visa senaste':'Visa alla tidigare tider'}</button>}
    {rows.map(({wall,t:at,d})=>{
      const passed=at<=t+.000001
      const delta=target&&at-referenceTime(target,d,race.distance)
      const lap=byDistance.get(d)
      const disabled=!passed||race.clip&&(at<race.clip.from||at>race.clip.to)
      return <button type="button" key={d} disabled={disabled} aria-pressed={track.splits[last]?.d===d}
        onClick={()=>{switchTo(p.lane);seek(at)}}>
        <b>{d} m</b><span>{passed&&lap?<>{lap.lap25!=null&&<small>25 m · {p.pool===50?'≈':''}{kmTime(lap.lap25)}</small>}
          {lap.lap50!=null&&<small>50 m · {kmTime(lap.lap50)}</small>}</>:wall?'Vägg':'Beräknad'}</span><b>{passed?clock(at):'–'}</b>
        <span data-good={passed&&delta<0}>{passed&&target?diff(delta):''}</span>
      </button>
    })}
  </section>
}

export const Analysis=React.memo(function Analysis({race,row,field,active,tick,switchTo,seek}){
  const [splits,showSplits]=useState(false)
  const props={race,row,field,active,tick,switchTo,seek}
  return <div className="ar-analysis" tabIndex={0} role="region" aria-label="Livedata">
    <Metrics {...props}/>
    <div className="ar-columns">
      <Field {...props}/>
      {race.relay&&<div className="ar-modes ar-panels" role="group" aria-label="Laganalyser">
        <button type="button" aria-pressed={!splits} onClick={()=>showSplits(false)}>Sträckor & växlingar</button>
        <button type="button" aria-pressed={splits} onClick={()=>showSplits(true)}>Mellantider</button>
      </div>}
      {race.relay&&!splits?<Changes {...props}/>:<Splits {...props}/>}
    </div>
    <p>Välj en bana för att följa den. Tryck på en tid för att spola tillbaka.
      {' '}Fart och avstånd beräknas mellan väggtiderna. Puls och trötthet är simulerade. Tröttheten börjar om för varje lagkappssträcka.
      {race.relay&&' Platsförändring mäts från väggkontakt till avstamp.'}</p>
  </div>
})
