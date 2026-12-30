import React,{useLayoutEffect,useRef,useState} from 'react'
import { availability,priced,product } from '../shared/legends-shop.js'
import { raceSuits,wearOutfit } from '../shared/legends-player.js'
import { shopOutfit,swimwearOnly } from '../shared/legends-outfit.js'
import { replacementPrice,suitCondition,suitLife } from '../shared/legends-tech-suits.js'
import { Illustration } from './legends-illustration.jsx'
import GearArt from './legends-shop-art.jsx'
import './legends-tech-shop.css'

const number=n=>n.toLocaleString('sv-SE')
const priceLabel=n=>number(n)+' mynt'

function SuitStats({stats,owned}){
  const {compression,left,meters,races,pbs,renewals}=stats
  const saving=(compression*.002).toLocaleString('sv-SE',{maximumFractionDigits:2})
  return <section className="ts-stats" aria-label="Kompression och statistik">
    <div className="ts-life" style={{'--life':!left?'#ff8e9c':left<=5?'var(--gold)':'#61f6d5'}}>
      <div className="ts-ring" role="meter" aria-label="Kompression" aria-valuenow={compression} aria-valuemin={0} aria-valuemax={100}>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="35"/>
          <circle cx="40" cy="40" r="35" pathLength="100" strokeDasharray={compression+' 100'}/>
        </svg>
        <b>{compression} %</b>
      </div>
      <div>
        <div className="ts-between"><strong>Kompression</strong><b>{left} av {suitLife} lopp kvar</b></div>
        <div className="ts-ticks" aria-hidden="true">{Array.from({length:suitLife},(_,i)=><i key={i} data-full={i<left}/>)}</div>
        <small>{left?'Upp till '+saving+' % kortare tid i lopp':'Utsliten · Ingen tidsbonus kvar'}</small>
      </div>
    </div>
    {owned&&<dl>
      {[[races,'Lopp'],[meters,'Meter'],[pbs,'Nya PB'],[renewals+1,'Exemplar']].map(([value,label])=>
        <div key={label}><dt>{label}</dt><dd>{number(value)}</dd></div>)}
    </dl>}
  </section>
}

