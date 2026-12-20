import React from 'react'

export function ArcadeSunset() {
  return <svg className="arcade-sunset" viewBox="0 0 400 180" aria-hidden="true">
    <defs>
      <linearGradient id="arcade-sun" x2="0" y2="1">
        <stop stopColor="#ffe99c"/><stop offset="1" stopColor="#ff5c88"/>
      </linearGradient>
      <linearGradient id="arcade-sea" x2="0" y2="1">
        <stop stopColor="#21dadd"/><stop offset="1" stopColor="#14224d"/>
      </linearGradient>
    </defs>
    <circle cx="248" cy="94" r="73" fill="url(#arcade-sun)"/>
    {[77, 89, 101, 113, 125].map((y, i) => <rect key={y} x="171" y={y} width="154" height={2+i} fill="#763b85"/>)}
    <path fill="#4a4997" d="M0 126V98h48V82h26V63h16V45h26v12h17v18h22v12h18v13h19v10h24v20h85V91h18V74h15V58h20V40h27v16h19v76z"/>
    <path fill="#192752" d="M0 130V96h52V70h16V53h24v24h18v16h32v9h15v12h24v10h110v-12h14v-7h27V87h23V74h22V59h23v80z"/>
    <path fill="url(#arcade-sea)" d="M0 128h400v52H0z"/>
    <path fill="#ffbe96" d="M190 129h99v3h-99zm12 6h55v3h-55zm67 0h12v3h-12zm-42 6h44v3h-44zm-19 7h38v3h-38zm30 8h20v3h-20z"/>
    <path fill="#87ffff" d="M89 133h48v2H89zm50 11h30v3h-30zm-48 18h82v2H91zm199-12h48v2h-48zm52 9h43v3h-43zm-24-25h67v2h-67z"/>
    <g fill="#eaffcd">{[[143,28],[311,19],[38,41],[365,26],[195,54],[114,113]].map(([x,y]) =>
      <path key={x} transform={'translate('+x+' '+y+')'} d="M-1 -5h2v4h4v2H1v4h-2V1h-4v-2h4z"/>)}</g>
    <g transform="translate(217 59) rotate(-8 33 33) scale(3)" shapeRendering="crispEdges">
      <path fill="#833157" stroke="#132343" strokeWidth="2" d="M4 0h14v2h4v6h-2v2h-4v2h-2v2h-1v3h4v4H5v-4h4v-3H8v-2H6v-2H2V8H0V2h4z"/>
      <path fill="#ffb02e" d="M4 0h14v2h4v5h-2v2h-4v2h-2v2h-2v4h4v1h1v2H5v-2h1v-1h4v-4H8v-2H6V9H2V7H0V2h4z"/>
      <path fill="#98395a" d="M2 4h2v3H2zm16 0h2v3h-2z"/>
      <path fill="#ffeb6f" d="M4 1h11v7h-2v2h-3v1H7V9H6V7H4zm2 16h8v2H6z"/>
      <path fill="#fffde1" d="M4 0h14v1H4zm2 2h2v5H6zm-1 16h3v1H5z"/>
    </g>
  </svg>
}

// Original two-tone pixel emblems for each cabinet, drawn on a 16 × 16 grid.
const emblems = {
  swimgames: ['M1 7h2V5h2V3h4v2H6v2h3v2H1zM10 5h4v4h-4z','M0 11h3v-1h3v1h4v-1h3v1h3v2h-4v-1h-1v1H5v-1H4v1H0z'],
  vanda: ['M3 5h2V3h6v2h2v2h1v5h-2v2H4v-2H2V7h1z','M6 0h4v2H6zm1 6h2v4H7zm2 3h2v2H9z'],
  simpaus: ['M0 12h2v-2h2V7h2V5h2V3h6v2h-3v2H9v4h3v2h4v1H0z','M7 4h2V2h5v2h2v3h-2V5h-4v1H7zM1 5h2v2H1z'],
  aljakten: ['M1 7h2V5h2V3h5v2h2v2H9V6H6v2H4v3h6V9h3v5H3v-1H1z','M8 3h4v4H8zm5 5h2v2h-2z'],
  breakout: ['M1 2h4v3H1zm5 0h4v3H6zm5 0h4v3h-4zM1 6h4v3H1zm10 0h4v3h-4z','M6 8h3v3H6zm-3 5h9v2H3z'],
  sprint100: ['M8 1h5L9 6h5L5 16l2-7H2z','M8 1h3L7 7H4z'],
  longjump: ['M1 12h3v-2h3V8h3V6h3v4h-3v2H7v2H1z','M2 3h4v2H2zm5-2h5v2H7zm6 2h2v2h-2z'],
  hurdles100: ['M2 5h12v9h-2V8H4v6H2z','M1 4h3v3H1zm5 0h3v3H6zm5 0h4v3h-4z'],
  rally: ['M1 8h2V6h2V4h6v2h2v2h2v5H1zM5 6v2h6V6z','M2 10h3v2H2zm9 0h3v2h-3zM2 13h3v2H2zm9 0h3v2h-3z'],
  dino: ['M0 7h2v2h3v2h2V7h2V3h6v5h-4v2h2v2h-3v2H8v-1H6v2H4v-3H2v-2H0z','M10 4h2v2h-2z'],
  balance: ['M1 9h5v5H1zm9 0h5v5h-5z','M3 8h2V6h6V4H9V2h4v8h-2V8H7v3H5V9H3z'],
  bottleflip: ['M6 3h4v2h1v2h1v7h-1v1H5v-1H4V7h1V5h1z','M6 1h4v2H6zM4 8h8v4H4z'],
  snowrider: ['M1 6h11v3H1zM3 9h2v3H3zm6 0h2v3H9z','M1 12h12v-2h2V7h1v5h-2v2H1z'],
  skijump: ['M1 13h3v-2h3V9h3V7h3V5h2v4h-2v2h-3v2H7v2H1z','M3 4h4V2h3v3H8v2H5v2H2V7h1z'],
  downhill: ['M1 14h2v-3h2V8h2V5h3v3h2v3h2v3z','M7 5V1h6v3H9v1h1v3H7z'],
  bobsled: ['M1 7h11v1h2v2h2v2H2v-2H1z','M3 4h3v3H3zm5 0h3v3H8zM2 13h12v1H2z'],
  norrland: ['M5 2h6v1h2v2h1v6h-1v2h-2v1H5v-1H3v-2H2V5h1V3h2z','M5 4h4v2H6v2H4V5h1zm5 6h2v2h-2z'],
}

export function ArcadeIcon({ game }) {
  const shape = emblems[game.key]
  const color = ['mint','pink','gold','violet'][Object.keys(emblems).indexOf(game.key) % 4]
  return <span aria-hidden="true" className={'arcade-icon ' + color}>{shape
    ? <svg viewBox="0 0 16 16" shapeRendering="crispEdges" fillRule="evenodd"><path fill="currentColor" d={shape[0]}/><path fill="white" d={shape[1]}/></svg>
    : game.emoji}</span>
}
