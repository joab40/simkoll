import React,{useMemo} from 'react'
import { kmTime } from '../shared/legends-km-engine.js'
import { strokeName } from '../shared/legends-player.js'
import { lastSplit,resultTrack,splitRows } from './legends-arena/splits.js'
import './legends-splits.css'

const mark=(t,estimated)=>t==null?'–':(estimated?'≈':'')+kmTime(t)
const delta=n=>(n<0?'−':n>0?'+':'±')+(Math.abs(n)/100).toFixed(2).replace('.',',')

export function TrialSplits({event,pool,person,row,compare}){
  const track=useMemo(()=>resultTrack(event,pool,row,[person]),[event,pool,row,person])
  const other=useMemo(()=>compare&&splitRows(resultTrack(event,pool,compare,[person])),[event,pool,compare,person])
  return <SplitTable track={track} other={other}/>
}

function SplitInsight({rows,estimate}){
  const section=rows.at(-1).d>50?50:25
  const lap=r=>section===50?r.lap50:r.lap25
  const parts=rows.filter(r=>lap(r)!=null)
  if(parts.length<2)return null
  const fastest=parts.reduce((best,row)=>lap(row)<lap(best)?row:best)
  const diff=lap(parts.at(-1))-lap(parts[0])
  const approx=section===25&&estimate
  return <div className="sl-split-insight">
    <span>Snabbaste {section} m<strong>{mark(lap(fastest),approx)}</strong></span>
    <div><b>{fastest.d-section}–{fastest.d} m</b>
      <small>{diff===0?'Samma tid på första och sista delen':
        <>Sista {section} m var {approx?'≈':''}{(Math.abs(diff)/100).toFixed(2).replace('.',',')} s {diff<0?'snabbare':'långsammare'} än första.</>}</small>
    </div>
  </div>
}

export function SplitTable({track,other}){
  const rows=splitRows(track)
  const {p}=track
  const show25=rows[0].lap25!=null,estimate=show25&&p.pool===50
  const show50=rows.some(r=>r.lap50!=null)
  const columns=2+show25+show50+!!other
  const medley=!p.legs&&p.strokes[0]!==p.strokes.at(-1)
  return <div className="sl-passages">
    <div tabIndex={0} role="region" aria-label="Mellantider och splittar">
      <table><thead><tr><th>Distans</th>{show25&&<th>25 m</th>}{show50&&<th>50 m</th>}
        <th>{p.legs?'Lagets tid':'Totalt'}</th>{other&&<th>Mot PB</th>}</tr></thead>
        <tbody>{rows.map(({d,leg,meters,legTime,end,total,lap25,lap50,wall},i)=>{
          const diff=other&&total-other[i].total
          return <React.Fragment key={d}>
            {leg&&rows[i-1]?.leg!==leg&&<tr className="sl-leg-title"><th colSpan={columns}>
              {leg.number} · {leg.name} · {strokeName(leg.strokes[0])}
              <small>{leg.exchange?'Växling':'Start'} {kmTime(leg.reactions[0])} s</small></th></tr>}
            <tr data-end={end}>
              <th scope="row">{d} m{medley&&<small style={{display:'block'}}>{strokeName(p.strokes[Math.ceil(d/p.pool)-1])}</small>}</th>
              {show25&&<td>{mark(lap25,estimate)}</td>}
              {show50&&<td>{mark(lap50)}</td>}
              <td><b>{mark(total,!wall)}</b></td>
              {other&&<td data-ahead={diff<0}>{(!wall?'≈':'')+delta(diff)}</td>}
            </tr>
            {leg&&end&&<tr className="sl-leg-end"><td colSpan={columns}>
              {leg.name} · {meters} m <b>{kmTime(legTime)}</b> · {d===track.distance?'Mål':'Växling'} {kmTime(total)}</td></tr>}
          </React.Fragment>
        })}</tbody>
      </table>
    </div>
    {!p.legs&&<SplitInsight rows={rows} estimate={estimate}/>}
    <small>{!p.legs&&'Start '+kmTime(p.reactions[0])+' s. '}{show25&&show50?'25 och 50 m visar tiden för varje del. ':''}
      {estimate&&'≈ Beräknad från simningen mellan väggarna.'}</small>
  </div>
}

export function LiveSplit({track,time}){
  const rows=useMemo(()=>splitRows(track),[track])
  const {p}=track
  const r=lastSplit(rows,time)
  const {leg,lap25,lap50,end}=r||{}
  return <div className="sl-live-split">
    <span><small>Bana {p.lane}</small><b>{r?r.d+' m':'Start'}</b></span>
    {rows[0].lap25!=null&&<span><small>25 m</small>{mark(lap25,p.pool===50)}</span>}
    {rows.at(-1).lap50!=null&&<span><small>50 m</small>{mark(lap50)}</span>}
    {p.legs&&<span><small>{leg?.name||'Sträcka'}</small>{mark(r?.legTime,r&&!r.wall)}</span>}
    <span><small>{p.legs&&end&&r.d!==track.distance?'Växling':p.legs?'Lagets tid':'Totalt'}</small><b>{mark(r?.total,r&&!r.wall)}</b></span>
  </div>
}
