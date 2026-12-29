import { swimmerThemes, swimmerThemeFor } from './swimmer-themes.js'
import SeasonalBanner from './seasonal-banner.jsx'
import { CoachTitle } from './module-help.jsx'
import { usePendingAction, AsyncButton } from './async-button.jsx'
import { useState, useEffect } from 'react'
import { legendsAiFeatures } from '../shared/legends-chat.js'
import { AssistantUsageLog } from './assistant-usage.jsx'
import FeedbackInbox, { FeedbackThreadButton } from './app-feedback-dialog.jsx'
import { apiRequest } from './api-request.js'
import { chatBackgroundUrl } from './chat-background.js'
import { deferredPanel, deferredExport } from './deferred-panel.jsx'
import { LaneUsageSettings } from './lane-usage.jsx'
import { PushAdminSettings, PushReminderSettings } from './push-notifications.jsx'
import { confirmDestructive } from './coach-actions.js'
import { EmptyPeriod, Stat } from './coach-stats.jsx'
import { AppFeedbackCard } from './app-feedback-card.jsx'
import { APP_VERSION } from './app-brand.jsx'

const CoachSettingsHub = deferredPanel(() => import('./coach-settings.jsx'), 'Öppnar inställningar…')
const ClubModuleSettings = deferredExport(() => import('./coach-settings.jsx'), 'ClubModuleSettings')
const DriveSettings = deferredPanel(() => import('./drive-settings.jsx'), 'Öppnar Drive-inställningar…')

export function CoachActivityFeed({ code }) {
  const [events, setEvents] = useState([])
  const [status, setStatus] = useState('')
  const load = () => apiRequest('/api/community?coachFeed=true', code).then((data) => setEvents(data.events || [])).catch((error) => setStatus(error.message))
  useEffect(() => { load() }, [code])
  const remove = async (id) => { if (!confirmDestructive('Händelsen tas bort från tränarflödet.')) return; try { await apiRequest('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-coach-feed-event', id }) }); setEvents((current) => current.filter((item) => item.id !== id)) } catch (error) { setStatus(error.message) } }
  const clear = async () => { if (!events.length || !confirmDestructive('Alla händelser tas bort från tränarflödet. Poäng, resultat och annan grunddata påverkas inte.')) return; try { await apiRequest('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'clear-coach-feed' }) }); setEvents([]) } catch (error) { setStatus(error.message) } }
  return <section className="coach-activity-feed"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="coach-feed" /></div><div className="coach-feed-heading-actions"><div className="big-count"><strong>{events.length}</strong><span>händelser</span></div><button type="button" className="text-button danger-text" onClick={clear} disabled={!events.length}>Rensa flödet</button></div></div>{status && <p className="form-error">{status}</p>}<p className="coach-feed-auto-note">Här visas systemets viktiga signaler – till exempel personbästa, uppnådda mål, styrkeutveckling och poäng. Pepmeddelanden och vanliga klubbflödesinlägg hör hemma i klubbflödet.</p><div className="coach-feed-list">{events.length ? events.map((item) => <article key={item.id}><div className="coach-feed-icon">{item.eventType === 'personal_best' ? '🏆' : item.eventType === 'strength' ? '🏋️' : item.eventType === 'star' ? '⭐' : item.eventType === 'attendance' ? '📅' : item.eventType === 'note' ? '📝' : '✨'}</div><div><div className="coach-feed-meta"><strong>{item.profile?.emoji || '👥'} {item.profile?.displayName || 'Gruppen'}</strong><small>{new Date(item.createdAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })}</small></div><h3>{item.title}</h3>{item.detail && <p>{item.detail}</p>}<div className="coach-feed-badges">{item.points > 0 && <span>+{item.points} poäng</span>}{item.stars > 0 && <span>{'★'.repeat(item.stars)} stjärna{item.stars === 1 ? '' : 'r'}</span>}{item.sender === 'Simkoll' && <span>Automatisk händelse</span>}</div></div><button type="button" className="text-button danger-text coach-feed-delete" onClick={() => remove(item.id)}>Ta bort</button></article>) : <p className="empty">Inga automatiska händelser ännu.</p>}</div></section>
}

export function CoachSettings({ code, accountRole, linkedProfile, clubSettings, groups, onAccounts }) {
  const superadmin = accountRole === 'superadmin'
  if (!superadmin && accountRole !== 'head_coach') return <section className="empty"><h2>Inställningar är låsta</h2><p>Be en huvudtränare eller superadmin om hjälp.</p></section>
  const pages = [
    superadmin && { id: 'modules', title: 'Moduler', description: 'Aktivering för klubben och träningsgrupperna',
      content: <ClubModuleSettings code={code} linkedProfile={linkedProfile} modules={clubSettings.modules} groups={groups} error={clubSettings.error} onRetry={clubSettings.retry} request={apiRequest} /> },
    superadmin && { id: 'views', title: 'Simmarvy & AI', description: 'Simmarens startsida och språkmodellstöd',
      content: <WebappSettingsContent code={code} /> },
    { id: 'club', helpKey: superadmin ? 'club' : 'reminders', title: superadmin ? 'Klubbfunktioner' : 'Träningspåminnelser', description: superadmin ? 'Tränarinfo, notiser och banfördelning' : 'Påminnelser om incheckning och efterrapport',
      content: superadmin ? <><OpenChatSettings code={code} /><PushAdminSettings code={code} /><LaneUsageSettings code={code} /></> : <PushReminderSettings code={code} /> },
    superadmin && { id: 'integrations', title: 'Integrationer', description: 'SportAdmin och Google Drive',
      content: <><SportAdminCalendarSettings code={code} /><DriveSettings code={code} /></> },
    superadmin && { id: 'accounts', title: 'Konto & säkerhet', description: 'Inloggning, tränarkonton och backup',
      content: <><SessionSettings code={code} /><section className="settings-card"><h2>Tränarkonton</h2><button type="button" className="secondary-button" onClick={onAccounts}>Konton och behörigheter →</button></section><BackupTools code={code} /></> },
  ].filter(Boolean)
  return <CoachSettingsHub pages={pages} />
}

export function CoachGroups({ code, filter, profiles, onProfilesChange }) {
  const submission = usePendingAction()
  const [groups, setGroups] = useState([])
  const [newName, setNewName] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = () => { setLoading(true); apiRequest('/api/profiles?groups=true', code).then((data) => setGroups(data.groups || [])).catch((err) => setError(err.message || 'Kunde inte hämta grupper.')).finally(() => setLoading(false)) }
  useEffect(() => { load() }, [code])
  const mutate = async (body) => { setError(''); try { await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); load(); onProfilesChange?.() } catch (err) { setError(err.message || 'Något gick fel.') } }
  const create = async (event) => { event.preventDefault(); if (!newName.trim()) return; await mutate({ action: 'create-group', name: newName.trim() }); setNewName('') }
  const assign = (profileId, trainingGroup) => mutate({ action: 'set-training-group', profileId, trainingGroup: trainingGroup || null })
  const active = groups.filter((group) => group.active !== false)
  const visibleGroups = active.filter(group => filter.all || filter.groups.includes(group.id))
  const archived = groups.filter((group) => group.active === false)
  const withoutGroup = profiles.filter((profile) => !profile.trainingGroup)
  return <section className="coach-groups"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="groups" /></div><div className="big-count"><strong>{active.length}</strong><span>aktiva grupper</span></div></div><form className="group-form coach-card" onSubmit={event => submission.run(create, event)}><div><h2>Lägg till grupp</h2><p>Skapa en grupp när ni startar en ny träningsgrupp.</p></div><div className="group-form-row"><input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Exempel: Ungdom Orange" maxLength={80} /><button className="primary-button" type="submit" disabled={submission.pending} aria-busy={submission.pending}>{submission.pending ? 'Skapar…' : <>Skapa grupp</>}</button></div></form>{error && <p className="form-error">{error}</p>}{loading ? <p className="empty">Hämtar grupper…</p> : <><div className="group-grid">{visibleGroups.map((group) => { const members = profiles.filter((profile) => profile.trainingGroup === group.id); return <details className="group-card coach-card" key={group.id} open><summary><span><strong>{group.name}</strong><small>{members.length} {members.length === 1 ? 'simmare' : 'simmare'}</small></span><span>⌄</span></summary><div className="group-members">{members.length ? members.map((profile) => <div className="group-member" key={profile.id}><span className="profile-chip"><b>{profile.emoji}</b>{profile.displayName}</span><select aria-label={`Grupp för ${profile.displayName}`} value={profile.trainingGroup || ''} onChange={(event) => assign(profile.id, event.target.value)}><option value="">Utan grupp</option>{active.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></div>) : <p className="empty">Inga simmare i gruppen ännu.</p>}<button className="text-button danger-text" type="button" onClick={() => { if (window.confirm(`Arkivera ${group.name}?`)) mutate({ action: 'archive-group', id: group.id }) }}>Arkivera grupp</button></div></details> })}</div>{(filter.all || filter.unassigned) && <section className="coach-card unassigned-card"><p className="eyebrow">Behöver placeras</p><h2>Profiler utan grupp</h2>{withoutGroup.length ? withoutGroup.map((profile) => <div className="group-member" key={profile.id}><span className="profile-chip"><b>{profile.emoji}</b>{profile.displayName}</span><select aria-label={`Välj grupp för ${profile.displayName}`} value="" onChange={(event) => assign(profile.id, event.target.value)}><option value="">Välj grupp…</option>{active.map((group) => <option value={group.id} key={group.id}>{group.name}</option>)}</select></div>) : <p className="empty">Alla godkända profiler har en grupp ✓</p>}</section>}{filter.all && archived.length > 0 && <details className="coach-card archived-groups"><summary>Arkiverade grupper ({archived.length})</summary>{archived.map((group) => <span key={group.id}>{group.name}</span>)}</details>}</>}</section>
}

