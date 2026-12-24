import React, { useState } from 'react'
import { goalGear,wearGoalGear } from '../shared/legends-goal-rewards.js'
import { goalCap,goalLens,capPrints, clubCap, clubTops, clubBottoms, options, outfitSlots, saveOutfit, wearOutfit } from '../shared/legends-player.js'
import { starterKits, collarGoggles, kitFor, customize, wearable, wearProduct } from '../shared/legends-outfit.js'
import { product } from '../shared/legends-shop.js'
import { wearsJammers } from './legends-graphics/portrait.js'
import { ClubGarment } from './legends-club-garment.jsx'
import { Cap } from './legends-wardrobe.jsx'
import GearArt from './legends-shop-art.jsx'
import { capNames, capOrder } from './legends-graphics/caps.js'
import { palette, patterns, watches, bands, randomKit } from './legends-graphics/leo/kit.js'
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

function ClubWear({model,apply}){
  const kit=kitFor(model)
  return <>
    <div className="kit-club-intro">
      <h4>Sundsvalls Simsällskap</h4>
      <small>Gratis för alla. Välj plagg till din avatar vid bassängkanten. I vattnet syns din simdräkt.</small>
      <button type="button" className="kit-club-cap" aria-pressed={kit.cap===clubCap}
        onClick={()=>apply(customize(model,{cap:kit.cap===clubCap?0:clubCap}))}>
        <Cap id={clubCap}/>{capNames[clubCap]}
      </button>
    </div>
    {[['Överdel','clubTop',clubTops],['Underdel','clubBottom',clubBottoms]].map(([label,field,items])=>
      <div className="leo-field" role="group" key={field} aria-label={label}>
        <div className="kit-lens-heading">
          <h4>{label}</h4>
          <button type="button" aria-pressed={!kit[field]} onClick={()=>apply(customize(model,{[field]:null}))}><Icon name="none"/> Utan</button>
        </div>
        <div className="kit-clothes">{Object.entries(items).map(([id,name])=>
          <button type="button" key={id} aria-pressed={kit[field]===id}
            onClick={()=>apply(customize(model,{[field]:id}))}>
            <ClubGarment id={id}/>{name}
          </button>)}</div>
      </div>)}
  </>
}

function Headgear({kit,change,model}) {
  return <>
    <div className="leo-field" role="group" aria-label="Badmössa">
      <div className="kit-lens-heading">
        <h4>Badmössa <small>{kit.cap?capNames[kit.cap]:''}</small></h4>
        <button type="button" aria-pressed={!kit.cap} onClick={()=>change({cap:0})}><Icon name="none"/> Utan</button>
      </div>
      <div className="leo-caps kit-prints">{capPrints.map(id=>
        <button type="button" key={id} aria-pressed={kit.cap===id} onClick={()=>change({cap:id})}>
          <Cap id={id}/><span>{capNames[id]}</span>
        </button>)}</div>
      <details className="kit-tools">
        <summary>Fler badmössor ({capOrder.length-capPrints.length-1})</summary>
        <div className="leo-caps">{capOrder.filter(id=>id!==goalCap&&!capPrints.includes(id)).map(id=>
          <button type="button" key={id} title={capNames[id]} aria-label={capNames[id]} aria-pressed={kit.cap===id}
            onClick={()=>change({cap:id})}><Cap id={id}/></button>)}</div>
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

function Collection({model,update,collection,goalCount}){
  const items=collection.map(product).filter(wearable)
  return <>
    {goalCount>0&&<>
      <strong>Målbelöningar</strong>
      <div className="kit-collection">
        {goalGear.filter(item=>item.at<=goalCount).map(item=><button type="button" key={item.at}
          aria-pressed={item.on(model)} onClick={()=>update(wearGoalGear(model,item))}>
          {item.at===1?<Cap id={goalCap}/>:item.at===3?<GoggleIcon id={goalLens}/>:<Icon name="shirt"/>}
          {item.name}
        </button>)}
      </div>
    </>}
    <p>{items.length?'Tryck på en pryl för att använda stilen. Du väljer träningsbonus i Simbutiken.':
      'Här hamnar dina köp som du kan ha på dig. Prova dem i Simbutiken.'}</p>
    <div className="kit-collection">
      {items.map(item=><button type="button" key={item.id} onClick={()=>update(wearProduct(model,item))}>
        <GearArt item={item}/>{item.name}
      </button>)}
    </div>
  </>
}

export function DesignPanel({model,update,collection,goalCount,onView,shopLink,appearance,tools,faceEditor}) {
  const [tab,setTab]=useState(0)
  const [history,setHistory]=useState([])
  function apply(next){
    if(collection)setHistory(items=>[...items.slice(-24),model])
    update(next)
  }
  const tabs=[shopLink?'Badkläder':'Färger','Simprylar','Tillbehör','Stilar',...(collection?['Mina köp']:[]),...(appearance?['Utseende']:[])]
  const Panel=groups[tab]?.[2]
  return <div className="kit-editor">
    {faceEditor?.(apply)}
    <div className="kit-tabs" role="group" aria-label="Anpassa din stil">
      {tabs.map((label,i)=><button type="button" key={label} aria-pressed={i===tab}
        onClick={()=>{setTab(i);onView?.(i===1||i===5?'face':'stage')}}>{label}</button>)}
      <button type="button" className="kit-club-tab" aria-pressed={tab==='club'}
        onClick={()=>{setTab('club');onView?.('stage')}}><Icon name="shirt"/> Klubbkläder</button>
    </div>
    <div className="leo-items">
      {tab==='club' && <ClubWear model={model} apply={apply}/>}
      {tab===0 && (model.design?.clubTop||model.design?.clubBottom) &&
        <small>Färgerna gäller simdräkten under klubbkläderna.</small>}
      {tab===0 && shopLink ? <StarterKits model={model} update={apply}/> : Panel && <Panel model={model} kit={kitFor(model)} avatar={model.avatar} suit={model.suit} change={patch=>apply(customize(model,patch))}/>}
      {tab===3 && <SavedLooks model={model} update={apply}/>}
      {tab===2 && tools?.(apply)}
      {tab===4 && <><Collection goalCount={goalCount} model={model} update={apply} collection={collection}/>{shopLink}</>}
      {tab===5 && appearance(apply)}
    </div>
    {collection && <div className="kit-actions">
      {!shopLink && <button type="button" onClick={()=>{apply(customize(model,randomKit()));onView?.('stage')}}><Icon name="mix"/>Slumpa</button>}
      <button type="button" disabled={!history.length} onClick={()=>{update(history.at(-1));setHistory(history.slice(0,-1))}}>
        <Icon name="undo"/>Ångra</button>
    </div>}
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

export function StarterKits({model,update}) {
  const kits=starterKits(model.avatar)
  const current=kitFor(model)
  const selected=kits.find(({design})=>Object.keys(design).every(key=>design[key]===current[key]))
  return <div className="kit-starters">
    <p>{selected?'Välj ett startställ. Alla tre ingår.':'Du har en egen stil. Välj ett startställ om du vill byta.'}</p>
    <div role="group" aria-label="Startställ">
      {kits.map(kit=><button type="button" key={kit.name} aria-pressed={kit===selected}
        onClick={()=>update(customize(model,kit.design))}>
        <SuitSample jammers={wearsJammers(model)} design={kit.design}/>
        <strong>{kit.name}</strong>{kit===selected&&<i aria-hidden="true">✓</i>}
      </button>)}
    </div>
    <small>Fler färdiga modeller finns i Simbutiken.</small>
  </div>
}
