import React, { useState } from 'react'
import { collarGoggles, kitChoice, selectKit } from '../shared/legends-outfit.js'
import { FaceButton } from './legends-face-editor.jsx'
import { AppearancePicker, BodyControls } from './legends-appearance.jsx'
import { needsMotionPreview } from './legends-graphics/leo/render.js'
import { goggleOrder } from './legends-graphics/goggle-styles.js'
import { GoggleIcon } from './legends-goggle-icon.jsx'
import { DesignPanel } from './legends-design.jsx'
import { wearsJammers, capNames, capOrder } from './legends-graphics/index.js'
import { avatarOrder, clubCap, huntCaps, personalDetails, raceSuits, options, presets, initial } from '../shared/legends-player.js'
import { Cap, face, Item, LegendsLogo, loadTeam, palettes, torso } from './legends-wardrobe.jsx'
import { Studio, useCoverSwitch, StudioFigure as Sprite, StudioControls, PlayButton } from './legends-studio-figures.jsx'

const events = [
  ['Frisim',[50,100,200,400,800,1500]], ['Ryggsim',[50,100,200]], ['Bröstsim',[50,100,200]],
  ['Fjäril',[50,100,200]], ['Medley',[200,400]],
]

const icons = {
  Utseende:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2z',
  Design:'M4 20L5 15L17 3L21 7L9 19ZM14 6L18 10',
  Badkläder:'M6 3h3c0 6 6 6 6 0h3l1 7-2 4 2 7h-6l-1-4-1 4H5l2-7-2-4z',
  Utrustning:'M2 10q5-4 9 0v3q-1 4-6 3-3-1-3-6z M22 10q-5-4-9 0v3q1 4 6 3 3-1 3-6z M11 11h2',
  Stil:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  Slumpa:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3-3 3 3-3 3',
  Ångra:'M8 5 3 10l5 5M3 10h11q7 0 7 5t-7 5h-3',
}
function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>
}

const disciplines = [
  ['⚡','Fart',78,95,71,69], ['💪','Styrka',72,88,70,65], ['❤️','Uthållighet',85,63,97,72],
  ['🎯','Teknik',80,76,83,93], ['🚀','Starter',74,90,64,74], ['🔄','Vändningar',76,75,77,89],
  ['🌊','Undervattensim',77,80,72,85], ['🍃','Återhämtning',69,64,77,64],
]
// Items 0–15 are the wardrobe sheet, 16–24 are the training sheet.
const variants = {
  fins: ['finColor',[12,21]], board:['boardColor',[16,22,13]], buoy:['buoyColor',[17,14]],
}
const gear = [
  ['fins','Fenor'], ['board','Platta'], ['buoy','Dolme'], ['paddles','Paddlar',18],
  ['resistance','Fallskärm',19,1], ['resistance','Gummiband',20,2], ['watch','Klocka',15],
]
const styles = ['Jämna egenskaper för flera distanser.', 'Snabba starter och hög toppfart.', 'Uthållighet för längre lopp.', 'Teknik, vändningar och undervattenssim.']
const countries = ['🇸🇪 Sverige','🇫🇮 Finland','🇧🇷 Brasilien','🇯🇵 Japan','Sundsvall']
function Profile({ model }) {
  return <aside className="sl-profile">
    <div className="sl-card sl-id">
      <Sprite model={model} crop={face} />
      <div><strong>{options.avatar[model.avatar]}</strong><small>{countries[model.avatar]}</small><small>Nivå 12 · {options.style[model.style]}</small></div>
      <div className="sl-xp"><div className="sl-meter"><i style={{width:'85.5%'}} /></div>3 420 / 4 000 XP</div>
    </div>
    <div className="sl-card sl-attributes">
      <h3>Egenskaper</h3>
      {disciplines.map(([symbol,name,...values]) => <div key={name}>
        <span><i aria-hidden="true">{symbol}</i>{name}</span>
        <div className="sl-meter"><i style={{width: values[model.style]+'%'}} /></div>
        <b>{values[model.style]}</b>
      </div>)}
      <small>Exempelvärden för spelet</small>
    </div>
  </aside>
}

