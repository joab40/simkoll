import React, { useEffect, useRef, useState } from 'react'

async function pushApi(code, body) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch('/api/notifications?push=true', { signal: controller.signal, headers: { 'x-simkoll-code': code, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Kunde inte uppdatera pushnotiser.')
    return data
  } finally { window.clearTimeout(timeout) }
}

const optInKey = (owner) => `simkoll-push-opt-in:${owner}`
const prefsKey = (owner) => `simkoll-push-preferences:${owner}`
const defaultPreferences = { coachMessages: true, privateMessages: true, developmentTalks: true, competitionEntries: true, publishedWorkouts: true, trainingReminders: true }
const readLocal = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
const readPreferences = (owner) => ({ ...defaultPreferences, ...readLocal(prefsKey(owner), {}) })
const writeLocal = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch {} }
const supported = () => window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const needsHomeScreen = () => (/iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !window.matchMedia('(display-mode: standalone)').matches && !navigator.standalone
let workerPromise
let deviceOperation = Promise.resolve()
function withDeviceLock(operation) {
  const next = deviceOperation.then(operation)
  deviceOperation = next.catch(() => {})
  return next
}
function worker() {
  if (!workerPromise) workerPromise = navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch((error) => { workerPromise = null; throw error })
  return workerPromise
}
function applicationKey(value) {
  const bytes = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bytes, (char) => char.charCodeAt(0))
}

export async function stopDevicePush(code) {
  if (!('serviceWorker' in navigator)) return
  return withDeviceLock(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/')
    const subscription = await registration?.pushManager?.getSubscription()
    if (!subscription) return
    // Invalidate at the browser even if a server session has expired.
    await subscription.unsubscribe()
    try { await pushApi(code, { action: 'push-unsubscribe', endpoint: subscription.endpoint }) } catch {}
  })
}

export function usePushSession(auth, profile, onOpen) {
  const latestOpen = useRef(onOpen)
  latestOpen.current = onOpen
  const [entry, setEntry] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.has('push') ? { screen: params.get('push'), ownerKey: params.get('pushOwner'), talkId: params.get('pushTalkId'), groupId: params.get('pushGroupId') } : null
  })
  useEffect(() => {
    const handler = (event) => { if (event.data?.type === 'simkoll-push-open') setEntry(event.data) }
    navigator.serviceWorker?.addEventListener('message', handler)
    return () => navigator.serviceWorker?.removeEventListener('message', handler)
  }, [])
  useEffect(() => {
    if (!supported() || !auth || (auth.role === 'swimmer' && !profile?.termsAccepted)) return
    if (auth.role !== 'swimmer' && !auth.code?.startsWith('coach.')) return
    let cancelled = false
    async function sync() {
      const config = await pushApi(auth.code)
      if (cancelled) return
      if (entry && config.ownerKey === entry.ownerKey) {
        latestOpen.current({ screen: entry.screen, briefingGroups: readPreferences(config.ownerKey).briefingGroups,  talkId: entry.talkId || null, groupId: entry.groupId || null })
        setEntry(null)
        const url = new URL(window.location.href)
        url.searchParams.delete('push'); url.searchParams.delete('pushOwner'); url.searchParams.delete('pushTalkId')
        url.searchParams.delete('pushGroupId')
        history.replaceState(null, '', url)
      }
      await withDeviceLock(async () => {
        if (cancelled) return
        const registration = await worker()
        let subscription = await registration.pushManager.getSubscription()
        const optedIn = readLocal(optInKey(config.ownerKey), false)
        if (!optedIn) {
          // A different account using this browser must not receive the previous
          // account's private alerts. No permission prompt is shown automatically.
          if (subscription) await subscription.unsubscribe()
          return
        }
        if (!config.settings.enabled || !config.configured || !config.databaseReady || Notification.permission !== 'granted' || cancelled) return
        subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(config.publicKey) })
        if (cancelled) return
        await pushApi(auth.code, { action: 'push-subscribe', subscription: subscription.toJSON(), preferences: readPreferences(config.ownerKey) })
      })
    }
    sync().catch(() => {})
    return () => { cancelled = true }
  }, [auth?.code, profile?.id, profile?.termsAccepted, entry])
}

