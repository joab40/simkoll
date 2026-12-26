import { stageNames } from '../shared/legends-levels.js'
import React,{useRef,useState} from 'react'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import { eventLabel,kmTime,lengthsFor,placings } from '../shared/legends-km-engine.js'
import { fieldSize,participantIds,roundNames } from '../shared/legends-km.js'
import { classLabel,raceCategory } from '../shared/legends-special.js'
import { strokeName } from '../shared/legends-player.js'
import { Playback } from './legends-club-race.jsx'
import { startingTeams } from './legends-arena/relay.js'
import { Figure } from './legends-club.jsx'

const label=h=>roundNames[h.round]+(h.round==='final'?'':' '+h.number)
const members=(e,row)=>e.relay?e.teams[row.id].ids:[row.id]
const nickname=(map,id)=>map.get(id)?.nickname||'Ej synlig'
const entryName=(e,map,row)=>e.relay?e.teams[row.id].name:nickname(map,row.id)
const Arena=deferredPanel(()=>import('./legends-arena.jsx'),'Hämtar tävlingsarenan…')

const StartingTeams=deferredPanel(()=>import('./legends-relay-intro.jsx'),'Hämtar lagen…')

export function arenaHeat(meet,heat,lanes,preferred){
  const partial=lanes.length<heat.entries.filter(e=>e.total).length
  return {lanes,event:meet.events[heat.event],techniques:heat.techniques,pool:meet.pool,laneCount:meet.lanes,
    round:label(heat),partial,preferred,meetId:meet.id,meetDate:meet.meet_date,group:meet.group_ids[0],heatIndex:meet.heats.indexOf(heat)}
}

export function ArenaReplay({meet,event,heat,people,me,lanes=replayLanes(meet,event,heat,people)}){
  const [open,setOpen]=useState(false)
  if(!heat.done&&!event.relay)return null
  const teams=heat.done?lanes:startingTeams(heat.entries,event,meet.pool,people)
  const preferred=event.relay?heat.entries.find(row=>members(event,row).includes(me))?.lane:undefined
  const partial=teams.length<heat.entries.filter(e=>heat.done?e.total:!e.dns).length
  const visibilityNote=partial&&<p>Endast banor där alla avatarer är synliga visas.</p>
  if(!teams.length)return visibilityNote
  const round=label(heat)
  return <>
    <button className="km-arena-open" type="button" onClick={()=>setOpen(true)} aria-haspopup="dialog">
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
        <circle cx="16" cy="16" r="15" fill="#ffdb43"/><path d="M12 9L23 16L12 23Z" fill="#082044"/>
      </svg>
      <span>{heat.done?'Se heatet i 3D':'Visa lagpresentation'}<small>{round} · {meet.pool} m · {teams.length} {event.relay?'lag':'simmare'}</small></span>
      <b aria-hidden="true">→</b>
    </button>
    {visibilityNote}
    {open&&createPortal(<ChatReadDialog title={meet.title} eyebrow={(heat.done?'Repris':'Startfält')+' · '+eventLabel(event)+' · '+round}
      className="km-arena-dialog" onClose={()=>setOpen(false)} closeLabel={heat.done?'Stäng reprisen':'Stäng lagpresentationen'}>
      {heat.done?<Arena heat={arenaHeat(meet,heat,lanes,preferred)}/>:
        <StartingTeams teams={teams} preferred={preferred}/>}
    </ChatReadDialog>,document.body)}
  </>
}

