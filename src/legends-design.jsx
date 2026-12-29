import { careerRules,stageNames } from '../shared/legends-levels.js'
import React, { useState } from 'react'
import { goalGear,wearGoalGear } from '../shared/legends-goal-rewards.js'
import { goalCap,goalLens,huntCaps,capPrints, clubCap, clubTops, clubBottoms, options, outfitSlots, saveOutfit, wearOutfit } from '../shared/legends-player.js'
import { starterKits, deckTop, wearTop, swimwearOnly, collarGoggles, kitFor, customize, wearable, wearProduct, removeTechSuit, isSwimwear, swimwearDesign, wearSwimwear } from '../shared/legends-outfit.js'
import { techSuit, suitCondition } from '../shared/legends-tech-suits.js'
import { product } from '../shared/legends-shop.js'
import { wearsJammers } from './legends-graphics/portrait.js'
import { ClubGarment } from './legends-club-garment.jsx'
import { Cap } from './legends-wardrobe.jsx'
import GearArt from './legends-shop-art.jsx'
import { ClubPicker } from './legends-swim-clubs.jsx'
import { capName, capOrder } from './legends-graphics/caps.js'
import { palette, patterns, watches, bands } from './legends-graphics/leo/kit.js'
import { goggleOrder } from './legends-graphics/goggle-styles.js'
import { GoggleIcon } from './legends-goggle-icon.jsx'
import './legends-leo.css'
import './legends-design.css'

const icons = {
  mix:'M3 6H5C11 6 13 18 19 18H21M18 15L21 18L18 21M3 18H5Q7 18 9 15M15 9Q17 6 19 6H21M18 3L21 6L18 9',
  undo:'M9 5L3 11L9 17M3 11H15Q21 11 21 18',
  reset:'M4 5V11H10M4 11A8 8 0 1 1 6 18',
  check:'M4 12L9 17L20 6',
  none:'M5 5L19 19M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12',
  expand:'M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14',
  close:'M5 5L19 19M5 19L19 5',
  waves:'M2 7Q4 5 7 7T12 7T17 7T22 7M2 12Q4 10 7 12T12 12T17 12T22 12M2 17Q4 15 7 17T12 17T17 17T22 17',
  shirt:'M8 3Q12 10 16 3L22 7L19 12L17 11V21H7V11L5 12L2 7Z',
  jammers:'M5 3H19L21 20H14L12 11L10 20H3ZM5 6H19M4 13L8 6M20 13L16 6',
  cap:'M2 17C2 1 22 1 22 17V19Q12 17 2 19ZM6 13Q7 10 10 9',
  watch:'M8 6L9 2H15L16 6M8 18L9 22H15L16 18M19 12A7 7 0 1 1 5 12A7 7 0 1 1 19 12M12 9V12L14 13',
}
export function Icon({name}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={icons[name]} />
  </svg>
}

export function Colors({label,value,change}) {
  const custom = !palette[value]
  return <div className="leo-field" role="group" aria-label={label}>
    <h4>{label}<small>{palette[value] || value.toUpperCase()}</small></h4>
    <div className="leo-colors">
      {Object.entries(palette).map(([color,name])=>
        <button key={color} type="button" aria-label={name} title={name} className="leo-color"
          aria-pressed={value===color} style={{'--tone':color}} onClick={()=>change(color)}>
          {value===color && <Icon name="check"/>}
        </button>)}
      <label className="leo-color" title="Egen färg" data-custom={custom} style={{'--tone':value}}>
        <input type="color" aria-label={'Egen färg för '+label.toLowerCase()} value={value}
          onChange={event=>change(event.currentTarget.value)} />
        {custom && <Icon name="check"/>}
      </label>
    </div>
  </div>
}

export function Choices({label,items,value,change}) {
  return <div className="leo-field" role="group" aria-label={label}>
    <h4>{label}</h4>
    <div className="leo-options">{Object.entries(items).map(([id,name])=>
      <button key={id} type="button" aria-pressed={String(value)===id}
        onClick={()=>change(Array.isArray(items)?Number(id):id)}>{name}</button>)}</div>
  </div>
}

