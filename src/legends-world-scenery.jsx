import React, { useId } from 'react'
import { mapHeight,mapWidth } from './legends-world.js'

// Light sources are registered to the lamps, windows and water in the aerial view.
const lamps=[
  [411,593],[540,615],[583,616],[727,616],[871,606],[1015,599],[1179,593],[1351,588],
  [1435,673],[1447,728],[153,274],[106,171],[46,440],[193,191],[303,475],
  [371,82],[606,101],[795,113],[933,111],[1100,100],[1362,146],[1587,144],
  [462,253],[577,250],[808,264],[1024,325],[1164,330],[1313,340],[1526,323],
]
const windows=[
  'M988 505L1132 512V557L988 551Z','M1187 561L1287 566V601L1187 598Z',
  'M901 551L973 554V584L901 582Z','M847 558L877 559V581L847 579Z',
  'M1425 328L1510 271V294L1425 353Z','M897 258L966 260V294L897 291Z',
]
const water='M506 276L792 293L767 388L482 367ZM530 393L718 406L707 449L512 436Z'
const glints=Array.from({length:44},(_,i)=>({
  x:367+(i*137)%996,y:703+Math.sin(i*1.6)*28+18*Math.cos(i*3.1),
}))
const lanes=[[520,284,261,17],[500,338,267,19],[510,314,260,21],[490,358,265,14]]

export default function Scenery(){
  const id=useId()
  const paint=name=>'url(#'+id+name+')'
  return <svg className="hw-weather" viewBox={'0 0 '+mapWidth+' '+mapHeight} aria-hidden="true">
    <defs>
      <radialGradient id={id+'lamp'}>
        <stop stopColor="#fffeda"/><stop offset=".09" stopColor="#ffdc74" stopOpacity=".93"/>
        <stop offset=".38" stopColor="#ffad38" stopOpacity=".4"/><stop offset="1" stopColor="#ff9526" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+'glow'}>
        <stop stopColor="#ffc152" stopOpacity=".71"/><stop offset="1" stopColor="#ff790c" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+'teal'}>
        <stop stopColor="#62ffff" stopOpacity=".8"/><stop offset="1" stopColor="#13eafa" stopOpacity="0"/>
      </radialGradient>
      <pattern id={id+'glass'} width="24" height="19" patternUnits="userSpaceOnUse" patternTransform="rotate(2)">
        <rect width="22" height="17" rx="1" fill="#ffb02b"/><rect width="22" height="11" fill="#ffda79"/>
      </pattern>
    </defs>
    <g className="hw-night">
      <g fill={paint('glow')}>
        <ellipse cx="1061" cy="537" rx="172" ry="99"/>
        <ellipse cx="1242" cy="582" rx="110" ry="87"/>
        <ellipse cx="909" cy="569" rx="107" ry="80"/>
        <ellipse cx="1470" cy="311" rx="94" ry="78"/>
        <ellipse cx="933" cy="275" rx="90" ry="54"/>
        <ellipse cx="1204" cy="334" rx="310" ry="71" transform="rotate(4 1204 334)"/>
      </g>
      <g fill={paint('glass')} opacity=".9">
        {windows.map(d=><path key={d} d={d}/>)}
        {Array.from({length:6},(_,i)=><path key={i} transform={'translate('+i*61+' '+i*4.5+')'} d="M1034 297l43 3 -3 12 -43 -3Z"/>)}
      </g>
      <g fill={paint('teal')}>
        <ellipse cx="635" cy="339" rx="230" ry="119"/>
        <ellipse cx="617" cy="418" rx="146" ry="64"/>
        <ellipse cx="598" cy="496" rx="68" ry="39"/>
      </g>
      <path d={water} stroke="#61f7ff" strokeWidth="4" fill="#00ceff" fillOpacity=".27"/>
      {Array.from({length:7},(_,i)=><path key={i} d="M502 287l282 18" transform={'translate('+(-3*i)+' '+11*i+')'} stroke="#a7ffff" strokeWidth="2" strokeDasharray="9 3" opacity=".52"/>)}
      <path d="M474 370L775 394M507 437L711 453" stroke="#d3fffe" strokeDasharray="5 23" strokeWidth="4"/>
      {lamps.map(([x,y])=><g key={x} transform={'translate('+x+' '+y+')'}>
        <ellipse cy="28" rx="28" ry="11" fill={paint('glow')}/>
        <circle r="26" fill={paint('lamp')}/><circle r="2.6" fill="#fffddd"/>
      </g>)}
      {[540,727,871,1015,1179,1351].map((x,i)=><g key={x} transform={'translate('+x+' '+(697-i*6)+')'}>
        <ellipse rx="11" ry="50" fill={paint('glow')} opacity=".66"/>
        <path className="hw-glint" d="M-5 -14h9m-6 7h8m-10 5h6m-5 8h10m-8 9h5m-8 10h10" stroke="#ffdf73" strokeWidth="2"/>
      </g>)}
    </g>
    <g fill="none" strokeLinecap="round">
      {glints.map(({x,y},i)=><path key={i} className="hw-glint" style={{animationDelay:-i*.47+'s'}}
        d={'M'+x+' '+y+'h'+(3+i%11)} stroke="white" strokeWidth={i%3+1}/>)}
      <g stroke="white" strokeWidth="3" opacity=".8">
        <path className="hw-fountain" d="M599 498q-4-55-15 0m18 0q1-46 12 0m-16-3v-34m-6 35q-8-24-16 0"/>
        <ellipse cx="598" cy="495" rx="25" ry="10" className="hw-wave"/>
      </g>
      {lanes.map(([x,y,w,duration],i)=><g key={x} transform={'translate('+x+' '+y+') rotate(4)'}>
        <g className="hw-swimmer" style={{'--lane':w+'px',animationDuration:duration+'s',animationDelay:-i*5.7+'s'}}>
          <ellipse rx="12" ry="3" stroke="#fff" strokeWidth="2" opacity=".7"/>
          <path d="M-5 0H5" stroke="#073264" strokeWidth="4"/>
          <circle cx="4" r="3" fill={i%2?'#ff602b':'#fcff68'}/>
        </g>
      </g>)}
    </g>
  </svg>
}
