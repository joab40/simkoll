import { CoachTitle } from './module-help.jsx'
import CoachNavigationSettings from './coach-navigation-settings.jsx'
import { useState, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import { useCoachCardCategories, requestCoachCategory } from './coach-card-categories.jsx'
import CoachAccountList from './coach-account-list.jsx'
import { assignedNavigation, accountNavigation } from '../shared/coach-navigation.js'
import { confirmDestructive, coachRoleLabel } from './coach-actions.js'

export function CoachAccountManagement({ code, currentAccountId, superadmin, groups }) {
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [savingCategories, setSavingCategories] = useState({})
  const categories = useCoachCardCategories()
  const ownAccountId = categories?.layout?.accountId || currentAccountId
  const load = () => { setLoading(true); apiRequest('/api/auth', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-list' }) }).then((data) => setAccounts(data.accounts || [])).catch((error) => setMessage(error.message)).finally(() => setLoading(false)) }
  useEffect(load, [code])
  const update = async (accountId, payload) => { setMessage(''); try { const data = await apiRequest('/api/auth', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, action: payload.role ? 'coach-set-role' : 'coach-approve', accountId }) }); setAccounts((current) => current.map((item) => item.id === accountId ? { ...item, ...data.account, view_category: item.view_category } : item)); setMessage('Ändringen är sparad.') } catch (error) { setMessage(error.message) } }
  async function changeCategory(account, category) {
    setSavingCategories(current => ({ ...current, [account.id]: true }))
    setMessage('')
    try {
      const { account: saved, ownAccount } = await requestCoachCategory(code, 'coach-set-view-category', { accountId: account.id, category })
      setAccounts(current => current.map(item => item.id === saved.id ? { ...item, view_category: saved.view_category } : item))
      if (ownAccount) categories?.updateOwnCategory(saved)
      setMessage('Visningskategorin är sparad.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setSavingCategories(current => ({ ...current, [account.id]: false }))
    }
  }
  const reject = async (account) => {
    if (!confirmDestructive(`Tränaransökan från ${account.display_name} (${account.email}) tas bort permanent. Personen får inget tränarkonto och kan ansöka på nytt senare.`, 'TA BORT')) return
    setMessage('')
    try {
      await apiRequest('/api/auth', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-reject', accountId: account.id }) })
      setAccounts((current) => current.filter((item) => item.id !== account.id))
      setMessage(`Ansökan från ${account.display_name} är borttagen.`)
    } catch (error) { setMessage(error.message) }
  }
  const changeStatus = (account) => { const activating = account.status !== 'active'; if (!activating && !confirmDestructive(`Tränarkontot för ${account.display_name} stängs av och kan inte logga in.`, 'STÄNG AV')) return; return update(account.id, { approved: activating }) }
  const changeRole = (account, role) => update(account.id, { role })
  return <CoachAccountList reload={() => { setMessage(''); load() }} groups={groups} accounts={accounts} code={code} superadmin={superadmin} ownAccountId={ownAccountId}
    roleLabel={coachRoleLabel} loading={loading} message={message} savingCategories={savingCategories}
    changeCategory={changeCategory} changeStatus={changeStatus} changeRole={changeRole} reject={reject}
    onAssigned={saved => {
      setMessage('')
      setAccounts(current => current.map(item => item.id === saved.id ? { ...item, ...saved } : item))
    }} />
}

export function CoachProfileSettings({ code, globalSettings, account, linkedProfile, setLinkedProfile, onSaved }) {
  const accountRole = account.role
  const allowed = accountRole === 'coach' ? assignedNavigation(account.navigation_assignment) : null
  const defaults = { coach: globalSettings.coach, overview: globalSettings.overview, overviewOrder: globalSettings.overviewOrder }
  const [personalEnabled, setPersonalEnabled] = useState(account.personal_settings_enabled === true)
  const [personalSettings, setPersonalSettings] = useState(() => accountNavigation(account, defaults))
  const [profileUsername, setProfileUsername] = useState('')
  const [profilePin, setProfilePin] = useState('')
  const [linking, setLinking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  function customize(change) {
    setPersonalEnabled(true)
    setPersonalSettings(change)
    setMessage('')
  }
  const save = async () => {
    setSaving(true)
    setMessage('')
    try {
      const data = await apiRequest('/api/auth', code, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'coach-profile', update: true, personalSettingsEnabled: personalEnabled, personalSettings }) })
      setPersonalSettings(accountNavigation(data.account, defaults))
      onSaved(data.account)
      setMessage('Tränarkontot är sparat.')
    } catch (error) { setMessage(error.message) }
    finally { setSaving(false) }
  }
  const linkSwimmerProfile = async (unlink = false) => { setLinking(true); setMessage(''); try { const action = unlink ? 'coach-unlink-swimmer-profile' : 'coach-link-swimmer-profile'; const data = await apiRequest('/api/auth', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, username: profileUsername, pin: profilePin }) }); setLinkedProfile(data.linkedProfile || null); setProfileUsername(''); setProfilePin(''); setMessage(unlink ? 'Simmarprofilen är frånkopplad.' : 'Din simmarprofil är kopplad. PIN-koden sparas inte.') } catch (error) { setMessage(error.message) } finally { setLinking(false) } }
  return <section className="coach-profile-settings"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="coach-profile">{account?.display_name || 'Mitt tränarkonto'}</CoachTitle><small>{account?.email || 'Personliga grupper och vyinställningar'} · {coachRoleLabel(account?.role || accountRole)}</small></div></div><section className="settings-card"><h2>Mina grupper</h2><p className="settings-help">Välj grupper i menyn längst upp och tryck på Spara som förval. Övriga byten gäller bara tills du öppnar tränarvyn igen.</p></section>{accountRole !== 'coach' && <section className="settings-card coach-own-swimmer-link"><h2>Min simmarprofil</h2><p className="settings-help">Koppla ditt eget simmarkonto en gång med användarnamn och PIN. Uppgifterna verifieras och sparas inte. Därefter kan du öppna din egen simmarvy utan att logga in igen. Andra simmares profiler går inte att välja.</p>{linkedProfile ? <div className="coach-linked-profile"><span>{linkedProfile.emoji || '🏊'}</span><div><strong>{linkedProfile.displayName}</strong><small>{linkedProfile.trainingGroup || 'Ingen grupp angiven'} · endast din egen profil</small></div><button aria-busy={linking} type="button" className="text-button danger-text" onClick={() => linkSwimmerProfile(true)} disabled={linking}>{linking ? 'Sparar…' : 'Koppla från'}</button></div> : <form className="coach-link-profile-form" onSubmit={(event) => { event.preventDefault(); linkSwimmerProfile() }}><label>Användarnamn<input autoComplete="username" value={profileUsername} onChange={(event) => setProfileUsername(event.target.value)} required minLength={3} maxLength={24} /></label><label>PIN-kod<input type="password" inputMode="numeric" autoComplete="current-password" value={profilePin} onChange={(event) => setProfilePin(event.target.value.replace(/\D/g, '').slice(0, 4))} required pattern="[0-9]{4}" maxLength={4} /></label><button aria-busy={linking} className="primary-button" type="submit" disabled={linking || !profileUsername || profilePin.length !== 4}>{linking ? 'Verifierar…' : 'Verifiera och koppla'}</button></form>}
      {accountRole==='superadmin'&&linkedProfile&&<p className="settings-help">Aktivera Intelligent avatar för din simmarprofil under Inställningar → Moduler → Swim Legends.</p>}
    </section>}
    <section className="settings-card">
      {allowed ? <>
        <h2>Mina tilldelade val</h2>
        <p className="settings-help">Här ser du allt som huvudtränaren eller superadmin har tilldelat dig. Kryssa ur det du vill dölja. Ett streck betyder att bara menyvalet är tilldelat.</p>
        <button type="button" className="text-button" disabled={!personalEnabled || saving} onClick={() => {
          setPersonalEnabled(false)
          setPersonalSettings(allowed)
          setMessage('Spara för att använda alla tilldelade val och deras ordning.')
        }}>Återställ tilldelade val</button>
      </> : <label className="settings-toggle-row">
        <span><strong>Använd egna menyval och genvägar</strong><small>Ändringarna gäller bara ditt konto.</small></span>
        <input type="checkbox" checked={personalEnabled} disabled={saving} onChange={event => {
          setPersonalEnabled(event.target.checked)
          if (!event.target.checked) setPersonalSettings(defaults)
          setMessage('')
        }} />
      </label>}
      {(allowed || personalEnabled) && <fieldset className="personal-navigation" disabled={saving}>
        <CoachNavigationSettings settings={personalSettings} allowed={allowed} update={customize} />
      </fieldset>}
    </section>
    <div className="settings-actions">
      <button aria-busy={saving} className="primary-button" onClick={save} disabled={saving}>{saving ? 'Sparar…' : 'Spara tränarkonto'}</button>
      {message && <span role="status" className="settings-saved">{message}</span>}
    </div>
  </section>
}

