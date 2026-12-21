import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { favoriteStrokes, nicknameForPlayer, options, strokeName, validPlayerModel } from '../shared/legends-player.js'
import { Cap, face, Item, LegendsLogo, loadTeam, palettes, relayOrder, Sprite, torso } from './legends-wardrobe.jsx'
import { wearsJammers } from './legends-graphics/index.js'
import LegendsRelay, { clearOldRelayProgress } from './legends-relay.jsx'
import { favoriteBonus, medleyPracticeBonus, relayTime } from './legends-relay.js'
import './legends-career.css'
import TrainingCenter from './legends-training.jsx'
import { demoPlayerKey } from './legends-demo.js'

const steps = ['Vem är du?', 'Ditt utseende', 'Din stil', 'Din simprofil', 'Ditt favoritsimsätt']
const profiles = [
  ['Allround', 'Jag vill prova alla distanser.', 'water'],
  ['Sprinter', 'Jag gillar fart och snabba starter.', 'bolt'],
  ['Distans', 'Jag vill hålla tempot hela vägen.', 'clock'],
  ['Tekniker', 'Jag vill finslipa varje vändning.', 'target'],
]
const paths = {
  water: 'M2 8q2-3 5 0t5 0 5 0 5 0M2 13q2-3 5 0t5 0 5 0 5 0M2 18q2-3 5 0t5 0 5 0 5 0',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7z',
  clock: 'M10 2h4m-2 0v3m6 2 2-2M12 9v5l3 1M4 13a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
  target: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 12 21 3',
  team: 'M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 1 0 0 7M16 4q6 3 0 6m1 4q4 1 4 6',
  store: 'M3 9 5 3H19L21 9Q19 14 15 10Q12 14 9 10Q5 14 3 9ZM5 12V21H19V12M10 21V15H14V21',
  bag: 'M4 8h16l2 12H2zM8 8V6a4 3 0 0 1 8 0v2M6 12v5m12-5v5M10 13h4',
  trophy: 'M7 3h10v5q0 7-5 7T7 8zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-4 1h8',
  edit: 'M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5',
  shuffle: 'M2 6h3c6 0 7 12 13 12h4m-4-4 4 4-4 4M2 18h3q2 0 4-3m5-7q1-2 4-2h4m-4-4 4 4-4 4',
}
function SymbolIcon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
}

function Lineup({ members, names }) {
  return <div className="sc-lineup">{members.map((model, i) =>
    <div key={model.avatar}><Sprite model={model} />{names && <b>{names[i]}</b>}</div>)}</div>
}

function Athlete({ model, name, children }) {
  return <div className="sc-athlete">
    <div className="sc-stage"><Sprite model={model} /></div>
    <div className="sc-id"><b>{name || options.avatar[model.avatar]}</b>{children}</div>
  </div>
}

function Choices({ label, field, model, change, crop }) {
  const palette = palettes[field]
  const uncover = field === 'hair' || field === 'hairColor'
  const thumb = field === 'cap' || field === 'goggles'
  const names = field === 'suit' && wearsJammers(model) ? ['Jammers', ...options.suit.slice(1)] :
    field === 'position' && model.suit === 3 ? ['Runt halsen', 'Över ögonen'] : options[field]
  return <div className="sc-options" role="group" aria-label={label}>
    <div>{label} <small>{names[model[field]]}</small></div>
    <div className={palette ? 'sc-paint' : thumb ? 'sc-kit' : crop ? 'sc-portraits' : 'sc-list'}>
      {names.map((name,i) => {
        const color = palette?.[i]
        const next = { ...model, [field]:i, ...(uncover && { cap:0 }) }
        return <button key={i} type="button" aria-pressed={model[field] === i}
          onClick={() => change(next)} title={name} aria-label={name}>
          {color ? <i style={{ backgroundColor:Array.isArray(color) ? color[1] : color }} /> :
            field === 'cap' && i ? <Cap id={i}/> :
            field === 'goggles' && i ? <Sprite model={next} crop={face} /> :
            crop ? <><Sprite model={next} crop={crop} />{name}</> : name}
        </button>
      })}
    </div>
  </div>
}

