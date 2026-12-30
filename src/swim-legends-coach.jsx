import { energyGrantLimit,energyGrantOptions,validEnergyGrant } from '../shared/legends-player-card.js'
import { StudioContext } from './legends-studio-context.js'
import { CoachTitle } from './module-help.jsx'
import React, { useEffect, useRef, useState } from 'react'
import { deferredPanel } from './deferred-panel.jsx'
import { LEGENDS_CHOICES, LEGENDS_IMAGE_LIMIT, LEGENDS_INTRO, validCoinGrant } from '../shared/swim-legends.js'
import { calendarPhase, tourDay } from '../shared/legends-tour-season.js'
import { tourMeets } from '../shared/legends-tour.js'
import LegendsCareer from './legends-career.jsx'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { apiRequest } from './api-request.js'
import { LegendsInviteCard, LegendsPreview, legendsUrl, sendLegends } from './swim-legends.jsx'
import RoomSettings from './legends-room-settings.jsx'
import { HangoutSettings } from './legends-hangout-settings.jsx'
import LegendsInfo from './legends-info.jsx'

const PerformanceDesk = deferredPanel(() => import('./legends-performance.jsx'), 'Hämtar prestanda…')
const FeedbackDesk = deferredPanel(() => import('./legends-feedback-desk.jsx'), 'Hämtar betafeedback…')
const GraphicsStudio = deferredPanel(() => import('./legends-graphics-studio.jsx'), 'Hämtar Grafikstudion…')
const RecordStudio = deferredPanel(() => import('./legends-record-studio.jsx'), 'Hämtar Rekordcentralen…')
const EnergyStudio = deferredPanel(() => import('./legends-energy-studio.jsx'), 'Hämtar energibonusar…')
const GoalStudio = deferredPanel(() => import('./legends-goal-studio.jsx'), 'Hämtar målbonusar…')
const TourStudio = deferredPanel(() => import('./legends-tour-studio.jsx'), 'Hämtar Sverigetouren…')
const ShopStudio = deferredPanel(() => import('./legends-shop-studio.jsx'), 'Hämtar Simbutiken…')
const BalanceStudio = deferredPanel(() => import('./legends-balance.jsx'), 'Hämtar Balansstudion…')
const RelayMonitor = deferredPanel(() => import('./legends-relay-monitor.jsx'), 'Hämtar lagkappsmonitorn…')
const Championships = deferredPanel(() => import('./legends-km.jsx'), 'Hämtar Tävlingscentralen…')
const ClubBuilder = deferredPanel(() => import('./legends-club.jsx'), 'Hämtar lagbyggaren…')
const Monitor = deferredPanel(() => import('./legends-monitor.jsx'), 'Hämtar tränarmonitorn…')
const PlayerDesk = deferredPanel(() => import('./legends-players.jsx'), 'Hämtar spelare och lag…')

async function compress(file) {
  if (!file.type.startsWith('image/') || file.size > 20000000) throw new Error('Välj en bild på högst 20 MB.')
  const img = new Image()
  img.src = URL.createObjectURL(file)
  try {
    await img.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#091d38'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    for (const quality of [.88,.76,.58,.4]) {
      const url = canvas.toDataURL('image/jpeg',quality)
      if (url.length < LEGENDS_IMAGE_LIMIT * 4/3) return url
    }
    throw new Error('Välj en mindre bild.')
  } finally { URL.revokeObjectURL(img.src) }
}

function Results({ results, suggestions, refresh, busy }) {
  const [limit, setLimit] = useState(5)
  const count = Object.values(results).reduce((a,b) => a+b, 0)
  return <section className="legends-results">
    <div><h3>{count} {count === 1 ? 'röst' : 'röster'}</h3>
      <button type="button" className="text-button" onClick={refresh} disabled={busy}>Uppdatera ↻</button>
    </div>
    {Object.entries(LEGENDS_CHOICES).map(([id,label]) => {
      const votes = results[id] || 0
      return <div key={id}><span>{label}</span>
        <progress value={votes} max={count || 1} aria-label={label} />
        <strong>{votes} · {count ? Math.round(100*votes/count) : 0} %</strong>
      </div>
    })}
    <small>En röst per simmare. Hela omröstningen räknas, även om du ändrar text, bilder eller grupper.</small>
    <section className="legends-feedback">
      <h3>Simmarnas förslag{suggestions && ' · ' + suggestions.length}</h3>
      {!suggestions ? <small>Kör SQL 184 för att ta emot förslag.</small> : suggestions.length === 0 ?
        <small>Inga förslag ännu. Efter att ha röstat kan simmarna lämna en idé här.</small> : <>
          <small>Visas utan namn och utan koppling till svarsalternativ.</small>
          <ul>{suggestions.slice(0,limit).map((text,index) => <li key={index}>{text}</li>)}</ul>
          {suggestions.length > limit && <button type="button" className="text-button" onClick={() => setLimit(n => n+10)}>Visa fler förslag</button>}
        </>}
    </section>
  </section>
}

