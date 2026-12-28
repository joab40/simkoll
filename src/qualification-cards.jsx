import React, { useEffect, useState } from 'react'
import { apiRequest } from './api-request.js'
import { formatTrainingTime as time } from '../shared/swim-times.js'
import './qualifications.css'

export function useQualifications(code, query='') {
  const [data,setData] = useState(null)
  const [error,setError] = useState('')
  const [revision,setRevision] = useState(0)
  const [saving,setSaving] = useState(null)
  const [loading,setLoading] = useState(true)
  const refresh = () => setRevision(v=>v+1)
  useEffect(()=>{
    const controller = new AbortController()
    const {signal} = controller
    setLoading(true)
    setError('')
    apiRequest('/api/profiles?qualifications=true'+query,code,{signal})
      .then(result=>{ if (!signal.aborted) setData(result) })
      .catch(e=>{ if (!signal.aborted) { setData(null); setError(e.message) } })
      .finally(()=>{ if (!signal.aborted) setLoading(false) })
    return ()=>controller.abort()
  },[code,query,revision])
  async function save(action,body,onSuccess=refresh) {
    if (saving || loading) return
    setSaving({action,...body})
    setError('')
    try {
      const result = await apiRequest('/api/profiles',code,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'qualification-'+action,...body})})
      if (action==='visibility') setData(current=>({...current,links:current.links.map(link=>
        link.meet_id===body.meetId ? {...link,automatic:false,visible:body.visible} : link)}))
      onSuccess(result)
    } catch (e) { setError(e.message) }
    finally { setSaving(null) }
  }
  const busy = !!saving
  const feedback = error ? <p role="alert">{error} <button type="button" className="text-button" onClick={refresh}>Uppdatera</button></p>
    : (loading || busy) && <small role="status">{busy?'Sparar…':'Hämtar kval…'}</small>
  return {data,save,saving,refresh,feedback,pending:loading || busy}
}

export function ClassPicker({profile,link,meet,api}) {
  const selected = !link || link.automatic ? '' : link.category ?? '__none'
  return <select value={selected} disabled={api.pending} aria-label={'Kvalklass för '+profile.displayName+' i '+meet.title+' '+meet.season}
    onChange={e=>{
      if (link?.visible && !window.confirm('Klassbytet döljer tävlingen för simmaren tills du visar den igen. Fortsätta?')) return
      api.save('class',{profileId:profile.id,meetId:meet.id,category:e.target.value==='__none' ? null : e.target.value})
    }}>
    <option value="">{link?.autoClass ? 'Auto · '+link.autoClass : 'Auto · ingen träff'}</option>
    <option value="__none">Ingen klass</option>
    {meet.classes.map(name=><option key={name}>{name}</option>)}
  </select>
}

function Assignment({profile,code}) {
  const api = useQualifications(code,'&profileId='+profile.id)
  return <>
    <small>Kontrollera klassen för tävlingsåret. När du visar tävlingen för simmaren sparas klassen som ditt val. Ett klassbyte döljer tävlingen igen.</small>
    {api.data?.meets.length===0 && <p>Skapa först en tävling i Kvalkollen.</p>}
    {api.data?.meets.map(meet=>{
      const link = api.data.links.find(l=>l.meet_id===meet.id)
      return <div key={meet.id} className="qual-link">
        <strong>{meet.title} · {meet.season}</strong>
        <ClassPicker {...{profile,meet,api,link}}/>
        <label><input type="checkbox" checked={api.saving?.meetId===meet.id && api.saving.action==='visibility' ? api.saving.visible : !!link?.visible} disabled={!link?.category || api.pending}
          onChange={e=>api.save('visibility',{meetId:meet.id,profileId:profile.id,category:link.category,automatic:link.automatic===true,visible:e.target.checked})}/>
          Visa i simmarvyn</label>
      </div>
    })}
    {api.feedback}
  </>
}

export function QualificationSettings({profile,code}) {
  const [open,setOpen] = useState(false)
  return <details className="qual-settings" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Kvalkollen <small>Välj klass och visa kval för simmaren</small></summary>
    {open && <Assignment key={profile.id} profile={profile} code={code}/>}
  </details>
}

const remaining = diff => (diff/100).toFixed(2).replace('.',',')+' s kvar'
export function QualEvent({item}) {
  const {event,status,top,courses} = item
  return <details className="qual-event">
    <summary>
      <span>{event}{top && <small>{top.pool} m bana · {time(top.result.time)} / kval {time(top.limit)} · {top.result.date}</small>}</span>
      <strong data-state={status}>{status==='qualified'?'Kvalad':top?remaining(top.diff):'Ingen sparad tid'}</strong>
    </summary>
    {courses.map(({pool,limit,result,diff})=><div key={pool}>
      <b>{pool} m bana · kvaltid {time(limit)}</b>
      {result ? <><span>Periodbästa {time(result.time)} · {diff<0?(-diff/100).toFixed(2).replace('.',',')+' s till godo':diff===0?'Exakt på kvaltiden':remaining(diff)}</span>
        <small>{result.meet && result.meet+' · '}{result.date}</small></> : <small>Ingen giltig Tempus-tid sparad för perioden</small>}
    </div>)}
  </details>
}

export function QualificationHome({code}) {
  const {data} = useQualifications(code)
  if (!data?.meets.length) return null
  return <section className="qual-card qual-home">
    <p className="eyebrow">Kvalkollen</p>
    {data.meets.map(meet=>{
      const qualified = meet.events.filter(e=>e.status==='qualified')
      const others = meet.events.filter(e=>e.status!=='qualified')
      return <article key={meet.id}>
        <h2>{meet.title} · {meet.season}</h2>
        <small>{meet.category} · {meet.starts} – {meet.ends}</small>
        <h3>{qualified.length ? 'Kvalad i '+qualified.length+(qualified.length===1?' gren':' grenar') : 'Din väg till kvalet'}</h3>
        {qualified.map(e=><QualEvent key={e.event} item={e}/>)}
        {!!others.length && <details><summary>Övriga grenar ({others.length})</summary>
          {others.map(e=><QualEvent key={e.event} item={e}/>)}</details>}
      </article>
    })}
    <small>Jämförelsen bygger på Tempus-resultat. Tränaren sköter anmälan separat.</small>
  </section>
}