const aiFilterLabels={all:'Alla funktioner',legends:'Swim Legends',legends_live_chat:'Fri chatt',legends_dialogue:'Repliker',legends_club_scene:'Klubbrummet',legends_club_offline:'Automatiska samtal'}
export function AuditLogs({ code }) {
  const [aiFilter,setAiFilter]=useState('all')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('all')
  useEffect(() => { apiRequest('/api/profiles?audit=true', code).then(setData).catch((nextError) => setError(nextError.message)) }, [code])
  if (error) return <EmptyPeriod title={error} periodLabel="Loggar" />
  if (!data) return <section className="empty-period"><span>◷</span><h2>Hämtar loggar…</h2></section>
  const eventLabels = {
    legends_room_ai:'Swim Legends · AI och tokens', legends_chat_pilot:'Swim Legends · privat chatt', legends_hangout:'Swim Legends · Simhäng',
    coach_invited:'Tränare inbjuden', coach_reinvited:'Tränarinbjudan ersatt', coach_invite_activated:'Tränarkonto aktiverat',
    coach_invite_revoked:'Tränarinbjudan återkallad', coach_invite_delivery:'Utskick av tränarinbjudan', coach_admin_reset:'Begärt lösenordsbyte för tränare',
    group_login: 'Gruppkod verifierad · profilinloggning krävs', group_code_verified: 'Gruppkod verifierad · profilinloggning krävs', profile_login: 'Simmare loggade in', coach_login: 'Tränare loggade in', coach_account_bootstrap: 'Första superadmin skapad', profile_approval: 'Profil godkänd', profile_rejection: 'Profil nekad', profile_access_change: 'Profilåtkomst ändrad', swim_legends_adjustment: 'Spelvärden i Swim Legends justerade', swim_legends_coins: 'Spelmynt i Swim Legends tilldelade', swim_legends_reset: 'Swim Legends nollställt', activity_day_correction: 'Aktivitetsdag rättad', reward_level_art_published: 'Nivåutseende ändrat', reward_level_card_saved: 'Kortkombination sparad', reward_level_card_activated: 'Kortkombination aktiverad', 'ai:trend_analysis': 'AI trendanalys' }
const aiFeatureLabels = { ...legendsAiFeatures, reward_level_art: 'Skapa nivåbild', swimmer_assistant: 'Simmarassistent · individuell dialog', weekly_planning_import: 'Importera veckoplanering', dryland_program_import: 'Importera landträningsprogram', goal_text_polish: 'Förbättra utvecklingsmål', strength_exercise_image: 'Skapa övningsbild', strength_program_import: 'Importera styrkeprogram', assistant_chat: 'Simkoll-assistenten', trend_analysis: 'Trendanalys', swimmer_note: 'Förbättra tränaranteckning', coach_summary: 'Tränarsammanfattning', audio_transcription: 'Ljudtranskribering', workout_text_polish: 'Förbättra passtext', workout_image_import: 'Tolka passbild', workout_import: 'Importera pass', workout_generation: 'Skapa passförslag', community_post: 'Förbättra klubbmeddelande', pep_moderation: 'Kontroll av eget peppmeddelande' }
  const swedishRegions = { AB: 'Stockholm', C: 'Uppsala', D: 'Södermanland', E: 'Östergötland', F: 'Jönköping', G: 'Kronoberg', H: 'Kalmar', I: 'Gotland', K: 'Blekinge', M: 'Skåne', N: 'Halland', O: 'Västra Götaland', S: 'Värmland', T: 'Örebro', U: 'Västmanland', W: 'Dalarna', X: 'Gävleborg', Y: 'Västernorrland', Z: 'Jämtland', AC: 'Västerbotten', BD: 'Norrbotten' }
  const countryNames = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['sv'], { type: 'region' }) : null
  const readableLocation = (location) => { if (!location) return ''; const country = location.country ? (countryNames?.of(location.country) || location.country) : ''; const region = location.country === 'SE' ? (swedishRegions[location.region] || location.region || '') : (location.region || ''); return [country, region].filter(Boolean).join(' · ') }
  const month = data.month || { calls: 0, totalTokens: 0, estimatedCostUsd: 0, tokenLimit: 0, byModel: [] }
  const money = (value) => value == null ? 'Pris saknas' : `${Number(value).toLocaleString('sv-SE',{ minimumFractionDigits:4, maximumFractionDigits:6 })} USD`
  const periodBounds = () => { if (period === 'all') return { from: 0, to: Infinity }; const now = new Date(); const start = new Date(now); start.setHours(0, 0, 0, 0); if (period === 'today') { const end = new Date(start); end.setDate(end.getDate() + 1); return { from: start.getTime(), to: end.getTime() } } if (period === 'week') { const day = start.getDay() || 7; start.setDate(start.getDate() - day + 1); const end = new Date(start); end.setDate(end.getDate() + 7); return { from: start.getTime(), to: end.getTime() } } if (period === 'month') { start.setDate(1); const end = new Date(start); end.setMonth(end.getMonth() + 1); return { from: start.getTime(), to: end.getTime() } } start.setDate(1); start.setMonth(start.getMonth() - 1); const end = new Date(start); end.setMonth(end.getMonth() + 1); return { from: start.getTime(), to: end.getTime() } }
  const { from, to } = periodBounds()
  const inPeriod = (item) => { const timestamp = item.created_at ? new Date(item.created_at).getTime() : 0; return timestamp >= from && timestamp < to }
  const filteredLogs = data.logs.filter(inPeriod)
  const filteredAiUsage = data.aiUsage.filter(item => inPeriod(item) && (aiFilter==='all' ||
    (aiFilter==='legends' ? Object.hasOwn(legendsAiFeatures,item.feature) : item.feature===aiFilter||
      aiFilter==='legends_club_scene'&&item.feature==='legends_club_offline')))
  const aiTitle=legendsAiFeatures[aiFilter]|| (aiFilter==='legends'?'Swim Legends':'AI-användning')
  const showCap=period==='month'&&month.tokenLimit&&aiFilter==='all'
  const filteredTotals = filteredAiUsage.reduce((sum, item) => ({ calls: sum.calls + 1, successful: sum.successful + (item.status === 'success' ? 1 : 0), promptTokens: sum.promptTokens + Number(item.prompt_tokens || 0), completionTokens: sum.completionTokens + Number(item.completion_tokens || 0), totalTokens: sum.totalTokens + Number(item.total_tokens || 0) }), { calls: 0, successful: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0 })
  const periodByModel = Object.values(filteredAiUsage.reduce((all, item) => { const key = item.model || 'Okänd modell'; all[key] ||= { model: key, calls: 0, totalTokens: 0, estimatedCostUsd: 0, pricedCalls: 0 }; all[key].calls += 1; all[key].totalTokens += Number(item.total_tokens || 0); if (item.estimated_cost_usd != null) { all[key].estimatedCostUsd += Number(item.estimated_cost_usd); all[key].pricedCalls += 1 }; return all }, {})).sort((a, b) => b.totalTokens - a.totalTokens)
  const usageByUser = Object.values(filteredAiUsage.reduce((all, item) => { const key = item.actor_user_key || `unknown:${item.role || 'unknown'}`; all[key] ||= { key, name: item.actor_name || 'Användare · ej identifierad', role: item.actor_role || item.role || 'unknown', calls: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUsd: 0, pricedCalls: 0, items: [] }; const user = all[key]; user.calls += 1; user.promptTokens += Number(item.prompt_tokens || 0); user.completionTokens += Number(item.completion_tokens || 0); user.totalTokens += Number(item.total_tokens || 0); if (item.estimated_cost_usd != null) { user.estimatedCostUsd += Number(item.estimated_cost_usd); user.pricedCalls += 1 }; user.items.push(item); return all }, {})).sort((a, b) => b.totalTokens - a.totalTokens)
  const periodCost = filteredAiUsage.reduce((sum, item) => sum + (item.estimated_cost_usd == null ? 0 : Number(item.estimated_cost_usd)), 0)
  const pricedPeriodCalls = filteredAiUsage.filter((item) => item.estimated_cost_usd != null).length
  const periodNames = { all: 'Totalt', today: 'Idag', week: 'Denna vecka', month: 'Denna månad', previousMonth: 'Förra månaden' }
  return <section className="audit-page"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="logs" /></div><div className="big-count"><strong>{filteredLogs.length}</strong><span>{periodNames[period].toLowerCase()} händelser</span></div></div><section className="coach-card audit-period-filter"><p className="eyebrow">Visa loggar för</p><div className="audit-period-buttons">{Object.entries(periodNames).map(([value, label]) => <button type="button" className={period === value ? 'active' : ''} key={value} aria-pressed={period===value} onClick={() => setPeriod(value)}>{label}</button>)}</div>
    <p className="eyebrow">Filtrera AI-användning</p>
    <div className="audit-period-buttons" role="group" aria-label="Filtrera AI-användning">
      {Object.entries(aiFilterLabels).map(([id,label])=><button type="button" className={aiFilter===id?'active':''} key={id}
        aria-pressed={aiFilter===id} onClick={()=>setAiFilter(id)}>{label}</button>)}
    </div>
    {['legends_club_scene','legends_club_offline'].includes(aiFilter)&&<p className="settings-help">Ett anrop skriver båda avatarernas repliker. Kostnaden redovisas en gång på kontot som startade anropet. Vid automatiska samtal är det avataren som pratar först. Under Swim Legends → Inställningar → AI och tokens ser du hur många samtal varje avatar deltagit i idag.</p>}
    {data.usageTruncated&&<p className="settings-help">Urvalet omfattar de senaste 10 000 AI-anropen. Äldre perioder kan vara ofullständiga.</p>}
    </section><section className="audit-stats"><Stat title="AI-anrop" value={filteredTotals.calls} note={`${filteredTotals.successful} lyckade`} /><Stat title="Totala tokens" value={filteredTotals.totalTokens.toLocaleString('sv-SE')} note={`${filteredTotals.promptTokens.toLocaleString('sv-SE')} in · ${filteredTotals.completionTokens.toLocaleString('sv-SE')} ut`} /><Stat title="Inloggningar" value={filteredLogs.filter((item) => item.event_type.includes('login')).length} note={`I ${periodNames[period].toLowerCase()}`} /></section><section className="coach-card audit-month"><div className="audit-month-heading"><div><p className="eyebrow">{periodNames[period]}</p><h2>{aiTitle}</h2></div><strong>{pricedPeriodCalls ? money(periodCost) : 'Pris saknas'}</strong></div><div className="audit-month-metrics"><span><b>{filteredTotals.totalTokens.toLocaleString('sv-SE')}</b>{showCap ? ` / ${month.tokenLimit.toLocaleString('sv-SE')}` : ''} tokens</span><span><b>{filteredTotals.calls}</b> anrop</span><small>Uppskattad tokenkostnad.{pricedPeriodCalls<filteredTotals.calls&&' Pris saknas för '+(filteredTotals.calls-pricedPeriodCalls)+' anrop som utelämnas från kostnaden.'}{showCap ? ' Tokenstaket gäller från inställningarna.' : ''}</small></div>{periodByModel.length ? <div className="audit-model-list">{periodByModel.map((item) => <article key={item.model}><div><strong>{item.model}</strong><small>{item.calls} anrop · {item.totalTokens.toLocaleString('sv-SE')} tokens</small></div><span>{item.pricedCalls ? money(item.estimatedCostUsd) : 'Pris saknas'}</span></article>)}</div> : <p className="empty">Inga AI-anrop i vald period.</p>}</section><section className="coach-card audit-users"><h2>AI-anrop per användare</h2><p className="settings-help">Öppna en användare för att se funktion, modell och kostnad per anrop för ditt urval. Historiska anrop som saknar användar-ID visas separat.</p>{usageByUser.length ? <div className="audit-user-list">{usageByUser.map((user) => <details key={user.key}><summary><span><strong>{user.name}</strong><small>{user.role === 'swimmer' ? 'Simmare' : user.role === 'coach' ? 'Tränare' : 'Ej identifierad'} · {user.calls} anrop</small></span><span className="audit-user-totals"><b>{user.totalTokens.toLocaleString('sv-SE')} tokens</b><small>{user.pricedCalls ? money(user.estimatedCostUsd) : 'Pris saknas'}</small></span></summary><div className="audit-user-calls">{user.items.map((item) => <article key={item.id}><div><strong>{aiFeatureLabels[item.feature] || item.feature}</strong><small>{item.model || 'Okänd modell'} · {new Date(item.created_at).toLocaleString('sv-SE')} · {item.status==='error'&&'Misslyckat · '}{Number(item.prompt_tokens || 0).toLocaleString('sv-SE')} in / {Number(item.completion_tokens || 0).toLocaleString('sv-SE')} ut</small></div><span>{item.estimated_cost_usd != null ? money(item.estimated_cost_usd) : 'Pris saknas'}</span><AssistantUsageLog item={item} /></article>)}</div></details>)}</div> : <p className="empty">Inga AI-anrop i vald period.</p>}</section><section className="coach-card audit-ai"><h2>AI-anrop · {periodNames[period].toLowerCase()}</h2>{filteredAiUsage.length ? <div className="audit-list">{filteredAiUsage.slice(0, 100).map((item) => <article key={item.id}><div><strong>{aiFeatureLabels[item.feature] || item.feature}</strong><small>{item.actor_name} · {item.model || 'Okänd modell'} · {new Date(item.created_at).toLocaleString('sv-SE')} · {money(item.estimated_cost_usd)}</small></div><span className={item.status === 'success' ? 'audit-ok' : 'audit-fail'}>{item.status === 'success' ? (Number(item.total_tokens || 0) ? `${item.total_tokens.toLocaleString('sv-SE')} tokens` : 'Tokenmätning saknas') : 'Misslyckat'}</span></article>)}</div> : <p className="empty">Inga AI-anrop i vald period.</p>}</section><section className="coach-card audit-events"><h2>Händelser · {periodNames[period].toLowerCase()}</h2>{filteredLogs.length ? <div className="audit-list">{filteredLogs.map((item) => { const place = readableLocation(item.details?.location); const alias = item.details?.alias || item.details?.targetAlias || item.details?.actorName; const eventLabel = item.event_type === 'profile_login' && item.details?.login === 'remembered-session' ? 'Simmare loggade in (sparad profil)' : eventLabels[item.event_type] || item.event_type; const fingerprint = item.ip_hash ? ` · IP-fingerprint ${String(item.ip_hash).slice(0, 8)}` : ''; const action = ['legends_chat_pilot','legends_hangout','legends_room_ai'].includes(item.event_type) ? (item.details?.enabled?' (aktiverad)':' (avstängd)') : item.event_type === 'profile_access_change' ? (item.details?.action === 'access-enabled' ? ' (åtkomst aktiverad)' : ' (åtkomst pausad)') : ''; return <article key={item.id}><div><strong>{alias ? `${alias} · ` : ''}{eventLabel}{action}</strong><small>{item.role === 'coach' ? 'Tränare' : item.role === 'swimmer' ? 'Simmare' : item.role || 'Okänd roll'} · {new Date(item.created_at).toLocaleString('sv-SE')}{place ? ` · ${place}` : ' · Region saknas'}{fingerprint}</small></div><span className={item.status === 'success' ? 'audit-ok' : 'audit-fail'}>{item.status === 'success' ? 'OK' : 'Fel'}</span></article> })}</div> : <p className="empty">Inga händelser i vald period.</p>}</section></section>
}