export function BetaPlayers({ code, players }) {
  const [id, setId] = useState('')
  const [retry, setRetry] = useState(0)
  const [status, setStatus] = useState('loading')
  const [snapshot, setSnapshot] = useState(null)
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState('')
  const player = players.find(p => p.id === id)
  const url = legendsUrl + '&tester=' + encodeURIComponent(id)
  const [amount, setAmount] = useState('')
  const [receipt, setReceipt] = useState('')
  const saving = status === 'saving' || status === 'crediting'
  const [energy,setEnergy]=useState(false)
  const quantity=Number(amount)
  const unit=energy?'energi':'spelmynt'
  const limit=energy?energyGrantLimit:'10 000'
  const field=energy?'giftEnergy':'giftCoins'
  const valid=/^\d+$/.test(amount)&&(energy?validEnergyGrant(quantity):validCoinGrant(quantity))
  function beginGrant(isEnergy){
    setEnergy(isEnergy)
    setReceipt('')
    setAmount('')
    setStatus('grant')
  }

  function reload() {
    setStatus('loading')
    setReceipt('')
    setAmount('')
    setSnapshot(null)
    setChecked(false)
    setRetry(n => n + 1)
  }

  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    const { signal } = controller
    apiRequest(url, code, { signal }).then(({tester}) => {
      if (signal.aborted) return
      if (tester !== null && tester?.profileId !== id) throw new Error('Kunde inte läsa spelet. Hämta igen.')
      setSnapshot(tester)
      setStatus(tester ? 'ready' : 'empty')
    }).catch(e => {
      if (!signal.aborted) { setError(e.message); setStatus('error') }
    })
    return () => controller.abort()
  }, [code, id, url, retry])

  async function grant() {
    if (status !== 'review' || !valid || snapshot?.profileId !== id) return
    setStatus('crediting')
    const unknown = 'Tilldelningen kunde inte bekräftas. Hämta spelaren och kontrollera tilldelningen.'
    try {
      const result = await apiRequest(url, code, {
        method:'POST', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ action:energy?'add-energy':'add-coins', confirmed:true, snapshot, amount:quantity }),
      })
      if (result.profileId !== id || result.added !== quantity || result[field] !== (snapshot[field]??0)+quantity || result.trainingRevision !== snapshot.trainingRevision+1) throw new Error(unknown)
      setSnapshot({ ...snapshot, [field]:result[field], trainingRevision:result.trainingRevision })
      setReceipt(player.name+' fick '+quantity+' '+unit+'. Det nya saldot visas nästa gång spelet öppnas.')
      setAmount('')
      setStatus('ready')
    } catch (e) {
      setError(e.status ? e.message : unknown)
      setStatus('error')
    }
  }

  async function reset() {
    if (status !== 'confirm' || !checked || snapshot?.profileId !== id) return
    setStatus('saving')
    try {
      const result = await apiRequest(url, code, {
        method:'POST', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ action:'reset-player', confirmed:true, snapshot }),
      })
      if (result.reset !== true || result.profileId !== id) throw new Error('Omstarten kunde inte bekräftas. Hämta igen.')
      setStatus('done')
    } catch (e) {
      setError(e.status ? e.message : 'Omstarten kunde inte bekräftas. Hämta igen.')
      setStatus('error')
    } finally { setSnapshot(null); setChecked(false) }
  }

  return <section className="legends-beta-settings legends-players">
    <div><h2>Betaspelare</h2>
      <p>Ge extra energi eller spelmynt, eller låt en betaspelare börja om. Simmaren ändrar själv sin avatar.</p>
    </div>
    <label>Välj simmare
      <select disabled={saving} value={id} onChange={e => { setId(e.target.value); reload() }}>
        <option value="">Välj en betaspelare</option>
        {players.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
    </label>
    {player && <div className="legends-player-game" aria-live="polite">
      {status === 'loading' && <p>Hämtar sparat spel…</p>}
      {status === 'error' && <><p role="alert">{error}</p>
        <button type="button" className="secondary-button" onClick={reload}>Hämta igen</button></>}
      {status === 'empty' && <p>{player.name} har inget sparat spel.</p>}
      {status === 'done' && <p role="status"><strong>Spelet är nollställt.</strong> {player.name} får skapa en ny simmare nästa gång spelet öppnas.</p>}
      {status === 'ready' && <>
        <div>
          <p>Sparad avatar · <strong>{snapshot.nickname}</strong></p>
          <p>Tilldelat av tränare i det här spelet · <strong>{snapshot.giftCoins ?? 0} mynt · {snapshot.giftEnergy ?? 0} energi</strong></p>
        </div>
        <div className="legends-player-actions">
          <button type="button" className="secondary-button" onClick={()=>beginGrant(true)}>Lägg till energi</button>
          <button type="button" className="secondary-button" onClick={()=>beginGrant(false)}>Lägg till spelmynt</button>
          <button type="button" className="text-button" onClick={() => { setReceipt(''); setStatus('confirm') }}>Nollställ spel…</button>
        </div>
        {receipt && <p className="legends-receipt" role="status">{receipt}</p>}
      </>}
      {status === 'grant' && <div className="legends-grant">
        <h3>{energy?'Energi':'Spelmynt'} till {player.name}</h3>
        <div className="legends-player-actions">
          <label>{energy?'Extra energi':'Antal spelmynt'}
            <input inputMode="numeric" value={amount} placeholder={'1–'+limit} onChange={e => setAmount(e.target.value)}
              aria-invalid={Boolean(amount) && !valid} />
          </label>
          {(energy?energyGrantOptions:[100,500,1000]).map(n => <button key={n} type="button" className="secondary-button" aria-pressed={valid && quantity===n}
            onClick={() => setAmount(String(n))}>{n}</button>)}
        </div>
        {amount && !valid && <p role="alert">Ange ett heltal mellan 1 och {limit}.</p>}
        <p>{energy?'Energin läggs till i simmarens reserv och kan användas direkt vid nästa träning.':'Mynten gäller i Simbutiken.'} XP och Gainz påverkas inte.</p>
        <div className="legends-player-actions">
          <button type="button" className="text-button" onClick={() => { setAmount(''); setStatus('ready') }}>Avbryt</button>
          <button type="button" className="secondary-button" disabled={!valid} onClick={() => setStatus('review')}>Granska</button>
        </div>
      </div>}
      {(status === 'review' || status === 'crediting') && <div className="legends-grant">
        <h3>Ge {quantity} {unit} till {player.name}?</h3>
        <p>{player.label} · Avatar <strong>{snapshot.nickname}</strong></p>
        <div className="legends-player-actions">
          <button type="button" className="text-button" disabled={saving} onClick={() => setStatus('grant')}>Tillbaka</button>
          <button type="button" className="primary-button" disabled={saving} onClick={grant}>
            {saving ? 'Lägger till…' : 'Ge '+quantity+' '+unit}
          </button>
        </div>
      </div>}
      {(status === 'confirm' || status === 'saving') && <div className="legends-reset">
        <h3>Nollställ spelet för {player.name}?</h3>
        <p>Avataren <strong>{snapshot.nickname}</strong>, uppdragen, rekorden, köpen, extra spelmynt, Gainz och sparad energi försvinner. Det går inte att ångra.</p>
        <p>Simkoll-profilen, träningen, nivåpoängen, rösten och betaplatsen finns kvar. Det nya spelet ger mynt utifrån Min nivå och energi utifrån veckans pass.</p>
        <label><input type="checkbox" checked={checked} disabled={saving} onChange={e => setChecked(e.target.checked)} />
          Jag vill radera det sparade spelet för {player.label}.</label>
        <div>
          <button type="button" className="secondary-button" disabled={saving} onClick={() => { setChecked(false); setStatus('ready') }}>Avbryt</button>
          <button type="button" className="legends-reset-button" disabled={!checked || saving} onClick={reset}>
            {saving ? 'Nollställer…' : 'Nollställ spelet'}
          </button>
        </div>
      </div>}
    </div>}
  </section>
}

