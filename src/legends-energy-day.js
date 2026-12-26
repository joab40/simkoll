import { useEffect, useRef, useState } from 'react'
import { energyDate, nextEnergyTime } from './legends-energy-clock.js'

// Only the date is checked locally. A swimmer's credit and its date are
// always determined by the server, including when a sleeping tab resumes.
export function useEnergyDay(paused){
  const [day,setDay]=useState(energyDate)
  useEffect(()=>{
    if(paused)return
    let timer
    const check=()=>{
      window.clearTimeout(timer)
      if(document.hidden)return
      const now=Date.now()
      setDay(energyDate(now))
      timer=window.setTimeout(check,Math.min(60000,nextEnergyTime(now)-now+50))
    }
    window.addEventListener('focus',check)
    window.addEventListener('pageshow',check)
    document.addEventListener('visibilitychange',check)
    check()
    return ()=>{
      window.clearTimeout(timer)
      window.removeEventListener('focus',check)
      window.removeEventListener('pageshow',check)
      document.removeEventListener('visibilitychange',check)
    }
  },[paused])
  return day
}

// The initial read belongs to the screen. Never replace a live round or
// its revision. Catch up once the result has been confirmed.
export function useNewEnergyDay(day,paused,refresh){
  const last=useRef(day)
  useEffect(()=>{
    if(paused||day===last.current)return
    last.current=day
    refresh()
  },[day,paused,refresh])
}
