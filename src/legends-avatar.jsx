import React, { useLayoutEffect, useRef, useState } from 'react'
import { eyes, fabric, hair, paintSwimmer, skin, wearsJammers } from './legends-sprite.js'
import { capNames, capOrder, drawCap } from './legends-caps.js'
import LegendsRelay from './legends-relay.jsx'
import './legends-avatar.css'

const raceSuits = [
  { name:'Allround', material:'Stretchväv med kolfiberband', compression:3, flex:4, detail:'Balanserat stöd för medeldistans och flera simsätt.' },
  { name:'Sprint', material:'Tät kolfiberväv med dubbla stödband', compression:5, flex:2, detail:'Fast känsla över låren för korta lopp med explosiv benspark.' },
  { name:'Flex', material:'Elastisk TPU-väv med flexibla höftpaneler', compression:4, flex:5, detail:'Plats för bröstsimsparken och byten av simsätt i medley.' },
  { name:'Distans', material:'Lätt stretchväv med få sömmar', compression:2, flex:5, detail:'Mjukare tryck över benen för långa frisimslopp.' },
]
const events = [
  ['Frisim',[50,100,200,400,800,1500]], ['Ryggsim',[50,100,200]], ['Bröstsim',[50,100,200]],
  ['Fjäril',[50,100,200]], ['Medley',[200,400]],
]

const options = {
  pool:['25 m inne','50 m ute'], raceSuit:raceSuits.map(suit => suit.name),
  build:['Standard','Bredare axlar','Kompakt','Lång'], hair:['Knut','Kort','Lockigt','Långt'], suit:['Knälång','Kort','Med ärm','Lagjacka'],
  position:['I pannan','Över ögonen'], pattern:['Blixt','Vågor','Prisma','Panel','Grafit'], goggles:['Utan','Isblå','Guld','Violett','Smaragd'], cap:capNames,
  paddles:['Utan','Paddlar'], resistance:['Utan','Fallskärm','Gummiband'],
  boardColor:['Svart','Röd','Blå'], buoyColor:['Svart','Blåvit'], finColor:['Vit','Svart'],
  board:['Utan','Med platta'], buoy:['Utan','Med dolme'],
  style:['Allround','Sprint','Distans'], avatar:['Nova','Leo','Lia','Ren'],
  watch:['Utan','Med klocka'], fins:['Utan','Med fenor'],
  skin:['Ljus','Persika','Gyllene','Brun','Mörk'], hairColor:['Blond','Brun','Svart','Röd','Lila','Silver'],
  eyes:['Blå','Grön','Brun','Gråviolett'], color:['Havsblå','Korall','Violett','Mint','Guld','Stål','Svart'],
}
const palettes = { skin, hairColor:hair, eyes, color:fabric }
const face = [29,3,54,53]
const torso = [12,53,88,84]
function Sprite({ model, crop }) {
  const ref = useRef(null)
  useLayoutEffect(() => paintSwimmer(ref.current, model, crop), [model,crop])
  return <canvas aria-hidden="true" ref={ref} />
}

