import React from 'react'

// Tiny lane pictograms, viewed from the front or the side.
export default function StrokeIcon({ stroke }) {
  const water = 'M3 32q5-4 10 0t10 0 10 0 10 0 10 0'
  return <svg className="sc-stroke-icon" viewBox="0 0 56 40" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" aria-hidden="true">
    {stroke === 'medley' ? ['#85f6ff','#a6ff82','#ffc65c','#fa91ca'].map((color,i) =>
      <path key={color} d={water} transform={'translate(0 '+(i*8-24)+')'} stroke={color} />) : <>
      {stroke === 'butterfly' && <>
        <circle cx="28" cy="15" r="6" fill="currentColor" stroke="none"/>
        <path d="M3 19 11 10 21 21H35L45 10 53 19M23 23l2 3h6l2-3"/>
      </>}
      {stroke === 'breaststroke' && <>
        <circle cx="28" cy="10" r="6" fill="currentColor" stroke="none"/>
        <path d="M24 18H20L9 24l13 1m10-7h4l11 6-13 1M21 19l7 5 7-5"/>
      </>}
      {stroke === 'backstroke' && <>
        <circle cx="40" cy="19" r="6" fill="currentColor" stroke="none"/>
        <path d="M6 25h18l7-1-10-19M27 24l9 1"/>
      </>}
      {stroke === 'freestyle' && <>
        <circle cx="36" cy="17" r="6" fill="currentColor" stroke="none"/>
        <path d="M7 25l19-4-10-9L28 5M24 23l27 2"/>
      </>}
      <path d={water} stroke="#71e6ff" strokeWidth="2.6"/>
    </>}
  </svg>
}