export function PushNotificationControl({ code, compact = false, audience = 'swimmer', groups = [], groupOptions = [] }) {
  const [config, setConfig] = useState(null)
  const [subscribed, setSubscribed] = useState(false)
  const [preferences, setPreferences] = useState(defaultPreferences)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const canPush = supported()
  const homeScreen = needsHomeScreen()
  useEffect(() => {
    let active = true
    async function load() {
      const next = await pushApi(code)
      if (!active) return
      setPreferences(readPreferences(next.ownerKey))
      if (!canPush || !next.databaseReady) { setConfig(next); return }
      const registration = await worker()
      const subscription = await registration.pushManager.getSubscription()
      if (!subscription) { if (active) setConfig(next); return }
      const state = await pushApi(code, { action: 'push-status', endpoint: subscription.endpoint })
      if (active) { setConfig(next); setSubscribed(state.subscribed); if (state.preferences) setPreferences(state.preferences) }
    }
    load().catch((error) => { if (active) setStatus(error.message) })
    return () => { active = false }
  }, [code])
  const enable = async () => {
    if (!config || busy) return
    setBusy(true); setStatus('')
    // Request permission immediately from the click, before awaiting anything.
    try {
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
      if (permission !== 'granted') { setStatus('Notiser tilläts inte. Du kan ändra det i telefonens eller webbläsarens inställningar.'); return }
      await withDeviceLock(async () => {
        const registration = await worker()
        const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(config.publicKey) })
        await pushApi(code, { action: 'push-subscribe', subscription: subscription.toJSON(), preferences })
        writeLocal(optInKey(config.ownerKey), true); writeLocal(prefsKey(config.ownerKey), preferences)
        setSubscribed(true); setStatus('Klart! Du får nu meddelanden som pushnotiser på den här enheten.')
      })
    } catch (error) { setStatus(error.message) } finally { setBusy(false) }
  }
  const disable = async () => {
    setBusy(true)
    try { await stopDevicePush(code); writeLocal(optInKey(config.ownerKey), false); setSubscribed(false); setStatus('Notiser är avstängda på den här enheten.') }
    catch (error) { setStatus(error.message) } finally { setBusy(false) }
  }
  const updatePreference = async (key, value) => {
    const next = { ...preferences, [key]: value }
    setBusy(true); setStatus('')
    try {
      const subscription = await (await worker()).pushManager.getSubscription()
      if (!subscription) throw new Error('Aktivera notiser igen för att uppdatera dina val.')
      await pushApi(code, { action: 'push-subscribe', subscription: subscription.toJSON(), preferences: next })
      writeLocal(prefsKey(config.ownerKey), next); setPreferences(next)
    } catch (error) { setStatus(error.message) } finally { setBusy(false) }
  }
  const test = async () => {
    setBusy('test'); setStatus('')
    try { const subscription = await (await worker()).pushManager.getSubscription(); await pushApi(code, { action: 'push-test', endpoint: subscription?.endpoint }); setStatus('Testnotisen har skickats. Kontrollera telefonens notiser.') }
    catch (error) { setStatus(error.message) } finally { setBusy(false) }
  }
  if (compact && (!config?.settings.enabled || !config?.configured || !config.databaseReady || subscribed || (canPush && Notification.permission === 'denied'))) return null
  return <section className={`settings-card push-device-card${compact ? ' compact' : ''}`}>
    <div className="push-card-title"><span aria-hidden="true">🔔</span><div><h2>Notiser på din enhet</h2><p>Välj vilka händelser du vill få besked om.</p></div>{subscribed && <small className="push-status-badge">Aktiva</small>}</div>
    {homeScreen ? <p className="push-install-help">På iPhone och iPad: öppna Simkoll i Safari, tryck Dela → Lägg till på hemskärmen. Öppna sedan appen från den nya ikonen och aktivera notiser här. Kräver iOS/iPadOS 16.4 eller senare.</p> : !canPush ? <p>Den här webbläsaren stöder inte pushnotiser. Prova Simkoll i Chrome på Android eller via hemskärmen på iPhone.</p> : !config ? <p role="status">{status || 'Hämtar notisinställningar…'}</p> : !config.settings.enabled ? <p>Klubben har inte aktiverat pushnotiser ännu.</p> : !config.configured || !config.databaseReady ? <p>Pushnotiser förbereds av klubbens administratör.</p> : <>
      {subscribed && !compact && <div className="push-preferences">{[['coachMessages', audience === 'swimmer' ? 'Info och quiz från tränarna' : 'Info från tränarna'], ['privateMessages', audience === 'coach' ? 'Privata meddelanden, gruppchattar och svar på mål' : 'Privata meddelanden och gruppchattar'], ...(audience === 'swimmer' ? [['developmentTalks', 'Utvecklingsmål och samtal'], ['competitionEntries', 'Tävlingsanmälan och lagbyten'], ['publishedWorkouts', 'Nya publicerade simpass'], ['trainingReminders', 'Påminnelser om träningsincheckning']] : [])].map(([key, label]) => <label className="settings-toggle-row" key={key}><span>{label}</span><input type="checkbox" checked={preferences[key]} disabled={busy} onChange={(event) => updatePreference(key, event.target.checked)} /></label>)}</div>}
      {subscribed && audience === 'coach' && !compact && <div className="push-preferences">
        <label className="settings-toggle-row"><span>Dagens uppföljning från assistenten</span>
          <input type="checkbox" checked={Boolean(preferences.briefingGroups?.length)} disabled={busy || (!groups.length && !preferences.briefingGroups?.length)}
            onChange={event => updatePreference('briefingGroups', event.target.checked ? groups : [])} />
        </label>
        <small>Högst en notis per dag om inaktivitet, återkommande smärta eller flera sjukdomssvar. Grupperna sparas när du slår på funktionen.</small>
        <p>Grupper · {groupOptions.filter(([id]) => (preferences.briefingGroups?.length ? preferences.briefingGroups : groups).includes(id)).map(([,name]) => name).join(', ') || 'Välj grupper i menyn'}</p>
      </div>}
      <div className="settings-actions">{subscribed ? <><button type="button" className="secondary-button" onClick={test} aria-busy={busy === 'test'} disabled={busy}>{busy === 'test' ? 'Skickar…' : 'Skicka testnotis'}</button><button type="button" className="text-button" onClick={disable} disabled={busy}>Stäng av på enheten</button></> : <button aria-busy={busy} type="button" className="primary-button" onClick={enable} disabled={busy || Notification.permission === 'denied'}>{busy ? 'Aktiverar…' : 'Aktivera notiser'}</button>}</div>
      {Notification.permission === 'denied' && <p>Tillåt notiser för Simkoll i enhetens eller webbläsarens inställningar för att aktivera dem igen.</p>}
    </>}
    {config && status && <p className="push-feedback" role="status">{status}</p>}
    {subscribed && config && !config.settings.enabled && <button type="button" className="text-button" onClick={disable} disabled={busy}>Stäng av på enheten</button>}
    {!compact && <small>Valet gäller den här enheten. Meddelandetext visas först när du öppnar Simkoll.</small>}
    {!compact && config?.canViewUsers && <PushUserList code={code} />}
  </section>
}