function eligibleSwimmers(profiles, groups, setting) {
  return profiles.filter(p => p.termsAccepted && !p.isTestProfile && moduleAllowsGroup(setting, p.trainingGroup)
    && (!p.trainingGroup || groups.has(trainingGroupId(p.trainingGroup))))
    .map(p => {
      const groupId = trainingGroupId(p.trainingGroup)
      const group = groups.get(groupId) || 'Utan grupp'
      const name = p.displayName || p.username
      const identity = p.username && p.username !== name ? name + ' · ' + p.username : name
      return { id:p.id, name, group, groupId, identity, label:identity + ' · ' + group }
    })
}

function InviteSettings({ saved, eligible, profiles, setting, disabled, changed, announce }) {
  const [single,setSingle] = useState(false)
  const [query,setQuery] = useState('')
  const [selected,setSelected] = useState(null)
  const [push,setPush] = useState(false)
  const groups = new Map(eligible)
  const swimmers = single ? eligibleSwimmers(profiles,groups,setting) : []
  const matches = swimmers.filter(p => p.label.toLowerCase().includes(query.trim().toLowerCase()))
  const recipient = swimmers.find(p => p.id === selected)
  const sent = single ? saved.individualInvites?.find(i => i.profileId === recipient?.id) : saved.invite
  function choose(one, id = null) {
    setSingle(one); setSelected(id); setPush(false); setQuery('')
  }
  return <section className="legends-announce">
    <h3>Lyft spelidén på startsidan</h3>
    <fieldset disabled={disabled || changed}>
      <div className="legends-audience" role="group" aria-label="Mottagare av startkortet">
        <button type="button" aria-pressed={!single} onClick={()=>choose(false)}>Omröstningens grupper</button>
        <button type="button" aria-pressed={single} onClick={()=>choose(true)}>Enskild simmare</button>
      </div>
      {!single ? <p>Visas för dem som ännu inte har röstat i {saved.groupIds.length
        ? saved.groupIds.map(id=>groups.get(id) || id).join(', ')
        : 'alla grupper med Swim Legends'}.</p> :
        recipient ? <div className="legends-recipient">
          <div><small>Endast till</small><strong>{recipient.label}</strong></div>
          <button type="button" className="text-button" onClick={()=>choose(true)}>Byt simmare</button>
        </div> : <div className="legends-testers">
          <p>Välj en simmare med Swim Legends aktiverat. Du kan välja någon utanför omröstningens grupper.</p>
          <input type="search" aria-label="Sök simmare" placeholder="Sök namn, användarnamn eller grupp" value={query} onChange={e=>setQuery(e.target.value)} />
          <div className="legends-test-list">
            {matches.map(p=><button type="button" key={p.id} onClick={()=>choose(true,p.id)}>
              <span>{p.identity}<small>{p.group}</small></span><span aria-hidden="true">→</span>
            </button>)}
          </div>
          {!matches.length && <small>{swimmers.length ? 'Ingen träff. Prova ett annat sökord.' : 'Inga tillgängliga simmare. Kontrollera modulens inställningar och simmarnas godkända villkor.'}</small>}
        </div>}
      {(!single || recipient) && <>
        <LegendsInviteCard />
        {sent ? <p role="status"><b>✓ {single ? 'Startkort och notis skickade till ' + recipient.name : 'Startkort och notis publicerade'}</b>{sent.push && ' · Push begärd'}</p> : <>
          <label><input type="checkbox" checked={push} onChange={e=>setPush(e.target.checked)} />
            Skicka även pushnotis</label>
          <small>Push kräver att klubben och simmaren tillåter info från tränarna. {single
            ? 'Kortet kan skickas en gång per simmare och version. Tidigare svar finns kvar.'
            : 'Varje version kan aviseras en gång till grupperna.'}</small>
          <button type="button" className="primary-button" onClick={()=>announce(single ? recipient.id : null,push)}>
            {single ? (push ? 'Skicka kort och push till ' : 'Skicka kort och notis till ') + recipient.name
              : push ? 'Publicera kort och skicka push' : 'Publicera kort och notis i Simkoll'}
          </button>
        </>}
      </>}
    </fieldset>
    {changed && <small>Publicera ändringarna först. Då försvinner tidigare startkort tills du lyfter den nya versionen.</small>}
  </section>
}

