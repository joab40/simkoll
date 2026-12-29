import React, { useContext, useEffect, useRef, useState } from 'react'
import { gymConfig } from '../shared/legends-gym.js'
import { specialRules } from '../shared/legends-special.js'
import { techniqueDefaults } from '../shared/legends-technique.js'
import { StudioContext } from './legends-studio-context.js'
import { sendLegends } from './swim-legends.jsx'
import './legends-studio-editor.css'

// The database can reorder object keys, but the order of the shelves matters.
const same=(a,b)=>a===b||!!(a&&b&&typeof a==='object'&&typeof b==='object'&&
  Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k])))
export function useStudioEditor(kind,original){
  const {code,studio,publish,guard}=useContext(StudioContext)
  const [server,setServer]=useState(null)
  // A published profile can predate the current controls. Fill new
  // fields while the draft is loading, including the offline preview.
  const [initial]=useState(()=>{
    const saved=studio?.[kind]?.value||original
    return kind==='gym'?gymConfig(saved):kind==='special'?specialRules(saved):kind==='technique'?techniqueDefaults(saved):saved
  })
  const [changes,setChanges]=useState({past:[],value:initial,future:[]})
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const ref=useRef(0)
  const last=useRef({})
  const {value,past,future}=changes
  const dirty=!same(value,server?.draft||initial)
  const live=server?.live||initial
  const different=!same(value,live)
  const leave=()=>!busy&&(!dirty||window.confirm('Lämna utan att spara ändringarna?'))
  useEffect(()=>{
    if(guard)guard.current=leave
    const warn=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
    window.addEventListener('beforeunload',warn)
    return ()=>{if(guard)guard.current=null;window.removeEventListener('beforeunload',warn)}
  },[guard,busy,dirty])
  function change(next,field){
    if(busy||same(next,value))return
    const now=Date.now()
    const merge=field&&field===last.current.field&&now-last.current.time<550
    last.current={field,time:now}
    setChanges({past:merge?past:[...past.slice(-49),value],value:next,future:[]})
    setMessage('')
  }
  function step(back){
    last.current={}
    setChanges(back?{past:past.slice(0,-1),value:past.at(-1),future:[value,...future]}:
      {past:[...past,value],value:future[0],future:future.slice(1)})
    setMessage('')
  }
  async function sync(action,reviewed=false){
    if(action==='studio-publish'&&!window.confirm(kind==='dialogue'?
      (value.enabled?'Publicera de granskade replikerna för klubben?':'Stäng av samtalen för klubben? Vanliga speltips finns kvar.'):kind==='gym'?
      'Publicera gymregler för hela klubben? Befintliga PB och Gainz sparas. Pågående omgångar behåller sina regler.':kind==='levels'?
      'Publicera nivåer, klasser och fart för hela klubben? Sparad XP och tidigare lopp behålls. Varje nivå ger bonus en gång.':kind==='special'?
      'Publicera träningspriser, bonus, byten och tidsvinster för hela klubben? Nya lopp använder kurvan för alla intjänade Gainz. Tidigare PB behålls.':kind==='records'?
      'Publicera rekordlistan för klubben? Kontrollera rekordhållare och tider. Simmarna får den nya versionen när de öppnar spelet igen.':kind==='energy'?
      'Publicera energibonusarna för klubben? Redan utdelad energi behålls.':kind==='goals'?
      'Publicera målbonusarna för klubben? De gäller ny återkoppling från och med nu.':kind==='tour'?
      'Publicera tävlingsperioder och belöningar för hela klubben? Tidigare resultat och priser behålls.':kind==='shop'?
      'Publicera sortimentet för hela klubben? Befintliga köp behålls.':
      'Publicera alla fyra simsätten för hela klubben? Redan genomförda lopp behåller sin version.'))return
    const id=++ref.current
    setBusy(true);setError('');setMessage('')
    try{
      const data=await sendLegends(code,{kind,action,...(kind==='dialogue'&&action==='studio-publish'&&{reviewed}),...(action!=='studio-open'&&{revision:server.revision,value})})
      if(id!==ref.current)return
      if(!data.draft||!data.live)throw new Error('Versionshistoriken saknas. Kontrollera SQL 193.')
      setServer(data)
      last.current={}
      setChanges({past:[],value:data.draft,future:[]})
      if(data.liveRevision)publish?.(kind,{value:data.live,revision:data.liveRevision})
      if(action!=='studio-open')setMessage(action==='studio-save'?'Utkast sparat':'Publicerat för klubben')
    }catch(e){if(id===ref.current)setError(e.message||'Kunde inte spara. Försök igen.')}
    finally{if(id===ref.current)setBusy(false)}
  }
  useEffect(()=>{
    sync('studio-open')
    return ()=>{ref.current++}
  },[kind,code])
  return {value,original,change,live,dirty,different,server,busy,error,message,past,future,step,sync,leave}
}

export function StudioBar({editor,problem,reviewed=true}){
  const {original,change,dirty,different,server,busy,error,message,past,future,step,sync,leave}=editor
  return <div className="ls-versions">
    <div role="status"><strong>{busy?'Hämtar eller sparar…':message||(dirty?'Osparade ändringar':!server?'Förhandsvisning':different?'Sparat utkast':'I spelet')}</strong>
      <span>{server?.liveRevision?'Publicerad v'+server.liveRevision:'Grundversion'}{server?.author?' · Senast ändrad av '+server.author:''}</span>
    </div>
    <div>
      <button type="button" disabled={busy||!past.length} onClick={()=>step(true)}>↶ Ångra</button>
      <button type="button" disabled={busy||!future.length} onClick={()=>step(false)}>↷ Gör om</button>
      <select value="" disabled={busy} aria-label="Läs in version som utkast" onChange={e=>{
        if(e.target.value)change(e.target.value==='default'?original:server.history.find(x=>x.revision===Number(e.target.value)).payload)
      }}>
        <option value="">Historik</option>
        <option value="default">Återställ grundversion</option>
        {server?.history.map(row=><option key={row.revision} value={row.revision}>v{row.revision} · {row.author} · {new Date(row.created_at).toLocaleString('sv-SE')}</option>)}
      </select>
    </div>
    <div>
      <button type="button" disabled={busy||!dirty||!server||!!problem} onClick={()=>sync('studio-save')}>Spara utkast</button>
      {server?.canPublish&&<button type="button" className="ls-go" disabled={busy||!different||!!problem||!reviewed} onClick={()=>sync('studio-publish',reviewed)}>Publicera</button>}
    </div>
    {server&&!server.canPublish&&<small>Huvudtränare och administratörer kan publicera sparade utkast.</small>}
    {problem&&<small role="alert">{problem}</small>}
    {error&&<small role="alert">{error} <button type="button" onClick={()=>leave()&&sync('studio-open')}>Hämta igen</button></small>}
  </div>
}
