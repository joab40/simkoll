import React from 'react'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import { energySources } from '../shared/legends-energy.js'
import { EnergyClock } from './legends-speech.jsx'
import { deferredPanel } from './deferred-panel.jsx'
import './legends-wallet.css'

const StrokeBars=deferredPanel(()=>import('./legends-stroke-bars.jsx'),'Hämtar simsätt…')
const items={
  energy:{label:'Energi',link:'Öva gratis utan Gainz',screen:'special',
    icon:<path fill="currentColor" d="M14 1 3 14h7l-1 9 12-14h-8z"/>},
  coins:{label:'Mynt',link:'Till simbutiken',screen:'shop',
    icon:<><circle cx="12" cy="12" r="10" fill="currentColor"/><path fill="none" stroke="#96530a" strokeWidth="2" d="M6 11c4-5 8 3 12-2M6 15c4-5 8 3 12-2"/></>},
  gainz:{label:'Gainz',link:'Min utveckling',screen:'progress',
    icon:<path fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" d="m2 18 7-7 4 4 8-10m-8 0h8v8"/>},
}
const number=value=>value==null?'–':value.toLocaleString('sv-SE')

export function Wallet({card,show}){
  return <div className="sl-profile-wallet" role="group" aria-label="Mina saldon">
    {Object.entries(items).map(([id,{label,icon}])=>
      <button key={id} type="button" aria-haspopup="dialog" onClick={()=>show(id)}>
        <span><svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>{label}
          <svg className="sl-info-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx="10" cy="10" r="8"/><path strokeLinecap="round" d="M10 9v5M10 5.8v.3"/>
          </svg>
        </span>
        <strong>{number(card[id])}</strong>
      </button>)}
  </div>
}

function EnergyInfo({daily,week}){
  const bonuses=week?.bonuses
  return <>
    <div className="sl-wallet-highlight">
      {daily==null?<strong>Påfyllningen kan inte visas just nu.</strong>:<EnergyClock daily={daily}/>}
      {daily>0&&<p>Du får energi vid midnatt svensk tid, även när du inte spelar.</p>}
    </div>
    <p>Tryck på Feed på avatarkortet för ett gratis mellanmål. Det ger 5 energi en gång per dag och fylls på vid svensk midnatt.</p>
    <p>Slut på energi? Du kan fortfarande tävla, utmana en kompis och simma lagkapp. Veckans första starter ger XP och Gainz.</p>
    <h3>Veckans pass {week?.earned>0&&<b>+{week.earned} energi</b>}</h3>
    <p>{week?.rest?'Det är vilovecka. Du behåller din sparade energi.':
      week?.hasGoals===false?'Sätt ett veckomål i Simkoll och registrera dina pass för att få energi.':
      'Registrera dina pass i Simkoll. Dina veckomål kan tillsammans ge upp till 100 energi per vecka.'}</p>
    {bonuses?.length>0&&<>
      <h3>Veckobonusar</h3>
      <p>Du kan få varje bonus en gång i veckan. En ny vecka börjar på måndag.</p>
      <ul>{bonuses.map(({id,amount,earned})=>
        <li key={id} data-earned={earned}>
          <span>{energySources[id].hint}</span>
          <b>{earned&&<span>✓ Klar </span>}+{amount}</b>
        </li>)}
      </ul>
    </>}
  </>
}

export function WalletDetails({detail,card,close,choose,disabled}){
  const {label,icon,link,screen}=items[detail]
  return createPortal(<ChatReadDialog className={'sl-wallet-dialog sl-wallet-'+detail} eyebrow="Swim Legends"
    title={<><svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>{label} <span>{number(card[detail])}</span></>}
    closeLabel={'Stäng information om '+label} onClose={close}>
    {detail==='energy'?<EnergyInfo daily={card.dailyRate} week={card.weekEnergy}/>:detail==='coins'?<>
      <div className="sl-wallet-highlight"><strong>1 poäng i Min nivå = 1 mynt</strong>
        <p>Du behåller dina poäng i Simkoll när du handlar.</p></div>
      <h3>Vad kan jag köpa?</h3>
      <p>Du kan köpa till exempel simglasögon, fenor och tävlingsdräkter. I simbutiken ser du priset och vad varje sak gör. När du har mindre än 5 energi kan du fylla på i Klubbrummets automat. Du kan köpa ett mellanmål var sjunde dag.</p>
      <h3>Hur får jag fler mynt?</h3>
      <p>Samla poäng i Simkoll. Du kan också få mynt när din avatar går upp i nivå eller vinner priser i tävlingar.</p>
    </>:<>
      <p>Du får Gainz för träning och för veckans första tävlingsstarter. Du kan tävla, köra dueller och simma lagkapp även vid noll energi. Gainz förbättrar dina färdigheter och XP höjer avatarens nivå.</p>
      {card.strokeGainz&&<StrokeBars totals={card.strokeGainz} savings={card.strokeSavings} favorite={card.model.favoriteStroke} bonus={card.strokeBonusPercent} disabled={disabled}
        train={stroke=>{close();choose({screen:'special',options:{stroke}})}}/>}
      <p>Bonusen för ditt specialsimsätt räknas bara i mätarna. I totalen ingår simning, gym och landträning.</p>
    </>}
    <button className="sl-wallet-link" type="button" disabled={disabled}
      onClick={()=>{close();choose({screen})}}>{link} <span aria-hidden="true">→</span></button>
  </ChatReadDialog>,document.body)
}