const sets = [
  ['Hav','#182f70','#0645d8','#ffffff'],
  ['Lava','#f13c53','#242735','#ffbb19'],
  ['Norrsken','#242735','#984aff','#05c7bb'],
]
function Clothes({kit,change,avatar=1,suit}) {
  const top=suit===3?'Lagjacka':suit===2?'Tröja':["Överdel","Tröja","Överdel","Jacka","Sidopaneler"][avatar]
  return <>
    <div className="leo-field" role="group" aria-label="Färgkombinationer">
      <h4>Färgkombinationer</h4>
      <div className="leo-options leo-sets">
        {sets.map(([name,shirt,shorts,trim])=>
          <button key={name} type="button" onClick={()=>change({shirt,shorts,trim})}
            aria-pressed={kit.shirt===shirt && kit.shorts===shorts && kit.trim===trim}>
            <i style={{background:'linear-gradient(120deg,'+shirt+' 42%,'+trim+' 43% 55%,'+shorts+' 56%)'}}/>{name}
          </button>)}
      </div>
    </div>
    <Colors label={top} value={kit.shirt} change={shirt=>change({shirt})}/>
    <Colors label={wearsJammers({avatar})?"Badbyxor":"Ben"} value={kit.shorts} change={shorts=>change({shorts})}/>
    <Colors label="Detaljfärg" value={kit.trim} change={trim=>change({trim})}/>
    <Choices label="Mönster" items={patterns} value={kit.pattern} change={pattern=>change({pattern})}/>
  </>
}

function TeamTop({jacket,kit:{shirt,trim}}){
  const shade=React.useId()
  const cut=jacket?'M34 14L39 4L50 12L61 4L66 14Q83 18 86 31L95 86L81 90L72 43L75 91Q50 95 25 91L28 43L19 90L5 86L14 31Q17 18 34 14Z':
    'M35 10Q50 28 65 10L82 18L96 42L79 51L72 39L76 89Q50 94 24 89L28 39L21 51L4 42L18 18Z'
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id={shade}>
      <stop stopColor="#061133" stopOpacity=".6"/><stop offset=".2" stopColor="white" stopOpacity=".2"/>
      <stop offset=".32" stopColor="#041029" stopOpacity=".38"/><stop offset=".57" stopColor="white" stopOpacity=".13"/>
      <stop offset=".74" stopColor="#091133" stopOpacity=".35"/><stop offset=".86" stopColor="white" stopOpacity=".16"/>
      <stop offset="1" stopColor="#061133" stopOpacity=".65"/>
    </linearGradient></defs>
    <path d={cut} fill={shirt} stroke="#050e21" strokeWidth="2"/>
    <path d={jacket?'M35 16L25 20L12 67L25 35L41 20ZM65 16L75 20L88 67L75 35L59 20Z':
      'M33 15L21 21L10 40M67 15L79 21L90 40'} fill={jacket?trim:'none'} stroke={trim} strokeWidth="3"/>
    <path d="M27 48L42 57L31 54L39 64L28 62ZM73 60L47 77L62 73L39 86L74 76Z" fill="#091333" opacity=".23"/>
    <path d={cut} fill={'url(#'+shade+')'} stroke="#ffffff55"/>
    <path d={jacket?'M35 14L50 26L65 14M50 26V92':'M34 10Q50 33 66 10'} fill="none" stroke="#041431" strokeWidth="2"/>
    <path d="M57 32H68V40H57Z" fill={trim} stroke="#101837" strokeWidth="1.5"/>
  </svg>
}

