import React, { useEffect, useRef, useState } from 'react'
import { assignedNavigation } from '../shared/coach-navigation.js'
import { apiRequest } from './api-request.js'
import CoachNavigationSettings from './coach-navigation-settings.jsx'
import './coach-invites.css'

export const accountDate = date => new Date(date).toLocaleString('sv-SE', { dateStyle:'short', timeStyle:'short' })
const post = (code, body) => apiRequest('/api/auth', code, {
  method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),
})
const generate = () => Array.from(crypto.getRandomValues(new Uint8Array(18)),
  n => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#%+?-_'[n % 64]).join('')

export function InviteCoach({ code, groups, account, close, done }) {
  const ref = useRef(null)
  const [name, rename] = useState(''), [email, address] = useState('')
  const [role, choose] = useState('coach'), [mode, method] = useState('email')
  const [managedGroups, preset] = useState([])
  const [navigation, update] = useState(() => assignedNavigation({}))
  const [password, edit] = useState(''), [show, reveal] = useState(false)
  const [saving, wait] = useState(false), [error, warn] = useState('')
  const repeat = !!account.id, temporary = mode === 'temporary'
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  async function submit(event) {
    event.preventDefault()
    if (saving) return
    if (!repeat && role === 'coach' && navigation.coach.reports &&
        (!navigation.reports.types.length || !groups.some(([id]) => navigation.reports.groups.includes(id)))) {
      warn('Välj rapporttyp och grupp under Meny och genvägar.')
      return
    }
    wait(true)
    warn('')
    try {
      const fields = repeat ? { action:'coach-reinvite', accountId:account.id } :
        { action:'coach-invite', displayName:name, email, role, managedGroups, navigation }
      done(await post(code, { ...fields, mode, ...(temporary && { temporaryPassword:password }) }))
    } catch (e) { warn(e.message) }
    finally { wait(false) }
  }
  return <dialog ref={ref} className="ca-dialog" aria-labelledby="ca-title" onCancel={e => { e.preventDefault(); if (!saving) close() }}>
    <form onSubmit={submit}>
      <header><div><span>TRÄNARKONTON · SUPERADMIN</span><h2 id="ca-title">{repeat ? 'Ny inbjudan' : 'Lägg till tränare'}</h2></div>
        <button type="button" aria-label="Stäng" disabled={saving} onClick={close}>×</button></header>
      <fieldset disabled={saving}>
        {repeat ? <p><strong>{account.display_name} · {account.email}</strong><br/>Den tidigare inbjudan slutar gälla när du sparar.</p> : <>
          <div className="directory-fields">
            <label>Namn<input required minLength={2} maxLength={100} autoComplete="off" placeholder="För- och efternamn" value={name} onChange={e => rename(e.target.value)}/></label>
            <label>E-postadress<input required type="email" autoComplete="off" maxLength={254} placeholder="namn@klubb.se" value={email} onChange={e => address(e.target.value)}/></label>
          </div>
          <div className="ca-choice" role="group" aria-label="Roll">
            {['coach','head_coach'].map((value,i) => <button key={value} type="button" aria-pressed={role === value} onClick={() => choose(value)}>
              {i ? 'Huvudtränare' : 'Tränare'}<small>{i ? 'Klubbens grundmeny och ansvar för tränarnas menyval' : 'Du väljer vilka moduler som visas'}</small></button>)}
          </div>
          {role === 'coach' && <details>
            <summary>Meny och genvägar · {Object.values(navigation.coach).filter(Boolean).length} menyval</summary>
            <CoachNavigationSettings reportGroups={groups} settings={navigation} update={update}/>
          </details>}
          {groups.length > 0 && <details><summary>Förvalda grupper · {managedGroups.length || 'Alla'}</summary>
            <small>Styr vilka grupper som visas först. Förvalet begränsar inte tränarens behörigheter.</small>
            <div className="ca-groups">{groups.map(([id,label]) => <label className="ca-flag" key={id}><input type="checkbox" checked={managedGroups.includes(id)}
              onChange={e => preset(e.target.checked ? [...managedGroups,id] : managedGroups.filter(k => k !== id))}/>{label}</label>)}</div>
          </details>}
        </>}
        <h3>Första inloggningen</h3>
        <div className="ca-choice" role="group" aria-label="Aktivering">
          <button type="button" aria-pressed={!temporary} onClick={() => { method('email'); edit(''); reveal(false) }}>Mejllänk<small>Rekommenderas</small></button>
          <button type="button" aria-pressed={temporary} onClick={() => method('temporary')}>Tillfälligt lösenord<small>Lämna över personligen</small></button>
        </div>
        {temporary && <><div className="directory-fields">
          <label>Tillfälligt lösenord<input type={show ? 'text' : 'password'} required minLength={10} maxLength={128} placeholder="Minst 10 tecken" value={password}
            autoComplete="new-password" onChange={e => edit(e.target.value)}/></label>
          <button type="button" className="secondary-button" onClick={() => reveal(!show)}>{show ? 'Dölj' : 'Visa'}</button>
          <button type="button" className="secondary-button" onClick={() => { edit(generate()); reveal(true) }}>Generera</button>
        </div><small>Skriv av lösenordet nu. Det visas aldrig igen och skickas inte med mejl.</small></>}
        <small>Inbjudan gäller i 48 timmar. Tränaren väljer eget lösenord och godkänner villkoren innan kontot aktiveras.</small>
      </fieldset>
      <footer>{error && <span className="form-error" role="alert">{error}</span>}
        <button type="button" className="secondary-button" disabled={saving} onClick={close}>Avbryt</button>
        <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Sparar…' : !temporary ? 'Skicka inbjudan' : repeat ? 'Ersätt lösenord' : 'Skapa konto'}</button>
      </footer>
    </form>
  </dialog>
}

const historyLabels = {
  coach_invited:'Inbjudan skapad', coach_reinvited:'Inbjudan ersatt', coach_invite_activated:'Konto aktiverat',
  coach_invite_delivery:'Utskick', coach_navigation_assignment:'Meny sparad', coach_account_access_change:'Kontostatus ändrad',
  coach_account_role_change:'Roll ändrad', coach_password_reset_email:'Återställningsmejl', coach_password_reset_completed:'Lösenord ändrat',
  coach_test_email:'Testmejl', coach_login:'Inloggning', coach_admin_reset:'Begärt lösenordsbyte',
}
export function AccountActions({ code, account, reissue, done }) {
  const [events, list] = useState(null), [busy, wait] = useState(false), [message, notify] = useState('')
  async function send(action, question) {
    if (question && !window.confirm(question)) return
    wait(true)
    notify('')
    try {
      const result = await post(code, { action, accountId:account.id })
      if (result.events) list(result.events)
      else if (action === 'coach-admin-reset') { notify(result.message); list(null) }
      else done(result)
    } catch (e) { notify(e.message) }
    finally { wait(false) }
  }
  return <div className="ca-actions">
    {account.status === 'invited' && <><small>{account.invite_mode === 'email' ? 'Mejllänk' : 'Tillfälligt lösenord'} · Väntar på eget lösenord och godkända villkor</small>
      <button type="button" className="primary-button" disabled={busy} onClick={reissue}>Ny inbjudan</button>
      <button type="button" className="text-button danger-text" disabled={busy} onClick={() => send('coach-revoke-invite','Dra tillbaka inbjudan till ' + account.email + ' och ta bort det oaktiverade kontot?')}>Dra tillbaka</button>
    </>}
    {account.status === 'active' && <button type="button" className="secondary-button" disabled={busy} onClick={() => send('coach-admin-reset','Skicka en länk för lösenordsbyte till ' + account.email + '?')}>Skicka återställningslänk</button>}
    <button type="button" className="secondary-button" disabled={busy} aria-expanded={!!events} onClick={() => events ? list(null) : send('coach-account-history')}>Kontohistorik {events ? '−' : '+'}</button>
    {message && <small role="status">{message}</small>}
    {events && <ol>{!events.length && <li>Inga händelser registrerade.</li>}{events.map((event,i) => <li key={i}>
      <time>{accountDate(event.at)}</time><strong>{historyLabels[event.type] || 'Konto uppdaterat'}{event.status === 'failure' && ' · misslyckades'}</strong>{event.actor}</li>)}</ol>}
  </div>
}
