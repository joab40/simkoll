import React from 'react'
import { COACH_MENU_FEATURES, COACH_MENU_SECTIONS, coachVisibility, changeCoachVisibility } from '../shared/coach-navigation.js'

const labels = new Map(COACH_MENU_FEATURES)

export default function CoachNavigationSettings({ settings, update }) {
  return <div className="coach-visibility">
    <h2>Tränarvyns meny och genvägar</h2>
    <p className="settings-help">En genväg på översikten slår också på menyvalet. Tar du bort menyvalet försvinner båda. Idag visas alltid.</p>
    {COACH_MENU_SECTIONS.map(([title, keys]) => <section key={title} aria-label={title}>
      <div className="coach-visibility-row"><strong>{title}</strong><span>Meny</span><span>Genväg</span></div>
      {keys.filter(key => labels.has(key)).map(key => {
        const { menu, shortcut } = coachVisibility(settings, key)
        const checkbox = (column, checked, text) => <label>
          <input type="checkbox" checked={checked} aria-label={labels.get(key) + ' · ' + text}
            onChange={event => {
              const enabled = event.target.checked
              update(current => changeCoachVisibility(current, key, column, enabled))
            }} />
        </label>
        return <div className="coach-visibility-row" key={key}>
          <span>{labels.get(key)}</span>
          {checkbox('menu', menu, 'Meny')}
          {key === 'community' ? <small>Toppmeny</small> : checkbox('shortcut', shortcut, 'Genväg')}
        </div>
      })}
    </section>)}
    <small>Avstängda moduler förblir dolda även när menyvalet är markerat.</small>
  </div>
}