const jackets={
  youth:{shirt:'#12517c',trim:'#4df3d7',pattern:'wave'},
  junior:{shirt:'#162758',trim:'#62dcff',pattern:'prism'},
  senior:{shirt:'#172038',trim:'#ffd354',pattern:'bolt'},
}
function ClubWear({model,apply,careerLevel,levels,player,expandClub}){
  const kit=kitFor(model)
  const top=deckTop(model)
  const jammers=wearsJammers(model)
  const swim=top==='swim'&&!kit.clubBottom
  const tops={swim:'Utan tröja',shirt:'T-shirt',jacket:'Lagjacka',...clubTops,tee:'Klubbtröja'}
  const bottoms={swim:jammers?'Visa badbyxor':'Visa baddräkt',...clubBottoms}
  const bottom=kit.clubBottom||'swim'
  const cap=<button type="button" className="kit-club-cap" aria-pressed={kit.cap===clubCap}
      onClick={()=>apply(customize(model,{cap:kit.cap===clubCap?0:clubCap}))}>
      <Cap id={clubCap} club={model.swimClub}/>Klubbmössa · {capName(clubCap,model.swimClub)}
    </button>
  return <>
    {player&&<ClubPicker model={model} change={apply} initiallyOpen={expandClub}>{cap}</ClubPicker>}
    <div className="kit-change">
      <div><strong>Vid bassängkanten</strong><small>I vattnet syns dina badkläder.</small></div>
      <button type="button" disabled={swim} onClick={()=>apply(swimwearOnly(model))}>
        <Icon name={swim?'check':'waves'}/> Bara badkläder
      </button>
    </div>
    <div className="leo-field" role="group" aria-label="Överdel">
      <h4>Överdel <small>{top==='legend'?'Legends':tops[top]}</small></h4>
      <div className="kit-clothes">
        {Object.entries(tops).map(([id,name])=>
          <button type="button" key={id} aria-label={name} aria-pressed={top===id} onClick={()=>top!==id&&apply(wearTop(model,id))}>
            {id==='swim'?<Icon name="waves"/>:id==='shirt'||id==='jacket'?
              <TeamTop jacket={id==='jacket'} kit={kit}/>:<ClubGarment id={id} club={model.swimClub}/>}
            {name}
          </button>)}
      </div>
    </div>
    {careerLevel&&<div className="leo-field" role="group" aria-label="Mina lagjackor">
      <h4>Karriärens lagjackor</h4>
      <div className="kit-clothes">
        {Object.entries(jackets).map(([id,style])=>{
          const level=careerRules(levels)[id]||1
          const unlocked=careerLevel>=level
          return <button type="button" key={id} disabled={!unlocked}
            aria-pressed={top==='jacket'&&Object.keys(style).every(key=>style[key]===kit[key])}
            onClick={()=>apply(customize(wearTop(model,'jacket'),style))}>
            <TeamTop jacket kit={style}/>{stageNames[id]}{!unlocked&&<small>Nivå {level}</small>}
          </button>
        })}
      </div>
    </div>}
    <div className="leo-field" role="group" aria-label="Underdel">
      <h4>Underdel <small>{bottoms[bottom]}</small></h4>
      <div className="kit-clothes">
        {Object.entries(bottoms).map(([id,name])=>
          <button type="button" key={id} aria-label={name} aria-pressed={bottom===id}
            onClick={()=>bottom!==id&&apply(customize(model,{clubBottom:id==='swim'?null:id}))}>
            {id==='swim'?<SuitSample jammers={jammers} design={kit}/>:<ClubGarment id={id} club={model.swimClub}/>}
            {name}
          </button>)}
      </div>
    </div>
    {!player&&cap}
  </>
}

