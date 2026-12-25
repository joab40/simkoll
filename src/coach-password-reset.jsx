import React, { useState } from 'react'

export function coachResetRoute(hash) {
  if (String(hash).startsWith('#coach-invite=')) {
    const token = String(hash).slice('#coach-invite='.length)
    return { active: true, invite: true, token: /^[a-f0-9]{64}$/.test(token) ? token : '' }
  }
  if (!String(hash).startsWith('#coach-reset=')) return { active: false, token: '' }
  const token = String(hash).slice('#coach-reset='.length)
  return { active: true, token: /^[a-f0-9]{64}$/.test(token) ? token : '' }
}

export function CoachTerms({ acceptedCoachTerms, setAcceptedCoachTerms }) {
  return <><details className="login-terms"><summary>Visa tränarvillkoren</summary><p>Kontot får bara användas i klubbens tränaruppdrag. Hantera simmarinformation konfidentiellt, skriv inte diagnoser eller personnummer i fritext, och dela inte uppgifter eller exporter med obehöriga. AI-svar ska alltid kontrolleras och får inte användas som automatiska beslut.</p></details><label className="remember-login"><input type="checkbox" checked={acceptedCoachTerms} onChange={(event) => setAcceptedCoachTerms(event.target.checked)} /> Jag har läst och godkänner tränarvillkoren.</label></>
}

export default function CoachPasswordReset({ token, invite, email, temporaryPassword }) {
  const [acceptedTerms, accept] = useState(false)
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('')
  const submit = async event => {
    event.preventDefault(); setError('')
    if (password !== confirm) { setError('Lösenorden matchar inte.'); return }
    setLoading(true)
    try {
      const result = await fetch('/api/auth', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(invite ? { action: 'coach-activate-invite', token, email, temporaryPassword, password, acceptedTerms } : { action: 'coach-reset-password', token, password }) })
      const data = await result.json()
      if (!result.ok) throw new Error(data.error || (invite ? 'Aktiveringen misslyckades. Försök igen.' : 'Återställningen misslyckades. Begär en ny länk.'))
      setPassword(''); setConfirm(''); setMessage(data.message)
    } catch (failure) { setError(failure.message || 'Kunde inte ansluta. Försök igen.') }
    finally { setLoading(false) }
  }
  return <main className="login-page coach-reset-page"><section className="login-card"><p className="eyebrow">Tränarkonto · Simkoll</p><h1>{invite ? 'Aktivera tränarkonto' : 'Välj nytt lösenord'}</h1>
    {message ? <p role="status">{message}</p> : invite && !token && !temporaryPassword ? <p role="alert">Ogiltig inbjudan. Be en superadmin om en ny länk.</p> : !invite && !token ? <p role="alert">Länken är ogiltig. Gå till tränarinloggningen och välj Glömt lösenord? för att begära en ny.</p> : <>{invite ? <p>Välj ett personligt lösenord med minst 10 tecken och godkänn tränarvillkoren.</p> : <p>Länken gäller i 30 minuter och kan användas en gång. Tidigare tränarsessioner avslutas när du sparar.</p>}<form className="code-form" onSubmit={submit}>
      <label htmlFor="coach-new-password">Nytt lösenord</label><input id="coach-new-password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)} />
      <label htmlFor="coach-confirm-password">Upprepa nytt lösenord</label><input id="coach-confirm-password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={confirm} onChange={event => setConfirm(event.target.value)} />
      {invite && <CoachTerms acceptedCoachTerms={acceptedTerms} setAcceptedCoachTerms={accept} />}
      {error && <p className="form-error" role="alert">{error}</p>}<button aria-busy={loading} className="primary-button" disabled={loading || (invite && !acceptedTerms)} type="submit">{loading ? 'Sparar…' : invite ? 'Aktivera konto' : 'Spara nytt lösenord'}</button>
    </form></>}
    <a href="/">{invite ? 'Till inloggningen' : 'Till inloggningen / begär en ny länk'}</a>
  </section></main>
}
