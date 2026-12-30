import { HistoryContext,HistoryEntry } from './legends-history-entry.jsx'
import React,{useCallback,useEffect,useRef,useState} from 'react'
import { usePublished } from './legends-studio-context.js'
import { apiRequest } from './api-request.js'
import { deferredPanel } from './deferred-panel.jsx'
import { legendsUrl } from './swim-legends.jsx'
import { statuses } from '../shared/legends-km.js'
import { Figure } from './legends-club.jsx'
import { Editor,cleanDraft } from './legends-km-editor.jsx'
import { Competition } from './legends-km-results.jsx'
import { exampleKm,newChampionship } from './legends-km-demo.js'
import './legends-club.css'
import './legends-km.css'

const SeasonDesk=deferredPanel(()=>import('./legends-season.jsx'),'Hämtar lagkappsserien…')

export function Cup(){
  return <svg className="km-cup" viewBox="0 0 100 104" aria-hidden="true">
    <defs>
      <linearGradient id="kmGold">
        <stop stopColor="#e28019"/><stop offset=".18" stopColor="#fff491"/><stop offset=".42" stopColor="#ffdc51"/>
        <stop offset=".74" stopColor="#ee9220"/><stop offset="1" stopColor="#ffde47"/>
      </linearGradient>
    </defs>
    <g stroke="#642f0a" strokeWidth="2.5" strokeLinejoin="round" fill="url(#kmGold)">
      <path d="M22 18H4Q2 53 34 56L30 47Q14 44 13 26H24M78 18H96Q98 53 66 56L70 47Q86 44 87 26H76"/>
      <path d="M45 51H55Q54 72 65 76V81H35V76Q46 72 45 51"/>
      <path d="M20 11H80L76 39Q72 57 50 62Q28 57 24 39Z"/>
      <rect x="17" y="6" width="66" height="9" rx="4"/>
      <path d="M27 81H73L80 96H20Z" fill="#13325a" stroke="#051d3c"/>
      <rect x="34" y="84" width="32" height="9" rx="2"/><rect x="17" y="95" width="66" height="6" rx="2"/>
    </g>
    <path d="M27 18L31 38L38 44L33 18Z" fill="#fffcca"/>
    <path d="M50 20L55 30L66 32L58 40L60 51L50 45L40 51L42 40L34 32L45 30Z" fill="#75360d"/>
    <path d="M50 22L55 31L65 32L57 38L59 48L50 43L41 48L43 38L35 32L45 31Z" fill="#fff285"/>
    <path d="M24 0L26 9L35 11L26 13L24 22L22 13L13 11L22 9Z" fill="white"/>
  </svg>
}

function Banner({meet,people,coach}){
  const featured=people.filter(p=>!meet||meet.group_ids.includes(p.group)).slice(0,4)
  return <div className={'km-banner'+(meet?' km-small':'')}>
    <div><Cup/><span><small>{meet?statuses[meet.status]:'SWIM LEGENDS'}</small>
      <h2>{meet?meet.title:coach?'Tävlingscentralen':'Klubbmästerskap'}</h2>
      <p>{meet?<>{meet.venue} · {meet.meet_date} · {meet.pool} m · {meet.lanes} banor</>:
        coach?'Bygg ett KM och följ avatarerna från startlista till final.':'Här tävlar din avatar för klubben.'}</p>
    </span></div>
    {!meet&&<div className="km-team" aria-hidden="true">{featured.map(p=><Figure key={p.id} person={p}/>)}</div>}
  </div>
}