function BetaSettings({ code, eligible, profiles, setting, saved, onSaved, disabled, visible }) {
  const { betaGroupId, betaProfileIds = [] } = saved
  const savedChoice = betaProfileIds.length ? 'individual' : betaGroupId ? 'group:' + betaGroupId : ''
  const [draft, setDraft] = useState(null)
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const { choice, ids } = draft || { choice:savedChoice, ids:betaProfileIds }
  const individual = choice === 'individual'
  const groupId = choice.startsWith('group:') ? choice.slice(6) : null
  const groups = new Map(eligible)
  const swimmers = eligibleSwimmers(profiles,groups,setting)
  const players = swimmers.filter(p => betaGroupId ? p.groupId === betaGroupId : betaProfileIds.includes(p.id))
  const counts = new Map()
  for (const {name} of swimmers) counts.set(name, (counts.get(name) || 0) + 1)
  const names = new Map(swimmers.map(p => [p.id, counts.get(p.name) > 1 ? p.identity : p.name]))
  const matches = swimmers.filter(p => p.label.toLowerCase().includes(query.trim().toLowerCase()))
  const valid = individual ? ids.length && ids.every(id => names.has(id)) : !groupId || groups.has(groupId)
  const changed = choice !== savedChoice || (individual && (ids.length !== betaProfileIds.length || ids.some(id => !betaProfileIds.includes(id))))
  const locked = pending || disabled
  function change(choice, ids) {
    setDraft({choice,ids})
    setMessage(''); setError('')
  }
  function remove(id) { change(choice, ids.filter(key => key !== id)) }
  async function save() {
    if (locked || !valid || !changed) return
    setPending(true); setError(''); setMessage('')
    try {
      const result = await sendLegends(code, {action:'beta', groupId, ...(individual && { profileIds:ids })})
      onSaved(result)
      setDraft(null); setQuery('')
      setMessage(choice ? 'Sparat. De valda kan öppna Swim Legends Test från startsidan.' : 'Betatestet är avstängt.')
    } catch (e) { setError(e.message) }
    finally { setPending(false) }
  }
  return <><section className="legends-beta-settings">
    <div><h2>Betatest för simmare</h2>
      <p>Valda simmare kan skapa en egen avatar och spela Swim Legends Test. Omröstningen påverkas inte.</p>
    </div>
    <label>Vilka får testa?
      <select value={choice} disabled={locked} onChange={e => { change(e.target.value, ids); setQuery('') }}>
        <option value="">Avstängt</option>
        <option value="individual">Enskilda simmare</option>
        {betaGroupId && !groups.has(betaGroupId) && <option value={savedChoice} disabled>Grupp ej tillgänglig</option>}
        {eligible.map(([id,name]) => <option key={id} value={'group:' + id}>{name}</option>)}
      </select>
    </label>
    {individual && <fieldset className="legends-testers" disabled={locked}>
      <legend>Välj simmare · {ids.length} {ids.length === 1 ? 'vald' : 'valda'}</legend>
      <input type="search" aria-label="Sök på namn eller grupp" placeholder="Sök på namn eller grupp" value={query} onChange={e => setQuery(e.target.value)} />
      {ids.length > 0 && <div className="legends-selected">{ids.map(id => {
        const name = names.get(id) || 'Ej tillgänglig'
        return <button type="button" key={id} onClick={() => remove(id)} aria-label={'Ta bort ' + name}>{name} ×</button>
      })}</div>}
      <div className="legends-test-list">
        {matches.map(({id,group}) => <label key={id}>
          <input type="checkbox" checked={ids.includes(id)} onChange={e => e.target.checked ? change(choice,[...ids,id]) : remove(id)} />
          <span>{names.get(id)}<small>{group}</small></span>
        </label>)}
      </div>
      {!matches.length && <p>{swimmers.length ? 'Ingen träff. Prova ett annat sökord.' : 'Inga simmare kan delta just nu.'}</p>}
      <p>Här visas simmare som godkänt villkoren och har Swim Legends aktiverat.</p>
      {ids.some(id => !names.has(id)) && <p role="alert">Ta bort simmare som inte längre är tillgängliga innan du sparar.</p>}
    </fieldset>}
    <button className="primary-button" type="button" onClick={save} disabled={locked || !valid || !changed}>
      {pending ? 'Sparar…' : 'Spara betatest'}
    </button>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!eligible.length && setting.scope !== 'all' && <p>Aktivera Swim Legends för en träningsgrupp under Inställningar → Moduler.</p>}
  </section>
    {visible && !changed && !locked && players.length > 0 &&
      <BetaPlayers code={code} players={players} />}
  </>
}

