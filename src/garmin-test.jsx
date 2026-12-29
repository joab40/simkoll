import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { LegendsBeta } from './swim-legends.jsx'

export default function GarminTest({code,profileId,legendsEnabled}) {
  const field=useRef(null), request=useRef(null)
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const [workout,show]=useState(null)
  useEffect(()=>()=>request.current?.abort(),[])
  function clear(){
    request.current?.abort()
    request.current=null
    field.current.value=''
    wait(false);warn('');show(null)
  }
  async function load(event) {
    event.preventDefault()
    if(request.current)return
    const key=field.current.value.trim()
    clear()
    if(!key)return warn('Ange din personliga Garmin-nyckel.')
    const controller=new AbortController()
    request.current=controller
    wait(true)
    try {
      const result=await apiRequest('/api/training',code,{
        method:'POST',signal:controller.signal,cache:'no-store',redirect:'error',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'garmin-test',profileId,key}),
      })
      if(!result.workout?.lengths?.length)throw new Error()
      if(!controller.signal.aborted)show(result.workout)
    } catch(e) {
      if(!controller.signal.aborted)warn(e.status?e.message:'Hämtningen avbröts. Kontrollera uppkopplingen och försök igen.')
    } finally {
      if(request.current===controller){request.current=null;wait(false)}
    }
  }
  return <section className="flight-profile-setting garmin-test">
    <details onToggle={event=>{if(!event.currentTarget.open)clear()}}>
      <summary>Garmin Connect · Testa hämtning</summary>
      <p>Hämta ditt senaste synkade pass i en 25- eller 50-metersbassäng. Testet gäller eget, privat bruk. Använd bara din egen <a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noopener noreferrer">personliga API-nyckel från Garmin Connect</a>.</p>
      <p id="garmin-key-info">Nyckeln ger åtkomst till dina Garmin-data. Simkolls server använder den en gång för att läsa passet. Varken nyckeln eller passet sparas i Simkoll. Testet ger ingen närvaro eller energi.</p>
      <form onSubmit={load} autoComplete="off">
        <label>Personlig API-nyckel
          <input type="password" ref={field} required maxLength={2048} disabled={busy} autoComplete="off"
            aria-describedby="garmin-key-info" placeholder="Klistra in nyckeln här" spellCheck={false} autoCapitalize="none" />
        </label>
        <div className="settings-actions">
          <button type="submit" className="primary-button" disabled={busy}>{busy?'Hämtar från Garmin…':'Hämta senaste bassängpasset'}</button>
          <button type="button" className="text-button" onClick={clear}>{busy?'Avbryt':'Rensa'}</button>
        </div>
      </form>
      {error&&<p role="alert">{error}</p>}
      {workout&&<div className="garmin-pass">
        <strong role="status">Pass hämtat {workout.date&&'· '+workout.date}</strong>
        <span>{workout.distance} m · {workout.lengths.length} längder · {workout.pool} m bana</span>
        <span>{workout.sets.length} intervall{workout.sets.length!==1?'er':''} · {Math.floor(workout.active/6000)} min {Math.floor(workout.active/100)%60} s simtid</span>
        {legendsEnabled&&<LegendsBeta {...{code,profileId,workout}} refresh={()=>show(null)}/>}
      </div>}
    </details>
  </section>
}
