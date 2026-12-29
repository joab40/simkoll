import ModuleHelp, { CoachTitle } from './module-help.jsx'
import { MODULE_HELP } from '../shared/module-help.js'
import React, { useEffect, useRef, useState } from 'react'
import { CLUB_MODULES } from '../shared/club-modules.js'
import './coach-settings.css'

export default function CoachSettingsHub({ pages }) {
  const [selected, setSelected] = useState(null)
  const top = useRef(null)
  const page = pages.find(item => item.id === selected)
  useEffect(() => { if (page) top.current?.scrollIntoView({ block: 'start' }) }, [selected])

  return <section className="coach-settings-hub" ref={top}>
    {page ? <>
      <button type="button" className="text-button coach-settings-back" onClick={() => setSelected(null)}>← Inställningar</button>
      {page.id !== 'modules' && <header className="coach-module-heading"><div><CoachTitle moduleKey={page.helpKey ?? page.id}>{page.title}</CoachTitle></div></header>}
      <div className="coach-settings-stack">{page.content}</div>
    </> : <>
      <header className="coach-module-heading"><div><CoachTitle moduleKey="settings" /></div></header>
      <div className="coach-settings-links">
        {pages.map(item => <button key={item.id} type="button" onClick={() => setSelected(item.id)}>
          <span><strong>{item.title}</strong><small>{item.description}</small></span><i aria-hidden="true">›</i>
        </button>)}
      </div>
    </>}
  </section>
}

const scopes = [['off', 'Av'], ['groups', 'Valda grupper'], ['all', 'Hela klubben']]

export function ClubModuleSettings({ code, modules, groups, error, onRetry, request, linkedProfile }) {
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState(null)
  const [status, setStatus] = useState('')
  const [failure, setFailure] = useState('')
  const [saving, setSaving] = useState(false)
  const saveLock = useRef(false)
  const labels = new Map(groups)
  const selectedGroups = draft?.groupIds.filter(id => labels.has(id)) ?? []
  const canSave = draft && (draft.scope !== 'groups' || selectedGroups.length > 0)

  const edit = (id, setting) => {
    setStatus('')
    setFailure('')
    setEditing(editing === id ? null : id)
    setDraft(setting)
  }
  const save = async event => {
    event.preventDefault()
    if (!canSave || saveLock.current) return
    saveLock.current = true
    setSaving(true)
    setFailure('')
    try {
      const result = await request('/api/goals', code, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save-module', module: editing, setting: { scope: draft.scope, groupIds: selectedGroups } }),
      })
      window.dispatchEvent(new CustomEvent('simkoll-module-updated', { detail: result }))
      setEditing(null)
      setStatus(`${CLUB_MODULES[result.module]} har uppdaterats.`)
    } catch (reason) { setFailure(reason.message) }
    finally { saveLock.current = false; setSaving(false) }
  }

  return <section className="coach-module-settings" aria-labelledby="coach-modules-title">
    <header className="coach-module-heading"><div><CoachTitle moduleKey="modules" id="coach-modules-title" /></div></header>
    <p>Välj vilka träningsgrupper som kan använda varje modul.</p>
    {error && <div className="coach-module-feedback" role="status">{error} <button type="button" className="text-button" onClick={onRetry}>Försök igen</button></div>}
    {!modules && !error && <p role="status">Hämtar moduler…</p>}
    {status && <p className="coach-module-feedback" role="status">{status}</p>}
    {modules && <div className="coach-module-list">{Object.entries(CLUB_MODULES).map(([id, name]) => {
      const setting = modules[id] ?? {scope:'off',groupIds:[]}
      const isEditing = editing === id
      const scope = scopes.find(([value]) => value === setting.scope)[1]
      return <article className="coach-module-card" key={id}>
        <div className="coach-module-summary">
          <div><h2>{name}<ModuleHelp moduleKey={id} /></h2><p>{MODULE_HELP[id][0]}</p></div>
          <span className="coach-module-status" data-scope={setting.scope}>{setting.scope === 'groups' ? setting.groupIds.map(group => labels.get(group) ?? group).join(', ') : scope}</span>
          <button type="button" className="secondary-button" disabled={saving} aria-expanded={isEditing}
            aria-label={`Hantera ${name}`} onClick={() => edit(id, setting)}>Hantera</button>
        </div>
        {isEditing && <form className="coach-module-form" onSubmit={save}>
          <fieldset disabled={saving}>
            <legend>Aktivering</legend>
            <div className="coach-module-options">{scopes.map(([value, label]) => <label key={value}>
              <input type="radio" name={`module-${id}-scope`} value={value} checked={draft.scope === value}
                onChange={() => setDraft(current => ({ ...current, scope: value }))} />{label}
            </label>)}</div>
          </fieldset>
          {draft.scope === 'groups' && <fieldset disabled={saving}>
            <legend>Träningsgrupper</legend>
            <div className="coach-module-options">{groups.map(([group, label]) => <label key={group}>
              <input type="checkbox" checked={draft.groupIds.includes(group)} onChange={event => {
                const checked = event.target.checked
                setDraft(current => ({ ...current, groupIds: checked ? [...current.groupIds, group] : current.groupIds.filter(value => value !== group) }))
              }} />{label}
            </label>)}</div>
            {!groups.length && <span>Det finns inga aktiva grupper att välja.</span>}
          </fieldset>}
          {id === 'evaluation' && <p>När du ändrar urvalet tas aktiva testkort bort. Stäng en eventuell pågående enkät först. Du väljer mottagare och skickar från Utvärdering av Simkoll.</p>}
          {draft.scope === 'off' && <p>Inställningar och historik sparas när modulen stängs av.</p>}
          {failure && <p className="form-error" role="alert">{failure}</p>}
          <div className="coach-module-actions">
            <button aria-busy={saving} type="submit" className="primary-button" disabled={saving || !canSave}>{saving ? 'Sparar…' : 'Spara aktivering'}</button>
            <button type="button" className="secondary-button" disabled={saving} onClick={() => setEditing(null)}>Avbryt</button>
          </div>
        </form>}
        {isEditing&&id==='legends'&&(linkedProfile?
          <IntelligentAvatar key={linkedProfile.id} code={code} profile={linkedProfile} request={request} moduleOff={setting.scope==='off'}/>:
          <div className="coach-avatar-switch"><strong>Intelligent avatar · Av</strong>
            <p>Koppla din egen simmarprofil under Mitt tränarkonto för att kunna öppna det privata testet.</p>
          </div>)}
      </article>
    })}</div>}
  </section>
}