export default function TechShop({family,item,player,center,send,select,pending,raceId,jammers,currentLevel,train}){
  const [fitting,tryOn]=useState(false)
  const [receipt,confirm]=useState('')
  const rail=useRef(null)
  const selected=family.items.findIndex(p=>p.id===item.id)
  const inRace=raceId===item.id
  const {owned,missing,price}=availability(center,item)
  const stats=suitCondition(center,item.id)
  const renew=owned&&!stats.left
  const cost=renew?replacementPrice(item):price
  const profile=raceSuits[item.profile]
  const collection=family.items.filter(entry=>center.owned.includes(entry.id)).length
  const training=product(center.extras?.turn)
  const preview=fitting&&swimwearOnly(wearOutfit(shopOutfit(player.model,item,{}),1))
  useLayoutEffect(()=>{
    const list=rail.current
    const node=list.children[selected]
    if(!node)return
    const step=list.children[1].offsetLeft-list.children[0].offsetLeft
    const columns=Math.round(list.clientWidth/step)
    list.scrollLeft=step*(selected-Math.floor((columns-1)/2))
  },[selected])
  function choose(entry){
    confirm('')
    select(entry)
  }
  async function purchase(){
    if(pending||missing||cost>center.coins||owned&&!renew)return
    const ok=await send({action:'gear',product:item.id,revision:center.revision,quotedPrice:cost,
      shopRevision:center.shop?.revision||0,...(renew&&{renew:true})})
    if(ok)confirm((renew?'Förnyad':'Köpt')+' · −'+priceLabel(cost))
  }
  async function wear(){
    if(pending||!owned)return
    const ok=await send({action:'equip',product:item.id,revision:center.revision,wearRevision:player.revision,remove:inRace})
    if(ok)confirm(inRace?'Dräkten är av i lopp.':item.label+' är vald för lopp.')
  }
  return <section className="ts-shop" aria-label="Techdräkter">
    <header className="ts-between">
      <h3>Techdräkter <small>{collection} av {family.items.length} ägda</small></h3>
      <div className="ts-switch">
        <button type="button" disabled={pending} aria-label="Föregående techdräkt" onClick={()=>choose(family.items.at(selected-1))}>‹</button>
        <span>{selected+1} / {family.items.length}</span>
        <button type="button" disabled={pending} aria-label="Nästa techdräkt" onClick={()=>choose(family.items[(selected+1)%family.items.length])}>›</button>
      </div>
    </header>
    <div className="ts-rail" role="group" aria-label="Välj techdräkt" ref={rail}>
      {family.items.map(entry=>{
        const suit=priced(entry,center.shop)
        const mine=center.owned.includes(suit.id)
        const left=mine&&suitCondition(center,suit.id).left
        const status=mine?(left?left+' lopp kvar':'Utsliten'):(currentLevel<suit.level?'Simhallen · nivå '+suit.level:'Upplåst')
        return <button type="button" key={suit.id} disabled={pending} aria-pressed={suit.id===item.id}
          aria-label={suit.name+(suit.id===raceId?', vald för lopp':'')+', '+status+(mine?'':', '+priceLabel(suit.cost))}
          style={{'--accent':suit.color}} onClick={()=>choose(entry)}>
          <GearArt item={suit} jammers={jammers}/>
          <span>{suit.id===raceId?'✓ ':''}{suit.label}</span>
          <small>{status}{!mine&&<><br/>{priceLabel(suit.cost)}</>}</small>
        </button>
      })}
    </div>
    <article className="ts-card" data-rarity={item.rarity}>
      <div className="ts-art">
        <div className="ts-lanes" aria-hidden="true"/>
        {fitting?<Illustration model={preview} view="stage"/>:<GearArt item={item} jammers={jammers}/>}
        <button type="button" aria-pressed={fitting} onClick={()=>tryOn(!fitting)}>{fitting?'Visa dräkten':'Prova på '+player.nickname}</button>
      </div>
      <div className="ts-info">
        <div className="ts-tags">
          {item.rarity&&<b>✦ Rare</b>}
          {jammers?'Jammer':'Knälång dräkt'} · {owned?'I samlingen':missing?'Kräver nivå '+item.level+' i Simhallen':'Upplåst i Simhallen'}
          {inRace&&<strong>✓ Vald för lopp</strong>}
        </div>
        <h4 aria-live="polite">{item.name}</h4>
        <p><b>{profile.name}</b> · {profile.detail}</p>
        <SuitStats {...{stats,owned}}/>
        {missing>0&&<div className="ts-unlock" role="status">
          <div><strong>Simhallen · du har nivå {currentLevel}</strong>
            <span>{number(missing)} Gainz kvar till nivå {item.level}. Träna vändningar eller starter med energi.</span></div>
          {train&&<button type="button" disabled={pending} onClick={train}>Träna vändningar →</button>}
        </div>}
        <div className="ts-payment">
          {(!owned||renew)&&<button type="button" className="sc-primary" disabled={pending||!!missing||cost>center.coins} onClick={purchase}>
            {missing?'Låst · '+priceLabel(cost):(renew?'Förnya':'Köp')+' · '+priceLabel(cost)}</button>}
          {owned&&<button type="button" className={inRace||renew?'':'sc-primary'} onClick={wear} disabled={pending}>
            {inRace?'Ta av i lopp':renew?'Välj utan tidsbonus':'Välj för lopp'}</button>}
        </div>
        {(!missing||cost>center.coins)&&<small role="status">{receipt|| (cost>center.coins?
          'Du saknar '+priceLabel(cost-center.coins)+'.':!owned?'Efter köp har du '+priceLabel(center.coins-cost)+' kvar.':
          renew?'Förnya för 20 nya lopp. Du behåller statistiken.':inRace?'Du använder modellen i din tävlingsstil.':'Du äger den här modellen.')}</small>}
      </div>
      <footer>Träningsbonus i Vändningar <strong>{training?.name||'Ingen vald'}</strong>{training&&' · Behålls när du byter techdräkt'}</footer>
    </article>
    <details>
      <summary>Så fungerar tävlingsdräkterna</summary>
      <p>Techdräkter låses upp med Gainz i Simhallen. Nivå 1 börjar på 0 Gainz, nivå 2 på 100, nivå 3 på 200 och nivå 4 på 300. Du behåller dina Gainz när du handlar.</p>
      <p>Välj för lopp uppdaterar din tävlingsstil. Du behåller dina vanliga kläder. Techdräkten ger en tidsbonus i spelet. Träningsdräkterna Start, Plus och Max ger extra Gainz i Vändningar.</p>
      <p>De första tio loppen har full kompression. Därefter avtar den till noll efter 20 lopp. Förnya för en fjärdedel av priset, avrundat uppåt. Du behåller dina resultat och dräktens utseende.</p>
      <p>Sparade testlopp, Rekordjakten, dueller och tourlopp räknas, även vid simulering. Träning, repriser, KM och lagkapp sliter inte på dräkten.</p>
      <p>Statistiken gäller alla exemplar av samma modell. Nya PB räknas när du förbättrar en tidigare tid.</p>
    </details>
  </section>
}