const icons = {
  Utseende:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2z',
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
  ['⚡','Fart',78,95,71], ['💪','Styrka',72,88,70], ['❤️','Uthållighet',85,63,97],
  ['🎯','Teknik',80,76,83], ['🚀','Starter',74,90,64], ['🔄','Vändningar',76,75,77],
  ['🌊','Undervattensim',77,80,72], ['🍃','Återhämtning',69,64,77],
]
// Items 0–15 are the wardrobe sheet, 16–24 are the training sheet.
const variants = {
  fins: ['finColor',[12,21]], board:['boardColor',[16,22,13]], buoy:['buoyColor',[17,14]],
}
const gear = [
  ['fins','Fenor'], ['board','Platta'], ['buoy','Dolme'], ['paddles','Paddlar',18],
  ['resistance','Fallskärm',19,1], ['resistance','Gummiband',20,2], ['watch','Klocka',15],
]
const styles = ['Jämna egenskaper för flera distanser.', 'Snabba starter och hög toppfart.', 'Uthållighet för längre lopp.']
const presets = [
  { avatar:0, build:2, hair:0, hairColor:2, skin:3, eyes:2, suit:0, pattern:3, color:0, goggles:1 },
  { avatar:1, build:1, hair:2, hairColor:3, skin:0, eyes:1, suit:2, pattern:0, color:0, goggles:0 },
  { avatar:2, build:0, hair:3, hairColor:1, skin:2, eyes:2, suit:0, pattern:3, color:1, goggles:2 },
  { avatar:3, build:3, hair:1, hairColor:2, skin:1, eyes:2, suit:3, pattern:4, color:6, goggles:2 },
]
const initial = { ...presets[0], raceSuit:0, cap:0, watch:0, fins:0, board:0, buoy:0, style:0, position:0, paddles:0, resistance:0, boardColor:0, buoyColor:0, finColor:0 }
// Preserve avatar IDs and import the original single-swimmer save into its own slot.
const relayOrder = [0,3,2,1]
function loadTeam(key) {
  let data
  try { data = key && JSON.parse(localStorage.getItem(key)) } catch { /* Local storage may be disabled. */ }
  const avatar = Number.isInteger(data?.avatar) && presets[data.avatar] ? data.avatar : 0
  const members = presets.map((preset,i) => {
    const saved = Array.isArray(data?.members) ? data.members[i] : i===avatar ? data : null
    const swimmer = {...initial,...preset}
    for (const field of Object.keys(swimmer)) {
      const value = saved?.[field]
      if (field!=='avatar' && Number.isInteger(value) && options[field][value]) swimmer[field] = value
    }
    return swimmer
  })
  return { avatar, pool:data?.pool===1 ? 1 : 0, members }
}

const countries = ['🇸🇪 Sverige','🇫🇮 Finland','🇧🇷 Brasilien','🇯🇵 Japan']
function Item({ index }) {
  const training = index >= 16
  const side = training ? 3 : 4
  const cell = training ? index-16 : index
  const step = 100/(side-1)
  return <i className={training?'sl-item sl-training':'sl-item'} aria-hidden="true"
    style={{backgroundPosition:(cell%side)*step+'% '+Math.floor(cell/side)*step+'%'}} />
}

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

function Cap({ id }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const c = ref.current.getContext('2d')
    c.clearRect(0,0,224,176)
    c.save()
    c.scale(2,2)
    c.translate(6,10)
    drawCap(c,id)
    c.restore()
  },[id])
  return <canvas className="sl-cap-art" width="224" height="176" aria-hidden="true" ref={ref} />
}

