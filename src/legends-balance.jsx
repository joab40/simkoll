import DialogueStudio from './legends-dialogue-studio.jsx'
import GymLab from './legends-gym-lab.jsx'
import StartLab from './legends-start-lab.jsx'
import TurnLab from './legends-turn-lab.jsx'
import UnderwaterLab from './legends-underwater-lab.jsx'
import CurveLab from './legends-curve-lab.jsx'
import React, { useId, useMemo, useRef, useState } from 'react'
import { families, tiers, shopConfig } from '../shared/legends-shop.js'
import LevelLab from './legends-level-lab.jsx'
import { StudioContext,usePublished,useLevelRules } from './legends-studio-context.js'
import { defaultSpecial,specialError,specialties,specialtyPercent,strokeBonus,strokeLevel } from '../shared/legends-special.js'
import { gameXp } from './legends-graphics/development.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import GearArt from './legends-shop-art.jsx'
import {
  seasonWeeks, profiles, defaultPlan, liveRules, beforeSharedRules, previousRules, simulateSeason, exerciseFor, purchaseGap,
} from './legends-balance.js'
import CompetitionLab from './legends-competition-lab.jsx'
import CareerLab from './legends-career-lab.jsx'
import './legends-balance.css'

const initial = {profile:profiles[2], plan:defaultPlan, rules:beforeSharedRules, week:seasonWeeks, metric:'level'}
const scenarios = [['Dagens regler',liveRules],['Separat energi',beforeSharedRules],['Före Simbutiken',previousRules]]
const metrics = {coins:'Mynt kvar', energy:'Energi', gainz:'Gainz', xp:'XP', level:'Nivå'}
const kits = families.filter(f=>!f.mode)
const number = new Intl.NumberFormat('sv-SE')
const fmt = value => number.format(value)
const when = week => week === 0 ? 'Vid start' : week ? 'V. ' + week : 'Ej köpt'
const weekName = week => week ? 'Vecka ' + week : 'Start'
const gapText = ({coins,gainz,xp}) => [xp && fmt(xp)+' XP',coins && fmt(coins)+' mynt',gainz && fmt(gainz)+' Gainz'].filter(Boolean).join(' och ')

function Headline({runs,kit}){
  const legend = kit.items.at(-1)
  return <div className="bal-highlight">
    <div><GearArt item={legend}/><b>{kit.name} · Legend</b></div>
    {runs.map((run,i)=>{
      const {week} = run.purchases.at(-1)
      return <div key={i}>{i?'Ditt test':'Dagens spel'}
        <strong>{week===undefined?'Saknar '+gapText(purchaseGap(run,run.purchases.length-1)):weekName(week)}</strong>
      </div>
    })}
  </div>
}

function Numeric({label, value, onChange, min=0, max=9999, compact=false}){
  // Let the coach clear an input and type a new value without changing the
  // simulation to zero or dividing by zero in the middle of the edit.
  const [empty,setEmpty] = useState(false)
  const input = <input type="number" inputMode="numeric" min={min} max={max} aria-label={label}
    value={empty?'':value} onBlur={()=>setEmpty(false)} onFocus={e=>e.target.select()}
    onChange={e=>{
      const n = e.target.valueAsNumber
      setEmpty(!Number.isFinite(n))
      if(Number.isFinite(n)) onChange(Math.min(max,Math.max(min,Math.round(n))))
    }}/>
  return compact ? input : <label>{label}{input}</label>
}