function Outfit({ model, change, bag }) {
  const sections = ['Dräkt','Mössa','Glasögon',...(bag ? ['Redskap'] : [])]
  const [section, setSection] = useState(0)
  const choices = { model, change }
  return <>
    <div className="sc-sections" role="group" aria-label="Utrustning">
      {sections.map((name,i) => <button key={name} type="button" aria-pressed={section === i} onClick={() => setSection(i)}>{name}</button>)}
    </div>
    {section === 0 && <>
      <Choices {...choices} label="Modell" field="suit" crop={torso} />
      <Choices {...choices} label="Färg" field="color" />
      <Choices {...choices} label="Mönster" field="pattern" />
      {bag && <Choices {...choices} label="Dräktprofil" field="raceSuit" />}
    </>}
    {section === 1 && <Choices {...choices} label="Badmössa" field="cap" />}
    {section === 2 && <>
      <Choices {...choices} label="Simglasögon" field="goggles" />
      {model.goggles > 0 && <Choices {...choices} label="Placering" field="position" />}
    </>}
    {section === 3 && <>
      <div className="sc-tools">{[
        ['board',16,'Platta'], ['fins',12,'Fenor'], ['buoy',17,'Dolme'], ['paddles',18,'Paddlar'],
        ['resistance',19,'Fallskärm'], ['resistance',20,'Gummiband',2], ['watch',15,'Klocka'],
      ].map(([field,index,label,value=1]) => <button key={label} type="button" aria-pressed={model[field] === value}
        onClick={() => change({...model,[field]:model[field] === value ? 0 : value})}>
        <Item index={index} />{label}
      </button>)}</div>
      {model.board > 0 && <Choices {...choices} label="Plattans färg" field="boardColor" />}
      {model.fins > 0 && <Choices {...choices} label="Fenornas färg" field="finColor" />}
      {model.buoy > 0 && <Choices {...choices} label="Dolmens färg" field="buoyColor" />}
    </>}
  </>
}

// Tiny lane pictograms, viewed from the front or the side.
function StrokeIcon({ stroke }) {
  const water = 'M3 32q5-4 10 0t10 0 10 0 10 0 10 0'
  return <svg className="sc-stroke-icon" viewBox="0 0 56 40" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" aria-hidden="true">
    {stroke === 'medley' ? ['#85f6ff','#a6ff82','#ffc65c','#fa91ca'].map((color,i) =>
      <path key={color} d={water} transform={'translate(0 '+(i*8-24)+')'} stroke={color} />) : <>
      {stroke === 'butterfly' && <>
        <circle cx="28" cy="15" r="6" fill="currentColor" stroke="none"/>
        <path d="M3 19 11 10 21 21H35L45 10 53 19M23 23l2 3h6l2-3"/>
      </>}
      {stroke === 'breaststroke' && <>
        <circle cx="28" cy="10" r="6" fill="currentColor" stroke="none"/>
        <path d="M24 18H20L9 24l13 1m10-7h4l11 6-13 1M21 19l7 5 7-5"/>
      </>}
      {stroke === 'backstroke' && <>
        <circle cx="40" cy="19" r="6" fill="currentColor" stroke="none"/>
        <path d="M6 25h18l7-1-10-19M27 24l9 1"/>
      </>}
      {stroke === 'freestyle' && <>
        <circle cx="36" cy="17" r="6" fill="currentColor" stroke="none"/>
        <path d="M7 25l19-4-10-9L28 5M24 23l27 2"/>
      </>}
      <path d={water} stroke="#71e6ff" strokeWidth="2.6"/>
    </>}
  </svg>
}

function FavoritePicker({ model, change }) {
  const favorite = model.favoriteStroke
  return <>
    <p>Välj din favorit. Du kan byta senare.</p>
    <div className="sc-strokes" role="group" aria-label="Favoritsimsätt">
      {favoriteStrokes.map(id => <button type="button" key={id} aria-pressed={favorite === id}
        onClick={() => change({...model, favoriteStroke:id})}>
        <StrokeIcon stroke={id} />{strokeName(id)}
        {favorite === id && <i aria-hidden="true">✓</i>}
      </button>)}
    </div>
    <div className="sc-bonus" aria-live="polite">
      <SymbolIcon name="bolt" />
      <div><strong>{favorite ? strokeName(favorite) : 'Favoritbonus'} · −{relayTime(favoriteBonus)}</strong>
        <p>{favorite === 'medley'
          ? 'Gäller din sträcka i medleylagkapp. Vid startträning får du −' + relayTime(medleyPracticeBonus) + ' i alla simsätt.'
          : 'På dina 25 meter i favoritgrenen, både i startträning och lagkapp.'}</p>
      </div>
    </div>
  </>
}

