import React from 'react'
import { strokeName } from '../shared/legends-player.js'
import { savedSeconds,specialtyPercent,strokes,strokeLevel } from '../shared/legends-special.js'
import StrokeIcon from './legends-stroke-icon.jsx'
import './legends-stroke-bars.css'

export default function StrokeBars({totals,savings,favorite,bonus=0,train,disabled}){
  // Compare lifetime totals, not the progress within each current level.
  const highest=Math.max(...strokes.map(id=>totals[id]))
  const percent=specialtyPercent(favorite,bonus)
  return <section className="sl-stroke-bars" aria-label="Mina simsätt">
    <h3>Mina simsätt {favorite&&<span>★ {strokeName(favorite)}{percent>0&&' · +'+percent.toLocaleString('sv-SE')+' %'+(favorite==='medley'?' per simsätt':'')}</span>}</h3>
    <p>{savings?'Gainz och beräknad tidsvinst på 50 m i 25 m bassäng.':'Staplarna jämför dina Gainz i varje simsätt.'} Tryck på ett simsätt för att träna.</p>
    {strokes.map(id=>{
      const points=totals[id],star=favorite===id
      return <button type="button" className="sl-stroke-row" key={id} disabled={disabled}
        data-favorite={star} onClick={()=>train(id)}>
        <StrokeIcon stroke={id}/>
        <span className="sl-stroke-caption">
          <span className="sl-stroke-title">{strokeName(id)} {star&&<span aria-label="Favorit">★</span>}</span>
          <span className="sl-stroke-value">Steg {strokeLevel(points)} · {points.toLocaleString('sv-SE')} Gainz</span>
        </span>
        {savings&&<b className="sl-stroke-saved">{savings[id]>0?'−':''}{savedSeconds(savings[id])}</b>}
        <span className="sl-stroke-track" aria-hidden="true"><i style={{width:(highest?points/highest*100:0)+'%'}}/></span>
        <span className="sl-stroke-arrow" aria-hidden="true">›</span>
      </button>
    })}
    <small>Du får ett tekniksteg för varje 100 Gainz i ett simsätt.</small>
  </section>
}