function Player({profile, plan, onProfile, onPlan}){
  const exercise = exerciseFor(plan.area)
  function changeArea(area){
    onPlan({area, hits:Math.round(plan.hits * exerciseFor(area).count / exercise.count)})
  }
  function toggleRest(week){
    onPlan({rest:plan.rest.includes(week) ? plan.rest.filter(w=>w!==week) : [...plan.rest,week]})
  }
  return <section className="bal-panel bal-player">
    <h3>Simulerad spelare</h3>
    <div className="bal-fields">
      <label className="bal-wide">Spelarprofil
        <select value={profiles.indexOf(profile)} onChange={e=>onProfile(profiles[+e.target.value])}>
          {!profiles.includes(profile) && <option value="-1" disabled>Egen profil</option>}
          {profiles.map((p,i)=><option key={p.name} value={i}>{p.name}</option>)}
        </select>
      </label>
      <Numeric label="Mynt vid start" value={profile.coins} onChange={coins=>onProfile({...profile,coins})}/>
      <Numeric label="Poäng per vecka" value={profile.points} max={999} onChange={points=>onProfile({...profile,points})}/>
      <label>Träningsmål
        <select value={profile.goals} onChange={e=>onProfile({...profile,goals:+e.target.value})}>
          {[1,2,3].map(n=><option key={n} value={n}>{n} {n===1?'område':'områden'}</option>)}
        </select>
      </label>
      <label>Andel av varje mål
        <select value={profile.completion} onChange={e=>onProfile({...profile,completion:+e.target.value})}>
          {[0,25,50,75,100].map(n=><option key={n} value={n}>{n} %</option>)}
        </select>
      </label>
      <label className="bal-wide">Utrustning
        <select value={plan.area} onChange={e=>changeArea(e.target.value)}>
          {kits.map(k=><option key={k.key} value={k.key}>{k.name} · {k.area.name}</option>)}
        </select>
      </label>
    </div>
    <label className="bal-check"><input type="checkbox" checked={plan.save} onChange={e=>onPlan({save:e.target.checked})}/>Spara direkt till Legend</label>
    <details>
      <summary>Träning och vila <span>{plan.rest.length} {plan.rest.length===1?'vilovecka':'viloveckor'}</span></summary>
      <label>{exercise.title} · {plan.hits} av {exercise.count} träffar
        <input type="range" min="0" max={exercise.count} value={plan.hits} onChange={e=>onPlan({hits:+e.target.value})}/>
      </label>
      <label>Använd energi per vecka · {plan.use} %
        <input type="range" min="0" max="100" step="5" value={plan.use} onChange={e=>onPlan({use:+e.target.value})}/>
      </label>
      <p>Markera viloveckor. I simuleringen pausas då träning, poäng och energi från pass.</p>
      <div className="bal-weeks">
        {Array.from({length:seasonWeeks},(_,i)=>i+1).map(w=><button type="button" key={w}
          aria-label={'Vila vecka '+w} aria-pressed={plan.rest.includes(w)} onClick={()=>toggleRest(w)}>{w}</button>)}
      </div>
      <button type="button" className="bal-link" onClick={()=>onPlan({rest:[]})}>Rensa viloveckor</button>
    </details>
  </section>
}

function Rules({rules,onRules,onShow,current}){
  const base=rules===liveRules?current:rules
  const update = delta => onRules({...base,...delta})
  function edit(i,field,value){
    update({gear:base.gear.map((item,k)=>k===i?{...item,[field]:value}:item)})
  }
  return <section className="bal-panel bal-rules">
    <div className="bal-head"><h3>Testregler</h3>{!scenarios.some(([,preset])=>preset===rules) && <span>Eget test</span>}</div>
    <div className="bal-options">
      {scenarios.map(([label,r])=><button type="button" key={label} aria-pressed={r===rules}
        onClick={()=>onRules(r)}>{label}</button>)}
    </div>
    <div className="bal-matrix">
      <span>Modell</span><span>Mynt</span><span>Bonus %</span><span>Nivåkrav</span>
      {base.gear.map(({label,cost,bonus,level},i)=><React.Fragment key={label}>
        <b style={{color:tiers[i+1].color}}>{label}</b>
        <Numeric compact label={'Pris för '+label} value={cost} onChange={n=>edit(i,'cost',n)}/>
        <Numeric compact label={'Bonus i procent för '+label} value={bonus} max={100} onChange={n=>edit(i,'bonus',n)}/>
        <Numeric compact label={(rules.gainzPerLevel?'Tidigare områdesnivå för ':'Avatarnivå för ')+label} value={level} min={1} max={999} onChange={n=>edit(i,'level',n)}/>
      </React.Fragment>)}
    </div>
    <label className="bal-check"><input type="checkbox" checked={rules.tradeIn}
      onChange={e=>update({tradeIn:e.target.checked})}/>Betala bara mellanskillnaden</label>
    <p>Bonus ger extra Gainz vid träffar. {rules.gainzPerLevel?'Historiskt exempel med separata områdesnivåer.':'Din avatarnivå gäller i hela butiken.'}</p>
    <div className="bal-fields">
      <Numeric label="Mynt per nivåpoäng" value={rules.coinsPerPoint} max={20} onChange={coinsPerPoint=>update({coinsPerPoint})}/>
      <Numeric label={rules.shared?'Energi per hel vecka':'Energi per helt mål'} value={rules.energy} max={300} onChange={energy=>update({energy})}/>
      {base.levels?<Numeric label="XP per nivå från 8" min={50} value={base.levels.repeat.xp} onChange={xp=>update({levels:{...base.levels,repeat:{...base.levels.repeat,xp}}})}/>:
        <Numeric label="XP per avatarnivå" min={1} value={rules.xpPerLevel} onChange={xpPerLevel=>update({xpPerLevel})}/>}
    </div>
    <label className="bal-check"><input type="checkbox" checked={rules.shared} onChange={e=>update({shared:e.target.checked})}/>Gemensam energi för alla mål</label>
    <label className="bal-check"><input type="checkbox" checked={rules.gearXp} onChange={e=>update({gearXp:e.target.checked})}/>Låt utrustningsbonus ge XP</label>
    <button className="bal-show" type="button" onClick={onShow}>Visa säsongens utveckling ↑</button>
  </section>
}