export function PermissionOverview() {
  const rows = [['Tränarmeny och översiktskort', 'Använder', 'Kan styra', 'Kan styra'], ['Egna inställningar', 'Inom tilldelning', 'Ja', 'Ja'], ['Globala webbapp-inställningar', 'Nej', 'Nej', 'Ja'], ['AI, chatt och SportAdmin', 'Använder', 'Använder · ej inställning', 'Kan styra'], ['Loggar och säkerhet', 'Nej', 'Nej', 'Ja'], ['Tränarkonton och roller', 'Nej', 'Nej', 'Ja']]
  return <section className="settings-card settings-permission-overview"><h2>Behörighetsöversikt</h2><p className="settings-note">Här kan superadmin se skillnaden mellan rollerna och vad en huvudtränare har tillgång till. “Använder” betyder att funktionen kan användas, medan “Kan styra” betyder att inställningen kan ändras.</p><div className="settings-permission-grid"><div><strong>Tränare</strong><small>Arbetar i tilldelade grupper och använder relevanta tränarvyer.</small></div><div><strong>Huvudtränare</strong><small>Tilldelar menyer och genvägar per tränarkonto.</small></div><div><strong>Superadmin</strong><small>Har alla vyer samt globala inställningar, säkerhet, loggar och tränarkonton.</small></div></div><div className="settings-permission-table"><div className="settings-permission-row settings-permission-header"><strong>Område</strong><strong>Tränare</strong><strong>Huvudtränare</strong><strong>Superadmin</strong></div>{rows.map(([area, coach, head, admin]) => <div className="settings-permission-row" key={area}><span>{area}</span><small>{coach}</small><small>{head}</small><small>{admin}</small></div>)}</div></section>
}