function CapOptions({ model, change, open, back }) {
  const current = model.cap
  const quick = [clubCap,19,15,20]
  if (current && !quick.includes(current)) quick[1] = current
  const available=capOrder.filter(id=>!huntCaps.includes(id))
  const buttons = (open ? quick : available).map(id =>
    <button type="button" key={id} title={capNames[id]} aria-label={capNames[id]} aria-pressed={id===current}
      onClick={() => change(id===current ? 0 : id)}>
      <Cap id={id} />
      {!open && capNames[id]}
    </button>)
  if (open) return <div className="sl-field sl-cap-quick" role="group" aria-label="Badmössa">
    <div>Badmössa<small>{capNames[current]}</small></div>
    <div>{buttons}</div>
    <button type="button" onClick={open}>Alla badmössor ({available.length}) →</button>
  </div>
  return <div className="sl-caps" role="group" aria-label="Badmössor">
    <div className="sl-cap-header">
      <button type="button" onClick={back}>← Tillbaka</button>
      <Sprite model={model} crop={face} />
      <div aria-live="polite"><small>{options.avatar[model.avatar]} · Badmössa</small>
        <h3>{current ? capNames[current] : 'Välj mössa'}</h3>
      </div>
      {current!==0 && <button type="button" onClick={() => change(0)}>Ta av</button>}
    </div>
    <div className="sl-cap-grid">{buttons}</div>
  </div>
}

function TeamView({ team, edit, venue }) {
  const active = team.members[team.avatar]
  const name = options.avatar[team.avatar]
  const locker = [
    ['Dräkt','Badkläder',1], ['Jammers','Badkläder',2], ['Glasögon','Utrustning',5], ['Badmössa','Badmössor'],
    ['Fenor','Utrustning',12], ['Platta','Utrustning',13], ['Dolme','Utrustning',14], ['Paddlar','Utrustning',18],
  ]
  return <div className="sl-team">
    <Profile model={active} />
    <div className="sl-lineup">
      <LegendsLogo />
      <div className="sl-roster" role="group" aria-label="Välj en simmare att redigera">
        {avatarOrder.map(i => <button key={i} type="button" aria-label={'Redigera ' + options.avatar[i]}
          aria-current={i===team.avatar} onClick={() => edit(i)}>
          <Sprite model={team.members[i]} view="team" />
          <span>{options.avatar[i]} <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 13 14 2l4 4L7 17l-5 1zM11 5l4 4" />
          </svg></span>
        </button>)}
      </div>
    </div>
    <aside className="sl-card sl-locker">
      <h3>Simväskan</h3>
      <div>{locker.map(([label,tab,item]) =>
        <button key={label} type="button" aria-label={label+' · '+name} title={label+' · '+name} onClick={() => edit(team.avatar,tab)}>
          {tab==='Badmössor' ? <Cap id={active.cap || 5} /> : <Item index={item} />}
        </button>)}</div>
    </aside>
    <div className="sl-team-footer">
      {venue}
      <PlayButton team />
      <button type="button" onClick={() => edit(team.avatar)}>Anpassa {name} →</button>
    </div>
  </div>
}

function RaceGuide({ selected, onSelect, event, setEvent }) {
  const [meters, stroke] = event.split(' ')
  const tip = stroke === 'Bröstsim' || stroke === 'Medley' ? 2 : Number(meters) <= 100 ? 1 : Number(meters) >= 400 ? 3 : 0
  const suit = raceSuits[selected]
  return <section className="sl-guide" aria-label="Dräktguide">
    <div>
      <select aria-label="Prova en gren" value={event} onChange={e => setEvent(e.target.value)}>
        {events.map(([name, distances]) => <optgroup key={name} label={name}>
          {distances.map(m => <option key={m} value={m+' '+name}>{m} m {name.toLowerCase()}</option>)}
        </optgroup>)}
      </select>
      <button type="button" disabled={selected===tip} onClick={() => onSelect(tip)}>
        {selected===tip ? '✓ ' : 'Prova '}{raceSuits[tip].name}
      </button>
    </div>
    <div className="sl-specs">
      {[['Kompression',suit.compression],['Flex',suit.flex]].map(([label,score]) =>
        <div key={label}>{label} {score}/5<div className="sl-meter"><i style={{width:score*20+'%'}} /></div></div>)}
    </div>
    <p aria-live="polite"><strong>{suit.material}</strong> · {suit.detail}</p>
    <small>Spelvärden. Välj den känsla du gillar.</small>
  </section>
}

export default function LegendsAvatar({accountId, beta=false, visible=true}) {
  return <Studio accountId={accountId} visible={visible}>
    <Wardrobe accountId={accountId} beta={beta}/>
  </Studio>
}

