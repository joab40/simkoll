import StrokeIcon from './legends-stroke-icon.jsx'
import { stageNames } from '../shared/legends-levels.js'
import { salonCuts } from '../shared/legends-hair.js'
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import RealGoals,{ demoGoals,GoalsLink } from './legends-real-goals.jsx'
import { goalCap,goalLens,huntCaps,avatarOrder, avatarCategory, playerCategory, relayTeam, favoriteStrokes, nicknameForPlayer, options, personalDetails, presets, strokeName, validPlayerModel } from '../shared/legends-player.js'
import { HuntLink } from './legends-hunt.jsx'
import { Cap, face, Item, LegendsLogo, loadTeam, palettes, Sprite } from './legends-wardrobe.jsx'
import { wearsJammers } from './legends-graphics/index.js'
import { GoggleIcon } from './legends-goggle-icon.jsx'
import { LookStudio } from './legends-salon.jsx'
import { BodyControls } from './legends-appearance.jsx'
import { needsMotionPreview } from './legends-graphics/leo/render.js'
import { DesignPanel, Icon, StarterKits } from './legends-design.jsx'
import { GameMotionControls, PortraitControls, Studio, StudioFigure } from './legends-studio-figures.jsx'
import { product, trainingTurnBonus } from '../shared/legends-shop.js'
import { suitLife } from '../shared/legends-tech-suits.js'
import { collarGoggles, kitChoice, selectKit, wearable } from '../shared/legends-outfit.js'
import Partners from './legends-partners.jsx'
import LegendsRelay, { clearOldRelayProgress } from './legends-relay.jsx'
import { favoriteBonus, medleyPracticeBonus, relayTime } from './legends-relay.js'
import './legends-career.css'
import MyProgress, { useCareerProgress } from './legends-progress.jsx'
import { Journey } from './legends-journey.jsx'
import HomeOverview from './legends-home.jsx'
import NewsStrip from './legends-news-strip.jsx'
import { ClubBadge,ClubPicker } from './legends-swim-clubs.jsx'
import { capName } from './legends-graphics/caps.js'
import { refreshMs, screens } from '../shared/legends-monitor.js'
import { usePublished } from './legends-studio-context.js'
import { tourDay, tourHeadline, calendarPhase, shortDate } from '../shared/legends-tour-season.js'
import { meetById, programme } from '../shared/legends-tour.js'
import { eventLabel, eventCode } from '../shared/legends-km-engine.js'
import { sprintTraining,trainingView } from '../shared/legends-training.js'
import { firstStartKey,recordSprint } from '../shared/legends-practice.js'
import { demoLevels, demoPlayerKey, readDemoTraining, demoTraining, storeDemoTraining, demoWeek,demoPoints } from './legends-demo.js'
import { deferredPanel } from './deferred-panel.jsx'

import { classLabel,figureLabel,specialRules,specialtyPercent } from '../shared/legends-special.js'
import { swimmerTips } from './legends-tips.js'
import { ambitionTip } from '../shared/legends-forecast.js'
import { EnergyClock,Speech } from './legends-speech.jsx'
import { raceWeek } from '../shared/legends-competition.js'
import { useSpecialSession } from './legends-special-session.js'
import { useChallenges } from './legends-challenge-state.js'
import './legends-special.css'
const SpecialTraining=deferredPanel(()=>import('./legends-special.jsx'),'Öppnar specialträningen…')
const TrainingCenter=deferredPanel(()=>import('./legends-training.jsx'),'Öppnar träningen…')
const ClubRoom=deferredPanel(()=>import('./legends-club.jsx'),'Hämtar Klubbrummet…')
const Trials=deferredPanel(()=>import('./legends-trials.jsx'),'Öppnar Mina PB…')
const SwimReplay=deferredPanel(()=>import('./legends-swim-replay.jsx'),'Öppnar Passreplay…')
const World=deferredPanel(()=>import('./legends-world.jsx'),'På väg till Himlabadet…')
const entry={open:false,place:'quay',light:'auto'}
const clothingPanels=['clothes','club','caps','swimwear']

const steps = ['Vem är du?', 'Ditt utseende', 'Din stil', 'Din simprofil', 'Ditt favoritsimsätt']
const profiles = [
  ['Allround', 'Jag vill prova alla distanser.', 'water'],
  ['Sprinter', 'Jag gillar fart och snabba starter.', 'bolt'],
  ['Distans', 'Jag vill hålla tempot hela vägen.', 'clock'],
  ['Tekniker', 'Jag vill finslipa varje vändning.', 'target'],
]
const paths = {
  map:'M2 5l6-3 8 3 6-3v17l-6 3-8-3-6 3zM8 2v17M16 5v17',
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
    <div key={i}><Sprite model={model} view="team" />{names && <b>{names[i]}</b>}</div>)}</div>
}

function Athlete({ model, name, children, gainz, development, view='stage', onView, resting=false, speech, news }) {
  const portrait=view==='look'||view==='face'
  const [mood,setMood]=useState('idle')
  const preview=useMemo(()=>view==='look'?{...model,cap:0,goggles:0}:model,[view,model])
  return <div className="sc-athlete">
    {news}
    {speech}
    {portrait||view==='motion'||(view==='stage' && (development||resting))?<Studio visible={portrait||view==='motion'||!onView} animated gainz={gainz} development={development}
      mood={portrait?mood:undefined} resting={portrait?mood==='rest':resting}>
      <div className="sc-stage" data-view={portrait?'face':view}>
        <StudioFigure model={preview} view={portrait?'face':'stage'} animated/>
        {portrait&&<PortraitControls/>}
      </div>
      {portrait&&<div className="sal-moods" role="group" aria-label="Prova uttryck">
        {Object.entries({idle:'Lugn',focus:'Start',win:'PB',rest:'Vila'}).map(([key,title])=>
          <button type="button" key={key} aria-pressed={mood===key} onClick={()=>setMood(key)}>{title}</button>)}
      </div>}
      {view==='motion' && <GameMotionControls model={model}/>}
    </Studio>:<div className="sc-stage" data-view={view}><Sprite model={model} view={view}/></div>}
    {onView && <div role="group" aria-label="Visa avatar" className="kit-view">
      {Object.entries({stage:'Helfigur',face:'Porträtt',motion:'I rörelse'}).map(([id,title])=>
        <button type="button" key={id} aria-pressed={view===id||portrait&&id==='face'} onClick={()=>onView(id==='face'&&portrait?view:id)}>{title}</button>)}
    </div>}
    <div className="sc-id"><b>{name || options.avatar[model.avatar]}</b>{children}
      {resting&&<span className="sc-rest"><SymbolIcon name="bolt"/>Vilar · 0 energi</span>}
    </div>
  </div>
}

