import React, { useState } from 'react'
import { CHECKIN_FEELINGS } from '../shared/checkin-scale-icons.js'
import { profileRaceGroups } from '../shared/swimmer-profile.js'
import { formatTrainingTime } from '../shared/swim-times.js'
import { apiRequest } from './api-request.js'
import { checkinDay, compareCheckinsNewest } from './checkin-status.js'
import { CompetitionLicense } from './competition-license.jsx'
import { PushNotificationControl } from './push-notifications.jsx'
import { rewardLevelProgress } from './reward-level-theme.js'
import SwimmerCollection from './swimmer-collection.jsx'
import { useSwimmerData } from './use-swimmer-data.js'
import { showReplayShortcut, saveReplayShortcut } from './swim-replay-setting.js'
import GarminTest from './garmin-test.jsx'
import AppleHealth from './apple-health.jsx'
import './swimmer-profile.css'

const icons = {
  edit: 'M15 5l4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z',
  goal: 'M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 12l5-5m0 0V4l3-3v3h3l-3 3z',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  chart: 'M3 3v18h18M8 16v-4m5 4V5m5 11V9',
  medal: 'M12 9a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM9 9 5 3h5l4 6m-1-3 2-3h5l-4 7',
  check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 12l3 3 5-6',
  trophy: 'M6 3h12v6a6 6 0 0 1-12 0V3Zm0 2H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-4 0h8',
  chat: 'M5 3h14q2 0 2 2v11q0 2-2 2H9l-6 4V5q0-2 2-2Zm3 5h8m-8 5h5',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  down: 'M6 9l6 6 6-6',
}
function Icon({ name }) {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>
}

function ProfileRow({ icon, title, hint, onClick, children }) {
  const [visited, setVisited] = useState(false)
  const label = <>
    <span className="profile-icon"><Icon name={icon} /></span>
    <span><strong>{title}</strong><small>{hint}</small></span>
    <Icon name={onClick ? 'arrow' : 'down'} />
  </>
  if (onClick) return <button type="button" className="profile-row" onClick={onClick}>{label}</button>
  return <details className="profile-row" onToggle={event => { if (event.currentTarget.open) setVisited(true) }}>
    <summary>{label}</summary>
    {visited && <div className="profile-expanded">{children}</div>}
  </details>
}

function ProfileLevel({ points }) {
  const [failed, setFailed] = useState(null)
  const { current, next, total } = points
  const emblem = current.artwork?.emblemUrl
  const { remaining, progress } = rewardLevelProgress(points)
  return <div className="profile-rank">
    <span aria-hidden="true">{emblem && failed !== emblem
      ? <img src={emblem} alt="" onError={() => setFailed(emblem)} /> : current.emoji}</span>
    <div>
      <div className="profile-rank-title"><strong>{current.name}</strong><b>{total.toLocaleString('sv-SE')} poäng</b></div>
      <div className="profile-meter" role="progressbar" aria-valuenow={Math.round(progress)}
        aria-label={next ? 'Framsteg till ' + next.name : 'Högsta nivån'}><div style={{ width: progress + '%' }} /></div>
      <small>{next ? `${remaining.toLocaleString('sv-SE')} poäng kvar till ${next.name}` : 'Du har nått högsta nivån!'}</small>
    </div>
  </div>
}

function Identity({ profile, points, code, emojis, onProfileChange }) {
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const save = async event => {
    event.preventDefault()
    if (busy) return
    const displayName = draft.displayName.trim()
    const emoji = draft.emoji.trim()
    if (!displayName || !emoji) return setError('Skriv ett visningsnamn och välj en emoji.')
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest('/api/profiles', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-profile', displayName, emoji }),
      })
      onProfileChange(data.profile)
      setDraft(null)
      setSaved(true)
    } catch (err) { setError(err.message || 'Kunde inte spara. Försök igen.') }
    finally { setBusy(false) }
  }
  const start = () => {
    setError('')
    setSaved(false)
    setDraft({ displayName: profile.displayName, emoji: profile.emoji })
  }
  return <section className="schedule-overview">
    <header className="schedule-heading">
      <span className="profile-avatar" aria-hidden="true">{draft?.emoji || profile.emoji}</span>
      <div className="profile-name">
        <p className="eyebrow">Min profil</p>
        <h1>{profile.displayName}</h1>
        <span>@{profile.username}</span>
      </div>
      {!draft && <button className="profile-action" type="button" aria-label="Ändra namn eller emoji" onClick={start}>
        <Icon name="edit" />Ändra
      </button>}
    </header>
    {saved && <p className="profile-saved" role="status">Profilen är sparad.</p>}
    {draft && <form className="swimmer-identity-form" onSubmit={save}>
      <label>Visningsnamn<input autoFocus autoComplete="nickname" maxLength={40} required value={draft.displayName}
        disabled={busy} onChange={event => setDraft({ ...draft, displayName: event.target.value })} /></label>
      <fieldset disabled={busy}>
        <legend>Välj emoji</legend>
        <div className="profile-emojis">{emojis.map(emoji =>
          <button type="button" key={emoji} aria-pressed={draft.emoji === emoji} onClick={() => setDraft({ ...draft, emoji })}>{emoji}</button>
        )}</div>
        <label>Egen emoji<input maxLength={16} required value={draft.emoji} onChange={event => setDraft({ ...draft, emoji: event.target.value })} /></label>
      </fieldset>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="profile-actions">
        <button type="button" className="profile-action" disabled={busy} onClick={() => setDraft(null)}>Avbryt</button>
        <button type="submit" className="profile-action" disabled={busy}>{busy ? 'Sparar…' : 'Spara ändringar'}</button>
      </div>
    </form>}
    {!draft && points?.current && <ProfileLevel points={points} />}
  </section>
}