function Entries({meet,me,people,coach,send,markDirty}){
  const previous=meet.events.flatMap((e,i)=>!e.relay&&e.ids.includes(me)?[i]:[])
  const [choices,choose]=useState(previous)
  const self=meet.entry_mode==='self'
  const editable=self&&!coach
  const total=meet.events.reduce((s,e)=>s+fieldSize(e),0)
  return <>
    <div className="km-line km-split"><h3>Grenprogram</h3><span>{total} starter</span></div>
    <p>{editable?'Välj vilka individuella grenar din avatar ska simma. Tränaren väljer lagen.':
      self?'Simmarna kan välja grenar tills du skapar heaten. Tomma grenar hoppas över.':'Tränaren ansvarar för startlistorna.'}</p>
    {meet.events.map((e,i)=>{
      const entered=participantIds(e).includes(me)
      const rows=e.relay?e.teams:e.ids
      return <div key={i} className="km-line km-event">
        <span className="km-no">{i+1}</span>
        <details><summary>{eventLabel(e)} <small> · {rows.length} {e.relay?'lag':'starter'}</small></summary>
          {e.relay?rows.map(t=><p key={t.name}><b>{t.name}</b> · {t.ids.map(id=>nickname(people,id)).join(' → ')}</p>):
            <p>{rows.map(id=>nickname(people,id)).join(', ')||'Inga anmälda ännu.'}</p>}
        </details>
        {editable&&!e.relay?<button type="button" aria-pressed={choices.includes(i)}
          onClick={()=>{
            const next=choices.includes(i)?choices.filter(n=>n!==i):[...choices,i]
            choose(next)
            markDirty(next.length!==previous.length||previous.some(n=>!next.includes(n)))
          }}>{choices.includes(i)?'✓ Vald':'Välj'}</button>:
          entered&&<b className="km-highlight">Din start</b>}
      </div>
    })}
    {editable&&meet.events.some(e=>!e.relay)&&<button type="button" className="sc-primary"
      onClick={()=>send({action:'km-enter',choices,previous})}>Spara mina grenar · {choices.length}</button>}
    {coach&&<div className="km-line km-split km-foot">
      <button type="button" onClick={()=>send({action:'km-reopen'})}>Tillbaka till utkast</button>
      <button type="button" className="sc-primary" disabled={!total} onClick={()=>{
        if(!self||window.confirm('Stäng anmälan och skapa heaten med nuvarande startlistor?'))send({action:'km-seed'})
      }}>Skapa heat →</button>
    </div>}
  </>
}

function Splits({event,pool,people,row}){
  const strokes=lengthsFor(event,pool)
  const ids=members(event,row)
  let elapsed=0,legTime=0
  return <div className="km-splits">
    {row.times.map((time,i)=>{
      const leg=event.relay?Math.floor(i*pool/event.distance):0
      const start=i===0||event.relay&&i*pool%event.distance===0
      elapsed+=time
      legTime=start?time:legTime+time
      return <React.Fragment key={i}>
        {start&&<p>{nickname(people,ids[leg])} · {leg?'Växling':'Reaktion'} {kmTime(row.reactions[leg]).replace(/^0/,'')} s</p>}
        <span>{(i+1)*pool} m</span><span>{strokeName(strokes[i])}</span><span>+{kmTime(time)}</span><b>{kmTime(elapsed)}</b>
        {event.relay&&(i+1)*pool%event.distance===0&&<p>Sträcka {leg+1} · {kmTime(legTime)}</p>}
      </React.Fragment>
    })}
  </div>
}

function Winners({people,event,rows}){
  return rows.filter(r=>r.place===1).map(row=>{
    const swimmers=members(event,row).map(id=>people.get(id)).filter(Boolean)
    if(!swimmers.length)return null
    return <div key={row.id} className="km-winner">
      <div><small>{rows[1]?.place===1?'DELAD SEGER':event.relay?'VINNANDE LAG':'GRENSEGRARE'}</small>
        <h3>{entryName(event,people,row)}</h3><b>{kmTime(row.total)}</b>
      </div>
      <div className="km-team" aria-hidden="true">{swimmers.map(p=><Figure key={p.id} person={p}/>)}</div>
    </div>
  })
}

