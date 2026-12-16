import { reportTypes } from '../shared/reports.js'
import React, { useState } from 'react'
import { coachShortcutOrder, moveCoachShortcut, COACH_MENU_FEATURES, COACH_MENU_SECTIONS, coachVisibility, changeCoachVisibility } from '../shared/coach-navigation.js'

const labels = new Map(COACH_MENU_FEATURES)

export default function CoachNavigationSettings({ settings, update, allowed, reportGroups }) {
  const sections = COACH_MENU_SECTIONS.map(([title, keys]) =>
    [title, keys.filter(key => labels.has(key) && (!allowed || allowed.coach[key]))]
  ).filter(([, keys]) => keys.length)
  if (!sections.length) return <p>Du har ännu inga tilldelade menyval. Idag visas alltid.</p>
  return <div className="coach-visibility">
    <h2>Tränarvyns meny och genvägar</h2>
    <p className="settings-help">En genväg på översikten slår också på menyvalet. Tar du bort menyvalet försvinner båda. Idag visas alltid.</p>
    <ShortcutOrder settings={settings} update={update} allowed={allowed} />
    {sections.map(([title, keys]) => <section key={title} aria-label={title}>
      <div className="coach-visibility-row"><strong>{title}</strong><span>Meny</span><span>Genväg</span></div>
      {keys.map(key => {
        const { menu, shortcut } = coachVisibility(settings, key)
        const checkbox = (column, checked, text) => <label>
          <input type="checkbox" checked={checked} aria-label={labels.get(key) + ' · ' + text}
            onChange={event => {
              const enabled = event.target.checked
              update(current => changeCoachVisibility(current, key, column, enabled))
            }} />
        </label>
        return <React.Fragment key={key}><div className="coach-visibility-row">
          <span>{labels.get(key)}</span>
          {checkbox('menu', menu, 'Meny')}
          {key === 'community' ? <small>Toppmeny</small> : allowed && !allowed.overview[key] ? <span>–</span> : checkbox('shortcut', shortcut, 'Genväg')}
        </div>
          {key === 'reports' && menu && reportGroups && <ReportPermissions groups={reportGroups} value={settings.reports}
            onChange={reports => update(current => ({...current,reports}))} />}
        </React.Fragment>
      })}
    </section>)}
    <small>Avstängda moduler förblir dolda även när menyvalet är markerat.</small>
  </div>
}

function ShortcutOrder({ settings, update, allowed }) {
  const [drag, setDrag] = useState(null)
  const keys = coachShortcutOrder(settings.overviewOrder).filter(key => key === 'today' || ((!allowed || allowed.overview[key]) && coachVisibility(settings, key).shortcut))
  const move = (from, to) => update(current => moveCoachShortcut(current, from, to))
  const target = event => {
    const list = event.currentTarget.closest('ol')
    const bounds = list.getBoundingClientRect()
    if (event.clientY < bounds.top + 32) list.scrollTop -= 14
    if (event.clientY > bounds.bottom - 32) list.scrollTop += 14
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest('li')
    return list.contains(row) ? row.dataset.shortcut : null
  }
  if (keys.length < 2) return null
  return <details className="shortcut-order" onToggle={() => setDrag(null)}>
    <summary>Ordna genvägar på översikten</summary>
    <p className="settings-help">Dra i namnet eller använd pilarna. De första genvägarna syns direkt. Resten finns under Fler. Spara när du är klar.</p>
    <ol>
      {keys.map((key,i) => {
        const name = labels.get(key) || 'Idag'
        return <li key={key} data-shortcut={key} className={drag?.from === key ? 'moving' : drag?.to === key ? 'destination' : ''}>
          <span onPointerDown={event => {
            if (event.button !== 0 || !event.isPrimary) return
            event.currentTarget.setPointerCapture(event.pointerId)
            setDrag({ from:key, to:key })
          }} onPointerMove={event => {
            if (drag?.from === key) setDrag({from:key, to:target(event)})
          }} onPointerUp={event => {
            if (drag?.from === key) move(key, target(event))
            setDrag(null)
          }} onLostPointerCapture={() => setDrag(null)}>
            <b aria-hidden="true">⠿</b> {i+1}. {name}
          </span>
          {[-1,1].map(step => <button key={step} type="button" disabled={!keys[i+step]}
            aria-label={'Flytta ' + name + (step < 0 ? ' upp' : ' ned')}
            onClick={event => {
              const row = event.currentTarget.closest('li')
              move(key, keys[i+step])
              requestAnimationFrame(() => row.scrollIntoView({block:'nearest'}))
            }}>{step < 0 ? '↑' : '↓'}</button>)}
        </li>
      })}
    </ol>
    <button className="text-button" type="button" onClick={() => update(current => ({ ...current, overviewOrder: allowed?.overviewOrder || [] }))}>Återställ ordningen</button>
  </details>
}

function ReportPermissions({ groups, value, onChange }) {
  const choices = (field, items) => <div>{items.map(([id,label]) => <label key={id}>
    <input type="checkbox" checked={value[field].includes(id)} onChange={e => onChange({
      ...value, [field]:e.target.checked ? [...value[field],id] : value[field].filter(v => v !== id),
    })} />{label}
  </label>)}</div>
  return <div className="report-permissions">
    <strong>Tillåtna rapporter</strong>
    {choices('types', Object.entries(reportTypes).map(([id,[label]]) => [id,label]))}
    <strong>Rapportgrupper</strong>
    <small>Gäller oavsett tränarens visningsfilter. Modulen måste vara aktiv för gruppen.</small>
    {choices('groups', groups)}
    <label><input type="checkbox" checked={value.individual} onChange={e => onChange({...value,individual:e.target.checked})} />
      Tillåt rapporter per simmare i dessa grupper</label>
  </div>
}
