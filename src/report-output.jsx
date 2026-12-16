import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { metrics, reportTypes } from '../shared/reports.js'
import { AsyncButton } from './async-button.jsx'

const number = new Intl.NumberFormat('sv-SE',{maximumFractionDigits:1})
const format = (key,n) => n == null ? '–' : (number.format(n) + ' ' + metrics[key][1]).trim()
const dates = row => row.start + ' – ' + row.end
const short = date => Number(date.slice(8)) + '/' + Number(date.slice(5,7))
const change = (key,now,then) => {
  if (now == null || then == null) return '–'
  const diff = (now - then).toFixed(1)
  if (Number(diff) === 0) return '±0'
  return (diff > 0 ? '+' : '') + number.format(diff) + (metrics[key][1] === '%' ? ' pp' : '')
}
function reportRows({ totals:[now,then],keys }) {
  return [
    ['Nyckeltal',dates(now),...(then ? [dates(then),'Förändring'] : [])],
    ...keys.map(k=>[metrics[k][0],format(k,now.values[k]),...(then ? [format(k,then.values[k]),change(k,now.values[k],then.values[k])] : [])]),
  ]
}
function Table({rows}) {
  return <div className="report-table" tabIndex={0}><table>
    <thead><tr>{rows[0].map((cell,i)=><th key={i} scope="col">{cell}</th>)}</tr></thead>
    <tbody>{rows.slice(1).map(([label,...cells],i)=><tr key={i}><th scope="row">{label}</th>
      {cells.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody>
  </table></div>
}

async function excel(report,title,scope,note) {
  const {utils,writeFile} = await import('xlsx')
  const book = utils.book_new()
  function sheet(name,rows,widths) {
    const page = utils.aoa_to_sheet(rows)
    page['!cols'] = widths.map(wch=>({wch}))
    utils.book_append_sheet(book,page,name)
  }
  sheet('Rapport',[[title],[scope],[note],[],['Nyckeltal','Enhet',...report.totals.map(dates),'Förklaring'],
    ...report.keys.map(k => [metrics[k][0],metrics[k][1],...report.totals.map(t=>t.values[k]),metrics[k][2]])],
    [40,12,...report.totals.map(()=>27),110])
  for (const [name,data] of [['Utveckling',report.series],['Grupper',report.byGroup]]) {
    if (data?.length) sheet(name,[[name,...report.keys.map(k=>metrics[k][0]+' '+metrics[k][1])],
      ...data.map(row=>[row.name || dates(row),...report.keys.map(k=>row.values[k])])],[30,...report.keys.map(()=>28)])
  }
  writeFile(book,'Simkoll-'+report.type+'-'+report.totals[0].start+(report.board ? '-styrelse' : '')+'.xlsx')
}

function ReportChart({rows,metric}) {
  const [focus,setFocus] = useState(null)
  const compact = rows.length > 7 && !rows[0].name
  const max = Math.max(1,...rows.map(row=>row.values[metric] ?? 0))
  const show = focus==null ? null : rows[focus]
  const label = row => row.name || dates(row)
  if (!rows.some(row=>row.values[metric]!=null)) return <p>Det saknas underlag för detta nyckeltal.</p>
  return <div className="report-chart">
    <div role="status">{show ? label(show)+' · '+format(metric,show.values[metric]) : metrics[metric][2]}</div>
    <div className={'report-bars'+(compact?' compact':'')} onMouseLeave={()=>setFocus(null)}>
      {rows.map((row,i)=>{
        const value = row.values[metric]
        const caption = row.name || (row.start===row.end ? short(row.start) : short(row.start)+'–'+short(row.end))
        return <button key={i} type="button" aria-label={label(row)+' '+format(metric,value)}
          onMouseEnter={()=>setFocus(i)} onClick={()=>setFocus(i)} onFocus={()=>setFocus(i)} onBlur={()=>setFocus(null)}>
          <span style={{height:(value==null ? 0 : Math.max(1,value/max*100))+'%'}}>
            {rows.length<=7 && <b>{value==null ? '–' : number.format(value)}</b>}
          </span>
          <small>{compact ? (i%2===0 ? short(row.start) : '') : caption}</small>
        </button>
      })}
    </div>
  </div>
}

function Analysis({ask}) {
  const [question,setQuestion] = useState('')
  const [answer,setAnswer] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  async function send(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true);setError('');setAnswer('')
    try { setAnswer((await ask(question.trim() || 'Sammanfatta rapporten och föreslå vad vi ska följa upp.')).answer) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <form className="report-panel report-analysis" onSubmit={send}>
    <h2>Simkoll-assistenten</h2>
    <p>Din fråga och rapportens totalsiffror skickas till AI när du trycker på knappen. Utelämna namn och personuppgifter.</p>
    <div><input value={question} aria-label="Fråga om rapporten" maxLength={400} placeholder="Vad behöver vi följa upp?" onChange={e=>setQuestion(e.target.value)}/>
      <button className="secondary-button" disabled={busy} aria-busy={busy}>{busy ? 'Analyserar…' : question.trim() ? 'Fråga om rapporten' : 'Sammanfatta med AI'}</button>
    </div>
    {answer && <p role="status">{answer}</p>}{error && <p role="alert">{error}</p>}
  </form>
}

function Presentation({report,title,scope,close}) {
  const ref = useRef(null)
  const [page,setPage] = useState(0)
  const fullscreen = useRef(false)
  const pages = Math.ceil(report.keys.length / 4)
  useEffect(()=>{
    const dialog = ref.current
    dialog.showModal()
    return () => {
      dialog.close()
      if (fullscreen.current && document.fullscreenElement) document.exitFullscreen().catch(()=>{})
    }
  },[])
  const step = n => setPage(current=>Math.min(pages-1,Math.max(0,current+n)))
  return createPortal(<dialog className="report-deck" ref={ref} onCancel={close} aria-label="Presentationsläge" onKeyDown={e=>{
    if (e.key==='ArrowRight') step(1)
    if (e.key==='ArrowLeft') step(-1)
  }}>
    <div><div className="report-tools"><strong>SIMKOLL · {page+1} / {pages}</strong>
      {document.fullscreenEnabled && <button className="secondary-button" onClick={async ()=>{
        if (document.fullscreenElement) await document.exitFullscreen()
        else try { await document.documentElement.requestFullscreen(); fullscreen.current = true } catch {}
      }}>Helskärm</button>}
      <button type="button" className="secondary-button" onClick={close}>Stäng ×</button>
    </div>
    <h1>{title}</h1><p>{scope} · {dates(report.totals[0])}</p>
    <div className="report-slides">{report.keys.slice(page*4,page*4+4).map(k=><article key={k}>
      {metrics[k][0]}<strong>{format(k,report.totals[0].values[k])}</strong>
      {report.totals[1] && <small>{change(k,report.totals[0].values[k],report.totals[1].values[k])} mot {dates(report.totals[1])}</small>}
    </article>)}</div>
    <div className="report-tools"><button className="secondary-button" onClick={()=>step(-1)} disabled={!page}>← Föregående</button>
      <button className="primary-button" onClick={()=>step(1)} disabled={page===pages-1}>Nästa →</button></div></div>
  </dialog>,document.body)
}

export default function ReportOutput({report,scope,onEdit,ask}) {
  const {keys,totals:[now,then],board,byGroup,series} = report
  const [metric,setMetric] = useState(keys.find(k=>now.values[k]!=null) || keys[0])
  const [present,setPresent] = useState(false)
  const title = reportTypes[report.type][0] + (board ? ' · Styrelse' : '')
  const label = scope + ' · ' + report.count + ' simmare'
  const note = board ? 'Styrelseversion. Streck markerar saknade värden eller för få bidragande simmare (minst fem krävs).' :
    'Urvalet bygger på dagens aktiva, godkända simmare i valda grupper. Testprofiler ingår inte. Streck betyder att underlag saknas.'
  const grouped = byGroup?.length>0
  const chart = useRef(null)
  return <div className="report-output">
    <div className="report-tools">
      <button type="button" className="text-button" onClick={onEdit}>← Ändra urval</button>
      <AsyncButton className="secondary-button" pendingLabel="Exporterar…" onClick={()=>excel(report,title,label,note)}>Excel</AsyncButton>
      <button className="secondary-button" onClick={()=>window.print()}>Skriv ut / PDF</button>
      <button className="primary-button" onClick={()=>setPresent(true)}>Presentera</button>
    </div>
    <header className="report-cover">
      <div><img src="/favicon.svg" alt="" width="26" height="26"/> SIMKOLL · Sundsvalls Simsällskap</div>
      <h1>{title}</h1><p>{label}</p><p>{dates(now)}{then && ' jämfört med '+dates(then)}</p>
    </header>
    <div className="report-highlights">{keys.slice(0,4).map(k=>{
      const Tile = board ? 'article' : 'button'
      return <Tile key={k} {...(board ? {} : {type:'button','aria-pressed':metric===k,onClick:()=>{
        setMetric(k)
        chart.current?.scrollIntoView({block:'nearest'})
      }})}>
      <span>{metrics[k][0]}</span><strong>{format(k,now.values[k])}</strong>
      {then && <small>{change(k,now.values[k],then.values[k])} mot jämförelseperioden</small>}
    </Tile>})}</div>
    {!board && <section className="report-panel" ref={chart}>
      <div className="report-chart-title"><h2>{grouped ? 'Grupper sida vid sida' : 'Utveckling under perioden'}</h2>
        <select aria-label="Välj nyckeltal" value={metric} onChange={e=>setMetric(e.target.value)}>
          {keys.map(k=><option key={k} value={k}>{metrics[k][0]}</option>)}
        </select><strong className="report-print-metric">{metrics[metric][0]}</strong>
      </div>
      <ReportChart key={metric} rows={grouped ? byGroup : series} metric={metric}/>
      {grouped && <Table rows={[[ 'Nyckeltal',...byGroup.map(g=>g.name)],...keys.map(k=>[metrics[k][0],...byGroup.map(g=>format(k,g.values[k]))])]} />}
    </section>}
    <section className="report-panel">
      <h2>Periodens nyckeltal</h2><Table rows={reportRows(report)}/>
      <p>{note}{then && keys.some(k=>metrics[k][1]==='%') && ' pp = procentenheter.'}</p>
      {!board && <details><summary>Så räknar vi</summary>{keys.map(k=><p key={k}><strong>{metrics[k][0]}.</strong> {metrics[k][2]}</p>)}</details>}
    </section>
    {ask && <Analysis ask={ask}/>}
    {present && <Presentation report={report} title={title} scope={label} close={()=>setPresent(false)} />}
  </div>
}
