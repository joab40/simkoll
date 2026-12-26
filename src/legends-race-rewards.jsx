import React from 'react'
import { competitionRules } from '../shared/legends-competition.js'
import { usePublished } from './legends-studio-context.js'
import './legends-race-rewards.css'

export function RaceRewards({week,kind,config}){
  const published=usePublished('tour')?.value
  const rules=competitionRules(config||published)
  const reward=rules.social[kind]
  const limit=week?.limit??rules.starts
  const available=week?week.left>0:limit>0
  return <section className="sl-starts" aria-label="Veckans tävlingsstarter">
    <div>
      <strong>Gratis start{available&&reward&&<> <span>+{reward.gainz} Gainz</span> <b>+{reward.xp} XP</b></>}</strong>
      <small>{!limit?'Belöningar är avstängda. Du kan fortsätta tävla.':
        !available?'Veckans belöningar är klara. Nya starter med belöning på måndag.':
        'Touren, dueller och lagkapper delar på veckans belöningar.'}</small>
    </div>
    {!!limit&&week&&<div>
      <strong>{week.left} av {limit} kvar</strong>
      <div aria-hidden="true">{Array.from({length:limit},(_,i)=><i key={i} data-used={i<week.count}/>)}</div>
    </div>}
  </section>
}

export function legMessage(award){
  if(award.free)return 'Veckans belöningar är klara. Din tid räknas ändå!'
  return '+'+award.gainz+' Gainz · +'+award.xp+' XP'+(award.strokeBonus?' · ★ +'+award.strokeBonus+' i simsättet':'')
}
