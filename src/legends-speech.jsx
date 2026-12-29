import React,{useEffect,useState} from 'react'
import { energyCountdown,nextEnergyTime } from './legends-energy-clock.js'
import './legends-speech.css'

export function EnergyClock({daily,spoken=false,active=true}){
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    if(!active||!daily)return
    let timer
    function sync(){
      window.clearTimeout(timer)
      if(document.hidden)return
      const time=Date.now()
      setNow(time)
      const unit=nextEnergyTime(time)-time<=60000?1000:60000
      timer=window.setTimeout(sync,unit-time%unit+25)
    }
    sync()
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('pageshow',sync)
    window.addEventListener('focus',sync)
    return ()=>{
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange',sync)
      window.removeEventListener('pageshow',sync)
      window.removeEventListener('focus',sync)
    }
  },[active,daily])
  if(daily==null)return null
  if(spoken)return daily>0?<span className="sl-tip-refill">Jag får {daily} energi om <strong>{energyCountdown(now)}</strong>.</span>:null
  return <span className="sl-refill" title={daily?'Dagsenergi vid midnatt svensk tid':undefined}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>
    </svg>
    {daily?<span>+{daily} energi om <b>{energyCountdown(now)}</b></span>:'Dagsenergin är avstängd'}
  </span>
}

export function Speech({tips,choose,disabled,active=true,reaction}){
  const [index,setIndex]=useState(0)
  const tip=tips[index%tips.length]
  return <div className="sl-speech" role="group" aria-label="Tips från min simmare">
    {reaction&&<strong className="sl-reply" role="status">{reaction}</strong>}
    <button type="button" className="sl-tip" disabled={disabled} onClick={()=>choose(tip)}>
      <span aria-live="polite" aria-atomic="true">{tip.text}</span>
      {tip.refill>0&&<EnergyClock daily={tip.refill} spoken active={active}/>}
      <b>{tip.label} <span aria-hidden="true">→</span></b>
    </button>
    {tips.length>1&&<button type="button" className="sl-next-tip" title="Nästa tips" aria-label="Nästa tips" onClick={()=>setIndex(i=>(i+1)%tips.length)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 5v6h-6M20 11a8 8 0 1 0-1.6 6"/>
      </svg>
    </button>}
  </div>
}