function Choices({ label, field, model, change, crop, keepCap=false }) {
  const current=kitChoice(model,field)
  const palette = palettes[field]
  const uncover = field === 'hairColor' && !keepCap
  const thumb = field === 'cap' || field === 'goggles'
  const names = field === 'cap' ? options.cap.map((_,i)=>capName(i,model.swimClub)) :
    field === 'position' && collarGoggles(model) ? ['Runt halsen', 'Över ögonen'] : options[field]
  return <div className="sc-options" role="group" aria-label={label}>
    <div>{label} <small>{names[current]??'Egen'}</small></div>
    <div className={palette ? 'sc-paint' : thumb ? 'sc-kit' : crop ? 'sc-portraits' : 'sc-list'}>
      {names.map((name,i) => {
        if((field==='cap'&&(i===goalCap||huntCaps.includes(i)))||(field==='goggles'&&i===goalLens))return null
        const color = palette?.[i]
        const next = selectKit(model,{[field]:i, ...(uncover && { cap:0 })})
        return <button key={i} type="button" aria-pressed={current === i}
          onClick={() => change(next)} title={name} aria-label={name}>
          {color ? <i style={{ backgroundColor:Array.isArray(color) ? color[1] : color }} /> :
            field === 'cap' && i ? <Cap id={i} club={model.swimClub}/> :
            field === 'goggles' && i ? <GoggleIcon id={i}/> :
            crop === face ? <><Sprite model={next} crop={face}/>{name}</> :
            crop ? <><Studio visible animated><StudioFigure model={next} crop={crop}/></Studio>{name}</> : name}
        </button>
      })}
    </div>
  </div>
}

function Outfit({ model, change, bag, openSwimwear }) {
  const sections = ['Dräkt','Mössa','Glasögon',...(bag ? ['Redskap'] : [])]
  const [section, setSection] = useState(0)
  const choices = { model, change }
  return <>
    <div className="sc-sections" role="group" aria-label="Utrustning">
      {sections.map((name,i) => <button key={name} type="button" aria-pressed={section === i} onClick={() => setSection(i)}>{name}</button>)}
    </div>
    {section === 0 && <>
      <button type="button" className="sc-quiet" onClick={openSwimwear}>Välj badkläder i Avatarstudion →</button>
      {bag && <Choices {...choices} label="Dräktprofil" field="raceSuit" />}
    </>}
    {section === 1 && <Choices {...choices} label="Badmössa" field="cap" />}
    {section === 2 && <>
      <Choices {...choices} label="Simglasögon" field="goggles" />
      {model.goggles > 0 && <Choices {...choices} label="Placering" field="position" />}
    </>}
    {section === 3 && <>
      <PoolTools model={model} change={change}/>
    </>}
  </>
}

function PoolTools({model,change}){
  const choices={model,change}
  return <>
    <div className="sc-tools">{[
      ['board',16,'Platta'], ['fins',12,'Fenor'], ['buoy',17,'Dolme'], ['paddles',18,'Paddlar'],
      ['resistance',19,'Fallskärm'], ['resistance',20,'Gummiband',2], ['watch',15,'Klocka'],
    ].map(([field,index,label,value=1]) => <button key={label} type="button" aria-pressed={model[field] === value}
      onClick={() => change({...model,[field]:model[field] === value ? 0 : value})}>
      <Item index={index} />{field==='fins'?(model.fins?'Ta av fenorna':'Ta på fenorna'):label}
    </button>)}</div>
    {model.board > 0 && <Choices {...choices} label="Plattans färg" field="boardColor" />}
    {model.fins > 0 && <Choices {...choices} label="Fenornas färg" field="finColor" />}
    {model.buoy > 0 && <Choices {...choices} label="Dolmens färg" field="buoyColor" />}
  </>
}

