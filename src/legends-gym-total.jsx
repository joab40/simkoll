import React from 'react'
import { gymNumber,gymMetrics } from '../shared/legends-gym.js'
import { totalLifts,gymTotal } from '../shared/legends-strength.js'
import './legends-gym-total.css'

export default function GymTotal({bests}){
  const {count,kg,values}=gymTotal(bests)
  return <section className="gym-total" aria-label="Gymtotalen">
    <div><small>Gymtotalen · {count} av 3 PB</small>
      <strong>{kg?'★ '+gymNumber(kg)+' kg':count?'Fortsätt samla PB':'Sätt ditt första PB'}</strong></div>
    <div>{totalLifts.map((key,i)=><div key={key} data-ready={!!values[i]}>
      <span>{gymMetrics[key]}</span><b>{values[i]?gymNumber(values[i])+' kg':'–'}</b>
    </div>)}</div>
    <p>Dina PB i de tre lyften räknas ihop. Varje PB kräver 3 godkända reps.</p>
  </section>
}
