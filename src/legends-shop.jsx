import React, { useState } from 'react'
import { exercises } from '../shared/legends-training.js'
import { catalog, families, stations, product, level, stationGainz, availability, owns, effectText } from '../shared/legends-shop.js'
import { wearable, wearProduct } from '../shared/legends-outfit.js'
import { Illustration } from './legends-illustration.jsx'
import GearArt from './legends-shop-art.jsx'
import './legends-shop.css'

const shortNames = {
  swim:'Glasögon',cap:'Mössa',suit:'Dräkt',watch:'Klocka',wraps:'Lindor',straps:'Remmar',
  belt:'Bälte',grips:'Handtag',sneakers:'Skor',mat:'Matta',band:'Pulsband',
}
function defaultProduct(center,family){
  return family.items.find(item=>item.cost&&availability(center,item).active)
    ||family.items.filter(item=>item.cost&&owns(center,item)).at(-1)
    ||family.items.find(item=>!owns(center,item))
}

export function LoadoutButton({item,label,onClick,disabled}){
  return <button type="button" className="gear-equipped" onClick={onClick} disabled={disabled}>
    {item?<GearArt item={item}/>:<b aria-hidden="true">+</b>}
    <span>{label||item?.name||'Välj tillbehör'}<small>{item?.mode?effectText(item):'Materialshoppen'}</small></span>
    <i aria-hidden="true">›</i>
  </button>
}

