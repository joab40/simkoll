import React, { useEffect, useState } from 'react'
import { apiRequest } from './api-request.js'
import { licenseHint, normalizeLicense } from '../shared/competition-license.js'
import './competition-license.css'

export function CompetitionLicense({ code, profileId }) {
  const [open, setOpen] = useState(false)
  return <details className="competition-license" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Tävlingslicens</summary>
    {open && <LicenseRecord code={code} profileId={profileId} />}
  </details>
}

function LicenseRecord({ code, profileId }) {
  const [record, setRecord] = useState(undefined)
  const [value, setValue] = useState('')
  const [verified, setVerified] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)

  function show(license) {
    setRecord(license)
    setValue(license?.code || '')
    setVerified(Boolean(license?.verifiedAt))
  }

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    apiRequest(`/api/profiles?competitionLicense=${encodeURIComponent(profileId || 'self')}`, code, {
      signal: controller.signal, retry: false,
    }).then(({ license }) => {
      if (!controller.signal.aborted) show(license)
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message)
    })
    return () => controller.abort()
  }, [code, profileId, retry])

  async function save(remove) {
    if (saving) return
    const licenseCode = remove ? null : normalizeLicense(value)
    if (!remove && !licenseCode) return setError(licenseHint)
    if (remove && !window.confirm('Ta bort licensnumret från Simkoll? Licensen hos förbundet påverkas inte.')) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const { license } = await apiRequest('/api/profiles', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set-competition-license', profileId, licenseCode, verified }),
      })
      show(license)
      setNotice(remove ? 'Licensen är borttagen från Simkoll.' : 'Licensen är sparad.')
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }

  if (record === undefined) return error
    ? <div role="alert">{error} <button type="button" className="secondary-button" onClick={() => setRetry(n => n + 1)}>Försök igen</button></div>
    : <div role="status">Hämtar licens…</div>

  const status = record?.verifiedAt
    ? 'Kontrollerad av klubben ' + new Date(record.verifiedAt).toLocaleDateString('sv-SE')
    : 'Ej kontrollerad av klubben'

  if (!profileId) return <div className="license-content">
    {record ? <><strong>{record.code}</strong><small>{status}</small></> : <strong>Ingen licens registrerad i Simkoll.</strong>}
    <small>Kontakta din huvudtränare om numret saknas eller är fel.</small>
  </div>

  const changed = normalizeLicense(value) !== (record?.code || '') || verified !== Boolean(record?.verifiedAt)
  return <form className="license-content" onSubmit={event => { event.preventDefault(); save(false) }}>
    <small>Frivilligt fält för klubbens tävlingsadministration. Synligt för simmaren, huvudtränare och superadmin.</small>
    <label>Licensnummer
      <input value={value} required disabled={saving} autoComplete="off" autoCapitalize="characters" spellCheck={false}
        onChange={event => { setValue(event.target.value); setVerified(false); setNotice(''); setError('') }} />
    </label>
    <small>Ange endast licensnumret. Skriv aldrig personnummer.</small>
    <label className="license-check"><input type="checkbox" checked={verified} disabled={saving || !value.trim()}
      onChange={event => { setVerified(event.target.checked); setNotice('') }} /> Jag har kontrollerat numret mot klubbens underlag.</label>
    {record && !changed && <small>{status}</small>}
    {error && <small role="alert">{error}</small>}
    {notice && <small role="status">{notice}</small>}
    <div>
      <button className="secondary-button" disabled={saving || !changed} aria-busy={saving}>{saving ? 'Sparar…' : 'Spara licens'}</button>
      {record && <button className="back-button" type="button" disabled={saving} onClick={() => save(true)}>Ta bort licens</button>}
    </div>
  </form>
}