export function CoachAppFeedback({ code, accountRole = 'coach' }) {
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('active')
  const [error, setError] = useState('')
  const superadmin = accountRole === 'superadmin'
  const load = () => apiRequest('/api/community?appFeedback=true', code).then(setData).catch(() => setData({ total: 0, comments: [], counts: {}, feedback: [] }))
  useEffect(() => { load() }, [code])
  const list = (values = {}) => Object.entries(values).sort((a, b) => b[1] - a[1])
  const labels = { checkin: 'Check-in', goals: 'Mina mål', games: 'Simkoll Arkad', planning: 'Träningsplanering', messages: 'Pepp och meddelanden', speed: 'Snabbhet och enkelhet', design: 'Design och utseende', content: 'Innehåll', features: 'Funktioner', statistics: 'Mer statistik', other: 'Annat' }
  const post = (body) => apiRequest('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const reset = async () => { if (!window.confirm('Nollställ all appfeedback? Detta går inte att ångra.')) return; await post({ action: 'reset-app-feedback' }); setData({ total: 0, comments: [], counts: {}, feedback: [] }) }
  const items = (data?.feedback || []).filter((item) => Boolean(item.archivedAt) === (tab === 'archive'))
  const send = async (body) => { setError(''); try { await post(body); await load() } catch (requestError) { setError(requestError.message || 'Kunde inte spara ändringen.') } }
  return <section className="app-feedback-page"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="app-feedback" /></div><div className="big-count"><strong>{data?.total || 0}</strong><span>svar</span></div></div>{accountRole === 'superadmin' && <FeedbackInbox key={code} code={code} role="superadmin" />}<AppFeedbackCard code={code} coach />{data?.total ? <><section className="feedback-summary-grid"><article className="coach-card"><p className="eyebrow">Helhetskänsla</p><strong className="feedback-average">{data.averageRating} <small>/ 5</small></strong></article><article className="coach-card"><p className="eyebrow">Vanligast uppskattat</p>{list(data.counts?.bestAreas).slice(0, 3).map(([key, count]) => <p className="feedback-stat" key={key}><span>{labels[key] || key}</span><b>{count}</b></p>)}</article><article className="coach-card"><p className="eyebrow">Vanligast att förbättra</p>{list(data.counts?.improveAreas).slice(0, 3).map(([key, count]) => <p className="feedback-stat" key={key}><span>{labels[key] || key}</span><b>{count}</b></p>)}</article></section>{superadmin ? <section className="coach-card feedback-comments"><p className="eyebrow">Förslagslåda</p><h2>Tankar och önskemål</h2><div className="feedback-tabs"><button className={tab === 'active' ? 'is-active' : ''} onClick={() => setTab('active')}>Aktiva ({(data.feedback || []).filter((item) => !item.archivedAt).length})</button><button className={tab === 'archive' ? 'is-active' : ''} onClick={() => setTab('archive')}>Arkiv ({(data.feedback || []).filter((item) => item.archivedAt).length})</button></div>{error && <p className="form-error">{error}</p>}{items.length ? <div className="feedback-manage-list">{items.map((item) => <AppFeedbackManageItem code={code} key={item.id} item={item} archived={tab === 'archive'} onSave={send} />)}</div> : <p className="empty">{tab === 'archive' ? 'Arkivet är tomt.' : 'Inga aktiva förslag just nu.'}</p>}</section> : <section className="coach-card feedback-comments"><p className="eyebrow">Fritext</p><h2>Tankar och önskemål</h2>{data.comments?.length ? data.comments.map((item, index) => <blockquote key={`${item.createdAt}-${index}`}>“{item.comment}”<small>{new Date(item.createdAt).toLocaleDateString('sv-SE')}</small></blockquote>) : <p className="empty">Inga fritextsvar ännu.</p>}</section>}</> : <section className="coach-card empty-period"><span>💬</span><h2>Inga svar ännu</h2><p>När feedback börjar komma visas sammanställningen här.</p></section>}<button type="button" className="text-button danger-text" onClick={reset}>Nollställ appfeedback</button></section>
}

function AppFeedbackManageItem({ item, archived, onSave, code }) {
  const [status, setStatus] = useState(item.status || 'new')
  const [note, setNote] = useState(item.adminNote || '')
  const [saving, setSaving] = useState(false)
  const act = async (body) => { setSaving(body.action); try { await onSave({ id: item.id, ...body }) } finally { setSaving(false) } }
  const statusLabels = { new: 'Ny', in_progress: 'Pågår', completed: 'Klarmarkerad', not_implementing: 'Kommer inte implementeras' }
  return <article className="feedback-manage-item"><div className="feedback-manage-head"><div><strong>{item.profileEmoji ? `${item.profileEmoji} ` : ''}{item.profileName || (item.submittedByRole === 'coach' ? 'Tränare' : 'Simmare')}</strong><small>{new Date(item.createdAt).toLocaleString('sv-SE')} · {item.submittedByRole === 'coach' ? 'Tränare' : 'Simmare'}</small></div><span className={`feedback-status status-${item.status}`}>{statusLabels[item.status] || statusLabels.new}</span></div><blockquote>“{item.comment}”</blockquote>{item.rating && <small>Betyg: {item.rating}/5</small>}{item.featureRequest && <p><strong>Önskad funktion:</strong> {item.featureRequest}</p>}{item.adminNote && <p className="feedback-admin-note"><strong>Intern kommentar:</strong> {item.adminNote}</p>}{!archived && <><label className="feedback-admin-field"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="new">Ny</option><option value="in_progress">Pågår</option><option value="completed">Klarmarkerad</option><option value="not_implementing">Kommer inte implementeras</option></select></label><label className="feedback-admin-field"><span>Intern kommentar</span><textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} placeholder="Syns bara för superadmin" /></label><button aria-busy={saving === 'update-app-feedback'} type="button" className="secondary-button" disabled={saving} onClick={() => act({ action: 'update-app-feedback', status, adminNote: note })}>{saving === 'update-app-feedback' ? 'Sparar…' : 'Spara status och kommentar'}</button>{item.profileId && item.submittedByRole === 'swimmer' && <FeedbackThreadButton id={String(item.id)} code={code} />}{['completed', 'not_implementing'].includes(status) && <button aria-busy={saving === 'close-app-feedback'} type="button" className="primary-button small" disabled={saving} onClick={() => act({ action: 'close-app-feedback', status, adminNote: note })}>{saving === 'close-app-feedback' ? 'Arkiverar…' : status === 'completed' ? 'Klarmarkera och arkivera' : 'Avsluta utan implementering och arkivera'}</button>}</>}{archived && <button type="button" className="secondary-button" disabled={saving} onClick={() => act({ action: 'archive-app-feedback', archived: false })}>Återställ till aktiva</button>}</article>
}

