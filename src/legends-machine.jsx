import React,{useEffect,useRef,useState} from 'react'
import { coinsPerEnergy,snacks,snackTarget } from '../shared/legends-snacks.js'
import { Buddy } from './legends-hangout.jsx'
import './legends-machine.css'

const when=time=>new Date(Math.ceil(time/60000)*60000).toLocaleString('sv-SE',{timeZone:'Europe/Stockholm',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})

export default function Machine({player,person,save,setBusy}){
  const [offer,show]=useState(null)
  const [receipt,tell]=useState(null)
  const [item,select]=useState(null)
  const [error,fail]=useState('')
  const [pending,wait]=useState(false)
  const send=useRef(save)
  const working=useRef(false)
  send.current=save
  const gameId=player.gameId
  useEffect(()=>{
    let current=true
    send.current({action:'snack-open',gameId}).then(res=>{
      if(current)show(res.machine)
    }).catch(e=>{if(current)fail(e.message||'Kunde inte öppna automaten.')})
    return ()=>{current=false}
  },[gameId])
  async function buy(apple=false){
    if(working.current)return
    working.current=true
    setBusy(true)
    wait(true)
    fail('')
    const {day,revision,price,refill}=offer
    try{
      const data=await send.current({day,revision,gameId,...(apple?
        {action:'snack-apple',energy:offer.apple}:{action:'snack-buy',item,price,energy:refill})})
      tell(data.receipt)
      show(data.machine)
      select(null)
    }catch(e){
      show(null)
      fail(e.message||'Svaret saknas. Uppdatera saldot för att se om köpet gick igenom.')
    }finally{
      wait(false)
      setBusy(false)
      working.current=false
    }
  }
  if(error)return <p role="alert">{error} Använd Uppdatera för att hämta saldot.</p>
  if(!offer)return <p role="status">Kollar mynt och energi…</p>
  const {energy,coins,price,refill,reason,nextPurchase}=offer
  const apple=reason==='apple'
  const snack=snacks[receipt?.item]
  const message=receipt?snack?.reaction||'Mums! Tack för äpplet!':
    apple?'Jag har ett gratisäpple kvar idag!':
    reason==='full'?'Jag har redan energi för en övning!':
    reason==='wait'?'Jag har redan fått ett mellanmål de senaste sju dygnen.':
    reason==='coins'?'Vi sparar mynten till nästa gång.':'Vad är vi sugna på?'
  return <section className="lc-machine" aria-label="Mellanmålsautomaten">
    <div className="lc-counter">
      <div className="lc-line"><h3>Automaten</h3><span>{energy} energi · {coins} mynt</span></div>
      <div className="lc-shelf" role="group" aria-label="Välj mellanmål">
        {Object.entries(snacks).map(([id,s])=><button type="button" key={id} disabled={pending||!!reason}
          onClick={()=>select(id)} aria-pressed={id===(item||receipt?.item)}>
          <span aria-hidden="true">{s.icon}</span>{s.name}
        </button>)}
      </div>
      <div className="lc-order" role="status">
        {receipt&&<strong>+{receipt.energy} energi · {receipt.price?receipt.price+' mynt betalda':'Dagens gratisäpple'}</strong>}
        {apple?<button type="button" className="sc-primary" disabled={pending} onClick={()=>buy(true)}>
          {pending?'Hämtar…':'Ta dagens gratisäpple · +'+offer.apple+' energi'}</button>:
          reason==='full'?<p>Du kan handla när du har mindre än {snackTarget} energi.</p>:
          reason==='coins'?<p>Du saknar {price-coins} mynt för att fylla på.</p>:
          !reason&&<>
            <strong>+{refill} energi · {price} mynt</strong>
            <p>{item?'Efter köpet har du '+snackTarget+' energi och '+(coins-price)+' mynt.':'Välj ett mellanmål. Alla ger lika mycket energi.'}</p>
            <button type="button" className="sc-primary" disabled={pending||!item} onClick={()=>buy()}>
              {pending?'Handlar…':item?'Köp '+snacks[item].name.toLowerCase()+' för '+price+' mynt':'Välj på hyllan'}</button>
          </>}
        {nextPurchase&&<p>Nästa köp tidigast {when(nextPurchase)} svensk tid.</p>}
      </div>
    </div>
    <div className="lc-machine-side">
      <div className="hw-pair"><Buddy key={receipt?.item||'ready'} person={person||player} name={player.nickname}
        still={window.matchMedia('(prefers-reduced-motion: reduce)').matches} line={message}
        pose={receipt?snack?'cheer':'snack':'idle'}/></div>
      <p>Automaten fyller upp till {snackTarget} energi för {coinsPerEnergy} mynt per energi. Ett köp per sju dygn för hela sortimentet. Gratisäpplet är samma som på avatarkortet.</p>
    </div>
  </section>
}