function Headgear({kit,change,model,unlockedCaps=[]}) {
  const other=capOrder.filter(id=>id!==goalCap&&!huntCaps.includes(id)&&!capPrints.includes(id))
  return <>
    <div className="leo-field" role="group" aria-label="Badmössa">
      <div className="kit-lens-heading">
        <h4>Badmössa <small>{kit.cap?capName(kit.cap,model.swimClub):''}</small></h4>
        <button type="button" aria-pressed={!kit.cap} onClick={()=>change({cap:0})}><Icon name="none"/> Utan</button>
      </div>
      <div className="leo-caps kit-prints">{capPrints.map(id=>
        <button type="button" key={id} aria-pressed={kit.cap===id} onClick={()=>change({cap:id})}>
          <Cap id={id} club={model.swimClub}/><span>{capName(id,model.swimClub)}</span>
        </button>)}</div>
      {unlockedCaps.length>0&&<>
        <h4>Veckans teknikjakt</h4>
        <div className="leo-caps kit-prints">{unlockedCaps.map(id=>
          <button type="button" key={id} aria-pressed={kit.cap===id} onClick={()=>change({cap:id})}>
            <Cap id={id}/><span>{capName(id)}</span>
          </button>)}</div>
      </>}
      <details className="kit-tools">
        <summary>Fler badmössor ({other.length})</summary>
        <div className="leo-caps">{other.map(id=>
          <button type="button" key={id} title={capName(id,model.swimClub)} aria-label={capName(id,model.swimClub)} aria-pressed={kit.cap===id}
            onClick={()=>change({cap:id})}><Cap id={id} club={model.swimClub}/></button>)}</div>
      </details>
    </div>
    <div className="leo-field" role="group" aria-label="Simglasögon">
      <div className="kit-lens-heading">
        <h4>Simglasögon</h4>
        <button type="button" aria-pressed={!kit.goggles} onClick={()=>change({goggles:0})}>
          <Icon name="none"/> Utan
        </button>
      </div>
      <div className="leo-options leo-lenses">{goggleOrder.filter(i=>i!==goalLens).map(i=>
        <button type="button" key={i} title={options.goggles[i]} aria-pressed={kit.goggles===i}
          onClick={()=>change({goggles:i})}>
          <GoggleIcon id={i}/>
          <span>{i===5?'Klar':options.goggles[i]}</span>
        </button>)}</div>
    </div>
    {!!kit.goggles && <Choices label="Placering" items={collarGoggles(model)?['Runt halsen',options.position[1]]:options.position} value={kit.position} change={position=>change({position})}/>}
  </>
}

export function Extras({kit,change}) {
  return <>
    <Choices label="Simklocka" items={watches} value={kit.watch} change={watch=>change({watch})}/>
    <Colors label="Klockarmband" value={kit.strap} change={strap=>change({watch:kit.watch||1,strap})}/>
    <Choices label="Svettband" items={bands} value={kit.band} change={band=>change({band})}/>
    <Colors label="Svettbandets färg" value={kit.cuff} change={cuff=>change({band:kit.band||1,cuff})}/>
  </>
}

export const groups = [
  ['Kläder','shirt',Clothes], ['Simprylar','cap',Headgear], ['Tillbehör','watch',Extras],
]

function SavedLooks({model,update}){
  const [message,setMessage]=useState('')
  return <>
    <p>Spara din kombination här. Du kan byta stil och behålla dina träningsbonusar.</p>
    {outfitSlots.map((name,i)=>{
      const saved=model.outfits?.[i]
      const look=wearOutfit(model,i)
      const {shirt,shorts,trim}=kitFor(look)
      return <div key={name} className="kit-slot">
        <i style={saved?{background:'linear-gradient(125deg,'+shirt+' 42%,'+trim+' 43% 55%,'+shorts+' 56%)'}:{}}/>
        <strong>{name}</strong>
        {saved && <button type="button" onClick={()=>{update(look);setMessage(name+' är vald.')}}>Välj</button>}
        <button type="button" onClick={()=>{
          update(saveOutfit(customize(model,{}),i))
          setMessage('Din stil ligger nu i '+name+'.')
        }}>{saved?'Ersätt':'Lägg till'}</button>
      </div>
    })}
    <small role="status">{message}</small>
  </>
}