function FavoritePicker({ model, change, locked }) {
  const favorite = model.favoriteStroke
  const {bonus,changes}=specialRules(usePublished('special')?.value).favorite
  return <>
    <div className="spec-class"><strong>Tävlingsklass <span>{classLabel(playerCategory(model))}{!model.favoriteStroke&&' · Ungdom'}</span></strong></div>
    <p>{locked?'Ditt specialsimsätt är sparat. ':'Välj ditt specialsimsätt. '}
      {changes?'Du kan byta '+(changes===1?'en gång':changes+' gånger')+' i veckan under Specialträning.':'Din tränare kan hjälpa dig att byta.'}</p>
    <div className="sc-strokes" role="group" aria-label="Favoritsimsätt">
      {(locked?[favorite]:favoriteStrokes).map(id => <button type="button" key={id} disabled={!!locked} aria-pressed={favorite === id}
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
        {bonus>0&&<p>{favorite==='medley'?'+'+specialtyPercent(favorite,bonus).toLocaleString('sv-SE')+' % Gainz i varje simsätt.':'+'+bonus+' % Gainz i ditt specialsimsätt.'}</p>}
      </div>
    </div>
  </>
}

function Creator({ progress, step, created, locked, team, draft, setDraft, bag, onView, shopLink, demo, initialPart, openSwimwear }) {
  const { model, nickname } = draft
  const change = next => {
    if(created && next.avatar!==model.avatar)return
    if(needsMotionPreview(model,next) && !(shopLink && (model.suit!==next.suit||model.raceSuit!==next.raceSuit)))onView('motion')
    else if(next.size!==model.size)onView(view=>view==='face'?'stage':view)
    setDraft({ ...draft, model:next })
  }
  const choose = i => {
    if (created || model.avatar === i) return
    onView('stage')
    const autoName = !nickname || nickname === options.avatar[model.avatar]
    const next = { ...team.members[i], style:model.style, fins:model.fins, finColor:model.finColor }
    Object.assign(next,personalDetails(model))
    if(model.outfits)next.outfits=model.outfits
    if(model.design)next.design=model.design
    next.raceClass=avatarCategory(i)
    if (model.favoriteStroke) next.favoriteStroke = model.favoriteStroke
    setDraft({ ...draft, nickname:autoName ? options.avatar[i] : nickname, model:next })
  }
  function shuffle() {
    const cuts=salonCuts(presets[model.avatar].hair)
    const next = { ...model, cap:0, hair:cuts[Math.floor(Math.random()*cuts.length)] }
    for (const field of ['build','hairColor','eyes','skin']) {
      next[field] = Math.floor(Math.random()*options[field].length)
    }
    change(next)
  }
  if (bag) return <Outfit bag openSwimwear={openSwimwear} model={model} change={change} />
  if (step === 0) return <>
    {created?<p><b>{options.avatar[model.avatar]}</b> är din grundfigur. Du kan ändra smeknamn, utseende och kläder.</p>:<>
      <p>Välj din grundfigur. När du skapar simmaren låses valet. Du kan fortfarande ändra utseende och kläder.</p>
      <div className="sc-bases" role="group" aria-label="Grundfigur">
        {avatarOrder.map(i => <button type="button" key={i} onClick={() => choose(i)} aria-pressed={model.avatar === i}>
          <Sprite model={team.members[i]} crop={face} />{options.avatar[i]}<small>{figureLabel(avatarCategory(i))}</small>
        </button>)}
      </div>
      <span className="sc-base-kit" aria-live="polite">
        {options.avatar[model.avatar]} · {figureLabel(avatarCategory(model.avatar))} · {wearsJammers(model)?'Badbyxor':'Baddräkt'}
      </span>
    </>}
    <label className="sc-name">Smeknamn
      <input value={nickname} maxLength={16} autoComplete="off" spellCheck={false}
        onChange={event => setDraft({...draft,nickname:event.target.value})} onFocus={event => event.target.select()} />
    </label>
    {nicknameForPlayer(nickname) ? <p>Använd gärna ett påhittat namn.</p> :
      <p role="alert">Börja med en bokstav eller siffra. Använd högst 16 tecken utan emojis.</p>}
    <ClubPicker model={model} change={change}/>
  </>
  if (step === 2 && !shopLink) return <StarterKits model={model} update={change} />
  if (step===1||step===2) return <>
    <LookStudio model={model} change={change} onView={onView} initialPart={clothingPanels.includes(initialPart)?'clothes':initialPart} mode={shopLink?'studio':draft.revision?'edit':'create'}
      bases={shopLink && demo && (apply=>
        <details className="sal-load"><summary>Tränartest</summary>
          <button className="sc-quiet" type="button" onClick={()=>apply({
            ...team.members[model.avatar],style:model.style,
            ...(model.swimClub && {swimClub:model.swimClub}),
            ...(model.raceClass && {raceClass:model.raceClass}),
            ...(model.favoriteStroke && {favoriteStroke:model.favoriteStroke}),
            ...(model.outfits && {outfits:model.outfits}),
          })}>Hämta {options.avatar[model.avatar]} från tränarens Avatarstudio</button></details>)}
      body={apply=><>
        <Choices label="Avatarstorlek" field="size" model={model} change={apply} />
        <Choices label="Kroppsform" field="build" model={model} change={apply} />
        <BodyControls model={model} change={apply}/>
      </>}
      clothes={shopLink && (apply=><DesignPanel showSwimwear={initialPart==='swimwear'} turnBonus={draft.turnBonus} techStats={draft.techStats} expandClub={initialPart==='club'} showCaps={initialPart==='caps'} levels={progress.levels} careerLevel={Math.max(progress.now?.level||1,progress.data?.balances?.levelRewards?.through||1)} goalCount={draft.goalCount} unlockedCaps={draft.huntCaps} model={model} update={apply} onView={onView} collection={draft.collection||[]}
        tools={update=><details className="kit-tools"><summary>Redskap ur Simväskan</summary>
          <PoolTools model={model} change={update}/></details>} shopLink={shopLink}/>)}/>
    {step===1&&<button className="sc-quiet" type="button" onClick={shuffle}><SymbolIcon name="shuffle" /> Slumpa utseende</button>}
  </>
  if (step === steps.length - 1) return <FavoritePicker locked={locked} model={model} change={change} />
  return <>
    <p>Vilken typ av simmare gillar du att vara? Det är din träning som avgör vilka lopp du blir bäst på.</p>
    <div className="sc-profiles" role="group" aria-label="Simprofil">
      {profiles.map(([name,desc,icon],i) => <button type="button" key={name} aria-pressed={model.style === i}
        onClick={() => change({...model,style:i})}>
        <SymbolIcon name={icon} /><span>{name}<small>{desc}</small></span>
      </button>)}
    </div>
    {!locked && <p>I nästa steg väljer du ditt favoritsimsätt.</p>}
  </>
}

function TourLinks({data,go}){
  const config=usePublished('tour')?.value
  const meet=meetById(data?.meetId)
  const phase=meet&&calendarPhase(meet,data.today,config)
  const days=meet&&(Date.parse(phase.first)-Date.parse(data.today))/86400000
  const plan=meet&&programme(meet).filter(e=>data.planned.includes(eventCode(e))).map(eventLabel)
  return <div className="sc-tour-home">
    <button type="button" className="lp-open sc-club-link sc-tour-link" onClick={()=>go('tour')}>
      <SymbolIcon name="clock"/><span>Tävlingskalender
        <small>{meet?<>{meet.name} <time dateTime={meet.start}>· {shortDate(meet.start)}</time></>:'Sverigetouren · Alla tävlingar'}</small>
        {meet&&<small>{phase.canRace?'Öppet t.o.m. '+shortDate(phase.closes):phase.canPlan?(days===1?'Start i morgon':'Start om '+days+' dagar'):'Anmälan '+shortDate(phase.opens)}
          {plan.length?' · '+plan.join(', '):''}</small>}</span><b>→</b>
    </button>
    <button type="button" className="lp-open sc-club-link" onClick={()=>go('tour',{panel:'medals'})}>
      <SymbolIcon name="trophy"/><span>Mitt prisskåp
        <small>{data?.races?data.medals.map((n,i)=><b key={i}>{n} {['guld','silver','brons'][i]} </b>):'Karriär och säsongsmål'}</small>
      </span><b>→</b>
    </button>
  </div>
}

function HomeMenu({ news,player, go, edit, progress, headline,duelCount,explore,trainingRules,changeFins,busy,problemBox }) {
  const { model, nickname, firstStart, firstRelay } = player
  const [woreFins]=useState(!!model.fins)
  const completed = Number(!!firstStart) + Number(!!firstRelay)
  const [style,,symbol] = profiles[model.style]
  const energy=progress.data?.balances?.energy
  const {start,trial}=trainingRules
  const tips=swimmerTips({model,energy,firstStart,firstRelay,duelCount,dailyRate:progress.daily,
    advice:ambitionTip({model,energy,data:progress.data?.now,config:progress.data?.specialPrices||trainingRules,
      levels:progress.levels,stage:progress.now?.stage,records:usePublished('records')?.value}),
    costs:{start:start.energy,trial:trial.energy}})
  return <div className="sc-home">
    <Athlete news={news} model={model} name={nickname} development={progress.display} resting={energy===0}
      speech={energy!=null&&<Speech key={[energy,duelCount].join('/')} tips={tips} choose={tip=>tip.screen==='studio'?edit('studio'):go(tip.screen,tip.options)}/>}>
      <small>{classLabel(playerCategory(model))}{progress.now&&' · '+stageNames[progress.now.stage]}</small>
      {(woreFins || !!model.fins) && <button type="button" className="sc-fin-toggle" disabled={busy}
        onClick={changeFins}>{busy?'Sparar…':model.fins?'Ta av fenorna':'Ta på fenorna igen'}</button>}
      {problemBox}
      <ClubBadge model={model} edit={()=>edit('club')}/>
      <div className="sc-specialties">
        <span><SymbolIcon name={symbol} />{style}</span>
        {model.favoriteStroke ? <button type="button" className="sc-favorite" onClick={()=>go('special',{changeFavorite:true})}
          aria-label={'Specialsimsätt · '+strokeName(model.favoriteStroke)}><i aria-hidden="true">★</i>{strokeName(model.favoriteStroke)} <SymbolIcon name="edit" /></button> :
          <button type="button" className="sc-favorite" onClick={() => edit(false, steps.length - 1)}>
            Välj favoritsimsätt <SymbolIcon name="edit" />
          </button>}
      </div>
      {progress.now&&!style.startsWith(progress.now.profile.label)&&<small>Träningsprofil · {progress.now.profile.label}</small>}
      <EnergyClock daily={progress.daily}/>
    </Athlete>
    <div className="sc-dashboard">
      <button type="button" className="sc-explore" onClick={explore}>
        <SymbolIcon name="map"/>Utforska Himlabadet <span aria-hidden="true">→</span>
      </button>
      <div className="sc-shortcuts">
        <div className="gear-links">
          <button className="kit-open" type="button" onClick={()=>edit('studio')}>
            <SymbolIcon name="edit"/>Avatarstudio
          </button>
          <button className="kit-open" type="button" onClick={()=>edit('clothes')}>
            <Icon name="shirt"/>Byt kläder
          </button>
        </div>
        <div className="gear-links">
          <button type="button" className="tc-enter" aria-label="Träningscenter" onClick={()=>go('center')}>
            <SymbolIcon name="bolt"/> <b>Träna</b><strong>Träningscenter</strong>
          </button>
          <button type="button" className="tc-enter gear-enter" aria-label="Simbutiken" onClick={()=>go('shop')}>
            <SymbolIcon name="store"/> <b>Shoppen</b><strong>Simbutiken</strong>
          </button>
        </div>
      </div>
      <HuntLink event={progress.data?.hunt} day={progress.day} open={()=>go('academy',{mode:'hunt'})}/>
      <button className="lp-open sc-club-link" type="button" onClick={()=>go('club',{panel:'news'})}>
        <SymbolIcon name="team"/><span>Klubbrummet<small>Klubb News, veckans lagkapp och KM</small></span><b>→</b>
      </button>
      {!!duelCount&&<button type="button" className="lp-open sc-club-link dc-shortcut" onClick={()=>go('trial',{panel:'challenges'})}>
        <SymbolIcon name="bolt"/><span>Kompisdueller<small>{duelCount} {duelCount===1?'oläst':'olästa'} · Visa utmaningar och resultat</small></span><b>→</b>
      </button>}
      <button type="button" className="lp-open sc-club-link" onClick={()=>go('club',{panel:'cup'})}>
        <SymbolIcon name="team"/><span>Norrlandscupen<small>4 × 100 m · Mitt lag och topplista</small></span><b>→</b>
      </button>
      {completed===2?<button type="button" className="lp-open sc-club-link" onClick={()=>go('relay')}>
        <SymbolIcon name="team"/><span>Övningslopp · 4 × 25 m<small>Träna på egen hand utanför cupen</small></span><b>→</b>
      </button>:<div className="sc-panel sc-mission">
        <div className="sc-caption">Ditt nästa uppdrag <span>{completed} / 2</span></div>
        <div className="sc-meter"><i style={{width:completed*50+'%'}} /></div>
        <h2>{!firstStart ? 'Din första start' : 'Din första lagkapp'}</h2>
        <p>{!firstStart ? 'Tajma starten och simma 25 meter i din egen bana.' :
          'Öva på första sträckan i 4 × 25 m utanför cupen.'}</p>
        <button type="button" className="sc-primary" onClick={() => go(!firstStart ? 'start' : 'relay')}>
          {!firstStart ? 'Börja träna' : 'Kör lagkapp'} <span>→</span>
        </button>
      </div>}
      <button type="button" className="lp-open sc-club-link spec-shortcut" onClick={()=>go('special')}>
        <SymbolIcon name="target"/><span>Specialträning<small>Mina simsätt, min specialitet och mina tidsmål</small></span><b>→</b>
      </button>
      <button type="button" className="tc-enter sa-enter" onClick={()=>go('academy')}>
        <SymbolIcon name="target"/> Startakademin <span>→</span>
      </button>
      <GoalsLink goals={progress.data?.goals} onClick={()=>go('goals')}/>
      <TourLinks data={headline||progress.data?.tour} go={go}/>
      <div className="gear-links pb-links">
        <button type="button" className="tc-enter" onClick={()=>go('trial')}><SymbolIcon name="clock"/>Testlopp</button>
        <button type="button" className="tc-enter" onClick={()=>go('records')}><SymbolIcon name="trophy"/>Mina PB</button>
      </div>
      <button type="button" className="lp-open sc-club-link" onClick={()=>go('replay')}>
        <SymbolIcon name="water"/><span>Passreplay 3D<small>Öppna ett simpass från Garmin eller prova ett exempel</small></span><b>→</b>
      </button>
      <div className="sc-nav">
        {[['Starter','clock','start'], ['Simväskan','bag','bag'], ['Mina starter','trophy','calendar'], ['Övningslag','team','team']].map(([label,icon,to]) =>
          <button type="button" key={to} onClick={() => to === 'bag' ? edit(true) : go(to)}>
            <SymbolIcon name={icon} />{label}
          </button>)}
      </div>
      <button type="button" className="sc-quiet" onClick={()=>go('welcome')}>Så spelar du Swim Legends →</button>
      <button type="button" className="sc-quiet" onClick={() => edit(false)}><SymbolIcon name="edit" /> Ändra min simmare</button>
    </div>
  </div>
}

function previewPlayer(key) {
  try {
    const saved = key && JSON.parse(localStorage.getItem(key))
    if(!validPlayerModel(saved?.model) || !nicknameForPlayer(saved.nickname))return null
    const state=readDemoTraining(key+'-training')?.state
    return {...saved,gainz:state?.gainz,techStats:state?.techStats,turnBonus:trainingTurnBonus(state?.extras?.turn,state?.owned),collection:(state?.owned??[]).filter(id=>wearable(product(id)))}
  } catch { return null }
}

function useClubActivity(save,player,screen){
  const api=useRef(save)
  const enabled=!!(save&&player?.live)
  const gameId=player?.gameId
  useEffect(()=>{api.current=save},[save])
  useEffect(()=>{
    if(!enabled||!Object.hasOwn(screens,screen))return
    const update=()=>{
      if(!document.hidden)api.current({action:'club-pulse',gameId,screen}).catch(()=>{})
    }
    const delay=setTimeout(update,650)
    const timer=setInterval(update,refreshMs)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      clearTimeout(delay)
      clearInterval(timer)
      document.removeEventListener('visibilitychange',update)
    }
  },[enabled,gameId,screen])
}

export default function LegendsCareer({ accountId, initialDay, initialMeet, initialPlayer, initialDuel, initialTip, duelLink, save, closeGuard, onRevoked, feedbackScreen }) {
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
  const [screen,setScreen] = useState(player ? initialDuel?'trial':demo&&initialMeet?'tour':initialTip?.screen||'home' : 'splash')
  const [lesson,setLesson]=useState(initialDuel?{panel:'challenges',duel:initialDuel}:initialTip?.options??null)
  // A push opened mid-race waits for the swimmer to return to the hall.
  const openedLink=useRef(null)
  useEffect(()=>{
    if(!duelLink||openedLink.current===duelLink||screen!=='home')return
    openedLink.current=duelLink
    go('trial',{panel:'challenges',duel:duelLink.duel})
  },[duelLink,screen])
  const [inRace,reportRace]=useState(false)
  const [world,setWorld]=useState(entry)
  const onMap=world.open && screen==='home'
  useEffect(() => {
    if (feedbackScreen) feedbackScreen.current = inRace ? 'racing' : onMap ? 'world' : screen === 'center' && lesson?.gym ? 'gym' : screen
  }, [feedbackScreen, inRace, onMap, screen, lesson?.gym])
  const box=useChallenges(player,save,inRace?'racing':onMap?'world':screen,onRevoked)
  useClubActivity(save,player,inRace?'racing':screen)
  const demoMemory=useRef(null)
  const progress=useCareerProgress({screen,player,recordId,demo,demoKey,demoMemory,save,onRevoked,inRace})
  const lastRewards=useRef(null)
  const demoRecords=useRef(null)
  const trainingRules=specialRules(usePublished('special')?.value)
  const [demoDay,simulate]=useState(initialDay||tourDay)
  const tourConfig=usePublished('tour')?.value
  const localBook=demo&&['home','relay'].includes(screen)&&(demoRecords.current||readDemoTraining(demoKey&&demoKey+'-records'))
  const session=useSpecialSession({player,save:demo?null:saveGame,demoKey,demoMemory,onProgress:updateProgress,rules:trainingRules,
    raceClass:player&&playerCategory(player.model),tour:tourConfig,raceDay:demoDay,ledger:localBook?.ledger||{}})
  const relayWeek=demo&&screen==='relay'?raceWeek(localBook?.ledger,demoDay,tourConfig,
    demoTraining(demoKey&&demoKey+'-training',demoMemory).state.socialStarts):progress.data?.raceWeek
  const [draft,setDraft] = useState(screen==='studio'?player:null)
  const [step,setStep] = useState(screen==='studio'?2:0)
  const [busy,setBusy] = useState(false)
  const [problem,setProblem] = useState(null)
  const [outdoors,setOutdoors] = useState(Boolean(team.pool))
  // The map is an optional home view. Returning from a workout keeps the
  // last doorway and light without adding anything to a swimmer's save.
  const homeLabel=world.open?'Himlabadet':'Simhallen'
  const frame = useRef(null)
  const trainingGuard = useRef(null)
  const lock = useRef(false)
  const [view,setView]=useState(screen==='studio'&&!clothingPanels.includes(lesson?.panel)?'look':'stage')
  const studio=screen==='studio'
  const editing = screen === 'create' || screen === 'bag' || studio
  const race = screen === 'start' || screen === 'relay'
  const bag = screen === 'bag'
  const model = player?.model
  // Rendering only. Never include growth on the editable or persisted model.
  const growth=progress.display?.growth
  const playingModel=useMemo(()=>model && growth?{...model,careerGrowth:growth}:model,[model,growth])
  const [mates,chooseMates]=useState([null,null,null])
  const members = model ? relayTeam(team.members,model).map((m,i)=>{
    const p=mates[i-1]
    return p?{...p.model,...(progress.show&&p.growth&&{careerGrowth:p.growth})}:m
  }) : avatarOrder.map(i => ({...team.members[i],fins:0}))
  const names = members.map((member,i) => i === 0 && player ? player.nickname : mates[i-1]?.nickname??options.avatar[member.avatar])
  const dirty = editing && draft && (draft.nickname !== player?.nickname || draft.model !== player?.model)
  const ready = studio || bag || step === steps.length-1
  const canSubmit = editing && !busy && nicknameForPlayer(draft.nickname) && (bag || studio || !ready || favoriteStrokes.includes(draft.model.favoriteStroke))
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
  },[screen,step,onMap])
  function go(to,practice=null) {
    setProblem(null)
    if(to!=='relay'&&to!=='team'&&!practice?.fromTeam&&mates.some(Boolean))chooseMates([null,null,null])
    setLesson(practice)
    setScreen(to)
  }
  function teamVisibility(event){
    go('club',{sharing:true,fromTeam:screen,event})
  }
  function edit(gear=false, startStep=0) {
    const selected = team.members[team.avatar]
    setDraft(player ? {...player,goalCount:demo?demoGoals.count:progress.data?.goals?.count??player.goalCount} : {nickname:options.avatar[team.avatar],model:{...selected,fins:0,raceClass:avatarCategory(selected.avatar)}})
    const openClothes=clothingPanels.includes(gear)
    const openStudio=gear==='studio'||openClothes
    setStep(openStudio?2:startStep)
    setView(gear==='studio'||startStep===1?'look':'stage')
    go(openStudio?'studio':gear?'bag':'create',openClothes?{panel:gear}:null)
  }
  function cancel() {
    if (!dirty || window.confirm('Avbryt utan att spara ändringarna?')) go(player ? 'home' : 'splash')
  }

  // A free test can use compression without returning a new training balance.
  function showSuitWear({id,left}){
    setPlayer(p=>({...p,techStats:{...p.techStats,[id]:{...p.techStats?.[id],used:suitLife-left}}}))
  }
  function updateProgress(data){
    const collection=data.center.owned.filter(id=>wearable(product(id)))
    const next={...player,...data.outfit,collection,techStats:data.center.techStats,turnBonus:data.center.extras?.turn,gainz:data.center.gainz,huntCaps:data.center.huntCaps??player.huntCaps,...(data.result?.part==='relay'&&{firstRelay:true})}
    setPlayer(next)
    progress.played(data.center)
    if(demoKey){
      try{ localStorage.setItem(demoKey,JSON.stringify(next)) }
      catch{ setTemporaryDemo(true) }
    }
  }

  function saveGame(body) {
    return save({ ...body, gameId:player?.gameId })
  }

  function showPractice(practice) {
    go('records',{practice})
  }
  function trainPractice(practice) {
    if(practice.gym)return go('center',{fromPractice:practice})
    const mode=['block','reaction'].includes(practice.metric)?'launch':practice.metric
    go(mode==='sprint'?'start':'academy',{mode,fromPractice:practice})
  }

  async function persist(event,afterSave,look=draft,attempt) {
    if (lock.current || (event && !attempt && player[event === 'start' ? 'firstStart' : 'firstRelay'])) return
    lock.current = true
    setBusy(true)
    setProblem(null)
    try {
      const body = attempt ? {action:'practice-finish',attempt,avatarRevision:player.revision} :
        event ? {action:'finish',event} :
        {action:'save-avatar',nickname:nicknameForPlayer(look.nickname),model:{...look.model,raceClass:player?.model.raceClass??avatarCategory(look.model.avatar)},revision:player?.revision || 0}
      let next,training
      if (demo) {
        next = event ? {...player,[event === 'start' ? 'firstStart' : 'firstRelay']:true} :
          {firstStart:false,firstRelay:false,...player,nickname:body.nickname,model:body.model,revision:body.revision+1}
        let stored = true
        if (attempt) {
          const key = demoKey && demoKey+'-training'
          const {state,revision} = demoTraining(key,demoMemory)
          const practice = recordSprint(state,attempt,player.model.favoriteStroke,Date.now(),{model:player.model,progress:progress.now})
          if(attempt.training)training=sprintTraining({state,revision,week:demoWeek,points:demoPoints},attempt,Date.now())
          const credited=demoLevels({...(training?.next||state),practice},progress.levels,revision)
          if(training?.center)training.center=trainingView(credited,demoWeek,demoPoints,revision+1)
          stored = storeDemoTraining(key,demoMemory,{state:credited,revision:revision+1})
          if(training?.center)next.gainz=training.center.gainz
        }
        if (demoKey) {
          try { localStorage.setItem(demoKey, JSON.stringify(next)); setTemporaryDemo(!stored) }
          catch { setTemporaryDemo(true) }
        }
      } else {
        const data = await saveGame(body)
        if (attempt && data?.savedAttempt !== attempt.id) throw new Error('Tiden kunde inte bekräftas.')
        if(attempt?.training)training=data
        next = attempt ? {...player,firstStart:true,...(data.center&&{gainz:data.center.gainz})} : data.player
        if (!validPlayerModel(next?.model)) throw new Error('Sparandet kunde inte bekräftas.')
      }
      setPlayer(next)
      if(training?.center)progress.played(training.center)
      if(!demo&&attempt?.angle!=null&&!progress.data?.[firstStartKey(attempt.stroke)])progress.refresh()
      if (!event && editing) go(afterSave || (player ? 'home' : 'welcome'))
      return training?.result
    } catch (error) {
      if (error.status === 403) onRevoked?.()
      setProblem({event,attempt,status:error.status,message:demo ? 'Kunde inte spara tränartestet lokalt.' :
        error.status ? error.message : 'Kunde inte spara. Kontrollera uppkopplingen och försök igen.'})
    } finally { lock.current = false; setBusy(false) }
  }
  const problemBox = problem && <div role="alert" className="sc-error">{problem.message}
    {problem.status === 409 ? <span>Stäng spelet och öppna det igen.</span> :
      problem.event && <button type="button" onClick={() => persist(problem.event,undefined,draft,problem.attempt)}>Försök igen</button>}
  </div>
  return <div ref={frame} tabIndex={-1} className="sc-game" aria-label="Swim Legends" role="region">
    {demo && <div className="sc-demo">Tränartest · {temporaryDemo ? 'Gäller bara medan spelet är öppet' : 'Sparas bara i den här webbläsaren'}
      {player&&['home','tour'].includes(screen)&&<label>Tourdatum <input type="date" value={demoDay} onChange={e=>simulate(e.target.value||tourDay())}/></label>}
      {player && !busy && <button type="button" onClick={() => {
        if (window.confirm('Starta om din lokala testfigur? Simmarnas konton påverkas inte.')) {
          lastRewards.current=null
          demoRecords.current=null
          demoMemory.current=null
          try { if (demoKey) { localStorage.removeItem(demoKey); localStorage.removeItem(demoKey+'-training'); localStorage.removeItem(demoKey+'-records'); localStorage.removeItem(demoKey+'-rewards') } } catch { /* session only */ }
          setWorld(entry); setPlayer(null); go('splash')
        }
      }}>Börja om</button>}
    </div>}
    <div className={'sc-scene sc-screen-'+(onMap?'world':screen)+(outdoors && !race ? ' sc-outside' : '')}>
      {screen === 'splash' && <div className="sc-intro">
        <LegendsLogo />
        <Lineup members={members} />
        <div className="sc-begin">
          <h2>Varje legend börjar någonstans.</h2>
          <button className="sc-primary" type="button" onClick={() => edit()}>Skapa min simmare <span>→</span></button>
        </div>
      </div>}
      {editing && <div className={ready && !bag && !studio ? 'sc-studio sc-choose-stroke' : 'sc-studio'}>
        <Athlete model={draft.model} name={draft.nickname} view={view} gainz={player?.gainz} development={player && progress.display}
          onView={studio||bag||step===1||step===2?setView:null}>
          {!studio && <span>{profiles[draft.model.style][0]}</span>}</Athlete>
        <form className="sc-panel sc-custom" onSubmit={e => {
          e.preventDefault()
          if (canSubmit) {
            if (ready) persist()
            else {setView(step===0?'look':'stage');setStep(step+1)}
          }
        }}>
          {!studio && !bag && <div className="sc-caption">
            Steg {step+1} / {steps.length}
            <button type="button" disabled={busy} onClick={cancel}>{player ? 'Avbryt' : 'Till startsidan'}</button>
          </div>}
          {!bag && !studio && <div className="sc-steps">{steps.map((label,i) => <i key={label} className={i<=step?'active':''} />)}</div>}
          <h2>{studio?'Avatarstudion 2.0':bag ? 'Simväskan' : steps[step]}</h2>
          <fieldset disabled={busy}>
            <Creator progress={progress} created={!!player} locked={player?.model.favoriteStroke} demo={demo} key={screen+step} step={step} team={team} draft={draft} setDraft={setDraft} bag={bag} onView={setView} initialPart={studio?lesson?.panel:undefined}
              openSwimwear={()=>{setView('stage');setStep(2);go('studio',{panel:'swimwear'})}}
              shopLink={studio && <button type="button" className="sc-quiet" onClick={()=>dirty?persist(null,'shop'):go('shop')}>
                {dirty?'Spara och öppna Simbutiken':'Till Simbutiken'} →
              </button>}/>
          </fieldset>
          {problemBox}
          <div className="sc-actions">
            {(studio || bag) && <button type="button" disabled={busy} onClick={cancel}>Avbryt</button>}
            {!bag && !studio && step > 0 && <button type="button" disabled={busy} onClick={() => {setProblem(null);setView(step===2?'look':'stage');setStep(step-1)}}>← Bakåt</button>}
            <button type="submit" className="sc-primary" disabled={!canSubmit}>
              {busy ? 'Sparar…' : ready ? player ? 'Spara ändringar' : 'Skapa simmare' : 'Nästa'} <span>→</span>
            </button>
          </div>
        </form>
      </div>}
      {screen==='welcome'&&<Journey {...{player,progress,go,trainingRules,session}} Icon={SymbolIcon}/>}
      {onMap&&<World model={playingModel} nickname={player.nickname} energy={progress.data?.balances?.energy} daily={progress.daily}
        world={world} update={setWorld} go={go} {...{player,box,localBook,onRevoked}} levels={progress.levels}
        save={demo?null:saveGame} relay={members=>{chooseMates(members);go('relay')}}/>}
      {screen === 'home' && !onMap && <>
        <div className="sc-top">
          <b>SWIM <em>LEGENDS</em></b>
          <button type="button" onClick={() => setOutdoors(!outdoors)}>
            <SymbolIcon name="water" />{options.pool[Number(outdoors)]} ⇄
          </button>
        </div>
        <HomeOverview model={player.model} progress={progress} nickname={player.nickname} go={go} recordId={demo?null:recordId} demoKey={demoKey} lastRewards={lastRewards}/>
        <HomeMenu news={<NewsStrip key={recordId+'-'+!!player.joined} player={player} save={save} day={demo?demoDay:progress.day} tour={demo?tourConfig:undefined} go={go}/>}
          busy={busy} problemBox={problemBox} changeFins={()=>persist(null,null,{...player,model:{...model,fins:model.fins?0:1}})}
          trainingRules={trainingRules} explore={()=>setWorld({...world,open:true})} duelCount={box.count} headline={demo&&tourHeadline(localBook?.ledger,localBook?.plans,demoDay,tourConfig)} player={player} edit={edit} go={go} progress={progress}/>
      </>}
      {screen==='replay'&&<SwimReplay player={player} progress={progress} imported={lesson?.workout} back={()=>go('home')}/>}
      {screen==='special'&&<SpecialTraining homeLabel={homeLabel} Icon={StrokeIcon} player={player} session={session} guard={trainingGuard} progress={progress}
        changeFavorite={lesson?.changeFavorite} initialStroke={lesson?.stroke} initialPool={lesson?.pool} initialDistance={lesson?.distance} initialPart={lesson?.part} free={lesson?.free}
        advise={tip=>tip.screen==='studio'?edit('studio'):go(tip.screen,tip.options)} demoRecords={demoRecords} demoKey={demoKey} save={demo?null:saveGame}
        back={()=>go('home')} trial={(event,pool)=>go('trial',{event,pool,fromSpecial:true})}/>}
      {screen==='goals'&&<RealGoals player={player} progress={progress} back={()=>go('home')} demo={demo}
        busy={busy} problem={problemBox} wear={model=>persist(null,'goals',{...player,model})}/>}
      {screen==='progress' && <MyProgress goals={()=>go('goals')} player={player} progress={progress} demo={demo} session={session}
        start={stroke=>go('start',{stroke,fromProgress:true})}
        trainTurn={stroke=>go('center',{mode:'turn',event:{stroke},fromProgress:true})}
        trainBreakout={stroke=>go('academy',{mode:'breakout',event:{stroke},fromProgress:true})}
        advise={tip=>tip.screen==='studio'?edit('studio'):go(tip.screen,tip.options)}
        back={()=>go('home')} train={()=>go('center')} special={stroke=>go('special',{stroke})}/>}
      {(screen==='trial'||screen==='records'||screen==='tour')&&<Trials initialMeet={lesson?.meetId||(demo&&initialMeet)} reportRace={reportRace} onSuitWear={showSuitWear} panel={lesson?.panel} demoDay={demoDay} onProgress={updateProgress} initial={screen} pool={lesson?.pool??(outdoors?50:25)} player={player}
        homeLabel={lesson?.fromNews?'Klubb News':homeLabel} box={box} duelTarget={lesson?.duel} club={()=>go('club',{sharing:true})} special={stroke=>go('special',{stroke})} initialPractice={lesson?.practice} trainPractice={trainPractice} demoMemory={demoMemory}
        initialEvent={lesson?.event} initialOpponent={lesson?.opponent} initialInvitation={lesson?.invitation}
        train={plan=>go(plan.mode==='turn'?'center':'academy',plan)}
        progress={progress} save={demo?null:saveGame} demoKey={demoKey} demoRecords={demoRecords}
        onRevoked={onRevoked} guard={trainingGuard} back={()=>lesson?.fromNews?go('club',{panel:'news'}):lesson?.fromSpecial?go('special',{stroke:lesson.event.stroke,pool:lesson.pool}):go(['book','duel'].includes(lesson?.panel)?'club':'home')}/>}
      {(screen==='club'||screen==='calendar') && <ClubRoom showAgenda={lesson?.agenda} demoDay={demoDay} openTour={meetId=>go('tour',{meetId,fromNews:true})}
        progress={progress.now} openBook={()=>go('records',{panel:'book'})} onSharing={(joined,live)=>setPlayer(p=>p.live===live&&p.joined===joined?p:{...p,joined,live})} initialTab={screen==='calendar'?'heat':lesson?.panel==='news'?'news':lesson?.panel==='cup'?'cup':'relay'} player={player} save={save} showGrowth={progress.show} level={progress.now?.level||1}
        homeLabel={lesson?.fromTeam?'Övningslaget':homeLabel} showSharing={lesson?.sharing} duelCount={box.count} openDuel={()=>go('trial',{panel:'duel'})} onRevoked={onRevoked} guard={trainingGuard}
        back={()=>lesson?.fromTeam?go(lesson.fromTeam,{showTeam:true,event:lesson.event}):go('home')}/>}
      {['center','shop','academy'].includes(screen) && <TrainingCenter initialCoach={lesson?.coach} key={lesson?.mode==='hunt'?'hunt':'center'} fromProgress={lesson?.fromProgress} day={progress.day} playingModel={playingModel} showProgress={()=>go('progress')} onProgress={updateProgress} openStudio={part=>edit(part==='swimwear'?'swimwear':'studio')} initialAcademy={screen==='academy'} initialShop={screen==='shop'} player={player} save={demo ? null : saveGame} demoKey={demoKey} onRevoked={onRevoked}
        openHunt={()=>go('academy',{mode:'hunt',fromCenter:true})} openClub={()=>go('club')} openCaps={()=>edit('caps')} fromCenter={lesson?.fromCenter}
        showPractice={showPractice} fromPractice={lesson?.fromPractice} demoMemory={demoMemory} progress={progress}
        advise={tip=>tip.screen==='studio'?edit('studio'):go(tip.screen,tip.options)} free={lesson?.free}
        guard={trainingGuard} initialDrill={lesson?.mode} initialStroke={lesson?.event?.stroke} homeLabel={homeLabel} initialGym={lesson?.gym} initialVenue={lesson?.venue}
        back={()=>lesson?.mode==='hunt'?go(lesson.fromCenter?'center':'home'):lesson?.fromProgress?go('progress'):lesson?.fromPractice?showPractice(lesson.fromPractice):lesson&&!lesson.gym&&!lesson.venue&&!lesson.advice?go('trial',lesson):go('home')} start={()=>go('start')}/>}
      {(race || screen === 'team') && <div className="sc-sub">
        <div className="sc-top">
          <button type="button" disabled={busy} onClick={() => (trainingGuard.current?.()??true)&&(lesson?.fromPractice?showPractice(lesson.fromPractice):go(lesson?.fromProgress?'progress':'home'))}>
            ← {lesson?.fromPractice?'Träningsresultat':lesson?.fromProgress?'Min utveckling':homeLabel}</button>
          <b>SWIM <em>LEGENDS</em></b>
        </div>
        {race ? <>
          {!progress.now&&progress.error&&<div role="alert">{progress.error} <button type="button" onClick={progress.refresh}>Försök igen</button></div>}
          <LegendsRelay week={relayWeek} initialEvent={lesson?.showTeam?lesson.event:undefined} partners={(event,reset)=><Partners {...{event,player,mates}} save={save} club={()=>teamVisibility(event)} expanded={!!lesson?.showTeam}
            choose={next=>{reset();chooseMates(next)}}/>} ability={progress.now} guard={trainingGuard} session={session} energy={progress.data?.balances?.energy} key={screen} accountId={recordId} members={screen === 'start' ? [playingModel] : [playingModel,...members.slice(1)]} names={names}
            portrait={member => <Sprite model={member} crop={face} />} initialSprint={lesson?.fromProgress?lesson:lesson?.fromPractice}
            saving={busy||!!problem?.attempt||!progress.now} showPractice={showPractice}
            onFinish={(event,attempt)=>persist(event,undefined,draft,attempt)} />
          {problemBox}
          <div className="sc-after" role="status">{busy ? 'Sparar resultat…' : !problem && player[screen === 'start' ? 'firstStart' : 'firstRelay'] &&
            <><b>✓ Uppdrag klart</b><button type="button" onClick={() => go(screen === 'start' ? 'relay' : 'home')}>{screen === 'start' ? 'Till lagkappen →' : 'Till simhallen →'}</button></>}</div>
        </> : <div className="sc-team-intro">
          <h2>Övningslag</h2>
          <Partners {...{player,mates,save}} expanded choose={chooseMates} club={()=>teamVisibility()}/>
          <Lineup members={members} names={names} />
          <button type="button" className="sc-primary" onClick={() => go('relay')}>Till lagkappen <span>→</span></button>
        </div>}
      </div>}
    </div>
  </div>
}
