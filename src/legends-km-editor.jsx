import React,{useRef,useState} from 'react'
import { strokeName } from '../shared/legends-player.js'
import { eventChoices,eventCode,eventLabel } from '../shared/legends-km-engine.js'
import { fieldSize,kmSettings,participants } from '../shared/legends-km.js'
import { distribute,newTeam } from '../shared/legends-club.js'
import { Figure,Lineups } from './legends-club.jsx'

const steps=['Tävling','Grenprogram','Startlistor']
function errorFor(settings,groups,people,publish){
  try{kmSettings(settings,groups.map(g=>g.id),people,publish);return ''}
  catch(e){return e.message}
}

function groupsChanged(draft,group_ids,people){
  const keep=new Set(people.filter(p=>group_ids.includes(p.group)).map(p=>p.id))
  const events=draft.events.map(e=>e.relay?
    {...e,teams:e.teams.map(t=>({...t,ids:t.ids.map(id=>keep.has(id)?id:null)}))}:
    {...e,ids:e.ids.filter(id=>keep.has(id))})
  return {...draft,group_ids,events}
}
export const cleanDraft=(meet,people)=>groupsChanged(meet,meet.group_ids,people)

function Settings({draft,update,groups,people}){
  const {group_ids}=draft
  function poolSize(pool){
    const choices=eventChoices(pool).map(eventCode)
    const events=draft.events.filter(e=>choices.includes(eventCode(e)))
    if(events.length===draft.events.length||window.confirm('Ta bort grenar som kräver 25 m-bassäng?'))update({pool,events})
  }
  return <section className="km-pane">
    <h3>Tävlingsuppgifter</h3>
    <div className="km-form">
      <label>Tävlingsnamn<input value={draft.title} maxLength={64} onChange={e=>update({title:e.target.value})}/></label>
      <label>Arena<input value={draft.venue} maxLength={60} onChange={e=>update({venue:e.target.value})}/></label>
      <label>Tävlingsdag<input type="date" value={draft.meet_date} onChange={e=>update({meet_date:e.target.value})}/></label>
      <label>Bassäng<select value={draft.pool} onChange={e=>poolSize(Number(e.target.value))}>
        <option value="25">25 m · Kortbana</option><option value="50">50 m · Långbana</option>
      </select></label>
      <label>Banor<select value={draft.lanes} onChange={e=>update({lanes:Number(e.target.value)})}>
        {[4,6,8].map(n=><option key={n} value={n}>{n} banor</option>)}
      </select></label>
      <label>Tävlingsform<select value={draft.format} onChange={e=>update({format:e.target.value})}>
        <option value="direct">Direktfinal</option><option value="qualify">Försök och final</option>
      </select></label>
      <label>Anmälan<select value={draft.entry_mode} onChange={e=>{
        const entry_mode=e.target.value
        const clear=entry_mode==='self'&&draft.events.some(e=>!e.relay&&e.ids.length)
        if(clear&&!window.confirm('Byt till egen anmälan och töm de individuella startlistorna? Lagen finns kvar.'))return
        update({entry_mode,...(clear&&{events:draft.events.map(e=>e.relay?e:{...e,ids:[]})})})
      }}>
        <option value="coach">Tränaren väljer</option><option value="self">Simmarna väljer</option>
      </select></label>
    </div>
    <p>{draft.format==='qualify'?'Fler starter än banor ger försöksheat. De snabbaste går vidare till final.':'Tiderna från alla heat avgör placeringen direkt.'}
      {' '}{draft.entry_mode==='self'?'Efter publicering väljer simmarna egna grenar i Klubbrummet. Du sätter ihop lagkapperna.':'Du väljer simmare per gren i sista steget.'}</p>
    <h3>Träningsgrupper</h3>
    <div className="km-line">{groups.map(g=>{
      const selected=group_ids.includes(g.id)
      return <button type="button" key={g.id} aria-pressed={selected} onClick={()=>{
        const next=groupsChanged(draft,selected?group_ids.filter(id=>id!==g.id):[...group_ids,g.id],people)
        if(participants(next).size===participants(draft).size||window.confirm('Ta bort gruppens starter från utkastet?'))update(next)
      }}>{selected?'✓ ':''}{g.name} · {people.filter(p=>p.group===g.id).length}</button>
    })}</div>
  </section>
}

