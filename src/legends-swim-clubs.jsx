import React,{useLayoutEffect,useRef,useState} from 'react'
import { swimClub,swimClubs } from '../shared/legends-swim-clubs.js'
import { clubCrest } from './legends-graphics/club-crest.js'
import './legends-swim-clubs.css'

const logos=new Set([
  'agir','njurunda','umea','lulea','harnosand','matfors',
  'skelleftea','solleftea','ornskoldsvik','pitea',
  'timra','boden','sss','dorotea','burea','iksu','hoga',
])

export function Badge({id,children}){
  const [failed,setFailed]=useState(null)
  if(!logos.has(id)||failed===id)return children??<PaintedBadge id={id}/>
  return <img key={id} className="sl-club-logo" data-club={id} alt="" loading="lazy" decoding="async"
    src={'/swim-legends-clubs/'+id+'.png'} onError={()=>setFailed(id)}/>
}

function PaintedBadge({id}){
  const ref=useRef(null)
  useLayoutEffect(()=>{
    const c=ref.current.getContext('2d')
    c.clearRect(0,0,120,120)
    clubCrest(c,60,60,118,false,id)
  },[id])
  return <canvas aria-hidden="true" ref={ref} width="120" height="120"/>
}

export function ClubPicker({model,change,initiallyOpen=true,children}){
  const current=swimClub(model.swimClub)
  const [open,setOpen]=useState(initiallyOpen)
  return <div className="sl-affiliation" role="group" aria-label="Spelklubb">
    <button className="sl-club-toggle" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Badge id={model.swimClub}/>Spelklubb <span>{current.short}</span>
      <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 6 5 5 5-5"/></svg>
    </button>
    {open&&<>
    <div className="sl-clubs">
      {Object.entries(swimClubs).map(([id,club])=>
        <button key={id} type="button" aria-pressed={current===club} title={club.name}
          style={{'--badge-color':club.ink,'--badge-light':club.accent}}
          onClick={()=>current!==club&&change({...model,swimClub:id})}>
          <Badge id={id}/>{club.name}
        </button>)}
    </div>
    <small>Valet ändrar klubbmärket i spelet. Du behåller din träningsgrupp.</small>
    {children}
    </>}
  </div>
}

export function ClubBadge({model,edit}){
  const club=swimClub(model.swimClub)
  return <button type="button" className="sl-affiliation-link" aria-label={'Byt spelklubb · '+club.name} onClick={edit}>
    <Badge id={model.swimClub}/>{club.name}
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 3 5 5-5 5"/></svg>
  </button>
}
