import React, { useMemo, useState } from 'react'
import { exercises } from '../shared/legends-training.js'
import { catalog, families, stations, product, availability, bestOwned, effectText, priced, selection } from '../shared/legends-shop.js'
import { avatarCategory, clubCap, shopCapPrints, options, wearOutfit } from '../shared/legends-player.js'
import { levelAt, xpForLevel } from '../shared/legends-levels.js'
import { stages } from '../shared/legends-pacing.js'
import TitlePath from './legends-titles.jsx'
import TechShop from './legends-tech-shop.jsx'
import { editionFor, isSwimwear, wearable, wearProduct } from '../shared/legends-outfit.js'
import { capName } from './legends-graphics/caps.js'
import { Cap } from './legends-wardrobe.jsx'
import { Illustration } from './legends-illustration.jsx'
import GearArt from './legends-shop-art.jsx'
import './legends-shop.css'

export const shortNames = {
  swim:'Glasögon',cap:'Mössa',suit:'Träningsdräkt',watch:'Klocka',strength:'Vikter',shoes:'Lyftskor',wraps:'Lindor',straps:'Remmar',
  belt:'Bälte',grips:'Handtag',sneakers:'Skor',mat:'Matta',band:'Pulsband',tech:'Techdräkter',
}
function defaultProduct(center,family,raceId){
  const featured=family.items.find(item=>item.id===center.shop?.value.featured?.[family.key])
  if(featured)return featured
  if(family.key==='tech'){
    const active=family.items.find(item=>item.id===raceId)
    return active||bestOwned(center,family)||family.items[0]
  }
  const best=bestOwned(center,family)
  return family.items.find(item=>item.cost>(best?.cost||0))||best
}

const number=value=>value.toLocaleString('sv-SE')
const tempo=item=>Math.round(item.speed*100)+' %'
const bonus=item=>(item.bonus?'+':'')+item.bonus+' %'
const accessoryEffect=item=>item.value+(item.effect==='shield'?'':' %')
const effectLabels={shield:'Räddade missar',boost:'Extra Gainz',precision:'Bredare träffzon',control:'Lugnare tempo'}

function GearEffects({item,compare}){
  if(item.mode&&!compare)return <b>{effectText(item)}</b>
  const rows=item.mode ? [[effectLabels[item.effect],accessoryEffect]] :
    [['Tempo',tempo],['Gainz vid träff',bonus]]
  return <div className="gear-effects">
    {compare && <small>{compare.label} → {item.label}</small>}
    {rows.map(([label,format])=><div key={label}>
      <span>{label}</span>
      <b>{compare&&<span>{format(compare)} → </span>}{format(item)}</b>
    </div>)}
  </div>
}

function PriceBreakdown({item,price,credit,best}){
  return <div className="gear-price">
    <div>Ordinarie pris<b>{number(item.cost)} mynt</b></div>
    <div>Avdrag för {best.label}<b>−{number(credit)} mynt</b></div>
    <div>Ditt pris<b>{price?number(price)+' mynt':'Gratis'}</b></div>
  </div>
}

export function LoadoutButton({item,label,onClick,disabled,jammers}){
  return <button type="button" className="gear-equipped" onClick={onClick} disabled={disabled}>
    {item?<GearArt item={item} jammers={jammers}/>:<b aria-hidden="true">+</b>}
    <span>{label||item?.name||'Välj tillbehör'}<small>{item?.mode?effectText(item):'Simbutiken'}</small></span>
    <i aria-hidden="true">›</i>
  </button>
}

