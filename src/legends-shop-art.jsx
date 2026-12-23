import React, { useId } from 'react'
import { editionFor } from '../shared/legends-outfit.js'
import { Cap } from './legends-wardrobe.jsx'

// Small vector illustrations double as inventory icons and full-size previews.
function GearArt({item}){
  const key=useId().replace(/:/g,'')
  if(item.icon==='cap')return <Cap id={editionFor(item)} className="gear-art gear-cap"/>
  const paint='url(#'+key+'paint)',metal='url(#'+key+'metal)',lens='url(#'+key+'lens)'
  const color=item.color, night='#122747', ink='#020d25', white='#f4fdff'
  const tint=[['#052369','#39deff','#2068ef'],['#053861','#4effcf','#0ba8cc'],['#b11649','#fff647','#ff7015'],['#3c128d','#ff8bef','#a53bff'],['#950832','#ffcb5c','#fc124b']][item.tier||0]
  const mirror=draw=>[0,1].map(i=><g key={i} transform={i?'translate(160) scale(-1 1)':undefined}>{draw(i)}</g>)
  function shape(){
    switch(item.icon){
      case 'dryland':return <>
        {[[10,2],[-5,7],[1,-1]].map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
          <path d="M39 80C-19 -17 168 -8 112 77C81 117 21 80 37 39C53 -1 154 16 127 72" fill="none" strokeWidth="7"/>
          <path d="M39 80C-19 -17 168 -8 112 77C81 117 21 80 37 39C53 -1 154 16 127 72" fill="none" stroke={i===2?color:'#6292be'} strokeWidth="3.5"/>
        </g>)}
        {[0,1].map(i=><g key={i} transform={'translate('+(i?80:60)+' '+(i?26:19)+') rotate(-30)'}>
          <path d="M-5 0H5V12H-5Z" fill={metal}/>
          <rect x="-8" y="9" width="16" height="65" rx="5" fill={night}/>
          <path d="M-8 12H8V25L-8 32ZM-8 61 8 55V71H-8Z" fill={paint}/>
          <path d="M-5 38 5 33M-5 45 5 40M-5 52 5 47" stroke={color} strokeWidth="2"/>
          <path d="M-4 14V22M-4 64V68" stroke={white} strokeWidth="2"/>
        </g>)}
      </>
      case 'strength':return <g transform="rotate(-17 80 53)">
        <rect x="7" y="46" width="146" height="13" rx="4" fill={metal}/>
        {mirror(()=><>
          <rect x="18" y="26" width="18" height="54" rx="5" fill={night}/>
          <rect x="29" y="16" width="21" height="74" rx="7" fill={paint}/>
          <path d="M22 33V59M35 23V50" stroke={white} strokeWidth="3"/>
          <path d="M43 32V83M55 46V59" stroke={ink} strokeWidth="2"/>
        </>)}</g>
      case 'swim':return <g transform="rotate(-9 80 50)">
        <path d="M11 49Q80 -25 149 49L145 64Q80 2 15 64Z" fill={night}/>
        <path d="M15 44Q80 -12 145 44" fill="none" stroke={color}/>
        <path d="M14 48C31 13 120 11 146 48" fill="none" stroke="#688db7" strokeWidth="1.5"/>
        <path d="M60 69Q80 45 100 69" fill="none" stroke={ink} strokeWidth="10"/>
        <path d="M60 69Q80 45 100 69" fill="none" stroke={metal} strokeWidth="5"/>
        {mirror(()=><>
          <path d="M6 38Q17 33 53 41C91 47 66 92 37 83Q10 76 6 38Z" fill={paint}/>
          <path d="M13 46Q19 40 56 48C78 53 56 86 34 78Q20 75 13 46Z" fill={lens}/>
          <path d="M20 49Q30 46 53 51M22 56L30 70" fill="none" stroke={white} opacity=".88" strokeWidth="2"/>
          <path d="M28 47L42 49L33 75L30 73ZM45 49L50 50L39 78L36 78Z" fill={white} opacity=".41" stroke="none"/>
          <path d="M6 46L15 51L19 64L9 60Z" fill={metal} strokeWidth="2"/>
        </>)}</g>
      case 'shoes':case 'sneakers':return <g transform="rotate(-10 80 60)">
        <path d="M23 33 46 27Q56 42 68 35L83 25 101 55 138 70 142 84 120 90 18 80Z" fill={paint}/>
        <path d="M19 69 117 79 141 75 140 86 119 92 16 82Z" fill={white}/>
        <path d="M23 34 46 28 57 42 31 48ZM47 69 69 43 90 64 77 60 65 73Z" fill={night}/>
        <path d="M53 51 76 45 96 53 72 54 62 64Z" fill={white} strokeWidth="1.7"/>
        {item.icon==='shoes'&&<path d="M84 38 97 48 73 75 59 73Z" fill={metal}/>}
        <path d="M96 53 88 60M106 58 99 65M115 62 109 69" stroke={white}/>
        <path d="M19 82 66 87M84 89 119 92 138 87" strokeWidth="5"/>
      </g>
      case 'fins':return mirror(()=><g transform="rotate(13 52 54)">
        <path d="M34 34C33 0 69 0 69 31L76 93Q78 99 72 98Q50 93 24 97Q17 98 20 91Z" fill={editionFor(item)?night:white}/>
        <path d="M36 32Q49 0 65 23L61 35Q45 30 36 32Z" fill={ink} stroke="#6983a9" strokeWidth="2"/>
        <path d="M35 53 28 88M64 49 69 89M31 49L20 93M69 41L76 94" stroke={editionFor(item)?'#7790af':'#a2b9d1'}/>
        <path d="M36 44L59 42L61 49L34 51Z" fill="#ee2646" stroke="none"/>
        <path d="M26 92Q46 89 70 93" stroke={color} fill="none" strokeWidth="2"/>
      </g>)
      case 'watch':case 'band':return <g transform="rotate(17 80 53)">
        <rect x="62" y="4" width="36" height="98" rx="9" fill={paint}/>
        <path d="M77 12H83M77 94H83M77 86H83"/>
        <rect x="49" y="23" width="62" height="57" rx="16" fill={metal}/>
        <rect x="55" y="29" width="50" height="45" rx="13" fill={night}/>
        {item.icon==='watch'?<path d="M81 37V53L93 59" stroke={color} strokeWidth="5" fill="none"/>:
          <path d="M59 55H68L74 42 81 65 88 47 92 55H101" stroke={color} fill="none"/>}
      </g>
      case 'suit':return <>
        <path d="M52 10H67Q80 44 93 10H108L102 39Q118 70 115 94H88L80 67 72 94H45Q42 70 58 39Z" fill={night}/>
        {mirror(()=><path d="M52 10 57 40 48 83 63 55 74 47 61 35 60 10Z" fill={paint} strokeWidth="2"/>)}
        <path d="M72 40 79 34 88 37 77 42Z" fill={white} strokeWidth="1"/>
      </>
      case 'belt':return <g transform="rotate(-11 80 53)">
        <path d="M16 33Q79 -2 144 33V74Q80 40 16 74Z" fill={night}/>
        <path d="M16 33Q79 67 144 33V74Q80 108 16 74Z" fill={paint}/>
        <path d="M16 54Q80 84 144 54" fill="none" stroke={night} strokeWidth="13"/>
        <rect x="65" y="56" width="35" height="26" rx="5" fill={metal}/>
        <path d="M74 63H91V76H74Z" fill={night}/>
      </g>
      case 'mat':return <g transform="rotate(-10 80 53)">
        <path d="M13 68 77 22 146 48V63L75 94 13 80Z" fill={night}/>
        <path d="M13 68 77 22 146 48 74 82Z" fill={paint}/>
        <path d="M44 61 85 34M61 65 102 39M78 68 119 44" stroke={white} opacity=".6"/>
      </g>
      case 'wraps':case 'straps':case 'grips':return mirror(()=><g transform="rotate(23 48 55)">
        {item.icon==='straps'&&<path d="M35 34C18 -4 75 -4 60 40" fill="none" stroke={color} strokeWidth="8"/>}
        <rect x="29" y={item.icon==='grips'?11:28} width="38" height={item.icon==='grips'?83:60} rx="10" fill={paint}/>
        <path d="M30 46 66 36V67L30 77Z" fill={night}/>
        <path d="M37 54 58 47M37 63 58 56" stroke={color} strokeWidth="4"/>
        <path d="M36 35V41" stroke={white}/>
      </g>)
    }
  }
  return <svg className="gear-art" aria-hidden="true" viewBox="0 0 160 110">
    <defs>
      <linearGradient id={key+'paint'} x2=".42" y2="1">
        <stop stopColor={white}/><stop offset=".35" stopColor={color}/><stop offset=".7" stopColor={color}/><stop offset="1" stopColor="#164790"/>
      </linearGradient>
      <linearGradient id={key+'metal'} x2="0" y2="1">
        <stop stopColor="#83aeeb"/><stop offset=".38" stopColor="white"/><stop offset="1" stopColor="#52769d"/>
      </linearGradient>
      <linearGradient id={key+'lens'} x2="1" y2=".6">
        <stop stopColor={tint[0]}/><stop offset=".42" stopColor={tint[1]}/><stop offset=".7" stopColor={tint[2]}/><stop offset="1" stopColor={tint[0]}/>
      </linearGradient>
    </defs>
    <g stroke={ink} strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">{shape()}</g>
  </svg>
}

export default React.memo(GearArt)