function Overview({ code, points, seasonGoal, onGoals, onDiary, statistics }) {
  const collection = useSwimmerData('/api/points?artifacts=true', code)
  const artifacts = collection.failed ? false : collection.data ? collection.data.artifacts || [] : null
  const levels = points?.unlockedLevels?.length ?? (points?.current ? 1 : 0)
  const counts = [
    points && `${levels} ${levels === 1 ? 'nivå' : 'nivåer'}`,
    artifacts && `${artifacts.length} ${artifacts.length === 1 ? 'artefakt' : 'artefakter'}`,
  ].filter(Boolean)
  return <div className="profile-list">
    <ProfileRow icon="goal" title="Mina mål" onClick={onGoals}
      hint={seasonGoal ? `${seasonGoal.title} · ${seasonGoal.target} simpass i veckan` : 'Se dina träningsmål och utvecklingsmål'} />
    <ProfileRow icon="book" title="Min träningsdagbok" hint="Pass, tider och reflektioner" onClick={onDiary} />
    <ProfileRow icon="chart" title="Min statistik" hint="Se hur din träning förändras över tid">
      {statistics}
    </ProfileRow>
    <ProfileRow icon="medal" title="Min samling" hint={counts.join(' · ') || 'Nivåkort och artefakter'}>
      <SwimmerCollection artifacts={artifacts} points={points} onRetry={collection.reload} />
    </ProfileRow>
  </div>
}

function HistoryData({ url, code, label, children }) {
  const { data, failed, reload } = useSwimmerData(url, code)
  if (failed) return <div role="alert">Kunde inte hämta {label}. <button type="button" className="profile-action" onClick={reload}>Försök igen</button></div>
  if (!data) return <p role="status">Hämtar {label}…</p>
  return children(data)
}

function HistoryList({ items, children }) {
  const [limit, setLimit] = useState(10)
  return <>
    <ul className="profile-entries">{items.slice(0, limit).map(children)}</ul>
    {items.length > limit && <button className="profile-action" type="button" onClick={() => setLimit(limit + 10)}>
      Visa fler ({items.length - limit} kvar)
    </button>}
  </>
}

const dateFormat = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' })
const dateLabel = day => dateFormat.format(new Date(day + 'T12:00:00'))

function Checkins({ items, dayTypes }) {
  if (!items.length) return <p>Du har inga sparade incheckningar ännu.</p>
  return <HistoryList items={[...items].sort(compareCheckinsNewest)}>{item => {
    const feeling = CHECKIN_FEELINGS[item.feeling - 1]
    return <li key={item.id}>
      <span className="profile-feeling">{feeling?.emoji}</span>
      <div>
        <strong>{dateLabel(checkinDay(item))}</strong>
        <small>{dayTypes.find(type => type.value === item.type)?.title}
          {item.lateEntry && ' · Efterregistrerad ' + timeFormat.format(new Date(item.submittedAt || item.createdAt))}
        </small>
      </div>
      {item.rpe != null && <b>RPE {item.rpe}</b>}
    </li>
  }}</HistoryList>
}

function RaceHistory({ results }) {
  if (!results.length) return <p>Du har inga sparade tävlingsresultat ännu.</p>
  return profileRaceGroups(results).map(group => <details className="profile-event" key={group.key}>
    <summary>
      <span>{group.event} · {group.pool}</span>
      {group.best && <b>Bäst {formatTrainingTime(group.best)}</b>}
    </summary>
    <HistoryList items={group.items}>{item => <li key={item.id}>
      <div>{item.result_date ? dateLabel(item.result_date) : item.result_year ? 'Cirka ' + item.result_year : 'Datum okänt'}
        {item.source === 'manual' && <small>Manuellt tillagt</small>}
      </div>
      <b>{item.label}</b>
    </li>}</HistoryList>
  </details>)
}