function Results({people,me,meet,event,rows,done,overall=false,qualifying=false,final,complete=false}){
  const [filter,setFilter]=useState('')
  const group=row=>row.raceClass==='mixed'?'mixed':raceCategory(row.raceClass)
  const division=row=>row.stage&&group(row)?group(row)+'/'+row.stage:null
  const classes=[...new Set(rows.flatMap(row=>[group(row),division(row)]).filter(Boolean))]
  const selected=overall&&classes.includes(filter)?filter:''
  const visible=selected?placings([{done:true,entries:rows.filter(r=>group(r)===selected||division(r)===selected)}]):rows
  const label=id=>id==='mixed'?'Mixad lagkapp':classLabel(id)
  return <div className="km-results">
    {overall&&classes.length>0&&<div className="km-line"><label>Tävlingsklass <select value={selected} onChange={e=>setFilter(e.target.value)}>
      <option value="">Alla klasser</option>
      {classes.map(id=>{
        const [category,stage]=id.split('/')
        return <option key={id} value={id}>{label(category)}{stage&&' · '+stageNames[stage]}</option>
      })}
    </select></label></div>}
    {complete&&<Winners people={people} event={event} rows={visible}/>}
    <div className="km-result"><small>{overall?'Plats':'Bana'}</small><small>{event.relay?'Lag':'Simmare'}</small>
      <small>{done?'Tid':'Seedning'}</small></div>
    {visible.map(row=>{
      const ids=members(event,row)
      const person=people.get(ids[0])
      const canExpand=done&&row.total
      const Tag=canExpand?'details':'div'
      const Head=canExpand?'summary':'div'
      return <Tag key={row.id} className={ids.includes(me)?'km-own':''}>
        <Head className="km-result">
          <b className="km-no">{overall?row.place:row.lane}</b>
          <div className="km-name">
            {person&&<Figure person={person}/>}
            <div><b>{entryName(event,people,row)}</b>
              {event.relay&&<small>{ids.map(id=>nickname(people,id)).join(' · ')}</small>}
              {row.raceClass&&<small>{label(row.raceClass)}{row.stage&&' · '+stageNames[row.stage]}</small>}
              {ids.includes(me)&&<small>Din start</small>}
              {qualifying&&final?.entries.some(q=>q.id===row.id)&&<small className="km-highlight">Till final</small>}
              {row.pb&&<small className="km-highlight">Nytt spel-PB</small>}
            </div>
          </div>
          <strong>{row.dns?'Ej start':kmTime(done?row.total:row.seed)}{canExpand?' ⌄':''}</strong>
        </Head>
        {canExpand&&<Splits {...{event,pool:meet.pool,people,row}}/>}
      </Tag>
    })}
    {!rows.length&&<p>Inga tider registrerade.</p>}
    {qualifying&&<p>Vid lika kvaltid avgör först seedningstid, sedan bana och heatordning.</p>}
    {done&&rows.length>0&&<p>Öppna en tid för att se reaktion och mellantider.</p>}
  </div>
}

export function replayLanes(meet,event,heat,people){
  const strokes=lengthsFor(event,meet.pool)
  return heat.entries.filter(row=>row.total&&members(event,row).every(id=>people.has(id))).map(row=>{
    const ids=members(event,row)
    const swimmers=strokes.map((_,i)=>people.get(ids[Math.floor(i*meet.pool/event.distance)]))
    const previous=event.relay?[]:meet.heats.slice(0,meet.heats.indexOf(heat))
      .filter(h=>h.done&&h.event===heat.event).flatMap(h=>h.entries)
      .filter(r=>r.id===row.id&&r.total).map(r=>r.total)
    return {...row,best:previous.length?Math.min(...previous):null,swimmers,techniques:heat.techniques||{},pool:meet.pool,strokes,title:row.lane+' · '+entryName(event,people,row)}
  })
}

