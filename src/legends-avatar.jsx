import React, { useLayoutEffect, useRef, useState } from 'react'
import { eyes, fabric, hair, paintSwimmer, skin, wearsJammers } from './legends-sprite.js'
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
  build:['Standard','Bredare axlar','Kompakt','Lång'], hair:['Knut','Kort','Lockigt','Långt'], suit:['Knälång','Kort','Med ärm'],
  position:['I pannan','Över ögonen'], pattern:['Blixt','Vågor','Prisma','Panel','Grafit'], goggles:['Utan','Isblå','Guld','Violett','Smaragd'], cap:['Utan','Blå','Marinblå','Sverige','Vit'],
  paddles:['Utan','Paddlar'], resistance:['Utan','Fallskärm','Gummiband'],
  boardColor:['Svart','Röd','Blå'], buoyColor:['Svart','Blåvit'], finColor:['Vit','Svart'],
  board:['Utan','Med platta'], buoy:['Utan','Med dolme'],
  style:['Allround','Sprint','Distans'], avatar:['Nova','Leo','Lia','Ren'],
  watch:['Utan','Med klocka'], fins:['Utan','Med fenor'],
  skin:['Ljus','Persika','Gyllene','Brun','Mörk'], hairColor:['Blond','Brun','Svart','Röd','Lila','Silver'],
  eyes:['Blå','Grön','Brun','Gråviolett'], color:['Havsblå','Korall','Violett','Mint','Guld','Stål','Svart'],
}
const palettes = { skin, hairColor:hair, eyes, color:fabric }
const face = [29,0,54,53]
const torso = [12,53,88,84]
function loadModel(key) {
  try {
    const data = key && JSON.parse(localStorage.getItem(key))
    return Object.fromEntries(Object.entries(initial).map(([field,value]) =>
      [field, Number.isInteger(data?.[field]) && options[field][data[field]] ? data[field] : value]))
  } catch { return initial }
}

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
  { avatar:3, build:3, hair:1, hairColor:2, skin:1, eyes:2, suit:0, pattern:4, color:6, goggles:2 },
]
const initial = { ...presets[0], pool:0, raceSuit:0, cap:0, watch:0, fins:0, board:0, buoy:0, style:0, position:0, paddles:0, resistance:0, boardColor:0, buoyColor:0, finColor:0 }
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

export default function LegendsAvatar({ accountId, beta=false }) {
  const key = accountId ? 'simkoll-legends-avatar-v1-' + accountId : null
  const [model, setModel] = useState(() => loadModel(key))
  const [history, setHistory] = useState([])
  const [event, setEvent] = useState('200 Frisim')
  const [wide, setWide] = useState(false)
  const [tab, setTab] = useState('Utseende')
  const [status, setStatus] = useState('')
  function update(next, undo=false) {
    setHistory(items => undo ? items.slice(0,-1) : [...items.slice(-29), model])
    setModel(next)
    try {
      if (key) localStorage.setItem(key,JSON.stringify(next))
      setStatus(key ? 'Sparad i den här webbläsaren' : 'Sparas bara under testet')
    } catch { setStatus('Kunde inte spara lokalt') }
  }
  function shuffle() {
    const next = Object.fromEntries(Object.entries(options).map(([k,values]) => [k,Math.floor(Math.random()*values.length)]))
    update({...next, avatar:model.avatar, pool:model.pool})
  }
  function choices(label,field,crop) {
    const colors = palettes[field]
    const uncover = field === 'hair' || field === 'hairColor'
    return <div className="sl-field" role="group" aria-label={label}>
      <div>{label}{colors && <small>{options[field][model[field]]}</small>}</div>
      <div className={colors ? 'sl-colors' : 'sl-options'}>
        {options[field].map((option,i) => {
          const name = field==='suit' && i===0 && wearsJammers(model) ? 'Jammers' : option
          const selected = model[field] === i
          const next = field==='avatar' ? {...model,...presets[i],cap:0,position:0} : {...model,[field]:i,...(uncover ? {cap:0} : {})}
          const color = colors?.[i]
          return <button type="button" key={name} title={name} aria-label={name} aria-pressed={selected}
            onClick={() => { if (!selected || (uncover && model.cap)) update(next) }}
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
  return <section className="sl-studio" aria-label="Avatarstudio" data-pool={model.pool} data-wide={wide}>
    <div className="sl-toolbar">
      <div className="sl-brand">SIMKOLL <strong>SWIM LEGENDS</strong></div>
      <div className="sl-venue" role="group" aria-label="Bassäng">
        {options.pool.map((label,i) => <button key={label} type="button" aria-pressed={model.pool===i}
          onClick={() => model.pool!==i && update({...model,pool:i})}>{label}</button>)}
        <button type="button" aria-pressed={wide} onClick={() => setWide(!wide)}>{wide?'Redigera':'Helbild'}</button>
      </div>
      <span role="status">{status || (beta ? 'Betatest' : 'Tränarläge')}</span>
      <button type="button" onClick={shuffle}><Icon name="Slumpa" />Slumpa</button>
      <button type="button" disabled={!history.length} onClick={() => update(history.at(-1),true)}><Icon name="Ångra" />Ångra</button>
      <button type="button" onClick={() => update({...initial,pool:model.pool})}>Återställ</button>
    </div>
    <div className="sl-scene">
      <Profile model={model} />
      <div className="sl-stage" role="img" aria-label={options.avatar[model.avatar] + ' med ' + options.color[model.color].toLowerCase() + ' dräkt · ' + options.pool[model.pool]}>
        <Sprite model={model} />
      </div>
      <div className="sl-workshop">
        <div className="sl-card sl-panel">
          <div className="sl-tabs" role="group" aria-label="Anpassa simmaren">
            {['Utseende','Badkläder','Utrustning','Stil'].map(name =>
              <button type="button" key={name} aria-pressed={name===tab} onClick={() => setTab(name)}><Icon name={name} />{name}</button>)}
          </div>
          <div className="sl-items" key={tab}>
            {tab==='Utseende' && <>
              <div>
                {choices('Grundfigur','avatar',face)}
                {choices('Hudton','skin')}
                {choices('Frisyr','hair',face)}
                {choices('Hårfärg','hairColor')}
                {choices('Ögonfärg','eyes')}
                {model.cap !== 0 && <small>Hårval tar av mössan.</small>}
              </div>
              <div>
                {rack(wearsJammers(model)?'Jammers':'Tävlingsdräkt','suit',0)}
                {rack('Glasögon','goggles',4)}
                {rack('Badmössa','cap',8)}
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
              {rack('Badmössa','cap',8)}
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