function Timeline({runs,metric,week,onWeek}){
  const id = useId()
  const values = runs.map(run=>run.rows.map(row=>row[metric]))
  const max = Math.max(4,...values.flat())
  const unit = 10 ** Math.floor(Math.log10(max/4))
  const ceiling = Math.ceil(max/4/unit)*unit*4
  const x = w=>w/seasonWeeks*100
  const y = n=>100-n/ceiling*100
  const path = series=>'M'+series.map((n,w)=>x(w)+','+y(n)).join(' L')
  return <>
    <div className="bal-plot" role="img" aria-label={metrics[metric]+' · '+weekName(week)+'. Dagens spel '+fmt(values[0][week])+', ditt test '+fmt(values[1][week])}
      onClick={e=>{
        const rect = e.currentTarget.getBoundingClientRect()
        onWeek(Math.round((e.clientX-rect.left)/rect.width*seasonWeeks))
      }}>
      {[0,1,2,3,4].map(t=><div key={t} className="bal-gridline" style={{bottom:t*25+'%'}}><span>{fmt(ceiling*t/4)}</span></div>)}
      {runs[1].rows.filter(r=>r.rest).map(r=><i key={r.week} className="bal-rest" style={{left:x(r.week-1)+'%',width:x(1)+'%'}}/>)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#32e4ff" stopOpacity=".33"/><stop offset="1" stopColor="#32e4ff" stopOpacity=".015"/>
        </linearGradient></defs>
        <path d={path(values[1])+' L100,100 L0,100 Z'} fill={'url(#'+id+')'}/>
        <path d={path(values[1])} fill="none" stroke="var(--ice)" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
        <path d={path(values[0])} fill="none" stroke="var(--sun)" strokeDasharray="5 6" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
      </svg>
      <i className="bal-cursor" style={{left:x(week)+'%'}}/>
      {values.map((series,i)=><i key={i} className="bal-dot" style={{left:x(week)+'%',top:y(series[week])+'%',color:i?'var(--ice)':'var(--sun)'}}/>)}
    </div>
    <div className="bal-ticks">{[0,13,26,39,52].map(w=><span key={w}>{w?'v. '+w:'Start'}</span>)}</div>
    <div className="bal-scrub">
      <button type="button" disabled={!week} aria-label="Föregående vecka" onClick={()=>onWeek(week-1)}>←</button>
      <input type="range" min="0" max={seasonWeeks} value={week} aria-label="Vecka i säsongen" aria-valuetext={weekName(week)}
        onChange={e=>onWeek(+e.target.value)}/>
      <button type="button" disabled={week===seasonWeeks} aria-label="Nästa vecka" onClick={()=>onWeek(week+1)}>→</button>
    </div>
  </>
}

function Results({runs,week,metric,change,chartRef}){
  const [base,test] = runs.map(run=>run.rows[week])
  const prior = runs[1].rows[week-1]
  return <section ref={chartRef} className="bal-panel bal-results">
    <div className="bal-head"><h3>Säsongens utveckling</h3><span>{weekName(week)}</span></div>
    <div className="bal-legend"><span>Ditt test</span><span>Dagens spel</span></div>
    <div className="bal-stats" role="group" aria-label="Välj kurva">
      {Object.entries(metrics).map(([id,label])=><button type="button" key={id} onClick={()=>change({metric:id})}
        aria-pressed={metric===id} aria-label={label+(id==='energy'?' totalt intjänad':'')}>
        {label}<strong>{fmt(test[id])}</strong><small>{fmt(base[id])}</small>
      </button>)}
    </div>
    <Timeline runs={runs} week={week} metric={metric} onWeek={w=>change({week:Math.max(0,Math.min(w,seasonWeeks))})}/>
    <div className="bal-recap" aria-live="polite">
      <b>{weekName(week)} · ditt test</b>
      {test.rest ? 'Vilovecka' : !prior ? 'Startsaldo före köp '+fmt(test.coins+test.paid)+' mynt' :
        '+'+fmt(test.income)+' mynt · +'+fmt(test.earned)+' energi · +'+fmt(test.gainz-prior.gainz)+' Gainz · +'+fmt(test.xp-prior.xp)+' XP'}
      <span>{test.model} · Avatarnivå {fmt(test.level)} · {fmt(test.used)} av {fmt(test.energy)} energi använd totalt</span>
      <span>Nivåbonus hittills · {fmt(test.levelCoins)} mynt och {fmt(test.levelEnergy)} sparad energi</span>
      {runs.map(({rows},i)=>{
        const {bought,paid} = rows[week]
        const cost = paid-(rows[week-1]?.paid||0)
        return bought.length>0 && <strong key={i}>{i?'Ditt test':'Dagens spel'} · Köp av {bought.join(', ')} för {fmt(cost)} mynt</strong>
      })}
    </div>
  </section>
}

function Purchase({run,index,onWeek}){
  const item = run.purchases[index]
  if(item.skipped) return <span>Hoppas över</span>
  if(item.week!==undefined) return <button type="button" onClick={()=>onWeek(item.week)}
    aria-label={'Visa '+item.label+' · '+when(item.week)+' · '+fmt(item.price)+' mynt'}>{when(item.week)} <small>{fmt(item.price)} mynt</small></button>
  return <span>Saknas <small>{gapText(purchaseGap(run,index))}</small></span>
}

function Milestones({runs,kit,onWeek}){
  const [base,test] = runs
  return <section className="bal-panel bal-milestones">
    <div className="bal-head"><h3>Vägen till Legend</h3><span>Hela säsongen</span></div>
    <div className="bal-buys">
      <span>{kit.name}</span><span>Dagens spel</span><span>Ditt test</span>
      {test.purchases.map((item,i)=>{
        const gear = kit.items[i+1]
        return <React.Fragment key={item.label}>
          <div style={{color:gear.color}}><GearArt item={gear}/>{item.label}</div>
          {runs.map((run,j)=><div key={j}><Purchase run={run} index={i} onWeek={onWeek}/></div>)}
        </React.Fragment>
      })}
    </div>
    <p>Tryck på ett köp för att se veckan i diagrammet. Ett lägre saldo kan bero på ett tidigare köp.</p>
    <div className="bal-total">
      <div>Spenderat i testet<b>{fmt(test.end.paid)} mynt</b></div>
      <div>Bonus från utrustning<b>+{fmt(test.end.bonusTotal)} Gainz</b></div>
      <div>Skillnad mot idag<b>{test.end.gainz>=base.end.gainz?'+':'−'}{fmt(Math.abs(test.end.gainz-base.end.gainz))} Gainz</b></div>
    </div>
  </section>
}

function Comparison({plan,rules,onProfile,profile}){
  const examples = useMemo(()=>profiles.map(p=>simulateSeason(p,plan,rules)),[plan,rules])
  return <section className="bal-panel bal-comparison">
    <div className="bal-head"><h3>Jämför spelare</h3><span>Vecka {seasonWeeks} · ditt test</span></div>
    <p>Samma testregler, utrustningsval och viloveckor. Välj en av exempelprofilerna för att se hela kurvan.</p>
    <div className="bal-examples">
      {profiles.map((p,i)=>{
        const {end,purchases} = examples[i]
        return <button type="button" key={p.name} aria-pressed={profile===p} onClick={()=>onProfile(p)}>
          <b>{p.name}</b>
          <small>{fmt(p.coins)} mynt vid start · {p.points} p/vecka</small>
          <small>{p.goals} mål · {p.completion} % uppnått</small>
          <strong>Nivå {fmt(end.level)}</strong>
          <small>{fmt(end.xp)} XP · {fmt(end.gainz)} Gainz</small>
          <span>Legend <b>{when(purchases.at(-1).week)}</b></span>
        </button>
      })}
    </div>
    <details>
      <summary>Så räknar vi</summary>
      <p>Vi utgår från en ny avatar med nivå 1. Startmynten kan motsvara tidigare nivåpoäng. Poängen per aktiv vecka anges separat. Ett exempel är 20 poäng för incheckning och återkoppling under fyra dagar, 2 för planering och 5 för uppnått simmål.</p>
      <p>Varje mål ger energi i proportion till hur stor del som uppnås. Kurvan visar energi från pass. Startenergi, dagsenergi och veckobonusar kan testas separat under Energibonusar. Spelaren använder vald andel av veckans nya energi i omgångar om högst 100. Överbliven energi används inte senare i simuleringen.</p>
      <p>Med gemensam energi väger målen lika och all träning sker i valt område. Med separata mål använder övriga områden Bas. En använd energi ger en Gainz. Bonusen beror på andelen träffar och avrundas per omgång. XP är 40 % av intjänad energi plus 60 % av använd energi. Du kan även testa att ge XP för bonusen.</p>
      <p>Spelaren köper utrustning i den valda serien vid start och efter varje aktiv vecka så snart mynt och avatarnivå räcker. Köpet ger bonus från nästa pass. I dagens spel dras värdet av den bästa ägda modellen i serien av vid uppgradering. Inga tillbehör eller andra utgifter ingår.</p>
    </details>
  </section>
}

function SpecialBalance(){
  const editor=useStudioEditor('special',defaultSpecial)
  const {value,live,change,busy}=editor
  const [counts,set]=useState({start:1,under:1,kick:1,timing:1,turn:1,trial:1})
  const sum=(rules,key)=>Object.entries(counts).reduce((total,[id,n])=>total+n*rules[id][key],0)
  const [focus,chooseFocus]=useState('favorite')
  const extra=(rules,weeks=1)=>strokeBonus({},'freestyle',sum(rules,'gainz')*weeks,
    focus==='other'?0:specialtyPercent(focus,rules.favorite.bonus))
  const gainz=sum(value,'gainz')*4+extra(value,4)
  function edit(id,key,n){
    change({...value,[id]:{...value[id],[key]:n}},id+key)
  }
  return <section aria-label="Specialträning i Balansstudion">
    <StudioBar editor={editor} problem={specialError(value)}/>
    <div className="bal-special">
      <CurveLab rules={value} live={live.curve} busy={busy}
        edit={(curve,key)=>change({...value,curve},key&&'curve'+key)}/>
      <div className="bal-stack">
      <div className="bal-panel">
        <div className="bal-head"><h3>Specialsimsätt</h3><span>★ +{fmt(value.favorite.bonus)} %</span></div>
        <fieldset className="bal-fields bal-favorite" disabled={busy}>
          <Numeric label="Extra Gainz (%)" max={100} value={value.favorite.bonus} onChange={n=>edit('favorite','bonus',n)}/>
          <Numeric label="Egna byten per vecka" max={7} value={value.favorite.changes} onChange={n=>edit('favorite','changes',n)}/>
        </fieldset>
        <p>Bonusen höjer simsättets mätare. XP och energi är oförändrade. Medley ger +{fmt(specialtyPercent('medley',value.favorite.bonus))} % i varje simsätt.</p>
        <p>{value.favorite.changes?'Nya byten varje måndag kl. 00 svensk tid. Välj 0 för att stänga av egna byten.':'Bara tränare kan ändra en sparad specialitet.'} Simmaren behåller alla framsteg.</p>
      </div>
      <div className="bal-panel">
        <div className="bal-head"><h3>Pris och belöning</h3><span>Alla fyra simsätt</span></div>
        <p>Välj 1–25 energi och Gainz per pass. Antal pass per vecka gäller bara räkneexemplet.</p>
        <fieldset disabled={busy} className="bal-prices">
          <div><b>Moment</b><b>Energi</b><b>Gainz</b><b>Pass/v</b></div>
          {Object.entries(specialties).filter(([id])=>id!=='relay').map(([id,{label}])=><div key={id}>
            <span>{label}<small>+{fmt(gameXp(value[id].gainz))} XP</small></span>
            {['energy','gainz'].map(key=><Numeric key={key} compact min={1} max={25} label={label+(key==='energy'?' energi':' Gainz')}
              value={value[id][key]} onChange={n=>edit(id,key,n)}/>)}
            <Numeric compact label={label+' pass per vecka'} value={counts[id]} max={30} onChange={n=>set({...counts,[id]:n})}/>
          </div>)}
        </fieldset>
      </div>
      </div>
      <div className="bal-stack">
        <div className="bal-panel bal-cost" aria-live="polite">
          <div className="bal-head"><h3>En träningsvecka</h3><span>{Object.values(counts).reduce((a,b)=>a+b)} pass</span></div>
          <label>Räkneexempel
            <select value={focus} onChange={e=>chooseFocus(e.target.value)}>
              <option value="favorite">Träna specialsimsättet</option>
              <option value="medley">Träna ett simsätt med medley som favorit</option>
              <option value="other">Träna ett annat simsätt</option>
            </select>
          </label>
          <div className="bal-tally"><span/><b>I spelet</b><b>Ditt förslag</b>
            {['energy','gainz','xp'].map(key=><React.Fragment key={key}>
              <span>{metrics[key]}</span>
              {[live,value].map((rules,i)=><strong key={i}>{fmt(key==='xp'?gameXp(sum(rules,'gainz')):sum(rules,key))}</strong>)}
            </React.Fragment>)}
            <span>Extra i simsättet</span>
            {[live,value].map((rules,i)=><strong key={i}>+{fmt(extra(rules))}</strong>)}
          </div>
          <h3>Efter fyra veckor</h3>
          <strong>Tekniksteg {strokeLevel(gainz)} · {fmt(gainz)} Gainz</strong>
          <progress value={gainz%100} max="100"/>
          <p>En ny avatar tränar samma simsätt i alla pass. Av dessa Gainz är {fmt(extra(value,4))} bonus. Delar av en poäng sparas mellan passen. Varje 100 Gainz ger ett tekniksteg.</p>
        </div>
        <div className="bal-panel"><h3>När dras energin?</h3>
          <p>Spelaren väljer träningspass eller fri övning. Energi dras en gång vid genomfört pass. Testlopp tränar tajming. Startpriset gäller även 25 m. Lagkapp är gratis. Du ställer in belöningen under Tävlingar.</p>
          <p>Alla tävlingsklasser har samma träningsvillkor. Bara publicerade inställningar gäller för klubben.</p>
        </div>
      </div>
    </div>
  </section>
}

export default function BalanceStudio({draft,onChange}){
  const results = useRef(null)
  const [tab,selectTab]=useState('career')
  const {guard}=React.useContext(StudioContext)
  const setTab=next=>{if(next!==tab&&(guard?.current?.()??true))selectTab(next)}
  const special=tab==='special',career=tab==='career',starts=tab==='starts',turns=tab==='turns',under=tab==='under'
  const dialogue=tab==='dialogue'
  const gym=tab==='gym',competition=tab==='competition',levelTab=tab==='levels'
  const state = draft || initial
  const {profile,plan,rules,week,metric} = state
  const kit = kits.find(k=>k.key===plan.area)
  const shop=usePublished('shop')
  const levels=useLevelRules()
  const current=useMemo(()=>({...liveRules,levels,gear:!shop?liveRules.gear:liveRules.gear.map((row,i)=>({
    ...row,...shopConfig(shop.value).items[plan.area+'-'+(i+1)],
  }))}),[shop,plan.area,levels])
  const testRules=rules===liveRules?current:rules
  const runs = useMemo(()=>[current,testRules].map(r=>simulateSeason(profile,plan,r)),[profile,plan,current,testRules])
  const change = delta => onChange({...state,...delta})
  const onProfile = player => change({profile:player})
  const showResults = delta => {
    change(delta)
    results.current.scrollIntoView({block:'start'})
  }
  return <div className="bal-studio">
    <div className="bal-banner">
      <div className="bal-intro"><span>Swim Legends · {dialogue?'Tränaren och avataren':under?'Undervatten':turns?'Vändningar':starts?'Startteknik':gym?'Gymmet':levelTab?'Nivåer och belöningar':competition?'Tävlingar och dueller':career?'Simmarkarriär':special?'Träningsregler':seasonWeeks+' veckor'}</span>
        <h2>Balansstudion 3.0</h2>
        <p>{dialogue?'Välj hur tränaren och avataren pratar. Skriv egna repliker eller granska förslag från AI. Enbart publicerade repliker visas för simmarna.':under?'Jämför kickarna och farten in i första armtaget i två synkroniserade 3D-vyer.':turns?'Följ volt eller tvåhandsvändning i 3D. Testa hur teknik och träning påverkar rotationen, fotkontakten och glidet ut från väggen.':starts?'Prova olika startnivåer i 3D. Justera pallstartens bensvep, ryggstartens båge och ingång samt målvinkel och grön zon för båda starterna.':gym?'Justera viktsteg, styrkeutveckling, simulering och tajming. Jämför med dagens spel innan du publicerar för klubben.':levelTab?'Ställ in karriärens klasser, grundfart, seniorkval och nivåbonusar. Prova dina ändringar innan du publicerar.':competition?'Alla starter är gratis. Välj hur många starter som ger belöning och prova utfallet för touren, dueller och lagkapper.':career?'Två simmare får samma träningsmängd. Byt gren och se hur fart och uthållighet påverkar deras tider över flera säsonger.':special?'Prova hur energin räcker och hur snabbt ett simsätt utvecklas. Publicera när klubben är redo.':'Jämför dagens spel med egna regler. Säsongstestet använder fiktiva spelare och påverkar inga spelkonton.'}</p>
      </div>
      {tab==='season'&&<Headline kit={kit} runs={runs}/>}
    </div>
    <div className="bal-tabs" role="group" aria-label="Välj balansverktyg">
      <button type="button" aria-pressed={career} onClick={()=>setTab('career')}>Karriär</button>
      <button type="button" aria-pressed={tab==='season'} onClick={()=>setTab('season')}>Säsongstest</button>
      <button type="button" aria-pressed={levelTab} onClick={()=>setTab('levels')}>Nivåer & bonusar</button>
      <button type="button" aria-pressed={special} onClick={()=>setTab('special')}>Specialträning</button>
      <button type="button" aria-pressed={competition} onClick={()=>setTab('competition')}>Tävlingar</button>
      <button type="button" aria-pressed={gym} onClick={()=>setTab('gym')}>Gymmet</button>
      <button type="button" aria-pressed={starts} onClick={()=>setTab('starts')}>Starter</button>
      <button type="button" aria-pressed={turns} onClick={()=>setTab('turns')}>Vändningar</button>
      <button type="button" aria-pressed={under} onClick={()=>setTab('under')}>Undervatten</button>
      <button type="button" aria-pressed={dialogue} onClick={()=>setTab('dialogue')}>Repliker</button>
    </div>
    {dialogue&&<DialogueStudio/>}
    {starts&&<StartLab/>}
    {turns&&<TurnLab/>}
    {under&&<UnderwaterLab/>}
    {gym&&<GymLab Numeric={Numeric}/>}
    {levelTab&&<LevelLab Numeric={Numeric}/>}
    {special&&<SpecialBalance/>}
    {competition&&<CompetitionLab Numeric={Numeric}/>}
    {career&&<CareerLab settings={state.career} onChange={career=>change({career})}/>}
    {tab==='season'&&<>
    <div className="bal-layout">
      <div className="bal-stack">
        <Player profile={profile} plan={plan} onProfile={onProfile} onPlan={delta=>change({plan:{...plan,...delta}})}/>
        <Rules rules={rules} current={current} onRules={next=>change({rules:next})} onShow={()=>showResults({week:seasonWeeks})}/>
      </div>
      <div className="bal-stack">
        <Results chartRef={results} runs={runs} week={week} metric={metric} change={change}/>
        <Milestones runs={runs} kit={kit} onWeek={w=>showResults({week:w,metric:'coins'})}/>
      </div>
      <Comparison profile={profile} plan={plan} rules={testRules} onProfile={p=>showResults({profile:p})}/>
    </div>
    <div className="bal-foot">
      Säsongstestet finns kvar så länge du har Swim Legends öppet.
      <button type="button" onClick={()=>onChange(state.career?{...initial,career:state.career}:null)}>↺ Återställ säsongstest</button>
    </div>
    </>}
  </div>
}
