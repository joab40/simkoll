import React,{useId} from 'react'
import { classes } from '../shared/legends-tour.js'

const metals=['Guld','Silver','Brons']
const tones=[['#fffaaf','#ffc236','#a34a08'],['#ffffff','#c2daf0','#516681'],['#ffe1bb','#f59559','#853619']]
const ribbons=[['#0873d8','#56dafa'],['#1054af','#ffdb43'],['#c11e48','#fff4ed'],['#39147e','#fbd575']]

export default function Medal({place,level}){
  const id=useId(),fill='url(#'+id+')'
  const [light,mid,dark]=tones[place-1],[base,stripe]=ribbons[level-1]
  return <svg viewBox="0 0 100 120" className="tc-medal" role="img" aria-label={metals[place-1]+' · '+classes[level-1]}>
    <defs><linearGradient id={id} x1="0" x2=".64" y2="1">
      {[mid,light,mid,dark,mid,light,mid].map((c,i)=><stop key={i} stopColor={c} offset={[0,.22,.38,.54,.66,.85,1][i]}/>)}
    </linearGradient></defs>
    {[1,-1].map(s=><g key={s} transform={s===1?'':'translate(100 0) scale(-1 1)'}>
      <path d="M9 2H36L61 42H32Z" fill={base} stroke="#001934" strokeWidth="2"/>
      <path d="M15 2L38 42M29 2L55 42" stroke={stripe} strokeWidth="4"/>
    </g>)}
    <rect x="34" y="29" width="32" height="14" rx="4" fill="none" stroke={mid} strokeWidth="5"/>
    <circle cx="50" cy="76" r="41" fill={fill} stroke={dark} strokeWidth="2"/>
    <circle cx="50" cy="76" r="36" fill={level===3?'#143058':dark} stroke={light} strokeWidth="1.6"/>
    <circle cx="50" cy="76" r="32" fill={level===3?'#0c2249':mid} stroke={mid} strokeDasharray="1 3" strokeWidth="3"/>
    {level===4&&<path d="M50 46L74 57L71 84L50 102L29 84L26 57Z" stroke={light} strokeWidth="2.5" fill="#34185c"/>}
    <g fill={level>=3?fill:dark}>
      {[-1,1].map(s=><path key={s} transform={'translate(50 76) scale('+s+' 1)'} d="M-10 23Q-23 23 -25 12L-17 18Q-28 10 -28 0L-21 8Q-28 -5 -21 -13L-18 1L-14 -6Q-18 7 -14 15L-11 10Z"/>)}
      <text x="50" y="86" textAnchor="middle" fontWeight="950" fontSize="31">{place}</text>
      <path d="M50 49L52 54H58L53 57L55 62L50 59L45 62L47 57L42 54H48Z"/>
    </g>
    <path d="M17 62Q29 36 59 40" fill="none" stroke="white" opacity=".8" strokeWidth="3" strokeLinecap="round"/>
  </svg>
}
