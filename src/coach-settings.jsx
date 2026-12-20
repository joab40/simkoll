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
      <div className="coach-settings-stack">{page.content}</div>
    </> : <>
      <h1>Inställningar</h1>
      <div className="coach-settings-links">
        {pages.map(item => <button key={item.id} type="button" onClick={() => setSelected(item.id)}>
          <span><strong>{item.title}</strong><small>{item.description}</small></span><i aria-hidden="true">›</i>
        </button>)}
      </div>
    </>}
  </section>
}

const descriptions = {
  talks: 'Bokning, förberedelser och uppföljning av samtal.',
  'flight-record': 'Formkurvor, toppningsprofiler och tillgång per simmare.',
  legends: 'Välj vilka grupper som kan delta. I Swim Legends väljer du separat vilka som får rösta och vilken grupp som får testa Avatarstudion.',
  games: 'Simkoll Arkad med veckans spel, tidigare spel, topplistor och betaspel.',
  meeting: 'Veckobilden för tränarmötet med närvaro, simmeter, incheckningar och personbästan för valda grupper.',
  trends: 'Gemensamma trender och analyser för träningsgrupper.',
  competition: 'Visa tävlingsresultat, synka Tempus och hantera äldre resultat.',
  reports: 'Verksamhetsuppföljning och export. Tilldela rapporttyper och grupper under Tränarkonton.',
  qualifications: 'Jämför Tempus-resultat med mästerskapskval. Vid synk hämtas födelseår och tävlingsklass för automatiskt klassval. Tränaren väljer vad som visas för simmaren via simmarkortet.',
  meets: 'Importera starter från Tempus och publicera lagkapper. Simmarna ser sina egna grenar och sträckor på startsidan.',
  jump: 'Prototyp för spänsttest i tränarvyn. Mätningen sker på enheten. Vid frivillig AI-granskning skickas bildutsnitt eller en ljudlös videokopia till OpenAI.',
  quiz: 'Publicera frågor och presentera svarsfördelningen.',
}
const scopes = [['off', 'Av'], ['groups', 'Valda grupper'], ['all', 'Hela klubben']]

export function ClubModuleSettings({ code, modules, groups, error, onRetry, request }) {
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
    <h1 id="coach-modules-title">Moduler</h1>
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
          <div><h2>{name}</h2><p>{descriptions[id]}</p></div>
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
          {draft.scope === 'off' && <p>Inställningar och historik sparas när modulen stängs av.</p>}
          {failure && <p className="form-error" role="alert">{failure}</p>}
          <div className="coach-module-actions">
            <button aria-busy={saving} type="submit" className="primary-button" disabled={saving || !canSave}>{saving ? 'Sparar…' : 'Spara aktivering'}</button>
            <button type="button" className="secondary-button" disabled={saving} onClick={() => setEditing(null)}>Avbryt</button>
          </div>
        </form>}
      </article>
    })}</div>}
  </section>
}
