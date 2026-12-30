import React, { useState } from 'react'
import { useLevelRules } from './legends-studio-context.js'
import { xpForLevel } from '../shared/legends-levels.js'
import { minimumShopLevel, defaultShop, families, product, selection, shopError, stations, effectText } from '../shared/legends-shop.js'
import { trainingAction, trainingView } from '../shared/legends-training.js'
import { initial, options, presets } from '../shared/legends-player.js'
import { shopOutfit } from '../shared/legends-outfit.js'
import { demoWeek } from './legends-demo.js'
import { StudioBar, useStudioEditor } from './legends-studio-editor.jsx'
import GearArt from './legends-shop-art.jsx'
import Shop, { shortNames } from './legends-shop.jsx'
import './legends-training.css'
import './legends-shop-studio.css'

function Sandbox({value,family}){
  const levels=useLevelRules()
  const [level,setLevel]=useState(1)
  const [coins,setCoins]=useState(1000)
  const [avatar,setAvatar]=useState(4)
  const [trial,reset]=useState({})
  const [session,newSession]=useState(0)
  const [error,setError]=useState('')
  const {state={goalBonus:{xp:xpForLevel(level,levels)}},revision=0,model={...initial,...presets[avatar]}}=trial
  const shop={value,revision:1}
  const center=trainingView(state,demoWeek,Number(coins),revision,shop,0,levels)
  const player={nickname:options.avatar[avatar],revision,model}
  function send(body){
    try{
      const {next}=trainingAction({state,revision,shop,levels,points:Number(coins),week:demoWeek},body)
      const selected=product(body.product)
      reset({state:next,revision:revision+1,model:body.wearRevision===undefined?model:shopOutfit(model,selected,body)})
      return true
    }catch(e){setError(e.message);return false}
  }
  function clear(){newSession(n=>n+1);reset({});setError('')}
  return <div className="sc-game">
    <div className="ls-test">
      <label>Testfigur<select aria-label="Testfigur" value={avatar} onChange={e=>{setAvatar(Number(e.target.value));clear()}}>
        {options.avatar.map((name,i)=><option key={i} value={i}>{name}</option>)}
      </select></label>
      <label>Avatarnivå<select aria-label="Avatarnivå" value={level} onChange={e=>{setLevel(Number(e.target.value));clear()}}>
        {Array.from({length:50},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
      </select></label>
      <label>Startmynt<input type="number" min="0" max="99999" value={coins}
        onChange={e=>{setCoins(e.target.value===''?'':Math.max(0,Math.min(99999,Math.trunc(e.target.value))));clear()}}/></label>
      <button type="button" onClick={clear}>Börja om</button>
      <strong>{center.coins.toLocaleString('sv-SE')} mynt kvar</strong>
    </div>
    <p>Testköp påverkar bara den här förhandsvisningen. Byter du testvillkor börjar du om.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="tc"><Shop key={session} testing initial={family.key}
      {...{player,center,send}}/></div>
  </div>
}

export default function ShopStudio(){
  const editor=useStudioEditor('shop',defaultShop)
  const {value,change,live,busy}=editor
  const [family,select]=useState(families[0])
  const [test,setTest]=useState(false)
  const list=selection(family.area,{value})
  const index=list.indexOf(family)
  const problem=shopError(value)
  function move(delta){
    const order=[...value.order]
    const from=order.indexOf(family.key),to=order.indexOf(list[index+delta].key)
    ;[order[from],order[to]]=[order[to],order[from]]
    change({...value,order})
  }
  function feature(id){
    const featured={...value.featured}
    if(id)featured[family.key]=id
    else delete featured[family.key]
    change({...value,featured})
  }
  function update(id,field,raw){
    const rule={...value.items[id],[field]:raw===''?'':Number(raw)}
    change({...value,items:{...value.items,[id]:rule}},id+field)
  }
  return <section className="ls-store" aria-label="Simbutiken för tränare">
    <header>
      <div><small>SWIM LEGENDS · TRÄNARVY</small><h2>Simbutiken</h2>
        <p>Välj vad simmarna ser först. Sätt pris och avatarnivå för varje modell.</p></div>
      <div role="group" aria-label="Butiksläge">
        <button type="button" aria-pressed={!test} onClick={()=>setTest(false)}>Sortiment</button>
        <button type="button" aria-pressed={test} disabled={busy||!!problem} onClick={()=>setTest(true)}>Testa som simmare →</button>
      </div>
    </header>
    <StudioBar editor={editor} problem={problem}/>
    {test&&!problem?<Sandbox key={JSON.stringify(value)} value={value} family={family}/>:
      <div className="ls-shelf">
        <nav aria-label="Välj träningsområde">
          {stations.map(a=><button type="button" key={a.id} aria-pressed={family.area===a}
            onClick={()=>select(selection(a,{value})[0])}>{a.name}</button>)}
        </nav>
        <aside>
          <h3>Ordning i butiken</h3>
          {list.map((f,i)=><button type="button" aria-pressed={f===family} key={f.key} onClick={()=>select(f)}>
            <span>0{i+1}</span><GearArt item={product(value.featured[f.key])||f.items[f.mode?0:1]}/>
            <b className="ls-wide">{f.name}</b><b className="ls-short">{shortNames[f.key]||f.name}</b>
          </button>)}
          <div>
            <button type="button" disabled={busy||index===0} onClick={()=>move(-1)}>↑ Flytta upp</button>
            <button type="button" disabled={busy||index===list.length-1} onClick={()=>move(1)}>↓ Flytta ned</button>
          </div>
        </aside>
        <div className="ls-prices">
          <div className="ls-feature">
            <div><small>{family.area.name} · Plats {index+1} av {list.length}</small><h3>{family.name}</h3></div>
            <label>Visa först
              <select aria-label="Visa först" disabled={busy} value={value.featured[family.key]||''} onChange={e=>feature(e.target.value)}>
                <option value="">Nästa uppgradering</option>
                {family.items.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          </div>
          <div className="ls-columns"><span>Modell och effekt</span><span>Mynt</span><span>Nivå</span></div>
          {family.items.map(item=><div key={item.id} className="ls-columns" style={{'--hue':item.color}}>
            <div><GearArt item={item}/><span><b>{item.label}</b><small>{effectText(item)}</small></span></div>
            {['cost','level'].map(field=>{
              const original=live.items[item.id]?.[field]??item[field]
              const n=value.items[item.id]?.[field]??item[field]
              return <label key={field}>
                <input type="number" inputMode="numeric" disabled={busy||!item.cost} min={field==='level'?minimumShopLevel(item):item.cost?1:0} max={field==='cost'?9999:50}
                  aria-label={item.name+(field==='cost'?' pris':' nivå')} value={n} onChange={e=>update(item.id,field,e.target.value)}/>
                {n!==original&&<small>Nu {original}</small>}
              </label>
            })}
          </div>)}
          <p>Avatarnivån bygger på XP och gäller i hela butiken. {family.key==='tech'
            ? 'Valor och högre modeller kräver minst Klubbnivå (11). Techdräkter ger tidsbonus i lopp. Träningsbonusen väljs separat. Efter 20 lopp kan simmaren ersätta dräkten för en fjärdedel av priset, avrundat uppåt.'
            : 'Vid uppgradering dras värdet av den bästa ägda modellen i serien av. Tidigare köp behålls.'}</p>
        </div>
      </div>}
  </section>
}