function List({meets,coach,groups,people,create,open,series}){
  return <>
    <Banner {...{people,coach}}/>
    {coach&&<button type="button" className="km-arena-open km-series-open" onClick={series}>
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <circle cx="18" cy="18" r="17" fill="#ffda59"/>
        <path d="M10 26V9Q15 6 20 9T28 9V21Q24 24 19 21T10 21" fill="#0b2a46" stroke="#0b2a46" strokeWidth="2"/>
        <path d="M12 12H16V16H12ZM16 16H20V20H16ZM20 12H24V16H20Z" fill="#ffda59"/>
      </svg>
      <span>Lagkappsserien<small>Bygg lag, följ utmaningar och avgör säsongen i 3D</small></span><b aria-hidden="true">→</b>
    </button>}
    <HistoryEntry/>
    <div className="km-line km-split">
      <div><h3>Klubbmästerskap</h3><p>{people.length} {people.length===1?'avatar':'avatarer'} i Klubbrummet</p></div>
      {coach&&<button type="button" className="sc-primary" disabled={!groups.length} onClick={create}>＋ Nytt KM</button>}
    </div>
    {!meets.length&&<div className="km-pane"><p>{!coach?'Tränaren har inte publicerat något KM ännu.':
      !groups.length?'Välj betaspelare under Inställningar eller prova Övningsläge.':
      'Börja med Nytt KM. Du kan spara ett utkast och fortsätta senare.'}</p></div>}
    {meets.map(m=>{
      const date=new Date(m.meet_date+'T12:00Z')
      return <button type="button" key={m.id} className="km-meet" onClick={()=>open(m.id)}>
        <span className="km-date"><b>{date.getUTCDate()}</b>{date.toLocaleDateString('sv-SE',{month:'short',timeZone:'UTC'})}</span>
        <span><b>{m.title}</b><small>{m.venue} · {m.pool} m · {m.lanes} banor · {m.meet_date.slice(0,4)}</small></span>
        <span className={'km-tag km-'+m.status}>{m.status==='open'&&m.entry_mode==='self'?'Anmälan öppen':statuses[m.status]}</span><i>→</i>
      </button>
    })}
    {coach&&<details className="km-guide"><summary>Så fungerar ett KM</summary>
      <p>Publicera grenprogrammet i Klubbrummet. Vid egen anmälan kan spelarna välja grenar fram tills du skapar heaten. Lagkapperna sätter du alltid ihop själv.</p>
      <p>Seedningen utgår från tidigare KM-tider i samma bassänglängd. Saknas en tid används avatarens egenskaper. Egenskaperna uppdateras när simmaren öppnar Klubbrummet. När du skapar heaten sparas både egenskaperna och tävlingsutseendet för detta KM. En simmare som lämnat Klubbrummet får ingen ny tid.</p>
      <p>Explosivitet och starter hjälper sprintrar. Uthållighet, teknik och glid betyder mer på distans. Favoritsimsätt, tidigare spelstarter, vändningar och tävlingsdräkt påverkar också. En liten variation i dagsformen ingår.</p>
      <p>Välj ”Visa lagpresentation” före start eller ”Se heatet i 3D” efter loppet. Följ en bana via porträttet eller öppna Växlingar för att se avstampet i slowmotion och jämföra två lag. Reprisen använder de sparade tiderna.</p>
      <p>I Lagets utveckling jämför du samma fyra avatarer i samma ordning, gren och bassäng. Välj två lopp för en synkad 3D-repris. Sätt ett gemensamt mål för sluttid, växlingstid eller jämnhet. Veckans lagkapper har egna sträcktider.</p>
      <p>Spelresultaten påverkar aldrig riktiga tävlingstider eller anmälningar.</p>
    </details>}
  </>
}

