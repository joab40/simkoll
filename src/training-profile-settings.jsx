import React, { useEffect, useState } from 'react'
import { apiRequest } from './api-request.js'
import { CompetitionLicense } from './competition-license.jsx'
import './training-profile-settings.css'

const icons = {
  license: 'M6 3h12v17l-3-2-3 2-3-2-3 2V3ZM9 8h6m-6 4h3',
  time: 'M9 2h6m-3 0v3m6 2 2-2M12 9v4l3 2m5-2a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  group: 'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 20v-1a7 5 0 0 1 14 0v1M17 5a3 3 0 0 1 0 6m1 4q4 1 3 5',
  swim: 'M3 14q2 2 5 0t5 0 5 0 3 0M3 19q2 2 5 0t5 0 5 0 3 0M7 12l5-4-4-3 5-2m7 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
}

function Heading({ icon, title, children }) {
  return <span className="training-field-heading">
    <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[icon]} /></svg>
    <span><strong>{title}</strong><small>{children}</small></span>
  </span>
}

function useProfileSave(code, profileId, onSaved) {
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState('')
  async function save(fields) {
    if (pending) return
    setPending(true)
    setStatus('')
    try {
      await apiRequest('/api/profiles', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, profileId }),
      })
      await onSaved()
      setStatus('Sparat')
    } catch (error) { setStatus(error.message || 'Kunde inte spara.') }
    finally { setPending(false) }
  }
  return { pending, save, clear: () => setStatus(''),
    feedback: status && <small role={status === 'Sparat' ? 'status' : 'alert'}>{status}</small> }
}

export function TrainingProfileSettings({ profile, code, availableGroups, strokes, onSaved, accountRole, children }) {
  const [id, setId] = useState(String(profile.tempusId || ''))
  const [primary, setPrimary] = useState(profile.primaryStroke || '')
  const [secondary, setSecondary] = useState(profile.secondaryStroke || '')
  const tempus = useProfileSave(code, profile.id, onSaved)
  const group = useProfileSave(code, profile.id, onSaved)
  const specialty = useProfileSave(code, profile.id, onSaved)
  useEffect(() => { setId(String(profile.tempusId || '')) }, [profile.tempusId])
  useEffect(() => {
    setPrimary(profile.primaryStroke || '')
    setSecondary(profile.secondaryStroke || '')
  }, [profile.primaryStroke, profile.secondaryStroke])

  const strokeField = (title, value, setValue) => <label>{title}
    <select value={value} disabled={specialty.pending} onChange={e => { setValue(e.target.value); specialty.clear() }}>
      <option value="">Välj</option>
      {strokes.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
    </select>
  </label>

  return <div className="training-fields">
    {['head_coach', 'superadmin'].includes(accountRole) && profile.approvalStatus === 'approved' &&
      <CompetitionLicense code={code} profileId={profile.id}
        heading={<Heading icon="license" title="Tävlingslicens">Kopplar simmaren till anmälda starter</Heading>} />}
    <form onSubmit={e => { e.preventDefault(); tempus.save({ action: 'set-tempus-id', tempusId: id.trim() }) }}>
      <Heading icon="time" title="Tempus-ID">Hämtar simmarens tävlingsresultat</Heading>
      <div className="training-controls">
        <input aria-label="Tempus-ID" name="tempusId" inputMode="numeric" pattern="[0-9]{1,12}" maxLength="12"
          value={id} placeholder="Ange Tempus-ID" disabled={tempus.pending} onChange={e => { setId(e.target.value); tempus.clear() }}/>
        <button aria-busy={tempus.pending} disabled={tempus.pending || id.trim() === String(profile.tempusId || '')}>{tempus.pending ? 'Sparar…' : 'Spara'}</button>
      </div>
      {tempus.feedback}
    </form>
    {children}
    <section>
      <Heading icon="group" title="Träningsgrupp">Styr vilka pass simmaren ser. Sparas direkt.</Heading>
      <select aria-label="Träningsgrupp" value={profile.trainingGroup || ''} disabled={group.pending}
        onChange={e => group.save({ action: 'set-training-group', trainingGroup: e.target.value || null })}>
        <option value="">Utan grupp</option>
        {availableGroups.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      {group.pending ? <small role="status">Sparar…</small> : group.feedback}
    </section>
    <form onSubmit={e => { e.preventDefault(); specialty.save({ action: 'set-specialties', primaryStroke: primary || null, secondaryStroke: secondary || null }) }}>
      <Heading icon="swim" title="Simsätt">Tränarens bedömning av specialinriktning</Heading>
      <div className="training-controls strokes">
        {strokeField('Primärt', primary, setPrimary)}
        {strokeField('Sekundärt', secondary, setSecondary)}
        <button aria-busy={specialty.pending} disabled={specialty.pending || (primary === (profile.primaryStroke || '') && secondary === (profile.secondaryStroke || ''))}>{specialty.pending ? 'Sparar…' : 'Spara'}</button>
      </div>
      {specialty.feedback}
    </form>
  </div>
}