function Programme({draft,update,swimmers}){
  const {events,pool}=draft
  const choices=eventChoices(pool)
  function move(i,n){
    const next=events.slice()
    next.splice(i+n,0,...next.splice(i,1))
    update({events:next})
  }
  function toggle(e,index){
    if(index>=0){
      if(!fieldSize(events[index])||window.confirm('Ta bort '+eventLabel(e)+' och grenens startlista?'))update({events:events.filter((_,i)=>i!==index)})
      return
    }
    const entrants=e.relay?
      {teams:distribute(swimmers,Array.from({length:Math.min(32,Math.max(1,Math.floor(swimmers.length/4)))},(_,i)=>newTeam(i)),draft.meet_date)}:
      {ids:draft.entry_mode==='self'?[]:swimmers.slice(0,128).map(p=>p.id)}
    update({events:[...events,{...e,...entrants}]})
  }
  const categories=[...new Set(choices.map(e=>e.relay?'relay':e.stroke))]
  return <div className="km-columns">
    <section className="km-pane">
      <h3>Välj grenar</h3>
      <p>{pool} m-bassäng · Distanser i meter</p>
      {categories.map(group=><div key={group} className="km-distances">
        <b>{group==='relay'?'Lagkapp':strokeName(group)}</b>
        <div className="km-line">{choices.filter(e=>(e.relay?'relay':e.stroke)===group).map(e=>{
          const i=events.findIndex(row=>eventCode(e)===eventCode(row))
          return <button type="button" key={eventCode(e)} aria-label={eventLabel(e)} aria-pressed={i>=0} onClick={()=>toggle(e,i)}>
            {i>=0?'✓ ':''}{e.relay?eventLabel(e):e.distance}
          </button>
        })}</div>
      </div>)}
    </section>
    <section className="km-pane"><h3>Startordning · {events.length}</h3>
      {!events.length&&<p>Välj distanser så hamnar de här i den ordning du väljer dem.</p>}
      {events.map((e,i)=><div key={eventCode(e)} className="km-line km-order">
        <span className="km-no">{i+1}</span><b>{eventLabel(e)}</b>
        <button type="button" disabled={!i} aria-label={'Flytta upp '+eventLabel(e)} onClick={()=>move(i,-1)}>↑</button>
        <button type="button" disabled={i===events.length-1} aria-label={'Flytta ner '+eventLabel(e)} onClick={()=>move(i,1)}>↓</button>
        <button type="button" aria-label={'Ta bort '+eventLabel(e)} onClick={()=>toggle(e,i)}>×</button>
      </div>)}
    </section>
  </div>
}