function Wardrobe({ accountId, beta }) {
  const key = accountId ? 'simkoll-legends-avatar-v1-' + accountId : null
  const [team, setTeam] = useState(() => loadTeam(key))
  const model = team.members[team.avatar]
  const setCover=useCoverSwitch()
  const [editing, setEditing] = useState(false)
  const [histories, setHistories] = useState(() => presets.map(() => []))
  const history = histories[team.avatar]
  const [event, setEvent] = useState('200 Frisim')
  const [wide, setWide] = useState(false)
  const [tab, setTab] = useState('Utseende')
  const [capsOpen, setCapsOpen] = useState(false)
  const [status, setStatus] = useState('')
  function save(next) {
    setTeam(next)
    try {
      if (key) localStorage.setItem(key,JSON.stringify(next))
      setStatus(key ? 'Sparad i den här webbläsaren' : 'Sparas bara under testet')
    } catch { setStatus('Kunde inte spara lokalt') }
  }
  function update(next,undo=false) {
    if(needsMotionPreview(model,next))setCover(false)
    setHistories(all => all.map((items,i) => i!==team.avatar ? items :
      undo ? items.slice(0,-1) : [...items.slice(-29),model]))
    save({...team, members:team.members.map(member => member.avatar===next.avatar ? next : member)})
  }
  function select(avatar) {
    if (team.avatar!==avatar) save({...team,avatar})
  }
  function edit(avatar, section='Design') {
    select(avatar)
    setEditing(true)
    setCapsOpen(section==='Badmössor')
    setTab(section==='Badmössor' ? 'Utrustning' : section)
    setWide(false)
  }
  function shuffle() {
    const next = Object.fromEntries(Object.keys(initial).map(k => [k,Math.floor(Math.random()*options[k].length)]))
    update({...next, avatar:model.avatar,...personalDetails(model),...(model.outfits && {outfits:model.outfits})})
  }
  function choices(label,field,crop,keepCap=false) {
    const current=kitChoice(model,field)
    const colors = palettes[field]
    const uncover = field === 'hairColor' && !keepCap
    return <div className="sl-field" role="group" aria-label={label}>
      <div>{label}{colors && <small>{options[field][current]??'Egen'}</small>}</div>
      <div className={colors ? 'sl-colors' : 'sl-options'}>
        {options[field].map((option,i) => {
          const name = field==='suit' && i===0 && wearsJammers(model) ? 'Jammers' :
            field==='position' && i===0 && collarGoggles(model) ? 'Runt halsen' : option
          const selected = current === i
          const next = field==='avatar' ? team.members[i] : selectKit(model,{[field]:i,...(uncover ? {cap:0} : {})})
          const color = colors?.[i]
          return <button type="button" key={name} title={name} aria-label={name} aria-pressed={selected}
            onClick={() => { if (field==='avatar') select(i); else if (!selected || (uncover && model.cap)) update(next) }}
            style={color ? {'--paint':Array.isArray(color) ? color[1] : color} : undefined}>
            {crop && <Sprite crop={crop} model={next} animated={['suit','pattern'].includes(field)}/>}
            {!colors && name}
          </button>
        })}
      </div>
    </div>
  }
  function equipment(label,field) {
    const [color,items] = variants[field]
    return <div className="sl-field sl-rack" role="group" aria-label={label}>
      <div>{label}<small>{model[field] ? options[color][model[color]] : 'Utan'}</small></div>
      <div>{items.map((item,i) => {
        const selected = model[field] === 1 && model[color] === i
        return <button type="button" key={item} aria-label={options[color][i]} title={options[color][i]} aria-pressed={selected}
          onClick={() => update({...model,[field]:selected?0:1,[color]:i})}><Item index={item}/></button>
      })}</div>
    </div>
  }
  function rack(label,field,start) {
    const suit = field === 'suit'
    const jammers = suit && wearsJammers(model)
    const colors = [0,1,6,3]
    const pattern = jammers ? 4 : 3
    const selectedSuit = kitChoice(model,'suit')===0 && kitChoice(model,'pattern')===pattern ? colors.indexOf(kitChoice(model,'color')) : -1
    const selected = suit ? selectedSuit : goggleOrder.indexOf(model[field])
    return <div className={'sl-field sl-rack sl-'+field} role="group" aria-label={label}>
      <div>{label}{!suit && <small>{options[field][model[field]]}</small>}</div>
      <div>{(suit ? colors : goggleOrder).map((id,i)=>{
        const name = suit ? options.color[colors[i]]+(jammers?' jammers':' tävlingsdräkt') : options[field][id]
        return <button key={i} type="button" title={name} aria-label={name} aria-pressed={selected===i}
          onClick={() => update(suit ? selectKit(model,{color:colors[i],suit:0,pattern}) : {...model,[field]:selected===i ? 0 : id})}>
          {!suit ? <GoggleIcon id={id}/> : jammers ? <Sprite model={selectKit(model,{color:colors[i],suit:0,pattern,garmentOnly:true})} crop={[32,99,48,39]} /> : <Item index={start+i} />}
        </button>
      })}</div>
    </div>
  }
  const capPicker = <CapOptions model={model} change={cap => update({...model,cap})}
    open={capsOpen ? null : () => setCapsOpen(true)} back={() => setCapsOpen(false)} />
  const venue = <div className="sl-venue" role="group" aria-label="Bassäng">
    {options.pool.map((label,i) => <button key={label} type="button" aria-pressed={team.pool===i}
      onClick={() => team.pool!==i && save({...team,pool:i})}>{label}</button>)}
    {editing && <button type="button" aria-pressed={wide} onClick={() => setWide(!wide)}>{wide?'Redigera':'Helbild'}</button>}
  </div>
  if (!editing) return <section className="sl-studio" aria-label="Avatarstudio" data-pool={team.pool}>
    <TeamView team={team} edit={edit} venue={venue} />
  </section>
  return <section className="sl-studio" aria-label="Avatarstudio" data-pool={team.pool} data-wide={wide}>
    <div className="sl-toolbar">
      <button type="button" className="sl-to-team" onClick={() => setEditing(false)}>← Laget</button>
      {venue}
      <span role="status">{status || (beta ? 'Betatest' : 'Tränarläge')}</span>
      <button type="button" onClick={shuffle}><Icon name="Slumpa" />Slumpa</button>
      <button type="button" disabled={!history.length} onClick={() => update(history.at(-1),true)}><Icon name="Ångra" />Ångra</button>
      <button type="button" onClick={() => update({...initial,...presets[model.avatar]})}>Återställ</button>
    </div>
    <StudioControls model={model}/>
    <div className="sl-scene">
      <Profile model={model} />
      <div className="sl-stage" role="img" aria-label={options.avatar[model.avatar] + ' · ' + options.pool[team.pool]}>
        <Sprite model={model} />
      </div>
      <div className="sl-workshop">
        <div className="sl-card sl-panel">
          <div className="sl-tabs" role="group" aria-label="Anpassa simmaren">
            {['Design','Utseende','Badkläder','Utrustning','Stil'].map(name =>
              <button type="button" key={name} aria-pressed={name===tab} onClick={() => { setTab(name); setCapsOpen(false) }}><Icon name={name} />{name}</button>)}
          </div>
          <div className="sl-items" key={tab}>
            {capsOpen ? capPicker : <>
            {tab==='Design' && <DesignPanel key={model.avatar} model={model} update={update}/>}
            {tab==='Utseende' && <>
              <div>
                {choices('Simmare','avatar',face)}
                <FaceButton model={model} mode="coach" change={update}/>
                {choices('Hudton','skin')}
                <AppearancePicker model={model} change={update}
                  colors={section=>choices('Hårfärg','hairColor',null,section==='beard')}/>
                {choices('Ögonfärg','eyes')}
              </div>
              <div>
                {rack(wearsJammers(model)?'Jammers':'Tävlingsdräkt','suit',0)}
                {rack('Glasögon','goggles',4)}
                {capPicker}
              </div>
            </>}
            {tab==='Badkläder' && <div>
              {choices('Dräktprofil','raceSuit')}
              <RaceGuide event={event} setEvent={setEvent} selected={model.raceSuit} onSelect={raceSuit => update({...model,raceSuit})} />
              <div className="sl-cut">
                {choices('Modell','suit')}
                {choices('Färg','color')}
              </div>
              {choices('Mönster','pattern',torso)}
            </div>}
            {tab==='Utrustning' && <><div>
              {rack('Simglasögon','goggles',4)}
              {model.goggles !== 0 && choices('Placering','position')}
              {capPicker}
              <p>Tryck igen för att ta av.</p>
            </div>
            <div>
              {equipment('Simfenor','fins')}
              {equipment('Simplatta','board')}
              {equipment('Dolme','buoy')}
            </div></>}
            {tab==='Stil' && <div>
              {choices('Avatarstorlek','size')}
              {choices('Kroppsform','build')}
              <BodyControls model={model} change={update}/>
              {choices('Simmarprofil','style')}
              <div className="sl-specialty">
                <h3>{options.style[model.style]}</h3>
                <p>{styles[model.style]}</p>
                <small>Profilen ändrar bara spelets exempelvärden. Dina resultat i Simkoll påverkas inte.</small>
              </div>
            </div>}
            </>}
          </div>
        </div>
        <div className="sl-card sl-kit" role="group" aria-label="Simväskan">
          {gear.map(([field,name,item,value=1])=>{
            const active = model[field]===value
            const index = item ?? variants[field][1][model[variants[field][0]]]
            return <button type="button" key={name} title={name} aria-label={name} aria-pressed={active}
              onClick={()=>update({...model,[field]:active?0:value})}><Item index={index} />{name==='Gummiband'?'Band':name}</button>
          })}
        </div>
      </div>
    </div>
  </section>
}
