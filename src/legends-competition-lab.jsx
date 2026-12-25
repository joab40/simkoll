import React,{useState} from 'react'
import { classes } from '../shared/legends-tour.js'
import { calendarPhase,defaultTour,seasons,shortDate,tourError } from '../shared/legends-tour-season.js'
import { competitionAward,competitionRules,distancesByBand,feesFor,raceBand,rewardLabels } from '../shared/legends-competition.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import { FinishCredit } from './legends-finish.jsx'
import Medal from './legends-medal.jsx'

const medals=['Guld','Silver','Brons']
const replaceAt=(row,i,value)=>row.map((v,j)=>j===i?value:v)
const labels={energy:'Energi',gainz:'Gainz',xp:'XP',coins:'Mynt'}
const lineNames={none:'Ingen rekordlinje',KR:'Klubbrekord',SR:'Svenskt rekord',VR:'Världsrekord'}

function Example({season,config}){
  const [distance,meters]=useState(50)
  const [pool,course]=useState(25)
  const [level,tier]=useState(2)
  const [place,rank]=useState(1)
  const [pb,personal]=useState('pb')
  const [line,record]=useState('none')
  const [number,start]=useState(1)
  const rules=competitionRules(config)
  const price=feesFor(season)[raceBand(distance)]
  const terms={...rules,fee:price,prizes:season.prizes[level-1],remaining:config.weeklyCoins,limited:number>rules.starts,
    bonusLeft:rules.bonusLimit,lines:line==='none'?{}:{[line]:102}}
  const award=competitionAward({distance,place,total:100},terms,pb==='first'?null:{total:pb==='pb'?110:90},true)
  return <section className="bal-panel tw-example">
    <div className="bal-head"><h3>Simulera ett lopp</h3><span>Utkast · {season.name}</span></div>
    <div className="tw-picks">
      <label>Distans<select value={distance} onChange={e=>meters(+e.target.value)}>
        {[50,100,200,400,800,1500].map(n=><option key={n} value={n}>{n} m</option>)}</select></label>
      <label>Bassäng<select value={pool} onChange={e=>course(+e.target.value)}>
        <option value="25">25 m</option><option value="50">50 m</option></select></label>
      <label>Tävling<select value={level} onChange={e=>tier(+e.target.value)}>
        {classes.map((name,i)=><option key={name} value={i+1}>{name}</option>)}</select></label>
      <label>Placering<select value={place} onChange={e=>rank(+e.target.value)}>
        {[...medals,'Fjärdeplats'].map((name,i)=><option key={name} value={i+1}>{name}</option>)}</select></label>
      <label>Resultat<select value={pb} onChange={e=>{personal(e.target.value);if(e.target.value==='none')record('none')}}>
        <option value="none">Utan PB</option><option value="first">Första tid</option><option value="pb">Nytt PB</option></select></label>
      <label>Slagen linje<select value={line} disabled={pb==='none'} onChange={e=>record(e.target.value)}>
        {Object.entries(lineNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    <label>Lopp {number} den här veckan<input type="range" min="1" max="31" value={number} onChange={e=>start(+e.target.value)}/></label>
    <div className="tw-summary" aria-live="polite">
      <div>{place<=3&&<Medal place={place} level={level}/>}
        <div><b>{distance} m · {classes[level-1]}</b><h3>{line!=='none'?lineNames[line]:rewardLabels[pb]||'I mål'}</h3></div>
      </div>
      <FinishCredit award={award} pool={pool}/>
    </div>
    <p>Räkneexemplet utgår från att veckans mynt, bonus-XP och PB-bonus är kvar före loppet. Ingen spelarprofil påverkas.</p>
  </section>
}

export default function CompetitionLab({Numeric}){
  const editor=useStudioEditor('tour',defaultTour)
  const {value,change,busy}=editor
  const [id,choose]=useState(seasons.at(-1).id)
  const rules=competitionRules(value)
  const season=value.seasons[id]
  const fees=feesFor(season)
  const meet=seasons.find(s=>s.id===id).meets[0]
  const phase=calendarPhase(meet,meet.start,value)
  const update=(patch,key)=>change({...value,competition:{...rules,...patch}},key)
  const patch=(delta,key)=>change({...value,seasons:{...value.seasons,[id]:{...season,...delta}}},id+key)
  function editFee(band,key,n){
    const edited={...season,fees:{...fees,[band]:{...fees[band],[key]:n}}}
    delete edited.gainz
    change({...value,seasons:{...value.seasons,[id]:edited}},id+band+key)
  }
  return <section aria-label="Tävlingsregler i Balansstudion">
    <StudioBar editor={editor} problem={tourError(value)}/>
    <div className="bal-special tw-lab">
      <div className="bal-stack">
        <section className="bal-panel">
          <div className="bal-head"><h3>Pris per lopp</h3>
            <select aria-label="Säsong för priser" value={id} onChange={e=>choose(e.target.value)}>
              {seasons.map(s=><option key={s.id} value={s.id}>{value.seasons[s.id].name}</option>)}
            </select>
          </div>
          <fieldset disabled={busy} className="bal-prices">
            <div><b>Distans</b><b>Energi</b><b>Gainz</b><b>XP</b></div>
            {Object.entries(distancesByBand).map(([band,label])=><div key={band}><span>{label}</span>
              {['energy','gainz','xp'].map(key=><Numeric compact key={key} label={label+' '+labels[key]}
                min={key==='xp'?0:1} max={key==='xp'?100:50} value={fees[band][key]} onChange={n=>editFee(band,key,n)}/>)}</div>)}
          </fieldset>
          <p>Gäller alla placeringar. Sprint tränar fart, långa lopp tränar uthållighet. Medley fördelar Gainz mellan simsätten.</p>
          <fieldset disabled={busy} className="bal-prices">
            <div><b>Prismynt</b>{medals.map(label=><b key={label}>{label}</b>)}</div>
            {season.prizes.map((row,i)=><div key={i}><span>{classes[i]}</span>
              {row.map((v,j)=><Numeric compact key={j} label={classes[i]+' '+medals[j]+' mynt'} max={100} value={v}
                onChange={n=>patch({prizes:replaceAt(season.prizes,i,replaceAt(row,j,n))},'prize'+i+j)}/>)}</div>)}
            <div><span>Bonus-XP<small>Alla säsonger</small></span>
              {rules.podium.map((v,i)=><Numeric compact key={i} label={medals[i]+' XP'} max={100} value={v}
                onChange={n=>update({podium:replaceAt(rules.podium,i,n)},'medal'+i)}/>)}</div>
          </fieldset>
        </section>
        <section className="bal-panel">
          <div className="bal-head"><h3>PB och rekord</h3><span>Alla säsonger</span></div>
          <fieldset disabled={busy} className="bal-prices tw-bonuses">
            <div><b>Prestation</b><b>XP</b><b>Mynt</b></div>
            {Object.entries(rewardLabels).map(([kind,label])=><div key={kind}><span>{label}</span>
              {['xp','coins'].map(key=><Numeric key={key} compact label={label+' '+labels[key]} max={500}
                value={rules.bonuses[kind][key]} onChange={n=>update({bonuses:{...rules.bonuses,
                  [kind]:{...rules.bonuses[kind],[key]:n}}},kind+key)}/>)}</div>)}
          </fieldset>
          <p>Första tid eller PB belönas en gång per vecka, gren och bassäng. Bara den högsta nya rekordlinjen i simmarens klass räknas. Tiderna hämtas ur Rekordboken.</p>
        </section>
      </div>
      <div className="bal-stack">
        <Example season={season} config={value}/>
        <section className="bal-panel">
          <div className="bal-head"><h3>Tävlingsveckan</h3><span>Svensk tid</span></div>
          <label className="bal-check"><input type="checkbox" checked={rules.wholeWeek}
            onChange={e=>update({wholeWeek:e.target.checked})}/>Öppna hela tävlingsveckan</label>
          <p>{rules.wholeWeek?'Måndag till söndag, sedan extradagar.':'Tävlingsdatumen, sedan extradagar.'} Exempel · {meet.name} {shortDate(phase.first)} – {shortDate(phase.closes)}</p>
          <div className="tw-picks">
            <Numeric label="Anmälan veckor före" max={6} value={season.notice} onChange={n=>patch({notice:n},'notice')}/>
            <Numeric label="Extradagar" max={21} value={season.grace} onChange={n=>patch({grace:n},'grace')}/>
          </div>
          <p>Anmälan och extradagar gäller {season.name}. Veckotaken gäller alla säsonger.</p>
          <div className="tw-picks">
            <Numeric label="Belönade lopp" max={30} value={rules.starts} onChange={n=>update({starts:n},'starts')}/>
            <Numeric label="Max bonus-XP" max={1000} value={rules.bonusLimit} onChange={n=>update({bonusLimit:n},'limit')}/>
            <Numeric label="Max prismynt" max={500} value={value.weeklyCoins} onChange={n=>change({...value,weeklyCoins:n},'cap')}/>
          </div>
          <p>Efter sista belönade loppet kan simmaren fortsätta tävla gratis om tider och medaljer. Lagkappens pris finns under Specialträning.</p>
        </section>
      </div>
    </div>
  </section>
}