function Collection({model,update,collection,goalCount,openSwimwear}){
  const items=collection.map(product).filter(item=>wearable(item)&&!isSwimwear(item))
  return <>
    <button type="button" className="sc-quiet" onClick={openSwimwear}>Alla mina badkläder →</button>
    {goalCount>0&&<>
      <strong>Målbelöningar</strong>
      <div className="kit-collection">
        {goalGear.filter(item=>item.at<=goalCount&&item.at!==5).map(item=><button type="button" key={item.at}
          aria-pressed={item.on(model)} onClick={()=>update(wearGoalGear(model,item))}>
          {item.at===1?<Cap id={goalCap}/>:item.at===3?<GoggleIcon id={goalLens}/>:<Icon name="shirt"/>}
          {item.name}
        </button>)}
      </div>
    </>}
    <p>{items.length?'Tryck på en pryl för att använda stilen. Du väljer träningsbonus i Simbutiken.':
      'Här hamnar dina övriga simprylar från Simbutiken.'}</p>
    <div className="kit-collection">
      {items.map(item=><button type="button" key={item.id} onClick={()=>update(wearProduct(model,item))}>
        <GearArt item={item} jammers={wearsJammers(model)}/>{item.name}
      </button>)}
    </div>
  </>
}

export function DesignPanel({levels,careerLevel,model,update:apply,collection,goalCount,unlockedCaps,showCaps,showSwimwear,techStats,turnBonus,onView,shopLink,tools,expandClub=false}) {
  const [tab,setTab]=useState(showCaps?1:showSwimwear?0:shopLink?'club':0)
  const tabs=[shopLink?'Badkläder':'Färger','Simprylar','Tillbehör','Stilar',...(collection?['Mina köp']:[])]
  const Panel=groups[tab]?.[2]
  return <div className="kit-editor">
    <div className="kit-tabs" role="group" aria-label="Anpassa din stil">
      <button type="button" className="kit-club-tab" aria-pressed={tab==='club'}
        onClick={()=>{setTab('club');onView?.('stage')}}><Icon name="shirt"/> Ombyte</button>
      {tabs.map((label,i)=><button type="button" key={label} aria-pressed={i===tab}
        onClick={()=>{setTab(i);onView?.(i===1?'face':'stage')}}>{label}</button>)}
    </div>
    <div className="leo-items">
      {tab==='club' && <ClubWear {...{levels,careerLevel,model,apply,expandClub}} player={!!shopLink}/>}
      {tab===0 && !shopLink && (model.design?.clubTop||model.design?.clubBottom) &&
        <small>Färgerna gäller simdräkten under klubbkläderna.</small>}
      {tab===0 && shopLink ? <Swimwear {...{model,collection,goalCount,techStats,turnBonus,shopLink}} update={apply}/> : Panel && <Panel model={model} kit={kitFor(model)} unlockedCaps={unlockedCaps} avatar={model.avatar} suit={model.suit} change={patch=>apply(customize(model,patch))}/>}
      {tab===3 && <SavedLooks model={model} update={apply}/>}
      {tab===2 && tools?.(apply)}
      {tab===4 && <><Collection goalCount={goalCount} model={model} update={apply} collection={collection}
        openSwimwear={()=>{setTab(0);onView?.('stage')}}/>{shopLink}</>}
    </div>
  </div>
}

function SuitSample({jammers,design:{shirt,shorts,trim}}) {
  const id=React.useId()
  const cut=jammers?'M18 29 Q50 34 82 29 L88 88 L56 91 L50 54 L44 91 L12 88Z':
    'M29 6 L37 8 Q39 31 63 8 L71 6 Q67 21 78 30 Q68 50 79 65 L80 91 H55 L50 75 L45 91 H20 L21 65 Q32 50 22 30 Q33 21 29 6Z'
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <linearGradient id={id}>
        <stop stopColor="#000" stopOpacity=".4"/><stop offset=".23" stopColor="white" stopOpacity=".16"/>
        <stop offset=".5" stopColor="#000" stopOpacity=".45"/><stop offset=".8" stopColor="white" stopOpacity=".08"/>
        <stop offset="1" stopColor="#000" stopOpacity=".4"/>
      </linearGradient>
    </defs>
    <path d={cut} fill={jammers?shorts:shirt} stroke="#060e23" strokeWidth="4"/>
    <path d={cut} fill={'url(#'+id+')'} stroke="#ffffff55" strokeWidth="1"/>
    <path d={jammers?'M19 36 Q49 40 81 36 M17 54 Q34 60 33 89 M83 54 Q66 60 67 89':
      'M30 9 C43 46 48 30 25 65 L23 88 M70 9 C57 46 52 30 75 65 L77 88'} fill="none" stroke={trim} strokeWidth="3"/>
  </svg>
}