function IntelligentAvatar({code,profile,request,moduleOff}){
  const [pilot,setPilot]=useState(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [reload,setReload]=useState(0)
  const send=(changes,signal)=>request('/api/points?legends=true',code,{
    method:'POST',headers:{'Content-Type':'application/json'},signal,
    body:JSON.stringify({profileId:profile.id,...changes}),
  })
  useEffect(()=>{
    const controller=new AbortController()
    setBusy(true)
    setError('')
    send({action:'chat-pilot-status'},controller.signal).then(status=>{
      if(!controller.signal.aborted)setPilot(status)
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message)})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false)})
    return ()=>controller.abort()
  },[code,profile.id,reload])
  async function toggle(){
    setBusy(true)
    setError('')
    try{
      setPilot(await send({action:'chat-pilot-set',enabled:!pilot.enabled,revision:pilot.revision}))
    }catch(e){setError(e.message);setPilot(null)}
    finally{setBusy(false)}
  }
  return <div className="coach-avatar-switch">
    <div><h3>Intelligent avatar</h3>
      {pilot&&<span className="coach-module-status" data-scope={pilot.enabled?'on':'off'}>
        {pilot.enabled?'På · Privat test':'Av'}</span>}</div>
    <p>Bara din simmarprofil <b>{profile.displayName}</b> får tillgång till fri chatt med tränaren och avataren, även när du loggar in direkt som simmare.</p>
    <p><b>Högst ett AI-anrop per fråga</b>, även när båda svarar. Avatarens egna frågor, svar ur spelminnet, Simhäng och snabbsvar drar inga AI-tokens. För automatiska avatarsamtal och synlighet mellan grupper, öppna Fler → Swim Legends → Inställningar → AI och tokens · Klubbrummet → Tränarstyrt betatest.</p>
    <p>Vid AI-svar får OpenAI frågan, kort historik och spelmål. När avataren svarar får den även sparade avatarfakta och tekniktips. Kompisminnen stannar i Simkoll. Klubbens AI-tak gäller. Följ kostnaden under Loggar → Swim Legends.</p>
    {moduleOff&&<p>Aktivera först modulen Swim Legends ovan.</p>}
    {error?<p role="alert">{error} <button type="button" className="text-button" onClick={()=>setReload(n=>n+1)}>Hämta igen</button></p>:
      busy?<p role="status">Uppdaterar…</p>:
      pilot&&<><p role="status">{pilot.enabled?'Öppna Snacka → Fri chatt på avatarkortet.':'Fri chatt är avstängd.'} Sparade minnen finns kvar när du stänger av.</p>
        <button type="button" role="switch" aria-label="Intelligent avatar" aria-checked={pilot.enabled}
          className={pilot.enabled?'secondary-button':'primary-button'} onClick={toggle} disabled={moduleOff&&!pilot.enabled}>
          {pilot.enabled?'Stäng av intelligent avatar':'Aktivera intelligent avatar'}
        </button></>}
  </div>
}