function BackupTools({ code }) {
  const [status, setStatus] = useState('')
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const exportBackup = async () => {
    setBusy('export'); setProgress(10); setStatus('Hämtar databasen…')
    try {
      const backup = await apiRequest('/api/profiles?backup=export', code)
      setProgress(75); setStatus('Skapar lokal fil…')
      const stamp = new Date().toISOString().slice(0, 10), blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), link = document.createElement('a')
      link.href = url; link.download = `simkoll-backup-${stamp}-v${APP_VERSION}.json`; link.click(); URL.revokeObjectURL(url)
      const size = `${(blob.size / 1024).toFixed(1)} KB`; setProgress(100); setStatus(`Backup nedladdad (${size}).`)
    } catch (error) { setStatus(error.message) } finally { setBusy(false) }
  }
  const importBackup = async (event) => {
    const file = event.target.files?.[0]; event.target.value = ''
    if (!file) return
    if (file.size > 25 * 1024 * 1024) return setStatus('Filen är större än 25 MB och kan inte importeras här.')
    if (!window.confirm(`Importera ${file.name}? Befintliga poster kan uppdateras. Detta bör göras först efter att en aktuell backup har sparats.`)) return
    setBusy(true); setProgress(15); setStatus('Läser lokal backup…')
    try {
      const backup = JSON.parse(await file.text())
      setProgress(45); setStatus('Kontrollerar och importerar…')
      const result = await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'backup-import', backup }) })
      setProgress(100); setStatus(result.warnings?.length ? `Import klar med varningar: ${result.warnings.join(', ')}.` : 'Import klar. Ladda om sidan för att se ändringarna.')
    } catch (error) { setStatus(error instanceof SyntaxError ? 'Filen innehåller inte giltig JSON.' : error.message) } finally { setBusy(false) }
  }
  return <section className="settings-card backup-tools"><h2>Exportera eller importera databas</h2><p className="settings-help">Säkerhetskopiera data lokalt på den här enheten eller läs in en tidigare Simkoll-backup. Filen innehåller skyddsvärda uppgifter. Förvara den säkert och radera den när den inte behövs. Tävlingslicenser ingår bara i den enskilda simmarens dataexport.</p><div className="backup-actions"><button aria-busy={busy === 'export'} type="button" className="secondary-button" onClick={exportBackup} disabled={busy}>⬇️ {busy === 'export' ? 'Exporterar…' : 'Exportera backup'}</button><label className="secondary-button backup-file-button">⬆️ Importera backup<input type="file" accept="application/json,.json" onChange={importBackup} disabled={busy} /></label></div>{busy || progress > 0 ? <div className="backup-progress" role="progressbar" aria-valuenow={progress}><i style={{ width: `${progress}%` }} /></div> : null}{status && <small className="backup-status">{status}</small>}<small className="settings-note">Backupen sparas eller läses från din lokala enhet. Den skickas inte till en språkmodell. Hantera filen som personuppgift.</small></section>
}

