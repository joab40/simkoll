import React, { useEffect, useState } from 'react'
import { devices, requests, views } from '../shared/legends-performance.js'
import { sendLegends } from './swim-legends.jsx'
import './legends-performance.css'

const format = ms => ms == null ? '–' : ms < 1000 ? ms+' ms' :
  (ms/1000).toLocaleString('sv-SE',{minimumFractionDigits:2,maximumFractionDigits:2})+' s'
const sum = (rows, key) => rows.reduce((total,row)=>total+row[key],0)

export function Report({rows,capped}) {
  const screens=rows.filter(row=>Object.hasOwn(views,row.key))
  const api=rows.filter(row=>Object.hasOwn(requests,row.key))
  const slowest=screens[0]
  const hits=sum(api,'hits'), calls=sum(api,'count')+sum(api,'errors')
  return <>
    {capped&&<p>Urvalet omfattar de 500 senaste rapporterna under perioden.</p>}
    {!rows.length?<p role="status">Inga mätningar för urvalet ännu. Öppna spelet som simmare, vänta cirka 15 sekunder och välj Uppdatera.</p>:<>
      <div className="slp-summary">
        <div><small>Öppna spelet · median</small><strong>{format(screens.find(r=>r.key==='play')?.median)}</strong></div>
        <div><small>Längst väntan · P90</small><strong>{format(slowest?.p90)}</strong>{slowest&&<span>{views[slowest.key]}</span>}</div>
        <div><small>Sparade anrop</small><strong>{hits}</strong><span>av {calls+hits} uppmätta hämtningar</span></div>
      </div>
      {!!screens.length&&<section>
        <h3>Väntetid för simmaren</h3>
        <p>Medianen visar den typiska tiden. P90 visar tiden som 9 av 10 öppningar klarar. Få mätningar ger ett osäkert värde.</p>
        {screens.map(row=><div className="slp-row" key={row.key}>
          <div><b>{views[row.key]}</b> <small>· {row.count} st</small></div>
          <div className="slp-track" aria-hidden="true">
            <i style={{width:row.p90*100/Math.max(1,slowest.p90)+'%'}}/>
            <i style={{width:row.median*100/Math.max(1,slowest.p90)+'%'}}/>
          </div>
          <span>Median <b>{format(row.median)}</b></span><span>P90 <b>{format(row.p90)}</b></span>
        </div>)}
        <p>Avatarkortet mäts till första ritningen, även vid förladdning. Spelstart mäts till första vyn. Träningscentret, Klubbrummet och cupen mäts tills innehållet är på plats.</p>
      </section>}
      {!!api.length&&<section>
        <h3>Hämtning av speldata</h3>
        <p>API-tiden inkluderar nätverket. Databastiden är den del då servern väntar på Supabase. Samtidiga anrop räknas en gång. Tiderna gäller lyckade hämtningar.</p>
        <div className="slp-table" tabIndex={0} role="region" aria-label="Svarstider per anrop">
          <table><thead><tr><th>Speldata</th><th>Lyckade</th><th>API median</th><th>API P90</th><th>Databas median</th><th>Återanvända</th><th>Fel</th></tr></thead>
          <tbody>{api.map(r=><tr key={r.key}><th scope="row">{requests[r.key]}</th>
            <td>{r.count}</td><td>{format(r.median)}</td><td>{format(r.p90)}</td><td>{format(r.db)}</td>
            <td>{r.hits}</td><td className={r.errors?'slp-error':''}>{r.errors}</td>
          </tr>)}</tbody></table>
        </div>
      </section>}
    </>}
  </>
}

export default function PerformanceDesk({code}) {
  const [hours,period]=useState(24)
  const [device,select]=useState('all')
  const [reload,refresh]=useState(0)
  const [report,setReport]=useState(null)
  const [error,warn]=useState('')
  useEffect(()=>{
    let current=true
    warn('');setReport(null)
    sendLegends(code,{action:'performance-report',device,hours}).then(data=>{
      if(!Array.isArray(data.rows))throw new Error('Prestandavyn är inte tillgänglig ännu.')
      if(current)setReport(data)
    }).catch(e=>{if(current)warn(e.message||'Kunde inte läsa mätningarna.')})
    return ()=>{current=false}
  },[code,device,hours,reload])
  return <section className="slp">
    <header>
      <div><small>SWIM LEGENDS · BETA</small><h2>Prestanda</h2></div>
      <label>Senaste<select value={hours} onChange={e=>period(Number(e.target.value))}>
        <option value="1">Timmen</option><option value="24">Dygnet</option><option value="168">7 dagarna</option>
      </select></label>
      <label>Enhet<select value={device} onChange={e=>select(e.target.value)}>
        <option value="all">Alla enheter</option>
        {Object.entries(devices).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>
      <button type="button" className="secondary-button" onClick={()=>refresh(n=>n+1)}>Uppdatera ↻</button>
    </header>
    {error?<p role="alert">{error}</p>:report?<Report {...report}/>:<p role="status">Hämtar mätningar…</p>}
    <footer>Mätningarna kommer från simmarvyn och sammanställs utan namn eller profil-ID. Enhetstyp uppskattas utifrån hur skärmen styrs.</footer>
  </section>
}