function Creator({ step, team, draft, setDraft, bag }) {
  const { model, nickname } = draft
  const change = next => setDraft({ ...draft, model:next })
  const choose = i => {
    if (model.avatar === i) return
    const autoName = !nickname || nickname === options.avatar[model.avatar]
    const next = { ...team.members[i], style:model.style }
    if (model.favoriteStroke) next.favoriteStroke = model.favoriteStroke
    setDraft({ ...draft, nickname:autoName ? options.avatar[i] : nickname, model:next })
  }
  function shuffle() {
    const next = { ...model, cap:0 }
    for (const field of ['build','hair','hairColor','eyes','skin','suit','color','pattern','goggles']) {
      next[field] = Math.floor(Math.random()*options[field].length)
    }
    change(next)
  }
  if (bag) return <Outfit bag model={model} change={change} />
  if (step === 0) return <>
    <p>Välj en grundfigur. Du kan ändra allt senare.</p>
    <div className="sc-bases" role="group" aria-label="Grundfigur">
      {relayOrder.map(i => <button type="button" key={i} onClick={() => choose(i)} aria-pressed={model.avatar === i}>
        <Sprite model={team.members[i]} crop={face} />{options.avatar[i]}
      </button>)}
    </div>
    <label className="sc-name">Smeknamn
      <input value={nickname} maxLength={16} autoComplete="off" spellCheck={false}
        onChange={event => setDraft({...draft,nickname:event.target.value})} onFocus={event => event.target.select()} />
    </label>
    {nicknameForPlayer(nickname) ? <p>Använd gärna ett påhittat namn.</p> :
      <p role="alert">Börja med en bokstav eller siffra. Använd högst 16 tecken utan emojis.</p>}
  </>
  if (step === 1) return <>
    <Choices label="Hudton" field="skin" model={model} change={change} />
    <Choices label="Frisyr" field="hair" crop={face} model={model} change={change} />
    {model.cap > 0 && <p>När du väljer hår tas mössan av.</p>}
    <Choices label="Hårfärg" field="hairColor" model={model} change={change} />
    <Choices label="Ögonfärg" field="eyes" model={model} change={change} />
    <Choices label="Kroppsform" field="build" model={model} change={change} />
    <button className="sc-quiet" type="button" onClick={shuffle}><SymbolIcon name="shuffle" /> Slumpa utseende</button>
  </>
  if (step === 2) return <Outfit model={model} change={change} />
  if (step === steps.length - 1) return <FavoritePicker model={model} change={change} />
  return <>
    <p>Vilken typ av simmare är du?</p>
    <div className="sc-profiles" role="group" aria-label="Simprofil">
      {profiles.map(([name,desc,icon],i) => <button type="button" key={name} aria-pressed={model.style === i}
        onClick={() => change({...model,style:i})}>
        <SymbolIcon name={icon} /><span>{name}<small>{desc}</small></span>
      </button>)}
    </div>
    <p>I nästa steg väljer du ditt favoritsimsätt.</p>
  </>
}