const matchesKit=(current,design)=>Object.keys(design).every(key=>design[key]===current[key])

export function StarterKits({model,update,studio=false}) {
  const kits=starterKits(model.avatar)
  const current=kitFor(model)
  const selected=kits.find(({design})=>matchesKit(current,design))
  return <div className="kit-starters">
    {!studio&&<p>{selected?'Välj ett startställ. Alla tre ingår.':'Du har en egen stil. Välj ett startställ om du vill byta.'}</p>}
    <div role="group" aria-label="Startställ">
      {kits.map(kit=><button type="button" key={kit.name} aria-pressed={kit===selected}
        onClick={()=>update(wearSwimwear(model,kit.design))}>
        <SuitSample jammers={wearsJammers(model)} design={kit.design}/>
        <strong>{kit.name}</strong>{kit===selected&&<i aria-hidden="true">✓</i>}
      </button>)}
    </div>
    {!studio&&<small>Fler färdiga modeller finns i Simbutiken.</small>}
  </div>
}

function Swimwear({model,update,collection=[],goalCount,techStats,turnBonus,shopLink}){
  const current=kitFor(model)
  const jammers=wearsJammers(model)
  const items=collection.map(product).filter(isSwimwear)
  const regular=items.filter(item=>item.icon==='suit')
  const tech=items.filter(item=>item.icon==='tech')
  const reward=goalGear.find(item=>item.at===5&&item.at<=goalCount)
  const bonus=product(turnBonus)
  const racing=techSuit(wearOutfit(model,1).design?.print)
  function tile(item){
    const active=matchesKit(current,swimwearDesign(item))
    return <button type="button" key={item.id} aria-pressed={active} title={item.name}
      onClick={()=>update(wearProduct(model,item))}>
      <GearArt item={item} jammers={jammers}/>
      <strong>{item.label}</strong>
      {item.icon==='tech'&&<small>{suitCondition({techStats},item.id).left} lopp kvar</small>}
    </button>
  }
  return <section className="kit-swimwear">
    <div>
      <h4>{jammers?'Mina badbyxor':'Mina baddräkter'}</h4>
      <small>Din överdel sitter kvar. Byt den under Ombyte.{current.clubBottom&&' Dina '+clubBottoms[current.clubBottom].toLowerCase()+' tas av när du väljer badkläder.'}</small>
    </div>
    {model.suit<2&&!techSuit(current.pattern)&&<Choices label="Längd" items={options.suit.slice(0,2)} value={model.suit}
      change={suit=>update({...model,suit})}/>}
    <StarterKits model={model} update={update} studio/>
    {(regular.length>0||reward)&&<div className="kit-clothes" role="group" aria-label="Fler modeller">
      {regular.map(tile)}
      {reward&&<button type="button" aria-pressed={reward.on(model)} onClick={()=>update(wearGoalGear(model,reward))}>
        <SuitSample jammers={jammers} design={reward.patch}/><strong>{reward.name}</strong>
      </button>}
    </div>}
    {(tech.length>0||racing)&&<>
      <div>
        <h4>Techdräkter</h4>
        <small>Kan ge extra fart i 20 lopp.{model.outfits?.[1]?' En techdräkt byter också dräkten i din sparade tävlingsstil.':''}</small>
      </div>
      <div className="kit-clothes" role="group" aria-label="Techdräkter">{tech.map(tile)}</div>
      {racing&&<div className="kit-slot">
        <strong>I lopp · {racing.label}</strong>
        <button type="button" onClick={()=>update(removeTechSuit(model))}>Ta av techdräkten</button>
      </div>}
    </>}
    <div className="kit-bonus">
      <strong>Vändningar · {bonus?.name||'Ingen bonus vald'}</strong>
      <small>Du väljer bonusen i Simbutiken. Den ändras inte när du byter badkläder.</small>
      {shopLink}
    </div>
  </section>
}
