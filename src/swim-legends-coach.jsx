import React, { useEffect, useState } from 'react'
import { LEGENDS_CHOICES, LEGENDS_IMAGE_LIMIT, LEGENDS_INTRO } from '../shared/swim-legends.js'
import LegendsAvatar from './legends-avatar.jsx'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { apiRequest } from './api-request.js'
import { LegendsPreview, legendsUrl, sendLegends } from './swim-legends.jsx'

async function compress(file) {
  if (!file.type.startsWith('image/') || file.size > 20000000) throw new Error('Välj en bild på högst 20 MB.')
  const img = new Image()
  img.src = URL.createObjectURL(file)
  try {
    await img.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#091d38'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    for (const quality of [.88,.76,.58,.4]) {
      const url = canvas.toDataURL('image/jpeg',quality)
      if (url.length < LEGENDS_IMAGE_LIMIT * 4/3) return url
    }
    throw new Error('Välj en mindre bild.')
  } finally { URL.revokeObjectURL(img.src) }
}

function Results({ results, suggestions, refresh, busy }) {
  const [limit, setLimit] = useState(5)
  const count = Object.values(results).reduce((a,b) => a+b, 0)
  return <section className="legends-results">
    <div><h3>{count} {count === 1 ? 'röst' : 'röster'}</h3>
      <button type="button" className="text-button" onClick={refresh} disabled={busy}>Uppdatera ↻</button>
    </div>
    {Object.entries(LEGENDS_CHOICES).map(([id,label]) => {
      const votes = results[id] || 0
      return <div key={id}><span>{label}</span>
        <progress value={votes} max={count || 1} aria-label={label} />
        <strong>{votes} · {count ? Math.round(100*votes/count) : 0} %</strong>
      </div>
    })}
    <small>En röst per simmare. Hela omröstningen räknas, även om du ändrar text, bilder eller grupper.</small>
    <section className="legends-feedback">
      <h3>Simmarnas förslag{suggestions && ' · ' + suggestions.length}</h3>
      {!suggestions ? <small>Kör SQL 184 för att ta emot förslag.</small> : suggestions.length === 0 ?
        <small>Inga förslag ännu. Efter att ha röstat kan simmarna lämna en idé här.</small> : <>
          <small>Visas utan namn och utan koppling till svarsalternativ.</small>
          <ul>{suggestions.slice(0,limit).map((text,index) => <li key={index}>{text}</li>)}</ul>
          {suggestions.length > limit && <button type="button" className="text-button" onClick={() => setLimit(n => n+10)}>Visa fler förslag</button>}
        </>}
    </section>
  </section>
}