function SessionSettings({ code }) {
  const [settings, setSettings] = useState({ coachSessionDays: 30, swimmerSessionDays: 30 })
  const [saved, setSaved] = useState(false)
  useEffect(() => { apiRequest('/api/goals?settings=true', code).then((data) => setSettings((current) => ({ ...current, ...(data.settings || {}) }))).catch(() => {}) }, [code])
  const save = async () => { const data = await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-settings', settings }) }); setSettings((current) => ({ ...current, ...(data.settings || {}) })); setSaved(true); setTimeout(() => setSaved(false), 1800) }
  const select = (key, label) => <label className="settings-field"><span><strong>{label}</strong><small>Maximal tid när “Håll mig inloggad” är valt</small></span><select value={settings[key] || 30} onChange={(event) => setSettings((current) => ({ ...current, [key]: Number(event.target.value) }))}>{[1, 7, 14, 30, 60, 90].map((days) => <option value={days} key={days}>{days} dagar</option>)}</select></label>
  return <section className="settings-card session-settings"><h2>Inloggning</h2><p className="settings-help">Bestäm hur länge en aktiv session får finnas kvar på enheten. Lösenord och PIN sparas aldrig i webbläsaren.</p>{select('coachSessionDays', 'Tränare')}{select('swimmerSessionDays', 'Simmare')}<div className="settings-actions"><AsyncButton className="primary-button" onClick={save}>Spara sessionstid</AsyncButton>{saved && <span className="settings-saved">Sparat ✓</span>}</div></section>
}

function SwimmerThemeSettings({ settings, setSettings }) {
  const theme = swimmerThemeFor(settings)
  const enabled = (settings.swimmerThemesEnabled ?? settings.swimmer?.themesEnabled) !== false
  const effects = settings.swimmerEffects !== false
  const update = patch => setSettings(current => ({ ...current, ...patch }))
  return <section className="settings-card">
    <h2>Simmarnas välkomstpepp</h2>
    <p className="settings-help">Visa tävlingsnedräkning, passpepp och diskreta färgeffekter på simmarnas startsida.</p>
    <label className="settings-toggle-row">
      <span><strong>Visuella effekter</strong><small>{effects ? 'På för alla simmare' : 'Avstängda för alla simmare'}</small></span>
      <input type="checkbox" checked={effects} onChange={() => update({ swimmerEffects: !effects })} />
    </label>
    <label className="settings-toggle-row">
      <span><strong>Säsongsteman</strong><small>{enabled ? 'På för simmare' : 'Avstängda för simmare'}</small></span>
      <input type="checkbox" checked={enabled} onChange={() => update({ swimmerThemesEnabled: !enabled })} />
    </label>
    <label className="settings-field swimmer-theme-field">
      <span><strong>Välj tema</strong><small>Temat ändrar bara färg och stämning.</small></span>
      <span className="swimmer-theme-picker" data-theme-preview={theme}>
        <select value={theme} onChange={event => update({ swimmerTheme: event.target.value })}>
          {Object.entries(swimmerThemes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </span>
    </label>
    <SeasonalBanner preview theme={theme} enabled={enabled} animate={effects} />
  </section>
}

function WebappSettingsContent({ code }) {
  const [settings, setSettings] = useState({ swimmer: {}, coach: {} })
  const [saved, setSaved] = useState(false)
  const swimmerFeatures = [['planning', 'Veckoplanering'], ['workout', 'Dagens pass'], ['community', 'Pepp och meddelanden'], ['stars', 'Träningsstjärnor']]
  useEffect(() => { apiRequest('/api/goals?settings=true', code).then((data) => setSettings(data.settings || { swimmer: {}, coach: {} })).catch(() => {}) }, [code])
  const toggle = (role, key) => setSettings((current) => ({ ...current, [role]: { ...current[role], [key]: current[role]?.[key] === false } }))
  const save = async () => { await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-settings', settings }) }); window.dispatchEvent(new CustomEvent('simkoll-settings-updated', { detail: settings })); setSaved(true); setTimeout(() => setSaved(false), 1800) }
  const reset = async () => { const result = await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reset-settings' }) }); setSettings(result.settings) }
  const list = (role, features) => <div className="settings-list">{features.map(([key, label]) => <label key={key}><span><strong>{label}</strong><small>{settings[role]?.[key] === false ? 'Dold' : 'Synlig'}</small></span><input type="checkbox" checked={settings[role]?.[key] !== false} onChange={() => toggle(role, key)} /></label>)}</div>
  return <section className="webapp-settings"><section className="settings-card"><h2>Språkmodellstöd</h2><p className="settings-help">Stäng av alla anrop till språkmodeller. Trendanalyser, textförbättring och importtolkning blockeras då även på serversidan.</p><label className="settings-toggle-row"><span><strong>AI-stöd</strong><small>{settings.aiEnabled === false ? 'Avstängt – inga anrop görs' : 'På – AI-funktioner är tillgängliga'}</small></span><input type="checkbox" checked={settings.aiEnabled !== false} onChange={() => setSettings((current) => ({ ...current, aiEnabled: current.aiEnabled === false }))} /></label><label className="settings-field ai-token-limit"><span><strong>Tokenstak per månad</strong><small>0 betyder obegränsat. När taket nås stoppas nya AI-anrop tills nästa månad.</small></span><input type="number" min="0" step="1000" value={settings.aiMonthlyTokenLimit || 0} onChange={(event) => setSettings((current) => ({ ...current, aiMonthlyTokenLimit: Math.max(0, Number(event.target.value) || 0) }))} /></label></section>
    <SwimmerThemeSettings settings={settings} setSettings={setSettings} />
    <section className="settings-card"><h2>Simmarvyn</h2>{list('swimmer', swimmerFeatures)}</section><section className="settings-card"><h2>Appfeedback för simmare</h2><p className="settings-help">Visa eller dölj frågan “Hur kan vi göra Simkoll bättre?” längst ned på simmarens startsida.</p><label className="settings-toggle-row"><span><strong>Appfeedback</strong><small>{settings.swimmer?.appFeedback === false ? 'Dold för simmare' : 'Synlig för simmare'}</small></span><input type="checkbox" checked={settings.swimmer?.appFeedback !== false} onChange={() => toggle('swimmer', 'appFeedback')} /></label></section><section className="settings-card"><h2>Egna peppmeddelanden</h2><p className="settings-help">Tillåt simmare att skriva egna peppmeddelanden. Meddelandet kontrolleras innan det skickas.</p><label className="settings-toggle-row"><span><strong>Egna meddelanden</strong><small>{settings.swimmer?.customPep === false ? 'Avstängda för simmare' : 'På för simmare'}</small></span><input type="checkbox" checked={settings.swimmer?.customPep !== false} onChange={() => toggle('swimmer', 'customPep')} /></label></section><div className="settings-actions"><AsyncButton className="primary-button" onClick={save}>Spara inställningar</AsyncButton><button className="secondary-button" onClick={reset}>Återställ standard</button>{saved && <span className="settings-saved">Sparat ✓</span>}</div></section>
}

function OpenChatSettings({ code }) {
  const presets = [['/assets/open-chat-bg-teal.jpg', 'Ljust poolvatten · rekommenderad'], ['/assets/open-chat-bg.jpg', 'Poolblå'], ['/assets/open-chat-bg-navy.jpg', 'Navy med limeaccent']]
  const [settings, setSettings] = useState({ enabled: false, coachOnly: false, swimmerPrivate: true, backgroundImage: presets[0][0] })
  const [saved, setSaved] = useState(false)
  useEffect(() => { apiRequest('/api/goals?settings=true', code).then((data) => { const savedBackground = chatBackgroundUrl(data.settings?.openChat?.backgroundImage); const backgroundImage = presets.some(([path]) => path === savedBackground) ? savedBackground : presets[0][0]; setSettings({ enabled: data.settings?.openChat?.enabled === true, coachOnly: data.settings?.openChat?.coachOnly === true, swimmerPrivate: data.settings?.openChat?.swimmerPrivate !== false, backgroundImage }) }).catch(() => {}) }, [code])
  const save = async () => { const current = await apiRequest('/api/goals?settings=true', code); const next = { ...(current.settings || {}), openChat: settings }; await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-settings', settings: next }) }); window.dispatchEvent(new CustomEvent('simkoll-settings-updated', { detail: next })); setSaved(true); setTimeout(() => setSaved(false), 1800) }
  return <section className="settings-card open-chat-settings"><h2>Info från tränarna</h2><p className="settings-help">En gemensam informationskanal för tränare och simmare. Den öppnas via kuvertet i “Idag i gruppen”.</p><label className="settings-toggle-row"><span><strong>Aktivera info från tränarna</strong><small>{settings.enabled ? (settings.coachOnly ? 'Endast tränare kan skriva' : 'Simmare och tränare kan skriva') : 'Avstängd för alla'}</small></span><input type="checkbox" checked={settings.enabled} onChange={() => setSettings((current) => ({ ...current, enabled: !current.enabled }))} /></label>{settings.enabled && <label className="settings-toggle-row"><span><strong>Endast tränare kan skriva</strong><small>Simmare kan läsa kanalen men kan inte skicka nya meddelanden.</small></span><input type="checkbox" checked={settings.coachOnly} onChange={() => setSettings((current) => ({ ...current, coachOnly: !current.coachOnly }))} /></label>}<label className="settings-field"><span><strong>Chattema</strong><small>Välj bakgrund för startkortet och chatten i tränarvyn.</small></span><select value={settings.backgroundImage} onChange={(event) => setSettings((current) => ({ ...current, backgroundImage: event.target.value }))}>{presets.map(([path, label]) => <option value={path} key={path}>{label}</option>)}</select></label><div className="chat-background-swatches">{presets.map(([path, label]) => <button type="button" key={path} aria-label={label} className={settings.backgroundImage === path ? 'selected' : ''} style={{ backgroundImage: `url(${path})` }} onClick={() => setSettings((current) => ({ ...current, backgroundImage: path }))} />)}</div><div className="settings-actions"><AsyncButton type="button" className="primary-button" onClick={save}>Spara inställning</AsyncButton>{saved && <span className="settings-saved">Sparat ✓</span>}</div></section>
}

function SportAdminCalendarSettings({ code }) {
  const [groups, setGroups] = useState([['ungdom_orange', 'Ungdom Orange'], ['ungdom_svart', 'Ungdom Svart'], ['junior', 'Junior']])
  const [calendars, setCalendars] = useState([])
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [selectedGroups, setSelectedGroups] = useState(['ungdom_orange', 'ungdom_svart', 'junior'])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => { apiRequest('/api/goals?settings=true', code).then((data) => setCalendars(data.settings?.sportAdminCalendars || [])).catch(() => {}); apiRequest('/api/profiles?groups=true', code).then((data) => { const list = (data.groups || []).filter((item) => item.active !== false).map((item) => [item.id, item.name]).filter(([id, label]) => id && label); if (list.length) { setGroups(list); setSelectedGroups(list.map(([id]) => id)) } }).catch(() => {}) }, [code])
  const add = () => {
    if (!url.trim()) return setMessage('Klistra in en SportAdmin Webcal-länk först.')
    setCalendars((current) => [...current, { id: `sportadmin-${Date.now()}`, name: name.trim() || `SportAdmin-kalender ${current.length + 1}`, url: url.trim(), groups: selectedGroups, enabled: true }])
    setUrl(''); setName(''); setMessage('Kalendern är tillagd – spara inställningarna.')
  }
  const save = async () => {
    setLoading(true)
    setMessage('')
    try {
      const result = await apiRequest('/api/workouts', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-sportadmin-calendars', calendars }) })
      setCalendars(result.calendars || calendars)
      const count = result.activities?.length || 0
      const failed = result.calendarFailures?.length || 0
      const imported = count === 1 ? '1 kalenderaktivitet lästes in.' : `${count} kalenderaktiviteter lästes in.`
      setMessage(failed
        ? `Inställningarna sparades. SportAdmin svarade inte med kalenderdata för ${failed === 1 ? 'en kalender' : `${failed} kalendrar`}. ${count ? imported + ' ' : ''}Försök synka igen senare.`
        : imported)
    } catch (error) { setMessage(error.message || 'Kunde inte spara kalendern.') }
    finally { setLoading(false) }
  }
  const remove = (id) => setCalendars((current) => current.filter((item) => item.id !== id))
  const toggleGroup = (value) => setSelectedGroups((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])
  return <section className="settings-card sportadmin-settings"><h2>SportAdmin-kalendrar</h2><p className="settings-help">Lägg till en eller flera Webcal-länkar. Aktiviteterna visas i veckoplaneringen och filtreras efter grupperna du väljer.</p><div className="sportadmin-calendar-form"><label>Namn (valfritt)<input value={name} onChange={(event) => setName(event.target.value)} placeholder="t.ex. Junior kalender" /></label><label>SportAdmin Webcal-länk<input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://portalweb.sportadmin.se/webcal?id=…" /></label><fieldset><legend>Visa för grupper</legend><div className="competition-group-checkboxes">{groups.map(([value, label]) => <label key={value}><input type="checkbox" checked={selectedGroups.includes(value)} onChange={() => toggleGroup(value)} />{label}</label>)}</div></fieldset><button type="button" className="secondary-button" onClick={add}>＋ Lägg till kalender</button></div>{calendars.length ? <div className="sportadmin-calendar-list">{calendars.map((calendar) => <article key={calendar.id}><div><strong>{calendar.name}</strong><small>{calendar.url}</small><small>{calendar.groups?.length ? calendar.groups.map((group) => groups.find(([value]) => value === group)?.[1] || group).join(' · ') : 'Alla grupper'}</small></div><button type="button" className="text-button" onClick={() => remove(calendar.id)}>Ta bort</button></article>)}</div> : <p className="empty">Ingen SportAdmin-kalender tillagd.</p>}<div className="settings-actions"><button aria-busy={loading} type="button" className="primary-button" onClick={save} disabled={loading}>{loading ? 'Läser in…' : 'Spara och synka kalendrar'}</button>{message && <small className="settings-saved">{message}</small>}</div></section>
}