function Desk({initialId,coach,code,save,player,profiles=[],demo,guard,switchMode,series}){
  const [data,setData]=useState(null)
  const [draft,setDraft]=useState(null)
  const [dirty,setDirty]=useState(false)
  const [error,setError]=useState('')
  const [note,setNote]=useState('')
  const [busy,setBusy]=useState(false)
  const techniques=usePublished('technique')?.value
  const [session]=useState(()=>demo?exampleKm(player,techniques):null)
  const alive=useRef(false),lock=useRef(false),top=useRef(null)
  const meet=data?.meet
  function leave(){
    return !lock.current&&(!dirty||window.confirm('Lämna dina osparade ändringar?'))
  }
  useEffect(()=>{
    if(!guard)return
    guard.current=leave
    return ()=>{guard.current=null}
  },[guard,dirty])
  useEffect(()=>{
    alive.current=true
    send(initialId?{action:'km-get',id:initialId}:{action:'km-list'})
    return ()=>{alive.current=false}
  },[])
  const request=useCallback((payload,group)=>session?session(payload):coach?
    apiRequest(group&&payload.action==='club-records'?legendsUrl+'&club='+encodeURIComponent(group):legendsUrl,code,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}):
    save({...payload,gameId:player.gameId}),[session,coach,code,save,player?.gameId])
  async function send(input){
    if(lock.current)return
    const {action}=input
    const body={...(meet&&{id:meet.id,revision:meet.revision}),...input}
    if(action==='km-reopen'&&!window.confirm('Ta tillbaka tävlingen till utkast? Grenvalen finns kvar och heaten skapas om.'))return
    if(action==='km-delete'&&!window.confirm('Ta bort utkastet '+draft.title+'?'))return
    lock.current=true
    setBusy(true);setError('');setNote('')
    try{
      let next=await request(body)
      if(!alive.current)return
      if(next.deleted)next=await request({action:'km-list'})
      if(!alive.current)return
      setData({...next,teams:next.teams||data?.teams||[]})
      setDraft(next.meet?.status==='draft'?cleanDraft(next.meet,next.people):null)
      setDirty(false)
      setNote({'km-save':demo?'Utkast sparat för övningen.':'Utkast sparat.','km-publish':demo?'Publicerad i övningsläget.':'Publicerad i Klubbrummet.',
        'km-enter':'Dina grenval är sparade.','km-seed':'Startlistan är låst. Du kan nu simulera första heatet.',
        'km-race':next.meet?.status==='finished'?'KM är avgjort. Öppna en gren för att se resultaten.':'Heatet är avgjort. Du kan nu se reprisen.',
        'km-delete':'Utkastet är borttaget.'}[action]||'')
      if(data&&action!=='km-race')top.current?.scrollIntoView({block:'start'})
      return true
    }catch(e){
      if(!alive.current)return
      if(e.status===403||e.status===401){setData(null);setDraft(null);setDirty(false)}
      setError(e.message||'Kunde inte hämta tävlingen.')
    }finally{
      lock.current=false
      if(alive.current)setBusy(false)
    }
  }
  const open=id=>send({action:'km-get',id})
  const back=()=>{if(leave())send({action:'km-list'})}
  const refresh=()=>{if(leave())meet?open(meet.id):back()}
  return <HistoryContext.Provider value={{request,coach,demo}}><div className="km" ref={top}>
    <div className="km-line km-split">
      {coach?<b className="km-brand">SWIM <em>LEGENDS</em></b>:<b>KM · Swim Legends</b>}
      <div className="km-line">
        {coach&&<button type="button" disabled={busy} onClick={()=>leave()&&switchMode()}>{demo?'Till mina tävlingar':'Övningsläge'}</button>}
        {!demo&&!draft&&<button type="button" disabled={busy} onClick={refresh}>Uppdatera ↻</button>}
      </div>
    </div>
    {demo&&coach&&<p className="km-hint">Övningsläge · Prova med exempelspelare. Allt försvinner när du lämnar vyn.</p>}
    {error&&<div className="km-line"><p role="alert">{error}</p>
      <button type="button" disabled={busy} onClick={refresh}>Hämta igen</button>
      {meet&&<button type="button" onClick={back}>Till översikten</button>}</div>}
    {busy&&<p role="status">Uppdaterar tävlingen…</p>}
    {note&&<p role="status" className="km-hint">{note}</p>}
    {data&&<fieldset className="km-field" disabled={busy}>
      {draft?<><Editor {...{draft,profiles,send,back}} groups={data.groups} people={data.people} teams={data.teams}
        change={next=>{setDraft(next);setDirty(true);setNote('')}}/>
        {draft.id&&<button type="button" className="km-delete" onClick={()=>send({action:'km-delete'})}>Ta bort utkast</button>}</>:
      !meet?<List {...{...data,coach,open,series}} create={()=>{setDraft(newChampionship(data.groups));setNote('')}}/>:
      <>
        <button type="button" className="km-back" onClick={back}>← Alla KM</button>
        <Banner {...{coach,meet,people:data.people}}/>
        <Competition key={meet.id} {...{...data,coach,send}} markDirty={changed=>{setDirty(changed);setNote('')}}/>
      </>}
    </fieldset>}
  </div></HistoryContext.Provider>
}

export default function Championships(props){
  const [demo,switchDemo]=useState(!!props.demoOnly)
  const [series,setSeries]=useState(!!props.seriesOnly)
  const Panel=series?SeasonDesk:Desk
  const desk=<Panel key={String(demo)} {...props} demo={demo} switchMode={()=>switchDemo(!demo)} series={()=>setSeries(!series)}/>
  return props.coach?<div className="sc-game lc-club"><div className="lc-body">{desk}</div></div>:desk
}