function BetaSettings({ code, eligible, savedGroup, onSaved, disabled }) {
  const [group, setGroup] = useState(savedGroup || '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const current = eligible.find(([id]) => id === savedGroup)
  const valid = !group || eligible.some(([id]) => id === group)
  async function save() {
    if (pending || disabled || !valid) return
    setPending(true); setError(''); setMessage('')
    try {
      const result = await sendLegends(code, {action:'beta', groupId:group || null})
      onSaved(result.betaGroupId)
      setMessage(group ? 'Sparat. Gruppen kan öppna Avatarstudion via Legends på startsidan.' : 'Betatestet är avstängt.')
    } catch (e) { setError(e.message) }
    finally { setPending(false) }
  }
  return <section className="legends-beta-settings">
    <div><h2>Betatest för simmare</h2>
      <p>En grupp i taget får prova Avatarstudion. Omröstningen påverkas inte.</p>
    </div>
    <label>Testgrupp
      <select value={group} disabled={pending || disabled} onChange={e => { setGroup(e.target.value); setMessage(''); setError('') }}>
        <option value="">Avstängt</option>
        {savedGroup && !current && <option value={savedGroup} disabled>Grupp ej tillgänglig</option>}
        {eligible.map(([id,name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <button className="primary-button" type="button" onClick={save} disabled={disabled || pending || !valid || group === (savedGroup || '')}>
      {pending ? 'Sparar…' : 'Spara testgrupp'}
    </button>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!eligible.length && <p>Aktivera Swim Legends för en träningsgrupp under Inställningar → Moduler.</p>}
  </section>
}

const example = { description: LEGENDS_INTRO, images:[], groupIds:[] }
export default function SwimLegendsCoach({ code, groups, setting, accountId }) {
  const [studio, setStudio] = useState(null) // Load the pool only on first open, then keep undo history during tab switches.
  const [saved, setSaved] = useState(null)
  const [betaGroup, setBetaGroup] = useState(null)
  const [draft, setDraft] = useState(example)
  const [all, setAll] = useState(true)
  const [busy, setBusy] = useState('Hämtar…')
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const eligible = groups.filter(([id]) => moduleAllowsGroup(setting,id))
  const ready = saved && !busy
  const audience = all || (draft.groupIds.length && draft.groupIds.every(id => eligible.some(([key]) => key === id)))
  const patch = fields => { setDraft(current => ({...current,...fields})); setMessage(''); setError('') }
  function apply(data) {
    setSaved(data)
    setDraft({description:data.description,images:data.images,groupIds:data.groupIds})
    setAll(!data.groupIds.length)
  }
  async function load(onlyResults=false) {
    setBusy('Hämtar…'); setError(''); setMessage('')
    try {
      const data = await apiRequest(legendsUrl, code)
      setBetaGroup(data.betaGroupId || null)
      if (onlyResults) {
        setSaved(prev => ({...prev,results:data.results,suggestions:data.suggestions}))
        if (data.revision !== saved.revision) setError('En annan tränare har gjort ändringar. Hämta den senaste versionen.')
      } else apply(data)
    } catch (e) { setError(e.message) }
    finally { setBusy('') }
  }
  useEffect(() => { load() }, [code])

  async function upload(event) {
    const files = Array.from(event.target.files)
    event.target.value = ''
    if (!files.length) return
    if (files.length + draft.images.length > 3) { setError('Välj högst tre bilder totalt.'); return }
    setBusy('Bearbetar bilder…')
    try {
      const images = [...draft.images]
      for (const file of files) images.push(await compress(file))
      patch({ images })
    } catch { setError('Bilden kunde inte läsas. Prova JPG, PNG eller WebP på högst 20 MB.') }
    finally { setBusy('') }
  }
  async function save(action) {
    if (!ready) return
    const hide = action === 'hide'
    setBusy(hide ? 'Döljer…' : 'Publicerar…'); setError(''); setMessage('')
    try {
      const data = await sendLegends(code, {action,revision:saved.revision,
        ...(!hide && {...draft, groupIds:all ? [] : draft.groupIds})})
      if (hide) setSaved(data)
      else apply(data)
      setMessage(hide ? 'Omröstningen är dold. Rösterna finns kvar.' : 'Publicerat! Kortet visas när simmarna öppnar startsidan.')
    } catch (e) { setError(e.message) }
    finally { setBusy('') }
  }

  return <section className="legends-coach">
    <div className="period-heading"><div><p className="eyebrow">Spelidé · Prototyp</p><h1>Swim Legends</h1></div>
      {studio ? <b>{betaGroup ? 'Testgrupp · ' + (eligible.find(([id]) => id === betaGroup)?.[1] || 'Ej tillgänglig') : 'Endast tränarvy'}</b> : saved && <b>{saved.published ? 'Publicerad' : 'Dold för simmarna'}</b>}
    </div>
    <div className="sl-mode" role="group" aria-label="Välj vy i Swim Legends">
      <button type="button" aria-pressed={!studio} onClick={() => studio && setStudio(false)}>Omröstning</button>
      <button type="button" aria-pressed={Boolean(studio)} onClick={() => setStudio(true)}>Avatarstudio <span>Test</span></button>
    </div>
    {studio !== null && <div hidden={!studio}>
      {saved ? <BetaSettings code={code} eligible={eligible} savedGroup={betaGroup} onSaved={setBetaGroup} disabled={Boolean(busy)} /> :
        <p role="status">{busy || error} {!busy && <button type="button" className="text-button" onClick={() => load()}>Försök igen</button>}</p>}
      <LegendsAvatar key={accountId} accountId={accountId} />
    </div>}
    <div className="legends-columns" hidden={studio}>
      <div>
        <h2>Simmarens förhandsvisning</h2>
        <LegendsPreview description={draft.description} images={draft.images} />
        {saved && <Results results={saved.results} suggestions={saved.suggestions} refresh={() => load(true)} busy={Boolean(busy)} />}
      </div>
      <div className="legends-form">
        <h2>Presentera spelidén</h2>
        <p>Simmarna kan svepa åt höger på Idag i gruppen för att se idén och rösta. Rösterna hjälper oss att bestämma hur spelet ska utvecklas.</p>
        <fieldset disabled={!ready}>
          <label>Presentation
            <textarea rows="4" maxLength="180" value={draft.description} onChange={e => patch({description:e.target.value})} />
          </label>
          <small>{draft.description.length} av 180 tecken</small>
          <label className="legends-upload">
            <input type="file" className="sr-only" accept="image/*" multiple disabled={draft.images.length === 3} onChange={upload} />
            <span>＋ Lägg till bilder</span><small>{draft.images.length} av 3</small>
          </label>
          <small>Upp till tre bilder. Exempelbilden används om du inte väljer egna.</small>
          {draft.images.map((image,index) => <div className="legends-photo" key={index}>
            <img src={image} alt={'Bild ' + (index + 1)} />
            <button type="button" className="text-button" onClick={() => patch({images:draft.images.filter((_,i) => i !== index)})}>Ta bort bild {index + 1}</button>
          </div>)}
          <h3>Vilka får rösta?</h3>
          <label><input type="checkbox" checked={all} onChange={e => { setAll(e.target.checked); patch({groupIds:[]}) }} />
            Alla simmare som modulen är aktiverad för</label>
          {!all && eligible.map(([id,name]) => <label key={id}><input type="checkbox" checked={draft.groupIds.includes(id)}
            onChange={e => patch({groupIds:e.target.checked ? [...draft.groupIds,id] : draft.groupIds.filter(key => key !== id)})} />{name}</label>)}
          {!audience && <small>Välj minst en tillgänglig grupp.</small>}
          <div className="legends-publish">
            <button type="button" className="primary-button" disabled={!draft.description.trim() || !audience} onClick={() => save('publish')}>
              {saved?.published ? 'Publicera ändringar' : 'Publicera omröstning'}
            </button>
            {saved?.published && <button type="button" className="secondary-button" onClick={() => save('hide')}>Dölj omröstning</button>}
          </div>
        </fieldset>
        <p role="status">{busy || message}</p>
        {error && <div role="alert">{error} <button type="button" className="text-button" disabled={Boolean(busy)} onClick={() => load()}>Hämta sparad version</button></div>}
      </div>
    </div>
  </section>
}
