import React, { useMemo, useState } from 'react'
import { exercises } from '../shared/legends-training.js'
import { catalog, families, stations, product, level, stationGainz, availability, bestOwned, effectText, priced, selection } from '../shared/legends-shop.js'
import { avatarCategory, clubCap, shopCapPrints, options, wearOutfit } from '../shared/legends-player.js'
import { replacementPrice, suitCondition, suitLife } from '../shared/legends-tech-suits.js'
import { editionFor, isSwimwear, wearable, wearProduct } from '../shared/legends-outfit.js'
import { capName } from './legends-graphics/caps.js'
import { Cap } from './legends-wardrobe.jsx'
import { Illustration } from './legends-illustration.jsx'
import GearArt from './legends-shop-art.jsx'
import './legends-shop.css'

export const shortNames = {
  swim:'Glasögon',cap:'Mössa',suit:'Dräkt',watch:'Klocka',strength:'Vikter',shoes:'Lyftskor',wraps:'Lindor',straps:'Remmar',
  belt:'Bälte',grips:'Handtag',sneakers:'Skor',mat:'Matta',band:'Pulsband',tech:'Techdräkter',
}
function defaultProduct(center,family){
  const featured=family.items.find(item=>item.id===center.shop?.value.featured?.[family.key])
  if(featured)return featured
  if(family.key==='tech'){
    const active=family.items.find(item=>item.id===center.extras?.turn)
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

function SuitStats({stats,owned,renew,item,pending,coins}){
  const {left,races,meters,pbs,renewals,compression}=stats
  const cost=replacementPrice(item)
  return <div className="gear-condition">
    <div><b>{left?left+' av '+suitLife+' lopp kvar':'Utsliten'}</b><span>Kompression {compression} %</span></div>
    <div className="gear-life" aria-hidden="true">{Array.from({length:suitLife},(_,i)=>
      <i key={i} data-full={i<left}/>)}</div>
    {owned&&<div className="gear-stats">
      <span>Lopp<b>{number(races)}</b></span><span>Meter<b>{number(meters)}</b></span>
      <span>PB-sänkningar<b>{pbs}</b></span><span>Dräkter<b>{renewals+1}</b></span>
    </div>}
    {!left&&<div className="gear-replace">
      <span>Behåll stilen eller ersätt dräkten för 20 nya lopp. Statistiken följer med.</span>
      <button type="button" className="sc-primary" onClick={renew} disabled={pending||coins<cost}>
        {coins<cost?'Saknar '+number(cost-coins)+' mynt':'Förnya och aktivera bonus · '+number(cost)+' mynt'}</button>
    </div>}
    <details>
      <summary>Så fungerar slitaget</summary>
      <p>Dräkten ger upp till 0,2 % kortare tid i spelet. Efter tio lopp börjar kompressionen avta. När den är slut behåller du dräktens utseende, profil och träningsbonus.</p>
      <p>Sparade testlopp, Rekordjakten, dueller och tourlopp räknas, även när du simulerar. Träning, repriser, KM och lagkapp sliter inte på dräkten.</p>
      <p>Vill du spara dräkten till nästa tävling? Ta av den under Badkläder i Avatarstudion. Du behåller träningsbonusen.</p>
      <p>Statistiken gäller alla exemplar av samma modell. Första tiden i en gren är en startpunkt. Bara förbättringar av tidigare PB räknas här.</p>
    </details>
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
  const first=families.find(f=>f.key===initial)||selection(stations[0],center.shop)[0]
  const [family,setFamily]=useState(first)
  const [choice,setItem]=useState(()=>defaultProduct(center,first))
  const [fitting,setFitting]=useState(false)
  const [print,setPrint]=useState(null)
  const item=useMemo(()=>priced(choice,center.shop),[choice,center.shop])
  const [receipt,setReceipt]=useState(null)
  const area=family.area
  const gainz=stationGainz(center,area)
  const {owned,active,missing,short,best,credit,price}=availability(center,item)
  const upgrade=!owned && credit>0 && price>0
  const compare=!owned && price>0 && best
  const stock=selection(area,center.shop)
  const suits=stock.filter(f=>isSwimwear(f.items[0]))
  const inventory=stock.filter(f=>!suits.includes(f)||f===suits[0])
  const mode=item.mode||area.modes[0]
  const current=product(center.extras[mode])
  const cap=item.icon==='cap'
  const tech=item.icon==='tech'
  const swimwear=isSwimwear(item)
  const inRace=tech&&wearOutfit(player.model,1).design?.print===item.id
  const jammers=avatarCategory(player.model.avatar)==='Herr'
  const stats=tech&&suitCondition(center,item.id)
  const wornPrint=player.model.cap
  const keepPrint=wornPrint===clubCap || (active && shopCapPrints.includes(wornPrint))
  const selectedPrint=cap ? (print??(keepPrint?wornPrint:editionFor(item))) : null
  const restyle=active&&cap&&print!==null&&print!==player.model.cap
  const preview=useMemo(()=>wearable(item) && wearProduct(player.model,item,selectedPrint),[player.model,item,selectedPrint])
  const equip=owned&&!active
  const selectable=!pending&&!missing&&!short&&(!active||item.mode)
  function select(next,choice=defaultProduct(center,next)){
    setFamily(next)
    setPrint(null)
    setItem(choice)
    if(!wearable(choice))setFitting(false)
    setReceipt(null)
  }
  async function purchase(renew=false){
    if(!selectable)return
    const action=owned&&!renew?'equip':'gear'
    const remove=active&&!restyle&&!renew
    const ok=await send({action,product:item.id,remove,revision:center.revision,
      ...(!remove && shopCapPrints.includes(selectedPrint) && {capPrint:selectedPrint}),
      ...(!owned && {quotedPrice:price,shopRevision:center.shop?.revision||0}),
      ...(renew&&{renew:true,quotedPrice:replacementPrice(item),shopRevision:center.shop?.revision||0}),
      // Buying or switching a swimwear bonus leaves all looks and race wear to the wardrobe.
      ...(preview&&!swimwear&&!remove && {wearRevision:player.revision})})
    if(!ok)return
    if(swimwear){
      setFitting(false)
      setReceipt({text:remove?'Träningsbonusen är av.':(renew?'Ny dräkt · 20 lopp kvar. ':'')+'Bonus på · '+item.name,
        ...(!owned||renew?{price:renew?replacementPrice(item):price}:{})})
      return
    }
    setReceipt(!owned?{text:(upgrade?'Uppgraderat till ':'Du använder nu ')+item.name,price}:
      {text:restyle?'Nytt motiv · '+capName(selectedPrint,player.model.swimClub):active?'Träningsbonusen är av.':'Utrustningen är vald.'})
  }
  const stationLabel=area.id==='swim'?'simhallen':area.id==='strength'?'gymmet':'landträningen'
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
    <div className="gear-level">
      <b>Nivå {level(gainz)}</b>
      <div className="tc-track" aria-hidden="true"><i style={{width:gainz%100+'%'}}/></div>
      <span>{gainz%100} / 100 Gainz</span>
    </div>
    <div className="gear-kinds" role="group" aria-label="Utrustningstyp" style={{'--kinds':inventory.length}}>
      {inventory.map(f=>{
        const grouped=suits.includes(f)
        const variants=grouped?suits:[f]
        const selected=variants.includes(family)
        const chosen=variants.flatMap(v=>v.items).find(k=>availability(center,k).active)
        const owned=variants.some(v=>bestOwned(center,v)?.cost)
        const featured=grouped&&chosen?chosen:defaultProduct(center,f)
        const target=variants.find(v=>v.items.includes(featured))||f
        const name=grouped?(jammers?'Badbyxor':'Baddräkter'):f.name
        return <button type="button" key={f.key} aria-label={name} disabled={pending}
          aria-pressed={selected} onClick={()=>select(target,featured)}>
          <GearArt item={selected?item:featured} jammers={jammers}/>
          <span>{grouped?name:shortNames[f.key]||f.name}</span>
          {owned&&<i aria-label={chosen?.cost?'Används':'Äger'}>{chosen?.cost?'✓':'•'}</i>}
        </button>
      })}
    </div>
    {swimwear&&<div className="gear-tabs gear-swimwear" role="group" aria-label="Typ av badkläder">
      {suits.map(f=><button type="button" key={f.key} aria-pressed={family===f} disabled={pending}
        onClick={()=>select(f)}>{f.key==='tech'?'Techdräkter':'Start, Plus och Max'}</button>)}
    </div>}
    <div className={tech?'gear-rack gear-collection':'gear-rack'}>
      <div className="gear-variants" role="group" aria-label="Modell" style={{'--columns':family.items.length}}>
        {family.items.map(base=>{
          const entry=priced(base,center.shop)
          const status=availability(center,entry)
          return <button key={entry.id} type="button" aria-pressed={item.id===entry.id} disabled={pending} data-rarity={entry.rarity}
            onClick={()=>select(family,base)} style={{'--hue':entry.color}}
            aria-label={entry.name+(entry.rarity==='rare'?', Rare':'')+', '+(status.active?'vald':status.owned?'ägs':
              (status.missing?'kräver nivå '+entry.level+', ':'')+(status.price?status.price+' mynt':'gratis'))}>
            <GearArt item={entry} jammers={jammers}/>
            {entry.rarity==='rare'&&<em className="gear-rare">✦ Rare</em>}
            <span>{entry.label}<small>{status.active?(swimwear?'Bonus på':'Vald'):status.owned?'Äger':status.missing||tech?'Nivå '+entry.level:'Upplåst'}</small></span>
            <b>{status.owned?'✓':status.price?number(status.price)+' ◉':'Gratis'}</b>
          </button>
        })}
      </div>
      <div className="gear-display" data-purchased={receipt?.price!=null} data-rarity={item.rarity}>
        <div className="gear-spot">
          {preview && fitting ? <div className="kit-fitting">
            <Illustration model={preview} view={['swim','cap'].includes(item.icon)?'face':['fins','suit','tech'].includes(item.icon)?'stage':'torso'}/>
          </div>:cap?<Cap club={player.model.swimClub} id={selectedPrint} className="gear-art gear-cap"/>:<GearArt item={item} jammers={jammers}/>}
          {preview&&<button type="button" className="gear-try" aria-pressed={fitting} disabled={pending}
            onClick={()=>setFitting(!fitting)}>{fitting?'Visa produkt':'Prova på '+player.nickname}</button>}
          {receipt?.price!=null && <div className="gear-sparkles" aria-hidden="true">
            {[0,1,2,3,4,5,6,7].map(i=><i style={{'--angle':i*45+'deg'}} key={i}>✦</i>)}
          </div>}
        </div>
        <div className="gear-description">
          <div className="sc-caption">{item.rarity==='rare'&&<em className="gear-rare">✦ Rare</em>}{tech?(jammers?'Jammer':'Knälång dräkt'):area.name} · {owned?'I samlingen':'Nivå '+item.level}</div>
          <h3 aria-live="polite">{item.name}{cap && ' · '+capName(selectedPrint,player.model.swimClub)}{item.icon==='swim' && ' · '+options.goggles[preview.goggles]}</h3>
          {tech?<b>{options.raceSuit[item.profile]} · {effectText(item)}</b>:<GearEffects item={item} compare={compare}/>}
          <p>{(item.mode?exercises[mode].title+' · ':'')+note}</p>
          {swimwear?<small>Här väljer du träningsbonus. Byt modell under Badkläder.{tech&&(inRace?
            ' Du har den här dräkten på i lopp.':' Ta på dräkten där för upp till 0,2 % extra fart i lopp.')}</small>:cap ? <small>Motiven är gratis i Avatarstudion. Priset gäller träningsbonusen.</small> : preview && <small>{active?'Ändra stilen fritt i Avatarstudion.':'Din avatar får stilen när du väljer modellen.'}</small>}
          {item.mode&&current&&!active&&<small>Ersätter {current.name} i {exercises[mode].title.toLowerCase()}. Du behåller båda.</small>}
        </div>
        {tech&&<SuitStats {...{stats,owned,item,pending}} coins={center.coins} renew={()=>purchase(true)}/>}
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
              {missing>0 && <span>Samla {missing} Gainz till i {stationLabel} för nivå {item.level}.</span>}
              {short>0 && <span>Du saknar {number(short)} mynt.</span>}
              {!missing&&!short && <span>{price?'Efter köpet har du '+number(center.coins-price)+' mynt kvar.':'En bättre modell finns redan i din samling.'}</span>}
              {upgrade && <span>Du behåller dina tidigare modeller.</span>}
            </>}
          </div>
          <button type="button" disabled={!selectable} className={owned?'gear-use':'sc-primary'} onClick={()=>purchase()}>
            {pending?'Sparar…':missing?'Låst · nivå '+item.level:restyle?'Byt motiv gratis':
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
      <p>Varje techdräkt köps separat och har 20 lopp med kompression. Ett nytt exemplar kostar en fjärdedel av modellens pris, avrundat uppåt.</p>
      <p>För övrig utrustning drar vi av värdet på den bästa modellen du äger i samma serie, även när du använder en annan. Du kan hoppa över steg och hämta enklare modeller gratis senare.</p>
      {center.shopRefund>0 && <p>Du har fått tillbaka {number(center.shopRefund)} mynt för dina tidigare köp när vi införde uppgraderingar. De ingår redan i ditt saldo.</p>}
      <p>Varje område har en egen nivå. Alla övningar i samma område bidrar. För varje 100 Gainz stiger du en nivå. Du behöver också spelmynt. En poäng i Min nivå ger ett mynt och du behåller dina nivåpoäng när du handlar. Under betatestet kan din tränare ge dig extra spelmynt.</p>
      <p>Du kan välja en grundutrustning per område och ett tillbehör per övning. Byt eller ta av när du vill. Alla effekter gäller i spelet.</p>
    </details>
  </div>
}
