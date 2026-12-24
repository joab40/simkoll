import React,{useId} from 'react'

// Stylised map in game coordinates. Nearby race venues share a metro area.
const stops={
  Luleå:[177,115],Skellefteå:[168,135],Örnsköldsvik:[139,181],Sundsvall:[115,207],
  Kvissleby:[114,211],Iggesund:[107,228],Söderhamn:[106,234],Bollnäs:[96,231],
  Sandviken:[103,254],Borlänge:[84,259],Ludvika:[79,267],Filipstad:[63,275],
  Karlstad:[56,289],Grums:[50,289],Örebro:[81,287],Hallsberg:[80,294],
  Västerås:[98,282],Enköping:[105,282],Eskilstuna:[96,290],Norrtälje:[135,276],
  'Upplands Väsby':[118,284],Järfälla:[114,287],Vällingby:[115,289],Bromma:[116,290],
  Solna:[118,289],Stockholm:[121,291],Tyresö:[123,294],Södertälje:[111,296],
  Skärblacka:[92,310],Linköping:[87,315],Motala:[78,311],Karlsborg:[72,313],
  Lidköping:[52,315],Uddevalla:[35,318],Göteborg:[32,333],Mölndal:[34,335],
  Kungsbacka:[36,341],Sandared:[46,335],Borås:[49,334],Jönköping:[66,332],
  Eksjö:[78,333],Visby:[130,342],Kalmar:[97,369],Växjö:[76,362],
  Ljungby:[60,360],Markaryd:[56,372],Osby:[65,375],Karlskrona:[91,379],
  Karlshamn:[79,381],Hässleholm:[62,382],Ängelholm:[48,379],Helsingborg:[45,385],
  Kristianstad:[69,388],Eslöv:[55,392],Lomma:[49,395],Lund:[53,395],Sjöbo:[61,398],
  Arlöv:[49,397],Staffanstorp:[53,398],Malmö:[48,399],Vellinge:[49,403],
}
const outline='M131 8L143 17 157 20 164 30 180 38 178 47 191 57 193 75 202 86 198 100 207 104 198 108 191 104 188 115 178 111 176 122 165 128 174 134 165 142 164 151 151 166 142 173 142 182 131 181 126 197 115 198 121 205 113 209 115 221 108 229 111 238 107 249 115 257 121 256 124 263 134 268 141 279 133 288 125 288 133 297 120 301 104 305 111 310 98 317 103 330 96 341 101 346 97 356 99 366 93 380 78 383 73 389 75 398 62 404 46 406 46 397 42 391 43 383 40 378 49 378 46 364 37 352 32 341 29 330 21 312 19 301 27 304 31 293 29 280 38 276 38 264 50 253 43 246 49 237 42 230 46 218 40 203 44 185 40 178 50 163 66 158 63 142 77 130 74 119 83 105 93 101 89 91 103 81 104 67 114 60 108 53 116 38 119 26 128 23Z M129 338L137 330 139 337 134 350 126 358 124 348Z M106 347L109 349 103 366 98 378 99 369Z'

export default function TourMap({city,flying,visited}){
  const id=useId()
  const stop=stops[city]
  const [x,y]=stop||stops.Sundsvall
  const path='M115 207 Q'+(Math.max(x,115)+42)+' '+((207+y)/2)+' '+x+' '+y
  const away=stop&&city!=='Sundsvall'
  return <svg className="tour-map" role="img" aria-label={visited?'Besökta orter på Sverigekartan':away?'Spelresa från Sundsvall till '+city:'Sundsvall på Sverigekartan'} viewBox="0 0 226 416">
    <defs>
      <linearGradient id={id} x2="0.35" y2="1">
        <stop stopColor="#0d96ad"/><stop offset="1" stopColor="#0c4d8c"/>
      </linearGradient>
    </defs>
    <path d={outline} fill="#042144" transform="translate(-2 6)" stroke="#163f61" strokeWidth="4"/>
    <path d={outline} fill={'url(#'+id+')'} stroke="#74e6ef" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M37 298L56 297 60 311 44 310ZM69 311L73 309 67 330 64 327Z" fill="#062849"/>
    {Object.values(stops).map(([a,b],i)=><circle key={i} cx={a} cy={b} r="2" fill="#a5e5ff" opacity=".52"/>)}
    {away&&<path d={path} fill="none" stroke="#ffed87" strokeWidth="3" strokeDasharray="5 5" strokeLinecap="round"/>}
    {visited?visited.map(city=>stops[city]&&<circle key={city} cx={stops[city][0]} cy={stops[city][1]} r="6" stroke="#052345" strokeWidth="2" fill="#ffdd4a"><title>{city}</title></circle>):<circle cx="115" cy="207" r="7" stroke="#061d37" strokeWidth="3" fill="#47fff0"/>}
    {stop&&<g transform={'translate('+x+' '+y+')'}>
      <circle r="13" fill="#ffdb4c44" stroke="#ffe884" strokeWidth="2"/>
      <circle r="6" fill="#ffda3c" stroke="#fff9cd" strokeWidth="2"/>
    </g>}
    {away&&flying&&<path d="M18 0Q15 -4 5 -3L-2 -18H-6L-3 -3L-12 -2L-15 -8H-18L-16 0L-18 8H-15L-12 2L-3 3L-6 18H-2L5 3Q15 4 18 0Z" fill="white" stroke="#031e3f" strokeWidth="1.5">
      <animateMotion path={path} dur="2.4s" rotate="auto" fill="freeze"/>
    </path>}
  </svg>
}
