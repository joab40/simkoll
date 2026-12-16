import React, { useState } from 'react'
import { assignedNavigation } from '../shared/coach-navigation.js'
import { DEFAULT_COACH_CATEGORY } from '../shared/coach-card-categories.js'
import { CoachCategoryOptions } from './coach-card-categories.jsx'
import CoachNavigationSettings from './coach-navigation-settings.jsx'
import { AsyncButton } from './async-button.jsx'
import CoachTestEmail from './coach-test-email.jsx'
import { apiRequest } from './api-request.js'
import './coach-account-list.css'

const count = choices => Object.values(choices).filter(Boolean).length
const statusNames = { active: 'Aktiv', pending: 'Väntar på godkännande', suspended: 'Avstängd' }

export default function CoachAccountList({ accounts, groups = [], code, superadmin, ownAccountId, roleLabel, loading, message,
  savingCategories, changeCategory, changeStatus, changeRole, reject, onAssigned }) {
  const [panel, setPanel] = useState(null)
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const invalidReports = draft?.coach.reports && (!draft.reports.types.length || !groups.some(([id]) => draft.reports.groups.includes(id)))
  const pending = accounts.filter(item => item.status === 'pending').length
  const dirty = draft && JSON.stringify(draft) !== JSON.stringify(panel.original)
  function toggle(account, mode) {
    if (saving || (dirty && !window.confirm('Stäng utan att spara menyvalen?'))) return
    const close = panel?.id === account.id && panel.mode === mode
    const original = assignedNavigation(account.navigation_assignment)
    setPanel(close ? null : { id: account.id, mode, original })
    setDraft(!close && mode === 'menu' ? original : null)
    setNotice('')
  }
  async function save(account) {
    setSaving(true)
    setNotice('')
    try {
      const result = await apiRequest('/api/auth', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'coach-assign-navigation', accountId: account.id, navigation: draft }),
      })
      const original = assignedNavigation(result.account.navigation_assignment)
      onAssigned(result.account)
      setPanel({ ...panel, original })
      setDraft(original)
      setNotice('Meny och genvägar har sparats för ' + account.display_name + '.')
    } catch (error) { setNotice(error.message) }
    finally { setSaving(false) }
  }
  return <section className="account-directory">
    <div className="period-heading">
      <div><p className="eyebrow">{superadmin ? 'Administration' : 'Tränarvy'}</p><h1>Tränarkonton</h1>
        <small>Tilldela menyer och genvägar per tränare. Tränaren kan sedan dölja och ordna sina val under Mitt tränarkonto.</small>
      </div>
      {!loading && <div className="directory-counts">
        <span>{accounts.filter(item => item.status === 'active').length} aktiva</span>
        {pending > 0 && <span className="pending">{pending} väntande</span>}
      </div>}
    </div>
    {message && <p className="settings-saved" role="status">{message}</p>}
    {loading ? <p role="status">Hämtar tränarkonton…</p> : !accounts.length && !message ? <p>Inga tränarkonton att visa.</p> : accounts.map(account => {
      const own = ownAccountId === account.id
      const menuOpen = panel?.id === account.id && panel.mode === 'menu'
      const manageOpen = panel?.id === account.id && panel.mode === 'manage'
      const initials = (account.display_name || 'Tränare').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
      const name = account.display_name
      return <article className="directory-card" key={account.id}>
        <div className="directory-row">
          <div className="directory-person">
            <span aria-hidden="true">{initials}</span>
            <div><strong>{name}{own && ' (du)'}</strong>{account.email && <small>{account.email}</small>}</div>
          </div>
          <div className="directory-meta">
            <span className={'directory-state ' + account.status}>{statusNames[account.status]}</span>
            <small>{roleLabel(account.role)}</small>
          </div>
          <div className="directory-controls">
            {account.role === 'coach' && <button type="button" aria-expanded={menuOpen} disabled={saving}
              aria-label={'Meny och genvägar för ' + name} onClick={() => toggle(account, 'menu')}>
              Meny &amp; genvägar <span aria-hidden="true">{menuOpen ? '−' : '+'}</span>
            </button>}
            {superadmin && <button type="button" aria-expanded={manageOpen} disabled={saving}
              aria-label={'Hantera ' + name} onClick={() => toggle(account, 'manage')}>Hantera <span aria-hidden="true">{manageOpen ? '−' : '+'}</span></button>}
          </div>
        </div>
        {menuOpen && <div className="directory-panel">
          <fieldset disabled={saving}>
            <CoachNavigationSettings reportGroups={groups} settings={draft} update={change => { setNotice(''); setDraft(change) }} />
          </fieldset>
          <div className="directory-save">
            <small>{invalidReports ? 'Välj rapporttyp och grupp för Rapporter.' : count(draft.coach) + ' menyval · ' + count(draft.overview) + ' genvägar'}</small>
            <button type="button" className="secondary-button" disabled={saving} onClick={() => toggle(account,'menu')}>Stäng</button>
            <button type="button" className="primary-button" disabled={saving || !dirty || invalidReports} aria-busy={saving} onClick={() => save(account)}>Spara val</button>
            {notice && <small role="status">{notice}</small>}
          </div>
        </div>}
        {superadmin && manageOpen && <div className="directory-panel">
          <div className="directory-fields">
            <label>Roll<select value={account.role} disabled={own} onChange={event => changeRole(account,event.target.value)}>
              <option value="coach">Tränare</option><option value="head_coach">Huvudtränare</option><option value="superadmin">Superadmin</option>
            </select></label>
            <label>Kortvy<select aria-label={'Kortvy för ' + name} value={account.view_category || DEFAULT_COACH_CATEGORY}
              disabled={savingCategories[account.id]} onChange={event => changeCategory(account,event.target.value)}><CoachCategoryOptions /></select></label>
            <CoachTestEmail account={account} code={code} />
          </div>
          <small>Bas visar baskorten. Pro lägger till fler kort och Exp visar alla. Ändringar sparas direkt.</small>
          {!own && <div className="directory-access">
            {account.status === 'pending' && <AsyncButton className="text-button danger-text" pendingLabel="Tar bort…" onClick={() => reject(account)}>Ta bort ansökan</AsyncButton>}
            <AsyncButton className={account.status === 'active' ? 'text-button danger-text' : 'primary-button'} onClick={() => changeStatus(account)}>
              {account.status === 'active' ? 'Stäng av konto' : account.status === 'pending' ? 'Godkänn' : 'Aktivera'}
            </AsyncButton>
          </div>}
        </div>}
      </article>
    })}
  </section>
}