export default function Shop({initial,center,send,pending,train,player,openStudio}){
  const first=families.find(f=>f.key===initial)
  const [family,setFamily]=useState(first)
  const [item,setItem]=useState(()=>defaultProduct(center,first))
  const [receipt,setReceipt]=useState('')
  const area=family.area
  const gainz=stationGainz(center,area)
  const {owned,active,missing,short}=availability(center,item)
  const inventory=families.filter(f=>f.area===area)
  const mode=item.mode||area.modes[0]
  const current=product(center.extras[mode])
  const preview=wearable(item) && wearProduct(player.model,item)
  const equip=owned&&!active
  const selectable=!pending&&!missing&&!short&&(!active||item.mode)
  function select(next,choice=defaultProduct(center,next)){
    setFamily(next)
    setItem(choice)
    setReceipt('')
  }
  async function purchase(){
    if(!selectable)return
    const action=owned?'equip':'gear'
    const ok=await send({action,product:item.id,remove:active,revision:center.revision,
      ...(preview&&!active && {wearRevision:player.revision})})
    if(ok)setReceipt(!owned?'Köpt! Du använder nu '+item.name+'.':active?'Träningsbonusen är av.':'Utrustningen är vald.')
  }
  const stationLabel=area.id==='swim'?'simhallen':area.id==='strength'?'gymmet':'landträningen'
  const note=item.mode
    ? item.effect==='shield'?'En räddad miss ger 50 spelpoäng och räknas som träff. Skyddet fylls på varje omgång.':
      item.effect==='boost'?'Ger extra Gainz för träffar när du använder energi.':
      item.effect==='precision'?'Du får mer plats att träffa grönt.':'Markören rör sig långsammare så du får mer tid.'
    : area.id==='dryland'?'Hopprepet ingår i landpaketet. Samma tempo och bonus gäller för alla tre övningar på land.':
      area.id==='strength'?'Samma tempo och bonus gäller för knäböj, bänkpress och viktade pullups.':
      'Styr tempot och bonusen i Vändningsjakten.'
  return <div className="gear-shop" style={{'--gear':item.color}}>
    <div className="gear-heading">
      <h2>Materialshoppen</h2>
      <span>{center.owned.length} av {catalog.filter(x=>x.cost).length} köpta</span>
    </div>
    <div className="gear-tabs" role="group" aria-label="Träningsområde">
      {stations.map(a=><button type="button" key={a.id} aria-pressed={a===area} disabled={pending}
        onClick={()=>select(families.find(f=>f.area===a))}>{a.name}</button>)}
    </div>
    <div className="gear-level">
      <b>Nivå {level(gainz)}</b>
      <div className="tc-track" aria-hidden="true"><i style={{width:gainz%100+'%'}}/></div>
      <span>{gainz%100} / 100 Gainz</span>
    </div>
    <div className="gear-kinds" role="group" aria-label="Utrustningstyp">
      {inventory.map(f=>{
        const chosen=f.items.find(k=>availability(center,k).active)
        const owned=f.items.some(k=>k.cost&&owns(center,k))
        return <button type="button" key={f.key} aria-label={f.name} disabled={pending}
          aria-pressed={family.key===f.key} onClick={()=>select(f)}>
          <GearArt item={chosen||f.items[0]}/>
          <span>{shortNames[f.key]||f.name}</span>
          {owned&&<i aria-label={chosen?.cost?'Används':'Äger'}>{chosen?.cost?'✓':'•'}</i>}
        </button>
      })}
    </div>
    <div className="gear-rack">
      <div className="gear-variants" role="group" aria-label="Modell" style={{'--columns':family.items.length}}>
        {family.items.map(entry=>{
          const status=availability(center,entry)
          return <button key={entry.id} type="button" aria-pressed={item===entry} disabled={pending}
            onClick={()=>select(family,entry)} style={{'--hue':entry.color}} aria-label={entry.name}>
            <GearArt item={entry}/>
            <span>{entry.label}<small>{status.active?'Vald':status.owned?'Äger':status.missing?'Nivå '+entry.level:'Tillgänglig'}</small></span>
            <b>{status.owned?'✓':entry.cost+' S'}</b>
          </button>
        })}
      </div>
      <div className="gear-display">
        <div className="gear-spot">
          {preview ? <div className="kit-fitting">
            <Illustration model={preview} view={['swim','cap'].includes(item.icon)?'face':item.icon==='fins'?'stage':'torso'}/>
            <small>Provrum · {player.nickname}</small>
          </div>:<GearArt item={item}/>}
        </div>
        <div className="gear-description">
          <div className="sc-caption">{item.mode?'Tillbehör · '+exercises[mode].title:'Grundutrustning · '+area.name}</div>
          <h3>{item.name}</h3>
          <b>{effectText(item).replaceAll(' %','\u00a0%')}</b>
          <p>{note}</p>
          {preview && <small>{active?'Ändra stilen fritt i Avatarstudion.': 'När du väljer den här får din avatar stilen direkt.'}</small>}
          {item.mode&&current&&!active&&<small>Ersätter {current.name} i {exercises[mode].title.toLowerCase()}. Du behåller båda.</small>}
        </div>
        <div className="gear-payment">
          <div role="status">{receipt||(owned?(active?'Används nu':'Finns i din samling'):
            missing?'Samla '+missing+' Gainz till i '+stationLabel+' för nivå '+item.level+'.':
              short?'Du saknar '+short+' mynt.':'Efter köpet har du '+(center.coins-item.cost)+' mynt kvar.')}</div>
          <button type="button" disabled={!selectable} className={owned?'gear-use':'sc-primary'} onClick={purchase}>
            {pending?'Sparar…':missing?'Låst · nivå '+item.level:equip?'Använd':active?(item.mode?'Ta bort bonus':'Vald'):
            'Köp och använd · '+item.cost+' mynt'}</button>
          {preview && <button type="button" className="sc-quiet" disabled={pending} onClick={openStudio}>
            Avatarstudio →
          </button>}
          <button type="button" className="sc-quiet" onClick={()=>train(area,mode)} disabled={pending}>
            Till övningen · {exercises[mode].title} →
          </button>
        </div>
      </div>
    </div>
    <details>
      <summary>Hur låser jag upp utrustning?</summary>
      <p>Varje område har en egen nivå. Alla övningar i samma område bidrar. För varje 100 Gainz stiger du en nivå. Du behöver också spelmynt. En poäng i Min nivå ger ett mynt och du behåller dina nivåpoäng när du handlar. Under betatestet kan din tränare ge dig extra spelmynt.</p>
      <p>Du kan välja en grundutrustning per område och ett tillbehör per övning. Byt eller ta av när du vill. Alla effekter gäller i spelet.</p>
    </details>
  </div>
}