function CapOptions({ model, change, open, back }) {
  const current = model.cap
  const quick = [5,6,8,3]
  if (current && !quick.includes(current)) quick[1] = current
  const buttons = (open ? quick : capOrder).map(id =>
    <button type="button" key={id} title={capNames[id]} aria-label={capNames[id]} aria-pressed={id===current}
      onClick={() => change(id===current ? 0 : id)}>
      <Cap id={id} />
      {!open && capNames[id]}
    </button>)
  if (open) return <div className="sl-field sl-cap-quick" role="group" aria-label="Badmössa">
    <div>Badmössa<small>{capNames[current]}</small></div>
    <div>{buttons}</div>
    <button type="button" onClick={open}>Alla badmössor ({capOrder.length}) →</button>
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
      <div className="sl-title">
        <b>SIMKOLL</b>
        <svg viewBox="0 0 360 52" aria-hidden="true">
          <path fill="#008cff" d="M1 51Q36 20 86 23L280 22C310 22 302 -4 342 2L358 13C315 0 342 34 279 34H87Q40 31 1 51"/>
          <path fill="#53f9ff" d="M3 47Q35 17 86 21L277 20C308 20 304 -3 340 1Q317 3 311 15Q299 26 279 25H83Q38 25 3 47"/>
        </svg>
        <strong>SWIM LEGENDS</strong>
      </div>
      <div className="sl-roster" role="group" aria-label="Välj en simmare att redigera">
        {relayOrder.map(i => <button key={i} type="button" aria-label={'Redigera ' + options.avatar[i]}
          aria-current={i===team.avatar} onClick={() => edit(i)}>
          <Sprite model={team.members[i]} />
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
      <small>Välj en simmare för att ändra utseende och utrustning.</small>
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

export default function LegendsAvatar({ accountId, beta=false, game=false }) {
  const key = accountId ? 'simkoll-legends-avatar-v1-' + accountId : null
  const [team, setTeam] = useState(() => loadTeam(key))
  const model = team.members[team.avatar]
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
    setHistories(all => all.map((items,i) => i!==team.avatar ? items :
      undo ? items.slice(0,-1) : [...items.slice(-29),model]))
    save({...team, members:team.members.map(member => member.avatar===next.avatar ? next : member)})
  }
  function select(avatar) {
    if (team.avatar!==avatar) save({...team,avatar})
  }
  function edit(avatar, section='Utseende') {
    select(avatar)
    setEditing(true)
    setCapsOpen(section==='Badmössor')
    setTab(section==='Badmössor' ? 'Utrustning' : section)
    setWide(false)
  }
  function shuffle() {
    const next = Object.fromEntries(Object.keys(initial).map(k => [k,Math.floor(Math.random()*options[k].length)]))
    update({...next, avatar:model.avatar})
  }
  function choices(label,field,crop) {
    const colors = palettes[field]
    const uncover = field === 'hair' || field === 'hairColor'
    return <div className="sl-field" role="group" aria-label={label}>
      <div>{label}{colors && <small>{options[field][model[field]]}</small>}</div>
      <div className={colors ? 'sl-colors' : 'sl-options'}>
        {options[field].map((option,i) => {
          const name = field==='suit' && i===0 && wearsJammers(model) ? 'Jammers' :
            field==='position' && i===0 && model.suit===3 ? 'Runt halsen' : option
          const selected = model[field] === i
          const next = field==='avatar' ? team.members[i] : {...model,[field]:i,...(uncover ? {cap:0} : {})}
          const color = colors?.[i]
          return <button type="button" key={name} title={name} aria-label={name} aria-pressed={selected}
            onClick={() => { if (field==='avatar') select(i); else if (!selected || (uncover && model.cap)) update(next) }}
            style={color ? {'--paint':Array.isArray(color) ? color[1] : color} : undefined}>
            {crop && <Sprite crop={crop} model={next} />}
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
    const selectedSuit = model.suit===0 && model.pattern===pattern ? colors.indexOf(model.color) : -1
    const selected = suit ? selectedSuit : model[field]-1
    return <div className={'sl-field sl-rack sl-'+field} role="group" aria-label={label}>
      <div>{label}{!suit && <small>{options[field][model[field]]}</small>}</div>
      <div>{[0,1,2,3].map(i=>{
        const name = suit ? options.color[colors[i]]+(jammers?' jammers':' tävlingsdräkt') : options[field][i+1]
        return <button key={i} type="button" title={name} aria-label={name} aria-pressed={selected===i}
          onClick={() => update(suit ? {...model,color:colors[i],suit:0,pattern} : {...model,[field]:selected===i ? 0 : i+1})}>
          {jammers ? <Sprite model={{...model,color:colors[i],suit:0,pattern,garmentOnly:true}} crop={[32,99,48,39]} /> : <Item index={start+i} />}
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
  if (game) return <LegendsRelay accountId={accountId} members={relayOrder.map(i=>team.members[i])}
    names={relayOrder.map(i=>options.avatar[i])} portrait={member=><Sprite model={member} crop={face} />} />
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
    <div className="sl-scene">
      <Profile model={model} />
      <div className="sl-stage" role="img" aria-label={options.avatar[model.avatar] + ' med ' + options.color[model.color].toLowerCase() + ' dräkt · ' + options.pool[team.pool]}>
        <Sprite model={model} />
      </div>
      <div className="sl-workshop">
        <div className="sl-card sl-panel">
          <div className="sl-tabs" role="group" aria-label="Anpassa simmaren">
            {['Utseende','Badkläder','Utrustning','Stil'].map(name =>
              <button type="button" key={name} aria-pressed={name===tab} onClick={() => { setTab(name); setCapsOpen(false) }}><Icon name={name} />{name}</button>)}
          </div>
          <div className="sl-items" key={tab}>
            {capsOpen ? capPicker : <>
            {tab==='Utseende' && <>
              <div>
                {choices('Simmare','avatar',face)}
                {choices('Hudton','skin')}
                {choices('Frisyr','hair',face)}
                {choices('Hårfärg','hairColor')}
                {choices('Ögonfärg','eyes')}
                {model.cap !== 0 && <small>Hårval tar av mössan.</small>}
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
              {choices('Kroppsform','build')}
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