function PushUserList({ code }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const renderUsers = (title, users, emojiFor) => users.length > 0 && <><h3>{title}</h3><ul>{users.map((user, index) => <li key={`${user.name}-${user.role || user.group}-${index}`}><span>{emojiFor(user)} {user.name}{user.group && <small>{user.group}</small>}</span><small className={user.active ? 'push-user-enabled' : 'push-user-disabled'}>{user.active ? `Push aktiv · ${user.devices} ${user.devices === 1 ? 'enhet' : 'enheter'}` : 'Ingen aktiv enhet registrerad'}</small></li>)}</ul></>
  const load = async () => {
    setOpen(true)
    if (data || loading) return
    setLoading(true); setError('')
    try { setData(await pushApi(code, { action: 'push-users' })) }
    catch (reason) { setError(reason.message) }
    finally { setLoading(false) }
  }
  return <section className="push-users">
    <button type="button" className="push-users-toggle" aria-expanded={open} onClick={() => open ? setOpen(false) : load()}>
      <span><strong>Användare med aktiva pushnotiser</strong><small>Visa simmare och tränare som har minst en ansluten enhet</small></span><span aria-hidden="true">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="push-users-content" aria-live="polite">{loading ? <p>Hämtar listan…</p> : error ? <p role="alert">{error} <button type="button" className="text-button" onClick={() => { setData(null); load() }}>Försök igen</button></p> : <>
      <p className="push-users-note">Listan omfattar aktiva konton. En användare kan ha flera enheter. ”Ingen aktiv enhet registrerad” betyder att Simkoll inte har en aktuell prenumeration för kontot; den kan också ha gått ut eller tagits bort.</p>
      {renderUsers(`Simmare · ${data?.swimmers?.filter((user) => user.active).length || 0} av ${data?.swimmers?.length || 0} med aktiv enhet`, data?.swimmers || [], (user) => user.emoji)}
      {renderUsers(`Tränare · ${data?.coaches?.filter((user) => user.active).length || 0} av ${data?.coaches?.length || 0} med aktiv enhet`, data?.coaches || [], () => '🧑‍🏫')}
      {!data?.swimmers?.length && !data?.coaches?.length && <p>Ingen har en aktiv enhet registrerad ännu.</p>}
    </>}</div>}
  </section>
}