function HomeMenu({ player, go, edit }) {
  const { model, nickname, firstStart, firstRelay } = player
  const completed = Number(firstStart) + Number(firstRelay)
  const [style,,symbol] = profiles[model.style]
  return <div className="sc-home">
    <Athlete model={model} name={nickname}>
      <span><SymbolIcon name={symbol} /> {style}</span>
      <button type="button" className="sc-favorite" onClick={() => edit(false, steps.length - 1)}
        aria-label={model.favoriteStroke ? 'Byt favoritsimsätt, nu ' + strokeName(model.favoriteStroke) : 'Välj favoritsimsätt'}>
        <i aria-hidden="true">★</i>{model.favoriteStroke ? strokeName(model.favoriteStroke) : 'Välj favoritsimsätt'}<SymbolIcon name="edit" />
      </button>
    </Athlete>
    <div className="sc-dashboard">
      <div className="sc-panel sc-mission">
        <div className="sc-caption">{completed === 2 ? 'Grundträning klar' : 'Ditt nästa uppdrag'} <span>{completed} / 2</span></div>
        <div className="sc-meter"><i style={{width:completed*50+'%'}} /></div>
        <h2>{!firstStart ? 'Din första start' : !firstRelay ? 'Din första lagkapp' : 'Slå ditt lagrekord'}</h2>
        <p>{!firstStart ? 'Tajma starten och simma 25 meter i din egen bana.' :
          !firstRelay ? 'Ta första sträckan och växla till dina tre lagkompisar.' : 'Hur snabbt kan ni simma 4 × 25 meter?'}</p>
        <button type="button" className="sc-primary" onClick={() => go(!firstStart ? 'start' : 'relay')}>
          {!firstStart ? 'Börja träna' : 'Kör lagkapp'} <span>→</span>
        </button>
      </div>
      <button type="button" className="tc-enter sa-enter" onClick={()=>go('academy')}>
        <SymbolIcon name="target"/> Startakademin <span>→</span>
      </button>
      <div className="gear-links">
        <button type="button" className="tc-enter" onClick={()=>go('center')}>
          <SymbolIcon name="bolt"/> Träningscenter
        </button>
        <button type="button" className="tc-enter gear-enter" onClick={()=>go('shop')}>
          <SymbolIcon name="store"/> Materialshoppen
        </button>
      </div>
      <div className="sc-nav">
        {[['Starter','clock','start'], ['Simväskan','bag','bag'], ['Tävla','trophy','relay'], ['Mitt lag','team','team']].map(([label,icon,to]) =>
          <button type="button" key={to} onClick={() => to === 'bag' ? edit(true) : go(to)}>
            <SymbolIcon name={icon} />{label}
          </button>)}
      </div>
      <button type="button" className="sc-quiet" onClick={() => edit(false)}><SymbolIcon name="edit" /> Ändra min simmare</button>
    </div>
  </div>
}

function previewPlayer(key) {
  try {
    const saved = key && JSON.parse(localStorage.getItem(key))
    return validPlayerModel(saved?.model) && nicknameForPlayer(saved.nickname) ? saved : null
  } catch { return null }
}

