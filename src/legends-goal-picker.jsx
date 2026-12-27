import React,{useState} from 'react'
import { directions,goalCourses,recordClass,strokes } from '../shared/legends-special.js'
import { playerCategory,strokeName } from '../shared/legends-player.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { parseRecordTime } from '../shared/legends-record-book.js'
import { lookupRecord } from './legends-arena/records.js'
import { usePublished } from './legends-studio-context.js'
import './legends-speed.css'

export const targets={club:'Klubbrekord',SR:'Svenskt rekord',VR:'Världsrekord'}
export function benchmarks({stroke,distance,pool},category,stage,changes){
  if(!category)return []
  const {level}=recordClass(category,stage||'youth')
  return Object.entries(targets).map(([id,label])=>{
    const key=id==='club'?level:id
    const row=lookupRecord([pool,distance,stroke].join('-'),category,key,changes)
    return {id,label:key==='KJR'?'Klubbrekord · Junior':label,total:row?.total}
  })
}

export function courseFor(goal,model){
  const stroke=goal?.stroke||(strokes.includes(model.favoriteStroke)?model.favoriteStroke:'freestyle')
  return {stroke,distance:goal?.distance||50,pool:goal?.pool||25}
}

export function CourseFields({course,change}){
  const {stroke,pool,distance}=course
  return <div className="sf-fields">
    <label>Simsätt<select value={stroke} onChange={e=>{
      const stroke=e.target.value
      change({stroke,pool,distance:goalCourses[stroke].includes(distance)?distance:50})
    }}>{strokes.map(id=><option key={id} value={id}>{strokeName(id)}</option>)}</select></label>
    <label>Distans<select value={distance} onChange={e=>change({...course,distance:+e.target.value})}>
      {goalCourses[stroke].map(n=><option key={n} value={n}>{n} m</option>)}</select></label>
    <label>Bassäng<select value={pool} onChange={e=>change({...course,pool:+e.target.value})}>
      {[25,50].map(n=><option key={n} value={n}>{n} m</option>)}</select></label>
  </div>
}

const icons={time:'M9 2h6m-3 0v3m6 2 2-2M12 9v4l3 2M21 14a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  record:'M6 3h12v5a6 6 0 0 1-12 0V3m0 2H2q0 6 5 6m11-6h4q0 6-5 6m-5 3v6m-4 1h8',
  all:'M2 7q2-3 5 0t5 0 5 0 5 0M2 12q2-3 5 0t5 0 5 0 5 0M2 17q2-3 5 0t5 0 5 0 5 0',
  avatar:'M12 2l2.8 6.4L22 9l-5.4 4.7 1.7 7.3-6.3-3.8L5.7 21l1.7-7.3L2 9l7.2-.6Z',
  friends:'M2 20a7 7 0 0 1 14 0M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0m3-4a4 4 0 0 1 0 8m1 3q5 1 5 6'}

export function GoalPicker({model,goal,stage,session,saveGoal,done,cancel}){
  const [kind,pick]=useState(goal?.kind||'')
  const [course,change]=useState(()=>courseFor(goal,model))
  const [record,setRecord]=useState(goal?.record||'VR')
  const [input,type]=useState(goal?.time?kmTime(goal.time):'')
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const records=usePublished('records')?.value
  const time=parseRecordTime(input)
  const valid=kind==='time'?time>=course.distance*25&&time<=course.distance*600:!!kind
  const line=benchmarks(course,playerCategory(model),stage,records).find(row=>row.id===record)
  async function submit(e){
    e.preventDefault()
    if(busy||!valid)return
    wait(true);fail('')
    try{
      const request=kind==='time'?{action:'special-goal',...course,time}:
        {action:'special-direction',kind,...(kind==='record'?{...course,record}:{})}
      if(saveGoal){
        if(!await saveGoal(request))return
      }else{
        await session.ask({action:'center'})
        await session.ask(request)
      }
      done(kind==='record'||kind==='time'?course:null)
    }catch(err){fail(err.message||'Kunde inte spara. Försök igen.')}
    finally{wait(false)}
  }
  return <form className="sf-picker" onSubmit={submit}>
    <div className="sf-choices" role="group" aria-label="Mitt mål i spelet">
      {Object.entries(directions).map(([id,label])=><button type="button" key={id} aria-pressed={kind===id}
        disabled={busy} onClick={()=>pick(id)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={icons[id]}/></svg>
        {label}
      </button>)}
    </div>
    {(kind==='record'||kind==='time')&&<>
      <CourseFields course={course} change={change}/>
      {kind==='record'?<div className="sf-fields">
        <label>Rekord<select value={record} onChange={e=>setRecord(e.target.value)}>
          {Object.entries(targets).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <strong>{line?.total?kmTime(line.total):'Tid saknas i rekordboken'}</strong>
      </div>:<label>Min måltid<input type="text" maxLength="8" value={input} placeholder={course.distance===50?'32,00':'1:12,50'}
        onChange={e=>type(e.target.value.trim())}/>{input&&!valid&&<small role="alert">Kontrollera tiden för {course.distance} m.</small>}</label>}
    </>}
    {error&&<p role="alert">{error}</p>}
    <div className="sf-buttons">
      <button type="button" disabled={busy} onClick={cancel}>{goal?'Avbryt':'Välj senare'}</button>
      <button type="submit" className="sc-primary" disabled={busy||!valid}>{busy?'Sparar…':'Spara mitt mål →'}</button>
    </div>
  </form>
}