export default function Shop({initial,center,send,pending,train,player,openStudio,testing=false}){
  const raceId=wearOutfit(player.model,1).design?.print
  const first=families.find(f=>f.key===initial)||selection(stations[0],center.shop)[0]
  const [family,setFamily]=useState(first)
  const [choice,setItem]=useState(()=>defaultProduct(center,first,raceId))
  const [fitting,setFitting]=useState(false)
  const [print,setPrint]=useState(null)
  const item=useMemo(()=>priced(choice,center.shop),[choice,center.shop])
  const [receipt,setReceipt]=useState(null)
  const area=family.area
  const {owned,active,missing,short,best,credit,price}=availability(center,item)
  const upgrade=!owned && credit>0 && price>0
  const compare=!owned && price>0 && best
  const inventory=selection(area,center.shop)
  const mode=item.mode||area.modes[0]
  const current=product(center.extras[mode])
  const cap=item.icon==='cap'
  const tech=item.icon==='tech'
  const swimwear=isSwimwear(item)
  const jammers=avatarCategory(player.model.avatar)==='Herr'
  const wornPrint=player.model.cap
  const keepPrint=wornPrint===clubCap || (active && shopCapPrints.includes(wornPrint))
  const selectedPrint=cap ? (print??(keepPrint?wornPrint:editionFor(item))) : null
  const restyle=active&&cap&&print!==null&&print!==player.model.cap
  const preview=useMemo(()=>wearable(item) && wearProduct(player.model,item,selectedPrint),[player.model,item,selectedPrint])
  const equip=owned&&!active
  const selectable=!pending&&!missing&&!short&&(!active||item.mode)
  function select(next,choice=defaultProduct(center,next,raceId)){
    setFamily(next)
    setPrint(null)
    setItem(choice)
    if(!wearable(choice))setFitting(false)
    setReceipt(null)
  }
  async function purchase(){
    if(!selectable)return
    const action=owned?'equip':'gear'
    const remove=active&&!restyle
    const ok=await send({action,product:item.id,remove,revision:center.revision,
      ...(!remove && shopCapPrints.includes(selectedPrint) && {capPrint:selectedPrint}),
      ...(!owned && {quotedPrice:price,shopRevision:center.shop?.revision||0}),
      // Training bonuses never change an outfit.
      ...(preview&&!swimwear&&!remove && {wearRevision:player.revision})})
    if(!ok)return
    if(swimwear){
      setFitting(false)
      setReceipt({text:remove?'Träningsbonusen är av.':'Bonus på · '+item.name,
        ...(!owned&&{price})})
      return
    }
    setReceipt(!owned?{text:(upgrade?'Uppgraderat till ':'Du använder nu ')+item.name,price}:
      {text:restyle?'Nytt motiv · '+capName(selectedPrint,player.model.swimClub):active?'Träningsbonusen är av.':'Utrustningen är vald.'})
  }
  const {avatarXp=0,avatarLevels}=center
  const {level:currentLevel,percent,remaining}=levelAt(avatarXp,avatarLevels)
  const title=stages.findLast(([min])=>min<=currentLevel)[1]
  const upcoming=catalog.map(entry=>priced(entry,center.shop)).filter(entry=>entry.level>currentLevel&&!center.owned.includes(entry.id))
    .sort((a,b)=>a.level-b.level)
  const unlock=upcoming[0]
  const more=unlock?upcoming.filter(entry=>entry.level===unlock.level).length-1:0
  const xpLeft=missing?xpForLevel(item.level,avatarLevels)-avatarXp:0
  const note=item.mode
    ? item.effect==='shield'?'En räddad miss ger 50 spelpoäng och räknas som träff. Skyddet fylls på varje omgång.':
      item.effect==='boost'?'Ger extra Gainz för träffar när du använder energi.':
      item.effect==='precision'?'Du får mer plats att träffa grönt.':'Markören rör sig långsammare så du får mer tid.'
    : area.id==='dryland'?'Hopprepet ingår i landpaketet. Samma tempo och bonus gäller för alla övningar på land.':
      area.id==='strength'?'Samma tempo och bonus gäller för knäböj, bänkpress, marklyft och chins.':
      'Styr tempot och bonusen i Vändningsjakten.'
  return <div className="gear-shop" style={{'--gear':item.color}}>
    <div className="gear-heading">
      <h2>Simbutiken</h2>
      <span>{center.owned.length} av {catalog.filter(x=>x.cost).length} <span>i samlingen</span></span>
    </div>
    <div className="gear-tabs" role="group" aria-label="Träningsområde">
      {stations.map(a=><button type="button" key={a.id} aria-pressed={a===area} disabled={pending}
        onClick={()=>select(selection(a,center.shop)[0])}>{a.name}</button>)}
    </div>
    <section className="gear-progress" aria-label="Din avatarnivå">
      <div className="gear-level">
        <b>Avatarnivå {currentLevel} · {title}</b>
        <span>{number(avatarXp)} XP · {number(remaining)} XP till nivå {currentLevel+1}</span>
      </div>
      <div className="tc-track" aria-hidden="true"><i style={{width:percent+'%'}}/></div>
      <div className="gear-explain">
        <span>Din avatarnivå gäller i hela Simbutiken.</span>
        {unlock&&<span>Nivå {unlock.level} låser upp {unlock.name}{more?' och '+more+' till':''}.</span>}
      </div>
      <TitlePath level={currentLevel} levels={avatarLevels}/>
    </section>
    <div className="gear-kinds" role="group" aria-label="Utrustningstyp" style={{'--kinds':inventory.length}}>
      {inventory.map(f=>{
        const selected=f===family
        const chosen=f.items.find(k=>f.key==='tech'?raceId===k.id:availability(center,k).active)
        const owned=!!bestOwned(center,f)?.cost
        const featured=chosen||defaultProduct(center,f,raceId)
        const name=shortNames[f.key]||f.name
        return <button type="button" key={f.key} aria-label={name} disabled={pending} data-kind={f.key}
          aria-pressed={selected} onClick={()=>select(f,featured)}>
          <GearArt item={selected?item:featured} jammers={jammers}/>
          <span>{name}</span>
          {owned&&<i aria-label={chosen?.cost?'Används':'Äger'}>{chosen?.cost?'✓':'•'}</i>}
        </button>
      })}
    </div>
    {tech?<TechShop {...{center,player,pending,send,jammers,raceId,item,family,currentLevel,xpLeft}} train={testing?null:()=>train(area,mode)} select={entry=>select(family,entry)}/>:<>
    <div className="gear-rack">
      <div className="gear-variants" role="group" aria-label="Modell" style={{'--columns':family.items.length}}>
        {family.items.map(base=>{
          const entry=priced(base,center.shop)
          const status=availability(center,entry)
          return <button key={entry.id} type="button" aria-pressed={item.id===entry.id} disabled={pending}
            onClick={()=>select(family,base)} style={{'--hue':entry.color}}
            aria-label={entry.name+', '+(status.active?'vald':status.owned?'ägs':
              (status.missing?'kräver avatarnivå '+entry.level+', ':'')+(status.price?status.price+' mynt':'gratis'))}>
            <GearArt item={entry} jammers={jammers}/>
            <span>{entry.label}<small>{status.active?(swimwear?'Bonus på':'Vald'):status.owned?'Äger':status.missing?'Kräver avatarnivå '+entry.level:'Upplåst'}</small></span>
            <b>{status.owned?'✓':status.price?number(status.price)+' ◉':'Gratis'}</b>
          </button>
        })}
      </div>
      <div className="gear-display" data-purchased={receipt?.price!=null}>
        <div className="gear-spot">
          {preview && fitting ? <div className="kit-fitting">
            <Illustration model={preview} view={['swim','cap'].includes(item.icon)?'face':['fins','suit'].includes(item.icon)?'stage':'torso'}/>
          </div>:cap?<Cap club={player.model.swimClub} id={selectedPrint} className="gear-art gear-cap"/>:<GearArt item={item} jammers={jammers}/>}
          {preview&&<button type="button" className="gear-try" aria-pressed={fitting} disabled={pending}
            onClick={()=>setFitting(!fitting)}>{fitting?'Visa produkt':'Prova på '+player.nickname}</button>}
          {receipt?.price!=null && <div className="gear-sparkles" aria-hidden="true">
            {[0,1,2,3,4,5,6,7].map(i=><i style={{'--angle':i*45+'deg'}} key={i}>✦</i>)}
          </div>}
        </div>
        <div className="gear-description">
          <div className="sc-caption">{area.name} · {owned?'I samlingen':missing?'Kräver avatarnivå '+item.level:'Upplåst'}</div>
          <h3 aria-live="polite">{item.name}{cap && ' · '+capName(selectedPrint,player.model.swimClub)}{item.icon==='swim' && ' · '+options.goggles[preview.goggles]}</h3>
          <GearEffects item={item} compare={compare}/>
          <p>{(item.mode?exercises[mode].title+' · ':'')+note}</p>
          {swimwear?<small>Träningsbonusen håller för alltid. Din techdräkt för lopp påverkas inte. Byt stil under Badkläder.</small>:cap ? <small>Motiven är gratis i Avatarstudion. Priset gäller träningsbonusen.</small> : preview && <small>{active?'Ändra stilen fritt i Avatarstudion.':'Din avatar får stilen när du väljer modellen.'}</small>}
          {item.mode&&current&&!active&&<small>Ersätter {current.name} i {exercises[mode].title.toLowerCase()}. Du behåller båda.</small>}
        </div>
        {cap && <div className="gear-prints" role="group" aria-label="Mössmotiv">
          {[editionFor(item),...shopCapPrints].map(id=><button type="button" key={id}
            title={capName(id,player.model.swimClub)} aria-label={capName(id,player.model.swimClub)} aria-pressed={id===selectedPrint} disabled={pending}
            onClick={()=>{setPrint(id);setReceipt(null)}}>
            <Cap club={player.model.swimClub} id={id}/>
          </button>)}
        </div>}
        {!owned && credit>0 && <PriceBreakdown {...{item,price,credit,best}}/>}
        <div className="gear-payment">
          <div role="status">
            {receipt ? <>
              <strong>✓ {receipt.text}</strong>
              {receipt.price!=null && <span>{receipt.price?'Betalat '+number(receipt.price)+' mynt':'Gratis'} · {number(center.coins)} mynt kvar</span>}
            </> : owned ? active?(swimwear?'Träningsbonus på':'Används nu'):'Finns i din samling' : <>
              {missing>0 && <span>{number(xpLeft)} XP kvar till avatarnivå {item.level}.</span>}
              {short>0 && <span>Du saknar {number(short)} mynt.</span>}
              {!missing&&!short && <span>{price?'Efter köpet har du '+number(center.coins-price)+' mynt kvar.':'En bättre modell finns redan i din samling.'}</span>}
              {upgrade && <span>Du behåller dina tidigare modeller.</span>}
            </>}
          </div>
          <button type="button" disabled={!selectable} className={owned?'gear-use':'sc-primary'} onClick={()=>purchase()}>
            {pending?'Sparar…':missing?'Avatarnivå '+item.level+' krävs':restyle?'Byt motiv gratis':
              equip?(swimwear?'Aktivera bonus':'Använd'):active?(item.mode?'Ta bort bonus':'Vald'):
              swimwear?(price?'Köp med bonus · '+number(price)+' mynt':'Hämta med bonus gratis'):
              !price?'Hämta och använd gratis':(upgrade?'Uppgradera':'Köp och använd')+' · '+number(price)+' mynt'}</button>
          {!testing&&<div className="gear-actions">
            <button type="button" className="sc-quiet" onClick={()=>train(area,mode)} disabled={pending}>
              {exercises[mode].title} →
            </button>
            {preview && <button type="button" className="sc-quiet" disabled={pending} onClick={()=>openStudio(swimwear?'swimwear':'studio')}>
              {swimwear?'Välj badkläder':'Avatarstudio'} →
            </button>}
          </div>}
        </div>
      </div>
    </div>
    <details>
      <summary>Hur fungerar uppgraderingar och nivåer?</summary>
      <p>För träningsutrustning drar vi av värdet på den bästa modellen du äger i samma serie, även när du använder en annan. Du kan hoppa över steg och hämta enklare modeller gratis senare.</p>
      {center.shopRefund>0 && <p>Du har fått tillbaka {number(center.shopRefund)} mynt för dina tidigare köp när vi införde uppgraderingar. De ingår redan i ditt saldo.</p>}
      <p>Du får XP när du tränar. Din avatarnivå låser upp modeller i alla tre områden. Gainz utvecklar dina färdigheter. Du behöver också spelmynt. En poäng i Min nivå ger ett mynt och du behåller dina nivåpoäng när du handlar. Under betatestet kan din tränare ge dig extra spelmynt.</p>
      <p>Du kan välja en grundutrustning per område och ett tillbehör per övning. Byt eller ta av när du vill. Alla effekter gäller i spelet.</p>
    </details>
    </>}
  </div>
}