export default function LegendsCareer({ accountId, initialPlayer, save, closeGuard, onRevoked }) {
  const demo = !save
  const demoKey = demo ? demoPlayerKey(accountId) : null
  const [temporaryDemo,setTemporaryDemo] = useState(!demoKey)
  const [player,setPlayer] = useState(() => demo ? previewPlayer(demoKey) : initialPlayer)
  const recordId = player?.gameId ? accountId + '-' + player.gameId : accountId
  const teamKey = accountId && 'simkoll-legends-avatar-v1-' + accountId
  const legacy = initialPlayer && !initialPlayer.gameId
  const [team] = useState(() => loadTeam(demo || legacy ? teamKey : null))
  useEffect(() => {
    if (demo || legacy || !accountId) return
    clearOldRelayProgress(accountId, initialPlayer?.gameId)
    try { localStorage.removeItem(teamKey) } catch { /* Local storage may be disabled. */ }
  }, [demo, legacy, accountId, initialPlayer, teamKey])
  const [screen,setScreen] = useState(player ? 'home' : 'splash')
  const [draft,setDraft] = useState(null)
  const [step,setStep] = useState(0)
  const [busy,setBusy] = useState(false)
  const [problem,setProblem] = useState(null)
  const [outdoors,setOutdoors] = useState(Boolean(team.pool))
  const frame = useRef(null)
  const trainingGuard = useRef(null)
  const lock = useRef(false)
  const editing = screen === 'create' || screen === 'bag'
  const race = screen === 'start' || screen === 'relay'
  const bag = screen === 'bag'
  const model = player?.model
  const members = model ? [model,...relayOrder.filter(i => i !== model.avatar).map(i => team.members[i])] : relayOrder.map(i => team.members[i])
  const names = members.map((member,i) => i === 0 && player ? player.nickname : options.avatar[member.avatar])
  const dirty = editing && draft && (draft.nickname !== player?.nickname || draft.model !== player?.model)
  const ready = bag || step === steps.length-1
  const canSubmit = editing && !busy && nicknameForPlayer(draft.nickname) && (bag || !ready || favoriteStrokes.includes(draft.model.favoriteStroke))
  const firstView = useRef(true)
  useLayoutEffect(() => {
    if (!closeGuard) return
    closeGuard.current = () => !lock.current && (trainingGuard.current?.() ?? true) && (!dirty || window.confirm('Stäng utan att spara dina ändringar?'))
    return () => { closeGuard.current = null }
  },[closeGuard,dirty])
  useEffect(() => {
    const node = frame.current
    if (!firstView.current) {
      node.focus({preventScroll:true})
      const dialog = node.closest('dialog')
      if (dialog) dialog.scrollTop = 0
      else if (node.getBoundingClientRect().top < 0) node.scrollIntoView({block:'start'})
    }
    firstView.current = false
  },[screen,step])
  function go(to) {
    setProblem(null)
    setScreen(to)
  }
  function edit(gear=false, startStep=0) {
    const selected = team.members[team.avatar]
    setDraft(player || {nickname:options.avatar[team.avatar],model:selected})
    setStep(startStep)
    go(gear ? 'bag' : 'create')
  }
  function cancel() {
    if (!dirty || window.confirm('Avbryt utan att spara ändringarna?')) go(player ? 'home' : 'splash')
  }

  function saveGame(body) {
    return save({ ...body, gameId:player?.gameId })
  }

  async function persist(event) {
    if (lock.current || (event && player[event === 'start' ? 'firstStart' : 'firstRelay'])) return
    lock.current = true
    setBusy(true)
    setProblem(null)
    try {
      const body = event ? {action:'finish',event} :
        {action:'save-avatar',nickname:nicknameForPlayer(draft.nickname),model:draft.model,revision:player?.revision || 0}
      let next
      if (demo) {
        next = event ? {...player,[event === 'start' ? 'firstStart' : 'firstRelay']:true} :
          {firstStart:false,firstRelay:false,...player,nickname:body.nickname,model:body.model,revision:body.revision+1}
        if (demoKey) {
          try { localStorage.setItem(demoKey, JSON.stringify(next)); setTemporaryDemo(false) }
          catch { setTemporaryDemo(true) }
        }
      } else {
        const data = await saveGame(body)
        next = data.player
        if (!validPlayerModel(next?.model)) throw new Error('Sparandet kunde inte bekräftas.')
      }
      setPlayer(next)
      if (!event) go(player ? 'home' : 'welcome')
    } catch (error) {
      if (error.status === 403) onRevoked?.()
      setProblem({event,status:error.status,message:demo ? 'Kunde inte spara tränartestet lokalt.' :
        error.status ? error.message : 'Kunde inte spara. Kontrollera uppkopplingen och försök igen.'})
    } finally { lock.current = false; setBusy(false) }
  }
  const problemBox = problem && <div role="alert" className="sc-error">{problem.message}
    {problem.status === 409 ? <span>Stäng spelet och öppna det igen.</span> :
      problem.event && <button type="button" onClick={() => persist(problem.event)}>Försök igen</button>}
  </div>
  return <div ref={frame} tabIndex={-1} className="sc-game" aria-label="Swim Legends" role="region">
    {demo && <div className="sc-demo">Tränartest · {temporaryDemo ? 'Gäller bara medan spelet är öppet' : 'Sparas bara i den här webbläsaren'}
      {player && !busy && <button type="button" onClick={() => {
        if (window.confirm('Starta om din lokala testfigur? Simmarnas konton påverkas inte.')) {
          try { if (demoKey) { localStorage.removeItem(demoKey); localStorage.removeItem(demoKey+'-training') } } catch { /* session only */ }
          setPlayer(null); go('splash')
        }
      }}>Börja om</button>}
    </div>}
    <div className={'sc-scene sc-screen-'+screen+(outdoors && !race ? ' sc-outside' : '')}>
      {screen === 'splash' && <div className="sc-intro">
        <LegendsLogo />
        <Lineup members={members} />
        <div className="sc-begin">
          <h2>Varje legend börjar någonstans.</h2>
          <button className="sc-primary" type="button" onClick={() => edit()}>Skapa min simmare <span>→</span></button>
        </div>
      </div>}
      {editing && <div className={ready && !bag ? 'sc-studio sc-choose-stroke' : 'sc-studio'}>
        <Athlete model={draft.model} name={draft.nickname}><span>{profiles[draft.model.style][0]}</span></Athlete>
        <form className="sc-panel sc-custom" onSubmit={e => {
          e.preventDefault()
          if (canSubmit) {
            if (ready) persist()
            else setStep(step+1)
          }
        }}>
          <div className="sc-caption">
            {bag ? 'Min utrustning' : 'Steg ' + (step+1) + ' / ' + steps.length}
            <button type="button" disabled={busy} onClick={cancel}>{player ? 'Avbryt' : 'Till startsidan'}</button>
          </div>
          {!bag && <div className="sc-steps">{steps.map((label,i) => <i key={label} className={i<=step?'active':''} />)}</div>}
          <h2>{bag ? 'Simväskan' : steps[step]}</h2>
          <fieldset disabled={busy}>
            <Creator key={screen+step} step={step} team={team} draft={draft} setDraft={setDraft} bag={bag} />
          </fieldset>
          {problemBox}
          <div className="sc-actions">
            {!bag && step > 0 && <button type="button" disabled={busy} onClick={() => {setProblem(null);setStep(step-1)}}>← Bakåt</button>}
            <button type="submit" className="sc-primary" disabled={!canSubmit}>
              {busy ? 'Sparar…' : ready ? player ? 'Spara ändringar' : 'Skapa simmare' : 'Nästa'} <span>→</span>
            </button>
          </div>
        </form>
      </div>}
      {screen === 'welcome' && <div className="sc-home">
        <Athlete model={model} name={player.nickname}><span>{profiles[model.style][0]} · {strokeName(model.favoriteStroke)}</span></Athlete>
        <div className="sc-panel sc-pack">
          <div className="sc-caption">{demo ? 'Din testfigur är klar' : 'Sparad på ditt konto ✓'}</div>
          <h2>Välkommen, {player.nickname}!</h2>
          <p>Din simväska är packad. Du kan byta utrustning och stil när du vill.</p>
          <div className="sc-tools">{[[wearsJammers(model)?2:1,'Badkläder'],[5,'Glasögon'],[16,'Platta']].map(([index,name]) =>
            <div key={index}><Item index={index} />{name}</div>)}<div><Cap id={model.cap || 1}/>Mössa</div></div>
          <button className="sc-primary" type="button" onClick={() => go('home')}>Till simhallen <span>→</span></button>
        </div>
      </div>}
      {screen === 'home' && <>
        <div className="sc-top">
          <b>SWIM <em>LEGENDS</em></b>
          <button type="button" onClick={() => setOutdoors(!outdoors)}>
            <SymbolIcon name="water" />{options.pool[Number(outdoors)]} ⇄
          </button>
        </div>
        <HomeMenu player={player} edit={edit} go={go} />
      </>}
      {['center','shop','academy'].includes(screen) && <TrainingCenter initialAcademy={screen==='academy'} initialShop={screen==='shop'} player={player} save={demo ? null : saveGame} demoKey={demoKey} onRevoked={onRevoked}
        guard={trainingGuard} back={()=>go('home')} start={()=>go('start')}/>}
      {(race || screen === 'team') && <div className="sc-sub">
        <div className="sc-top">
          <button type="button" disabled={busy} onClick={() => go('home')}>← Simhallen</button>
          <b>SWIM <em>LEGENDS</em></b>
        </div>
        {race ? <>
          <LegendsRelay key={screen} accountId={recordId} members={screen === 'start' ? [model] : members} names={names}
            portrait={member => <Sprite model={member} crop={face} />} onFinish={persist} />
          {problemBox}
          <div className="sc-after" role="status">{busy ? 'Sparar uppdrag…' : player[screen === 'start' ? 'firstStart' : 'firstRelay'] &&
            <><b>✓ Uppdrag klart</b><button type="button" onClick={() => go(screen === 'start' ? 'relay' : 'home')}>{screen === 'start' ? 'Till lagkappen →' : 'Till simhallen →'}</button></>}</div>
        </> : <div className="sc-team-intro">
          <h2>Mitt lag</h2>
          <p>Du startar. Tre datorsimmare tar de andra sträckorna.</p>
          <Lineup members={members} names={names} />
          <button type="button" className="sc-primary" onClick={() => go('relay')}>Till lagkappen <span>→</span></button>
        </div>}
      </div>}
    </div>
  </div>
}
