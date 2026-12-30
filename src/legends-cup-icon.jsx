import React from 'react'

export function Cup(){
  return <svg className="km-cup" viewBox="0 0 100 104" aria-hidden="true">
    <defs>
      <linearGradient id="kmGold">
        <stop stopColor="#e28019"/><stop offset=".18" stopColor="#fff491"/><stop offset=".42" stopColor="#ffdc51"/>
        <stop offset=".74" stopColor="#ee9220"/><stop offset="1" stopColor="#ffde47"/>
      </linearGradient>
    </defs>
    <g stroke="#642f0a" strokeWidth="2.5" strokeLinejoin="round" fill="url(#kmGold)">
      <path d="M22 18H4Q2 53 34 56L30 47Q14 44 13 26H24M78 18H96Q98 53 66 56L70 47Q86 44 87 26H76"/>
      <path d="M45 51H55Q54 72 65 76V81H35V76Q46 72 45 51"/>
      <path d="M20 11H80L76 39Q72 57 50 62Q28 57 24 39Z"/>
      <rect x="17" y="6" width="66" height="9" rx="4"/>
      <path d="M27 81H73L80 96H20Z" fill="#13325a" stroke="#051d3c"/>
      <rect x="34" y="84" width="32" height="9" rx="2"/><rect x="17" y="95" width="66" height="6" rx="2"/>
    </g>
    <path d="M27 18L31 38L38 44L33 18Z" fill="#fffcca"/>
    <path d="M50 20L55 30L66 32L58 40L60 51L50 45L40 51L42 40L34 32L45 30Z" fill="#75360d"/>
    <path d="M50 22L55 31L65 32L57 38L59 48L50 43L41 48L43 38L35 32L45 31Z" fill="#fff285"/>
    <path d="M24 0L26 9L35 11L26 13L24 22L22 13L13 11L22 9Z" fill="white"/>
  </svg>
}