const example = { description: LEGENDS_INTRO, images:[], groupIds:[] }
function TourCards({config,navigate}){
  const today=tourDay()
  const dates=tourMeets.map(m=>calendarPhase(m,today,config))
  return <div className="sc-overview-cards">
    <button type="button" onClick={()=>navigate('tour')}>
      <strong>Sverigetouren →</strong>
      <span>{dates.filter(d=>d.canPlan).length} öppna för anmälan · {dates.filter(d=>d.canRace).length} öppna för start</span>
      <small>Ställ in säsong, belöningar och premiärdatum för spelrekord</small>
    </button>
    <button type="button" className="gr-coach-card" onClick={()=>navigate('goals')}>
      <strong>Målbonusar →</strong>
      <span>Mina verkliga mål · 4 exklusiva belöningar</span>
      <small>Testa och justera XP och energi för framsteg i Simkoll</small>
    </button>
    <button type="button" className="eb-coach-card" onClick={()=>navigate('energy')}>
      <strong>Energibonusar →</strong>
      <span>Startenergi, dagsenergi och fem veckobonusar</span>
      <small>Ställ in beloppen och testa hur mycket en ny simmare kan träna</small>
    </button>
    <button type="button" onClick={()=>navigate('recordbook')}>
      <strong>Rekordcentralen →</strong>
      <span>Klubbrekord · Junior och senior</span>
      <small>Granska, importera och publicera rekord för 25 och 50 m</small>
    </button>
    <button type="button" onClick={()=>navigate('relays')}>
      <strong>Lagkappsmonitor →</strong>
      <span>Arenastudion 4.0 · Följ lagen i 3D</span>
      <small>Jämför sträckor, växlingar och placeringar i KM och lagkappsserien</small>
    </button>
    <button type="button" onClick={()=>navigate('monitor')}>
      <strong>Tränarmonitorn 2.0 →</strong>
      <span>Live, träningskurvor, gruppöversikt och PB</span>
      <small>{config?.recordsFrom?'Spelrekord från '+config.recordsFrom:'Spelrekord · Preliminära tider i betatestet'}</small>
    </button>
  </div>
}