export function PushAdminSettings({ code }) {
  const [config, setConfig] = useState(null)
  const [settings, setSettings] = useState({ enabled: false, coachMessages: true, privateMessages: true, developmentTalks: true, competitionEntries: true, publishedWorkouts: true, checkinReminders: {} })
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { pushApi(code).then((data) => { setConfig(data); setSettings(data.settings) }).catch((error) => setStatus(error.message)) }, [code])
  const save = async () => {
    setBusy(true); setStatus('')
    try { const data = await pushApi(code, { action: 'push-settings', settings }); setSettings(data.settings); setStatus('Klubbens pushinställningar är sparade.') }
    catch (error) { setStatus(error.message) } finally { setBusy(false) }
  }
  return <section className="settings-card push-admin-card"><div className="push-card-title"><span aria-hidden="true">🔔</span><div><h2>Pushnotiser</h2><p>Skicka notiser till användare som själva har godkänt dem på sin telefon.</p></div></div>
    {config && <><div className="push-readiness" aria-label="Pushstatus"><span className={config.configured ? 'is-ready' : 'is-missing'}><i />{config.configured ? 'Pushnycklar klara' : 'Pushnycklar saknas'}</span><span className={config.databaseReady ? 'is-ready' : 'is-missing'}><i />{config.databaseReady ? 'Databas klar' : 'Databasuppdateringar 078, 084, 096, 097 och 106 behövs'}</span><span className="push-device-count">{config.deviceCount ?? '—'} anslutna enheter</span></div>
      <div className="push-settings-group"><h3>Klubbens notiser</h3><p>Välj vilka händelser Simkoll ska skicka.</p><div className="push-option-list">{[['enabled', 'Aktivera push för klubben', 'Tillåter att Simkoll skickar de valda notiserna.'], ['coachMessages', 'Info och quiz från tränarna', 'Information från klubben, quiz och inbjudningar till Swim Legends.'], ['privateMessages', 'Privata meddelanden, gruppchattar och svar på mål', 'Gäller även tillfälliga grupper. Övriga deltagare får en notis när någon skriver i chatten.'], ['developmentTalks', 'Utvecklingsmål och samtal', 'När ett nytt mål eller samtal blir tillgängligt.'], ['competitionEntries', 'Tävlingsanmälan och lagbyten', 'När anmälan öppnar eller en simmare får, byter eller lämnar en lagkappssträcka.'], ['publishedWorkouts', 'Nya publicerade simpass', 'Meddela berörda grupper när ett nytt simpass publiceras. Redigeringar skickar ingen ny notis.']].map(([key, label, hint]) => <label className="push-option" key={key}><span><strong>{label}</strong><small>{hint}</small></span><input type="checkbox" checked={settings[key]} disabled={busy || (key === 'enabled' && (!config.configured || !config.databaseReady))} onChange={(event) => setSettings((current) => ({ ...current, [key]: event.target.checked }))} /></label>)}</div></div>
      <p className="push-info"><strong>Om notiser inte dyker upp</strong><span>På iPhone öppnas Simkoll från hemskärmen. På Android behövs en webbläsare med stöd för Web Push. Varje användare aktiverar notiser på sin egen enhet. Reaktioner och öppna peppinlägg skickar inga notiser.</span></p>
      <div className="push-settings-actions"><button aria-busy={busy} type="button" className="primary-button" onClick={save} disabled={busy}>{busy ? 'Sparar…' : 'Spara pushinställningar'}</button><small>Klubbens notiser kan ändras av superadmin.</small></div></>}
    {status && <p className="push-feedback" role="status">{status}</p>}
    <PushReminderSettings code={code} />
    {config?.canViewUsers && <PushUserList code={code} />}
  </section>
}