function RaceDesk({meet,people,me,coach,send}){
  const {heats,events}=meet
  const next=heats.findIndex(h=>!h.done)
  const [picked,pick]=useState(next>=0?next:0)
  const [overall,showAll]=useState(next===-1)
  const index=Math.min(picked,heats.length-1)
  const heat=heats[index]
  const event=events[heat.event]
  const section=heats.filter(h=>h.event===heat.event)
  const final=section.find(h=>h.round==='final')
  const complete=section.every(h=>h.done)
  const rows=placings(final?.done?[final]:section)
  const outside=final?.done?placings(section.filter(h=>h.round==='qualify'))
    .filter(r=>!final.entries.some(q=>q.id===r.id)):[]
  // Include upcoming finals in the total before their qualifiers are known.
  const pendingFinals=new Set(heats.filter(h=>h.round==='qualify'&&!h.done).map(h=>h.event)).size
  const total=heats.length+pendingFinals
  const stage=useRef(null)
  const replay=overall&&final?.done?final:heat
  const lanes=replayLanes(meet,event,replay,people)
  function go(i,all=false){
    pick(i);showAll(all)
    stage.current?.scrollIntoView({block:'start'})
  }
  async function race(all){
    if(all&&!window.confirm('Avgöra alla återstående heat och finaler? Resultaten sparas direkt och går inte att köra om.'))return
    if(await send({action:'km-race',index:next,all})&&all)go(index,true)
  }
  const action=coach&&next!==-1
  const finished=heats.filter(h=>h.done).length
  return <>
    <div className="km-line km-split">
      <h3>{next===-1?'Slutresultat':finished+' av '+total+' heat avgjorda'}</h3>
      {action&&<div className="km-line">
        {meet.status==='seeded'&&<button type="button" onClick={()=>send({action:'km-reopen'})}>Öppna utkastet igen</button>}
        <button type="button" onClick={()=>race(true)}>Simulera resten av KM</button>
      </div>}
    </div>
    <div className="km-progress"><i style={{width:100*finished/total+'%'}}/></div>
    <div className="km-desk">
      <div className="km-programme">
        {events.map((e,i)=>{
          const first=heats.findIndex(h=>h.event===i)
          const unfinished=heats.findIndex(h=>h.event===i&&!h.done)
          return <button type="button" key={i} disabled={first===-1} aria-pressed={heat.event===i}
            onClick={()=>go(unfinished>=0?unfinished:first,unfinished<0)}>
            <span className="km-no">{i+1}</span><span>{eventLabel(e)}
              <small>{first===-1?'Inga starter':unfinished<0?'✓ Klar':next===unfinished?'Nästa start':'Väntar'}
                {participantIds(e).includes(me)&&' · Din start'}</small></span>
          </button>
        })}
      </div>
      <div className="km-pane" ref={stage}>
        <h3>{heat.event+1}. {eventLabel(event)}</h3>
        <div className="km-line">
          {section.map(h=><button type="button" key={label(h)} aria-pressed={!overall&&h===heat}
            onClick={()=>go(heats.indexOf(h))}>{h.done?'✓ ':''}{label(h)}</button>)}
          {section.some(h=>h.done)&&<button type="button" aria-pressed={overall} onClick={()=>showAll(true)}>
            {complete?'Resultat':'Ställning'}</button>}
        </div>
        {(!overall||section.length===1||final?.done)&&<ArenaReplay key={heats.indexOf(replay)}
          meet={meet} event={event} heat={replay} lanes={lanes} people={people} me={me}/>}
        {overall?<>
          {section.length>1&&!final?.done&&<p>Välj ett avgjort heat ovan för att se det i 3D.</p>}
          <Results key={heat.event} {...{people,me,meet,event,rows,final,complete}} overall done qualifying={!!final&&!complete}/>
          {!!outside.length&&<details><summary>Övriga försökstider · {outside.length}</summary>
            <Results {...{people,me,meet,event}} rows={outside} overall done/>
          </details>}
        </>:<>
          <Results {...{people,me,meet,event,final}} rows={heat.entries} done={heat.done} qualifying={heat.round==='qualify'}/>
          {lanes.length>0&&<Playback key={index} championship lanes={lanes}/>}
        </>}
        {action&&(next===index&&!overall?<div className="km-foot">
          <p>Officiellt spellopp. Tiden sparas en gång. Därefter kan du se loppet i repris.</p>
          <button type="button" className="sc-primary" onClick={()=>race(false)}>Simulera {label(heat).toLowerCase()} →</button>
        </div>:<button type="button" className="sc-primary" onClick={()=>go(next)}>Nästa start · {eventLabel(events[heats[next].event])} →</button>)}
      </div>
    </div>
  </>
}

export function Competition({meet,people,me,coach,send,markDirty}){
  const map=new Map(people.map(person=>[person.id,person]))
  // Keep the selected heat after it finishes so its replay is one tap away.
  return meet.status==='open'?<Entries key={meet.revision} {...{meet,me,coach,send,markDirty}} people={map}/>:
    <RaceDesk {...{meet,me,coach,send}} people={map}/>
}
