import React, { useEffect, useMemo, useRef, useState } from 'react'
import { specialRules } from '../shared/legends-special.js'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { homeBalances } from '../shared/legends-training.js'
import { useLevelRules,usePublished } from './legends-studio-context.js'
import { careerProgress } from './legends-graphics/development.js'
import { demoDevelopment, openDemoTraining, readDemoTraining } from './legends-demo.js'
import { useEnergyDay } from './legends-energy-day.js'

const origin=careerProgress()

// A read is independent of wardrobe saves, in-flight rounds and coin purchases.
// Discard stale reads on leave or reset. Refresh when returning from training.
export function useCareerProgress({screen,player,recordId,demo,demoKey,demoMemory,save,onRevoked,inRace}){
  const [history,setHistory]=useState(null)
  const [error,setError]=useState('')
  const [request,reload]=useState(0)
  const [loading,setLoading]=useState(false)
  const refreshed=useRef(0)
  const preference='simkoll-legends-fixed-'+recordId
  const [show,setShow]=useState(()=>{
    try{return localStorage.getItem(preference)!=='1'}catch{return true}
  })
  const gameId=player?.gameId
  const day=useEnergyDay(inRace)
  const visible=screen==='welcome'||screen==='home'||screen==='progress'||screen==='goals'||screen==='start'||screen==='relay'||screen==='trial'||screen==='tour'||screen==='records'
  // A shortcut can open a training game before home has loaded. Let the
  // centre settle the wallet there, and only read the missing career data.
  const needSkills=(screen==='special'||screen==='center'||screen==='academy'||screen==='replay')&&!history
  // Parent renders can recreate both callbacks without changing the account.
  const api=useRef()
  useEffect(()=>{api.current={save,onRevoked}},[save,onRevoked])
  useEffect(()=>{
    if(demo || (!visible&&!needSkills))return
    let current=true
    setLoading(true)
    setError('')
    const fresh=request!==refreshed.current
    refreshed.current=request
    api.current.save({action:'development',gameId,home:visible},{fresh}).then(data=>{
      if(!current)return
      if(!data.development?.now)throw new Error()
      setHistory(data.development)
    }).catch(e=>{
      if(!current)return
      if(e.status===403 || e.status===409)setHistory(null)
      if(e.status===403)api.current.onRevoked?.()
      setError(e.status===409?'Spelet har ändrats. Öppna Swim Legends igen.':'Kunde inte hämta din utveckling.')
    }).finally(()=>{if(current)setLoading(false)})
    return ()=>{current=false}
  },[visible,needSkills,request,gameId,demo,recordId,day])
  const rules=usePublished('energy')?.value||defaultEnergyRules
  const published=useLevelRules()
  const levels=history?.levels||published
  const publishedCurve=specialRules(usePublished('special')?.value).curve
  const strokeCurve=history?.strokeCurve||publishedCurve
  const local=demo&&!!player&&visible
  useEffect(()=>{
    if(local)openDemoTraining(demoKey&&demoKey+'-training',demoMemory,rules,levels)
  },[local,demoKey,demoMemory,rules,levels,day])
  const data=useMemo(()=>demo
    ? demoDevelopment(player?.gainz,demoMemory?.current?.state??readDemoTraining(demoKey && demoKey+'-training')?.state,rules,levels)
    : history,[demo,demoKey,demoMemory,player,history,rules,levels,day])
  const now=useMemo(()=>data?careerProgress(data.now,{levels,strokeCurve}):null,[data,levels,strokeCurve])
  function played(center){
    // TrainingCenter returns confirmed lifetime totals after a round. Use
    // them immediately when the player opens the editor from the shop.
    if(!demo)setHistory(prev=>prev && {...prev,hunt:center.hunt??prev.hunt,raceWeek:center.raceWeek||prev.raceWeek,specialPrices:center.specialPrices||prev.specialPrices,strokeCurve:center.specialPrices?.curve||prev.strokeCurve,
      balances:homeBalances(center),now:{...prev.now,played:center.gainz,raceXp:center.raceXp,raceGainz:center.raceGainz,
        special:center.special,techniquePasses:center.techniquePasses,strokeGoals:center.strokeGoals,gearBonus:center.gearBonus,poolKickGainz:center.poolKickGainz,
        ambition:center.ambition,strokeRemainders:center.strokeRemainders}})
  }
  function toggle(){
    try{localStorage.setItem(preference,show?'1':'0')}catch{ /* Session only. */ }
    setShow(!show)
  }
  const daily=!data?.energyUnavailable&&data?.balances?.energyDay?(data.dailyRate??rules.daily):null
  return {data,day,daily,now,levels,show,toggle,error,loading,played,display:show && now?now:origin,refresh:()=>reload(n=>n+1)}
}

export function Crest({level}){
  return <span className="lp-crest" aria-hidden="true"><b>{level}</b></span>
}