export default function SwimLegendsCoach({ code, groups, profiles = [], setting, accountId }) {
  const [view, setView] = useState('poll')
  const [destination,setDestination]=useState({})
  const studioGuard=useRef(null)
  function navigate(id,options={}){
    if(studioGuard.current?.()===false)return
    if(['club','km'].includes(view)&&id!==view&&clubGuard.current?.()===false)return
    if(id==='graphics')setGraphicsVisited(true)
    setDestination(options)
    setView(id)
  }
  const [balanceDraft, setBalanceDraft] = useState(null)
  const clubGuard=useRef(null)
  const [graphicsVisited, setGraphicsVisited] = useState(false)
  const [saved, setSaved] = useState(null)
  const [beta, setBeta] = useState({})
  const [roomConfig,setRoomConfig]=useState(null)
  const [draft, setDraft] = useState(example)
  const [all, setAll] = useState(true)
  const [busy, setBusy] = useState('Hämtar…')
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const eligible = groups.filter(([id]) => moduleAllowsGroup(setting,id))
  const ready = saved && !busy
  const audience = all || (draft.groupIds.length && draft.groupIds.every(id => eligible.some(([key]) => key === id)))
  const changed = saved && (draft.description !== saved.description || draft.images !== saved.images ||
    JSON.stringify(all ? [] : draft.groupIds) !== JSON.stringify(saved.groupIds))
  const patch = fields => { setDraft(current => ({...current,...fields})); setMessage(''); setError('') }
  function apply(data) {
    setSaved(data)
    setDraft({description:data.description,images:data.images,groupIds:data.groupIds})
    setAll(!data.groupIds.length)
  }
  async function load(onlyResults=false) {
    setBusy('Hämtar…'); setError(''); setMessage('')
    try {
      const data = await apiRequest(legendsUrl, code)
      setBeta({betaGroupId:data.betaGroupId, betaProfileIds:data.betaProfileIds})
      if (onlyResults) {
        setSaved(prev => ({...prev,results:data.results,suggestions:data.suggestions,
          ...(prev.revision === data.revision ? {invite:data.invite,individualInvites:data.individualInvites} : {})}))
        if (data.revision !== saved.revision) setError('En annan tränare har gjort ändringar. Hämta den senaste versionen.')
      } else apply(data)
    } catch (e) { setError(e.message) }
    finally { setBusy('') }
  }
  useEffect(() => { load() }, [code])

  async function upload(event) {
    const files = Array.from(event.target.files)
    event.target.value = ''
    if (!files.length) return
    if (files.length + draft.images.length > 3) { setError('Välj högst tre bilder totalt.'); return }
    setBusy('Bearbetar bilder…')
    try {
      const images = [...draft.images]
      for (const file of files) images.push(await compress(file))
      patch({ images })
    } catch { setError('Bilden kunde inte läsas. Prova JPG, PNG eller WebP på högst 20 MB.') }
    finally { setBusy('') }
  }
  async function announce(profileId,push) {
    const single = profileId !== null
    if (!ready || !saved.published || changed || (!single && saved.invite)) return
    setBusy('Publicerar startkort…'); setError(''); setMessage('')
    try {
      const {invite} = await sendLegends(code, {action:single ? 'announce-one' : 'announce',revision:saved.revision,push,
        ...(single && {profileId})})
      setSaved(prev => single ? {...prev,individualInvites:[...(prev.individualInvites || []),{profileId,...invite}]} : {...prev,invite})
      setMessage('')
    } catch (e) { setError(e.message) }
    finally { setBusy('') }
  }

  async function save(action) {
    if (!ready) return
    const hide = action === 'hide'
    setBusy(hide ? 'Döljer…' : 'Publicerar…'); setError(''); setMessage('')
    try {
      const data = await sendLegends(code, {action,revision:saved.revision,
        ...(!hide && {...draft, groupIds:all ? [] : draft.groupIds})})
      if (hide) setSaved(data)
      else apply(data)
      setMessage(hide ? 'Omröstningen är dold. Rösterna finns kvar.' : 'Omröstningen är publicerad. Nu kan du lyfta den på startsidan.')
    } catch (e) { setError(e.message) }
    finally { setBusy('') }
  }

  const clubGroups=eligible.filter(([id])=>beta.betaGroupId ? id===beta.betaGroupId :
    profiles.some(p=>trainingGroupId(p.trainingGroup)===id && beta.betaProfileIds?.includes(p.id)))
  const betaStatus = beta.betaProfileIds?.length ? 'Betatest · ' + beta.betaProfileIds.length + ' simmare'
    : beta.betaGroupId ? 'Testgrupp · ' + (eligible.find(([id]) => id === beta.betaGroupId)?.[1] || 'Ej tillgänglig')
    : 'Endast tränarvy'
  function publish(kind,snapshot){
    setSaved(prev=>prev?{...prev,studio:{...prev.studio,[kind]:snapshot}}:prev)
  }
  return <StudioContext.Provider value={{code,studio:saved?.studio,publish,guard:studioGuard}}>
  <section className="legends-coach">
    <div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="legends" /></div>
      {['info','feedback','performance','graphics','balance','shop','tour','goals','energy','relays','recordbook'].includes(view) ? <b>Endast tränarvy</b> : saved && <b>{view !== 'poll' ? betaStatus : saved.published ? 'Publicerad' : 'Dold för simmarna'}</b>}
    </div>
    <div className="sl-mode" role="group" aria-label="Välj vy i Swim Legends">
      {Object.entries({poll:'Omröstning', info:'Info', feedback:'Betafeedback', players:'Spelare & lag', monitor:'Tränarmonitor', performance:'Prestanda', recordbook:'Rekordcentralen', relays:'Lagkappsmonitor', club:'Lagbyggaren', km:'Tävlingar', tour:'Sverigetouren', goals:'Målbonusar', energy:'Energibonusar', graphics:'Grafikstudion 2.0', balance:'Balansstudio', shop:'Simbutiken', game:'Swim Legends Test', settings:'Inställningar'}).map(([id,label]) =>
        <button key={id} type="button" aria-pressed={view===id} onClick={()=>navigate(id)}>{label}</button>)}
    </div>
    {view==='poll'&&saved&&<TourCards config={saved.studio?.tour?.value} navigate={navigate}/>}
    {view==='info' && <LegendsInfo />}
    {view==='performance' && <PerformanceDesk key={accountId} code={code}/>}
    {view==='feedback' && <FeedbackDesk key={accountId} code={code}/>}
    <div hidden={view!=='settings'}>
      {saved ? <BetaSettings visible={view === 'settings'} code={code} eligible={eligible} profiles={profiles} setting={setting} saved={beta} onSaved={setBeta} disabled={Boolean(busy)} /> :
        <p role="status">{busy || error} {!busy && <button type="button" className="text-button" onClick={() => load()}>Försök igen</button>}</p>}
      {saved?.canManageHangout&&view==='settings'&&<RoomSettings onSaved={setRoomConfig} key={'ai-'+JSON.stringify([accountId,beta])} code={code} send={sendLegends}/>}
      {saved?.canManageHangout&&view==='settings'&&<HangoutSettings key={JSON.stringify([accountId,beta,roomConfig])} code={code} send={sendLegends}/>}
    </div>
    {graphicsVisited && <GraphicsStudio key={accountId} accountId={accountId} visible={view==='graphics'}
      destination={destination} onNavigate={next=>{if(studioGuard.current?.()!==false)setDestination(next)}}/>}
    {view==='goals' && <GoalStudio/>}
    {view==='recordbook' && <RecordStudio key={accountId}/>}
    {view==='energy' && <EnergyStudio/>}
    {view==='tour' && <TourStudio navigate={navigate}/>}
    {view==='shop' && <ShopStudio/>}
    {view==='balance' && <BalanceStudio draft={balanceDraft} onChange={setBalanceDraft} />}
    {view==='monitor' && (saved?<Monitor key={accountId} code={code} groups={clubGroups} profiles={profiles}/>:<p role="status">{busy||error} {!busy&&<button type="button" className="text-button" onClick={()=>load()}>Försök igen</button>}</p>)}
    {view==='players' && (saved?<PlayerDesk key={accountId} code={code} groups={clubGroups} profiles={profiles} navigate={navigate}/>:
      <p role="status">{busy||error} {!busy&&<button type="button" className="text-button" onClick={()=>load()}>Försök igen</button>}</p>)}
    {view==='relays' && <RelayMonitor key={accountId} code={code} navigate={navigate}/>}
    {view==='km' && <Championships key={accountId} coach guard={clubGuard} code={code} profiles={profiles} seriesOnly={destination.series}/>}
    {view==='club' && <ClubBuilder key={accountId} guard={clubGuard} coach code={code} profiles={profiles}
      groups={clubGroups} initialGroup={destination.group} initialOffset={destination.offset}/>}
    {view==='game' && <LegendsCareer key={accountId} accountId={accountId} initialDay={destination.date} initialMeet={destination.meet} />}
    <div className="legends-columns" hidden={view!=='poll'}>
      <div>
        <h2>Simmarens förhandsvisning</h2>
        <LegendsPreview description={draft.description} images={draft.images} />
        {saved && <Results results={saved.results} suggestions={saved.suggestions} refresh={() => load(true)} busy={Boolean(busy)} />}
      </div>
      <div className="legends-form">
        <h2>Presentera spelidén</h2>
        <p>Publicera först text och bilder för de grupper som får rösta. Sedan kan du lyfta spelidén på simmarnas startsida.</p>
        <fieldset disabled={!ready}>
          <label>Presentation
            <textarea rows="4" maxLength="180" value={draft.description} onChange={e => patch({description:e.target.value})} />
          </label>
          <small>{draft.description.length} av 180 tecken</small>
          <label className="legends-upload">
            <input type="file" className="sr-only" accept="image/*" multiple disabled={draft.images.length === 3} onChange={upload} />
            <span>＋ Lägg till bilder</span><small>{draft.images.length} av 3</small>
          </label>
          <small>Upp till tre bilder. Exempelbilden används om du inte väljer egna.</small>
          {draft.images.map((image,index) => <div className="legends-photo" key={index}>
            <img src={image} alt={'Bild ' + (index + 1)} />
            <button type="button" className="text-button" onClick={() => patch({images:draft.images.filter((_,i) => i !== index)})}>Ta bort bild {index + 1}</button>
          </div>)}
          <h3>Vilka får rösta?</h3>
          <label><input type="checkbox" checked={all} onChange={e => { setAll(e.target.checked); patch({groupIds:[]}) }} />
            Alla simmare som modulen är aktiverad för</label>
          {!all && eligible.map(([id,name]) => <label key={id}><input type="checkbox" checked={draft.groupIds.includes(id)}
            onChange={e => patch({groupIds:e.target.checked ? [...draft.groupIds,id] : draft.groupIds.filter(key => key !== id)})} />{name}</label>)}
          {!audience && <small>Välj minst en tillgänglig grupp.</small>}
          <div className="legends-publish">
            <button type="button" className="primary-button" disabled={!draft.description.trim() || !audience || (saved?.published && !changed)} onClick={() => save('publish')}>
              {saved?.published ? 'Publicera ändringar' : 'Publicera omröstning'}
            </button>
            {saved?.published && <button type="button" className="secondary-button" onClick={() => save('hide')}>Dölj omröstning</button>}
          </div>
        </fieldset>
        {saved?.published && <InviteSettings key={saved.revision} {...{saved,eligible,profiles,setting,changed,announce}} disabled={!ready} />}
        <p role="status">{busy || message}</p>
        {error && <div role="alert">{error} <button type="button" className="text-button" disabled={Boolean(busy)} onClick={() => load()}>Hämta sparad version</button></div>}
      </div>
    </div>
  </section>
  </StudioContext.Provider>
}