export function PushReminderSettings({ code }) {
  const [config, setConfig] = useState(null)
  const [reminders, setReminders] = useState({ missingCheckin: false, afterTraining: false })
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { pushApi(code).then((data) => { setConfig(data); setReminders({ missingCheckin: false, afterTraining: false, ...(data.settings?.checkinReminders || {}) }) }).catch((error) => setStatus(error.message)) }, [code])
  const save = async () => {
    setBusy(true); setStatus('')
    try { const data = await pushApi(code, { action: 'reminder-settings', checkinReminders: reminders }); setReminders(data.checkinReminders); setStatus('Påminnelseinställningarna är sparade.') }
    catch (error) { setStatus(error.message) } finally { setBusy(false) }
  }
  return <section className="settings-card push-reminder-settings"><div className="push-reminder-heading"><span aria-hidden="true">⏰</span><div><h2>Träningspåminnelser</h2><p>Skickas till simmare som har aktiverat push och träningspåminnelser på sin enhet.</p></div></div>
    {config && <>
      {!config.settings?.enabled && <p className="settings-note">Aktivera först push för klubben ovan för att påminnelser ska kunna skickas.</p>}
      {[["missingCheckin", "Påminn vid utebliven incheckning", "Skickas omkring kl. 20 svensk tid om simmarens grupp har ett planerat pass och simmaren inte har lämnat någon incheckning, vilat, anmält sjukdom eller tävlat."], ["afterTraining", "Påminn om efterrapport", "Skickas 30 minuter efter schemalagd sluttid om simmaren har checkat in och återkoppling saknas. Styrka och simning får varsin påminnelse. Kontroll sker ungefär var femte minut."]].map(([key, label, note]) => <label className="settings-toggle-row" key={key}><span><strong>{label}</strong><small>{note}</small></span><input type="checkbox" checked={reminders[key]} disabled={busy || !config.settings?.enabled || !config.configured || !config.databaseReady} onChange={(event) => setReminders((current) => ({ ...current, [key]: event.target.checked }))} /></label>)}
      <button aria-busy={busy} type="button" className="primary-button" onClick={save} disabled={busy || !config.databaseReady}>{busy ? 'Sparar…' : 'Spara påminnelser'}</button>
    </>}
    {status && <p className="push-feedback" role="status">{status}</p>}
  </section>
}
