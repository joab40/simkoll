import { useEffect, useRef, useState } from 'react'
import { tourDay } from '../shared/legends-tour-season.js'

// Only the date is checked locally. A swimmer's credit and its date are
// always determined by the server, including when a sleeping tab resumes.
export function useEnergyDay(paused){
  const [day,setDay]=useState(tourDay)
  useEffect(()=>{
    if(paused)return
    const check=()=>{if(!document.hidden)setDay(tourDay())}
    const timer=window.setInterval(check,30000)
    window.addEventListener('focus',check)
    window.addEventListener('pageshow',check)
    document.addEventListener('visibilitychange',check)
    check()
    return ()=>{
      window.clearInterval(timer)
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