function History({ code, dayTypes, competitionResultsEnabled, talksEnabled, TalkHistory, onOpenTalk }) {
  return <div className="profile-list">
    <ProfileRow icon="check" title="Mina incheckningar" hint="Svar du valt att spara i profilen">
      <HistoryData url="/api/responses?mine=true" code={code} label="incheckningar">
        {data => <Checkins items={data.responses} dayTypes={dayTypes} />}
      </HistoryData>
    </ProfileRow>
    {competitionResultsEnabled && <ProfileRow icon="trophy" title="Mina tävlingsresultat" hint="Tider per gren och bassänglängd">
      <HistoryData url="/api/profiles?competitionResults=true" code={code} label="tävlingsresultat">
        {data => <RaceHistory results={data.results} />}
      </HistoryData>
    </ProfileRow>}
    <ProfileRow icon="chat" title="Mina utvecklingssamtal" hint="Tidigare samtal och dina svar">
      <HistoryData url="/api/goals?talks=true" code={code} label="utvecklingssamtal">
        {data => <TalkHistory talks={data.talks} onOpenTalk={onOpenTalk} readOnly={!talksEnabled} showHeading={false} />}
      </HistoryData>
    </ProfileRow>
  </div>
}

function ReplaySetting({id}) {
  const [enabled,setEnabled]=useState(()=>showReplayShortcut(id))
  const [error,setError]=useState(false)
  function choose(next) {
    try { saveReplayShortcut(id,next); setEnabled(next); setError(false) }
    catch { setError(true) }
  }
  return <section className="flight-profile-setting">
    <label className="flight-toggle">
      <span><strong>Passreplay 3D · Garmin</strong>
        <small>Visa en genväg på ditt avatarkort i den här webbläsaren. Välj själv en FIT-fil i Swim Legends. Ingen automatisk synk.</small></span>
      <input type="checkbox" checked={enabled} onChange={event=>choose(event.target.checked)} />
    </label>
    {error && <p role="alert">Webbläsaren kunde inte spara inställningen.</p>}
  </section>
}

function Settings({ code, meetsEnabled, flightRecord, legendsEnabled, profile, visible }) {
  return <div className="swimmer-preferences">
    <CompetitionLicense code={code} meetsEnabled={meetsEnabled} />
    {flightRecord}
    {visible && <GarminTest code={code} profileId={profile.id} legendsEnabled={legendsEnabled} />}
    {visible && <AppleHealth key={profile.id} code={code} profileId={profile.id} legendsEnabled={legendsEnabled} />}
    {legendsEnabled && <ReplaySetting id={profile.id} />}
    <PushNotificationControl code={code} />
  </div>
}

function Logout({ onProfileLogout }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const logout = async () => {
    setBusy(true)
    setFailed(false)
    try { await onProfileLogout() }
    catch { setFailed(true) }
    finally { setBusy(false) }
  }
  return <div className="profile-logout">
    <button type="button" disabled={busy} onClick={logout}>{busy ? 'Loggar ut…' : 'Logga ut från profilen'}</button>
    {failed && <p role="alert">Det gick inte att logga ut. Försök igen.</p>}
  </div>
}

export default function MyProfile({ theme, onBack, onProfileLogout, ...props }) {
  const [view, setView] = useState('Översikt')
  const [help, setHelp] = useState(false)
  const [visitedSettings, setVisitedSettings] = useState(false)
  return <div className={'my-profile-page theme-' + theme}>
    <div className="schedule-links">
      <button type="button" onClick={onBack}>← Tillbaka</button>
      <button type="button" aria-expanded={help} onClick={() => setHelp(!help)}>{help ? 'Stäng hjälp' : 'Hjälp med profilen'}</button>
    </div>
    {help && <section className="profile-help">
      <h2>Så använder du profilen</h2>
      <p>Tryck på <strong>Ändra</strong> för att välja visningsnamn och emoji. Ditt användarnamn för inloggning är detsamma.</p>
      <p>Under <strong>Översikt</strong> hittar du mål, träningsdagbok, statistik och samling. Öppna <strong>Historik</strong> för att se sparade svar och samtal.</p>
      <p>Under <strong>Inställningar</strong> hittar du din tävlingslicens och väljer vilka notiser du vill få.</p>
    </section>}
    <Identity {...props} />
    <div className="swimmer-tabs" role="group" aria-label="Visa i Min profil">
      {['Översikt', 'Historik', 'Inställningar'].map(tab =>
        <button type="button" key={tab} aria-pressed={tab === view} onClick={() => {
          setView(tab)
          if (tab === 'Inställningar') setVisitedSettings(true)
        }}>{tab}</button>)}
    </div>
    <section hidden={view !== 'Översikt'} aria-label="Översikt"><Overview {...props} /></section>
    <section hidden={view !== 'Historik'} aria-label="Historik"><History {...props} /></section>
    <section hidden={view !== 'Inställningar'} aria-label="Inställningar">{visitedSettings && <Settings {...props} visible={view==='Inställningar'} />}</section>
    <Logout onProfileLogout={onProfileLogout} />
  </div>
}