function Entries({draft,update,swimmers,profiles,teams,focus,jump}){
  const {events}=draft
  const i=Math.min(focus,events.length-1)
  const event=events[i]
  const ids=new Set(swimmers.map(p=>p.id))
  const reusable=teams.filter(t=>t.ids.every(id=>ids.has(id)))
  const names=new Map(profiles.map(p=>[p.id,p.displayName||p.username]))
  const patch=changes=>update({events:events.map((e,index)=>index===i?{...e,...changes}:e)})
  return <>
    <div className="km-line km-pick">
      <label>Gren<select value={i} onChange={e=>jump(Number(e.target.value))}>
        {events.map((e,n)=><option key={n} value={n}>{n+1}. {eventLabel(e)} · {fieldSize(e)} {e.relay?'lag':'starter'}</option>)}
      </select></label>
      <div className="km-line">
        <button type="button" disabled={!i} onClick={()=>jump(i-1)}>← Föregående</button>
        <button type="button" disabled={i===events.length-1} onClick={()=>jump(i+1)}>Nästa gren →</button>
      </div>
    </div>
    {event.relay?<div className="km-pane">
      <div className="km-line km-split"><h3>Laguppställning</h3>
        {reusable.length>0&&<button type="button" onClick={()=>{
          if(window.confirm('Ersätta lagen med de senast publicerade lagen från Lagbyggaren?'))patch({teams:reusable.slice(0,32)})
        }}>Hämta från Lagbyggaren</button>}
      </div>
      <Lineups key={i} km coach profiles={profiles} data={{week:draft.meet_date,people:swimmers}} draft={{teams:event.teams,event:event.stroke}}
        edit={next=>patch({teams:next.teams})}/>
    </div>:<section className="km-pane">
      <div className="km-line km-split">
        <h3>{event.ids.length} av {swimmers.length} simmare</h3>
        <div className="km-line">
          <button type="button" onClick={()=>patch({ids:[...ids].slice(0,128)})}>Välj alla</button>
          <button type="button" onClick={()=>patch({ids:[]})}>Rensa</button>
          {events.filter(e=>!e.relay).length>1&&<button type="button" onClick={()=>{
            if(window.confirm('Använd samma startlista för alla individuella grenar?'))update({events:events.map(e=>e.relay?e:{...e,ids:event.ids})})
          }}>Samma i alla grenar</button>}
        </div>
      </div>
      {draft.entry_mode==='self'&&<p>Simmarna kan ändra sina egna val när tävlingen är publicerad.</p>}
      {!swimmers.length&&<p>Be betaspelarna gå med i Klubbrummet. Du kan spara utkastet under tiden.</p>}
      <div className="km-people">{swimmers.map(p=>{
        const selected=event.ids.includes(p.id)
        return <button type="button" key={p.id} aria-pressed={selected} disabled={!selected&&event.ids.length>=128}
          onClick={()=>patch({ids:selected?event.ids.filter(id=>id!==p.id):[...event.ids,p.id]})}>
          <Figure person={p}/><span><b>{p.nickname}</b><small>{names.get(p.profileId)||'Nivå '+p.level}</small></span><i>{selected?'✓':''}</i>
        </button>
      })}</div>
    </section>}
    <div className="km-line km-overview">{events.map((e,n)=><button type="button" key={n} aria-pressed={i===n} onClick={()=>jump(n)}>
      {n+1}. {eventLabel(e)} · {fieldSize(e)}</button>)}</div>
  </>
}

export function Editor({draft,change,groups,people,profiles,teams,send,back}){
  const [step,selectStep]=useState(0)
  const [focus,selectEvent]=useState(0)
  const stepsBar=useRef(null)
  function setStep(next){
    selectStep(next)
    stepsBar.current.scrollIntoView({block:'start'})
  }
  function jump(index){
    selectEvent(index)
    stepsBar.current.scrollIntoView({block:'start'})
  }
  const swimmers=people.filter(p=>draft.group_ids.includes(p.group))
  const basic=errorFor({...draft,events:[]},groups,people,false)
  const issue=errorFor(draft,groups,people,false)
  const publish=errorFor(draft,groups,people,true)
  const update=fields=>change({...draft,...fields})
  const disabled=n=>n>0&&!!basic||n===2&&!draft.events.length
  function save(action){
    const {id,revision,title,venue,meet_date,pool,lanes,entry_mode,format,group_ids,events}=draft
    send({action,id,revision,settings:{title,venue,meet_date,pool,lanes,entry_mode,format,group_ids,events}})
  }
  return <>
    <div className="km-line km-split">
      <button type="button" onClick={back}>← Översikt</button>
      <b>{draft.id?'Ändra utkast':'Nytt klubbmästerskap'}</b>
      <button type="button" disabled={!!issue} onClick={()=>save('km-save')}>Spara utkast</button>
    </div>
    <div className="km-steps" ref={stepsBar}>{steps.map((s,i)=><button type="button" key={s} disabled={disabled(i)}
      aria-pressed={step===i} onClick={()=>setStep(i)}><i>{i+1}</i>{s}</button>)}</div>
    {step===0?<Settings {...{draft,update,groups,people}}/>:step===1?<Programme {...{draft,update,swimmers}}/>:
      <Entries {...{draft,update,swimmers,profiles,teams,focus,jump}}/>}
    <div className="km-line km-split km-foot">
      <p role="status">{(step===2?publish:issue)||draft.events.length+' grenar · '+participants(draft).size+' simmare · '+draft.lanes+' banor'}</p>
      <div className="km-line">
        {step>0&&<button type="button" onClick={()=>setStep(step-1)}>Tillbaka</button>}
        {step!==2?<button type="button" className="sc-primary" disabled={disabled(step+1)} onClick={()=>setStep(step+1)}>
          {steps[step+1]} →</button>:<button type="button" className="sc-primary" disabled={!!publish} onClick={()=>save('km-publish')}>Publicera i Klubbrummet →</button>}
      </div>
    </div>
  </>
}
