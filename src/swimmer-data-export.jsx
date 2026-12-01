import React, { useState } from 'react'
import { apiRequest } from './api-request.js'
import './swimmer-data-export.css'

const sections = ['training', 'competitions', 'form', 'goals', 'messages', 'activity']

async function readSection(profileId, section, code, signal, range) {
  const tables = {}
  let cursor = '0.0'
  do {
    const query = new URLSearchParams({ swimmerExport: 'true', profileId, section, cursor })
    if (range.from) query.set('from', range.from)
    if (range.to) query.set('to', range.to)
    const page = await apiRequest(`/api/profiles?${query}`, code, { retry: false, signal })
    if (!page.tables || (page.next !== null && (typeof page.next !== 'string' || page.next === cursor))) {
      throw new Error('Simkoll kunde inte bekräfta att exporten är komplett.')
    }
    for (const [table, rows] of Object.entries(page.tables)) {
      const collected = tables[table] ??= []
      for (const row of rows) collected.push(row)
    }
    cursor = page.next
  } while (cursor)
  return tables
}

export default function SwimmerDataExport({ profile, code }) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  async function download(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const range = { from: form.get('from') || null, to: form.get('to') || null }
    if (range.from && range.to && range.from > range.to) {
      setStatus('Tilldatum måste vara samma som eller senare än fråndatum.')
      return
    }
    setBusy(true)
    setStatus(range.from || range.to ? 'Hämtar vald period…' : 'Hämtar hela historiken…')
    const controller = new AbortController()

    try {
      const profileTables = await readSection(profile.id, 'profile', code, controller.signal, range)
      if (profileTables.profiles?.[0]?.id !== profile.id) throw new Error('Exporten matchar inte den valda simmarprofilen.')
      const data = await Promise.all(sections.map(section => readSection(profile.id, section, code, controller.signal, range)))
      const tables = Object.assign({}, profileTables, ...data)
      const exportedAt = new Date().toISOString()
      const payload = {
        format: 'simkoll-swimmer-export',
        formatVersion: 2,
        profileId: profile.id,
        exportedAt,
        dateRange: { ...range, inclusive: true, timeZone: 'Europe/Stockholm' },
        notes: {
          scope: 'Persisted records linked to the selected swimmer. Attachments are represented by their database references.',
          planning_week_types: 'Shared planning for the current training group. Historical group membership is not inferred.',
          competition_calendar: 'Explicit participant overrides for this swimmer only.',
          linked_workout: 'Current saved plan or published workout referenced by the record. Content and notes describe the plan. Reported completion, meters, minutes and RPE remain on the original records. An unresolved reference has linked_workout: null.',
          published_workout: 'Published workout linked from the selected plan by source_workout_id. This is the current copy, and may have changed since the swim.',
          linked_competition: 'Calendar entry referenced by a taper goal, with the selected swimmer’s participant override only.',
          competition_results: 'Results already saved in Simkoll. Creating an export does not refresh Tempus.',
          date_range: 'A date range keeps dated records in the period, overlapping plans and goals, and profile, metric definitions and linked context. Undated results and undated read markers are omitted from period exports.',
          snapshot: 'Records are read during export. The file is not a transactional snapshot.',
        },
        counts: Object.fromEntries(Object.entries(tables).map(([table, rows]) => [table, rows.length])),
        tables,
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const period = range.from || range.to ? `${range.from || 'start'}_${range.to || 'slut'}` : exportedAt.slice(0, 10)
      link.download = `simkoll-simmardata-v2-${profile.id.slice(0, 8)}-${period}.json`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatus('Exportfilen är klar.')
    } catch (error) {
      controller.abort()
      setStatus(error.message || 'Dataexporten kunde inte hämtas.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <small className="profile-settings-section-title divided">Simmardata</small>
    <form className="swimmer-export-form" onSubmit={download}>
      <div className="swimmer-export-dates">
        <label>Från<input type="date" name="from" disabled={busy} /></label>
        <label>Till<input type="date" name="to" disabled={busy} /></label>
      </div>
      <small id={`export-period-${profile.id}`}>Tomma datumfält exporterar hela historiken.</small>
      <button type="submit" className="secondary-button" disabled={busy} aria-describedby={`export-period-${profile.id} export-help-${profile.id}`}>
        {busy ? 'Hämtar simmardata…' : 'Ladda ner simmardata (JSON)'}
      </button>
      <small id={`export-help-${profile.id}`}>Export för {profile.displayName}. Filen kan innehålla hälsouppgifter, anteckningar och privata meddelanden.</small>
      {status && <small role="status">{status}</small>}
    </form>
  </>
}
