import GymTotal from './legends-gym-total.jsx'
import { gymMetrics, repMetric, gymView, gymValue, gymNumber, gymHistoryLimit } from '../shared/legends-gym.js'
import React, { useEffect, useId, useRef, useState } from 'react'
import { practiceTrend } from '../shared/legends-monitor-practice.js'
import { drills } from '../shared/legends-academy.js'
import { strokeName } from '../shared/legends-player.js'
import { practiceStats, practiceView, practiceWindow, sprintKey, sprintStrokes } from '../shared/legends-practice.js'
import { demoTraining } from './legends-demo.js'
import './legends-practice.css'

const metrics = {
  block:{title:'Reaktionstid', action:'Kör Startjakten', hint:'Från startsignalen tills avatarens fötter lämnar pallen. Spelet räknar in både ditt tryck och avatarens frånskjut.',
    icon:'M14 2 4 14h7l-1 8 10-12h-7z'},
  reaction:{title:'Trycktid', action:'Kör Startjakten', hint:'Från startsignalen till ditt tryck i Startjakten och 15-metersjakten. Äldre försök sparade bara den här tiden.',
    icon:'M9 10V4a2 2 0 0 1 4 0v7l2-1 5 2v5l-3 5H9l-6-8a2 2 0 0 1 3-2l3 3z'},
  fifteen:{title:'15 m start', action:'Kör 15-metersjakten', hint:'Tiden från startsignalen till 15 meter i 15-metersjakten.',
    icon:'M3 19h18M4 14h7l-2 5M3 8l6-3 6 4 6 1M9 5l-1 5 5 1-3 3M18 5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0'},
  sprint:{title:'25 m', action:'Kör 25 m', hint:'3D-start och klassisk start delar tider. Varje simsätt och tempo har en egen kurva.',
    icon:'M4 21V3m0 1c6-4 9 4 16 0v10c-7 4-10-4-16 0M9 3v10m6-8v10M4 9c6-4 9 4 16 0'},
  glide:{title:'Glidlängd', action:'Kör Glidmästaren', hint:'Effektiv glidlängd i Glidmästaren. Tajmingen när du börjar simma räknas också.',
    icon:'M2 8h19m-4-4 4 4-4 4M2 16q2.5-3 5 0t5 0 5 0 5 0M2 20q2.5-3 5 0t5 0 5 0 5 0'},
}

const unit = metric => metric === 'glide' ? 'm' : 's'
export function value(metric, n, suffix = true) {
  if (n == null) return '–'
  const digits = metric === 'reaction' ? 3 : 2
  return (Math.round(n) / 10**digits).toFixed(digits).replace('.', ',') + (suffix ? ' ' + unit(metric) : '')
}
const stamp = new Intl.DateTimeFormat('sv-SE',{day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'})
const when = point => stamp.format(point[0] * 1000)
const label = (metric, stroke) => metric === 'sprint' ? '25 m ' + strokeName(stroke).toLowerCase() : metrics[metric].title

function MetricCard({metric, series, stroke, selected, choose, archived}) {
  const {latest, best, delta} = practiceStats(metric, series)
  return <button type="button" className="pr-metric" aria-pressed={selected} onClick={choose}>
    <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={metrics[metric].icon}/></svg>{label(metric,stroke)}</span>
    <strong>{value(metric,latest)}
      {delta!=null&&<small className={delta>0?'pr-gain':''} title="Jämfört med föregående försök">
        {delta===0?'=':(delta>0?'↗ ':'↘ ')+value(metric,Math.abs(delta),false)}
      </small>}
    </strong>
    <span>{best==null?(archived?'Visa äldre tider':'Inga försök än'):<><i aria-hidden="true">★</i> Bäst {value(metric,best)}</>}</span>
  </button>
}

function feedback(metric, n, {change, delta}) {
  const longer = metric === 'glide'
  const better = longer ? 'längre' : 'snabbare'
  if (n === 1) return 'Första försöket är sparat! Nästa gång kan du jämföra resultaten direkt.'
  if (change != null) {
    if (change === 0) return 'Du håller samma snitt som under de fem föregående försöken. Bra jobbat!'
    if (change > 0) return 'Dina fem senaste försök är i snitt ' + value(metric,change) + ' ' + better + ' än de fem föregående. Snyggt!'
    return 'De fem senaste försöken är i snitt ' + value(metric,-change) + (longer?' kortare':' långsammare') +
      ' än de fem föregående. Prova att fokusera på en detalj i taget.'
  }
  if (delta > 0) return 'Snyggt! Senaste försöket var ' + value(metric,delta) + ' ' + better + ' än det förra.'
  if (delta === 0) return 'Två likadana resultat i rad! Du hittade samma tajming igen.'
  return 'Varje försök räknas. Följ snittet för att se hur det går över flera försök.'
}

function coachFeedback(metric,series){
  const {change,tighter,status} = practiceTrend(metric,series)
  if(change==null)return 'Samla tio försök med samma förutsättningar för att jämföra två snitt.'
  const unit = metric==='glide' ? (change>0?'längre':'kortare') : (change>0?'snabbare':'långsammare')
  const delta = change===0 ? 'Samma snitt i båda serierna.' : value(metric,Math.abs(change))+' '+unit+' i snitt.'
  if(tighter)return delta+' De senaste fem försöken ligger tätare. Fråga vad som hjälpte simmaren att hitta jämnheten.'
  if(status==='up')return delta+' Be simmaren berätta vad som fungerade bra.'
  if(status==='review')return delta+' Fråga hur det kändes och följ upp efter nästa serie.'
  return delta+' Jämn nivå. Prata om vilken detalj simmaren vill prova härnäst.'
}

function Trend({metric, stats, n, train, series}) {
  const {average, previous, change} = stats
  const remaining = (n < 5 ? 5 : 10) - n
  return <aside className="pr-trend">
    <div className="pb-eyebrow">{train?'Din utveckling':'Tränarens underlag'}</div>
    <div className="pr-averages">
      <div>Senaste 5<strong>{value(metric,average)}</strong></div>
      <div>Föregående 5<strong>{value(metric,previous)}</strong></div>
    </div>
    <p className={change>0?'pr-gain':''}>{train?feedback(metric,n,stats):coachFeedback(metric,series)}</p>
    {remaining>0&&<div className="pr-unlock">
      <progress value={n} max={n<5?5:10} aria-label="Försök till nästa jämförelse"/>
      {remaining} försök kvar till {n<5?'första snittet':'första snittjämförelsen'}.
    </div>}
    {train?<button className="sc-primary" type="button" onClick={train}>{metrics[metric].action} →</button>:
      <div className="pr-averages"><div>Senast<strong>{value(metric,stats.latest)}</strong></div>
        <div>Träningsbästa<strong>{value(metric,stats.best)}</strong></div></div>}
  </aside>
}

// Plot only observed attempts, in order. A shorter time and a longer glide both
// move up. Use whole measurement units for the ticks, even on a flat series.
function Curve({metric, series, stats={}, gym=false}) {
  const fill = useId()
  const {recent, count, best} = series
  const [offset, select] = useState(0)
  const n = recent.length
  const points = [...recent].reverse()
  const numbers = points.map(p=>p[1])
  const low = Math.min(...numbers), high = Math.max(...numbers)
  const format=(n,suffix=true)=>gym?suffix?gymValue(metric,n):gymNumber(n):value(metric,n,suffix)
  const marked=point=>gym?point[5]:point[1]===best
  const rawStep = Math.max(1,(high-low)/4)
  const base = 10**Math.floor(Math.log10(rawStep))
  const step = [1,2,3,4,5,6,8,10].find(factor=>factor*base>=rawStep)*base
  const aligned = Math.floor(low/step)*step
  const floor = high===low ? Math.max(0,aligned-2*step):Math.max(aligned,high-4*step)
  const ticks = Array.from({length:5},(_,i)=>floor+step*i)
  if (gym||metric === 'glide') ticks.reverse()
  const y = number => 100*(number-ticks[0])/(ticks[4]-ticks[0])
  const x = i => n===1?50:i*100/(n-1)
  const path = numbers.map((number,i)=>x(i)+','+y(number)).join(' ')
  const current = recent[offset]
  const attempt = count-offset
  const source = gym?gymAttempt(current):current[2] && drills[current[2]].title
  const selected = 'Försök ' + attempt + ', ' + format(current[1]) + ', ' + when(current)
  return <>
    <div className="pr-plot">
      <div className="pr-grid" aria-hidden="true">
        {ticks.map((tick,i)=><div key={tick} style={{top:i*25+'%'}}><span>{format(tick,false)}</span></div>)}
        {stats.average!=null&&<i className="pr-mean" style={{top:y(stats.average)+'%'}}/>}
        {n>1&&<svg className="pr-line" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs><linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#31f6da" stopOpacity=".4"/><stop offset="1" stopColor="#00b8ff" stopOpacity=".025"/>
          </linearGradient></defs>
          <polygon points={'0,100 '+path+' 100,100'} fill={'url(#'+fill+')'}/>
          <polyline points={path} fill="none" stroke="#55f2ed" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
        </svg>}
        <i className="pr-cursor" style={{left:x(n-1-offset)+'%'}}/>
        {numbers.map((number,i)=><i key={i} className="pr-point" data-best={marked(points[i])} data-miss={gym&&failedGym(metric,points[i])} data-current={i===n-1-offset}
          style={{left:x(i)+'%',top:y(number)+'%'}}/>)}
        {[...new Set([0, ...(n>4?[Math.floor((n-1)/2)]:[]), n-1])].map(i=>
          <b key={i} style={{left:x(i)+'%'}}>#{count-n+i+1}</b>)}
      </div>
      {n>1&&<input type="range" min={0} max={n-1} value={n-1-offset} aria-label="Välj försök i kurvan"
        aria-valuetext={selected} onChange={e=>select(n-1-Number(e.target.value))}/>}
    </div>
    <div className="pr-current">
      <button type="button" aria-label="Föregående försök" disabled={offset===n-1} onClick={()=>select(offset+1)}>‹</button>
      <div aria-live="polite">
        <b>{offset===0?'Senast':'Försök '+attempt} · {format(current[1])}{marked(current)&&<i aria-label={gym?'Nytt PB':'Träningsbästa'}> ★</i>}</b>
        <span>{when(current)}{source&&' · '+source}</span>
      </div>
      <button type="button" aria-label="Nästa försök" disabled={!offset} onClick={()=>select(offset-1)}>›</button>
    </div>
  </>
}

function History({metric,series,heading='Alla försök i kurvan'}) {
  const {recent, best, count} = series
  return <details className="pr-history">
    <summary>{heading} <span>{recent.length} av {count}</span></summary>
    <ol reversed start={count}>
      {recent.map((point,i)=><li key={i}>
        <b>#{count-i}</b><span>{when(point)}{point[2]&&<small>{drills[point[2]].title}</small>}</span>
        <strong>{point[1]===best&&<i aria-label="Träningsbästa">★ </i>}{value(metric,point[1])}</strong>
      </li>)}
    </ol>
  </details>
}

function latestSprint(results) {
  const choices = sprintStrokes.flatMap(stroke=>[false,true].map(calm=>({stroke,calm})))
  const time = choice => results[sprintKey(choice.stroke,choice.calm)]?.recent[0]?.[0] ?? -1
  const latest = choices.sort((a,b)=>time(b)-time(a))[0]
  return time(latest)>=0 ? latest : {stroke:'freestyle',calm:false}
}

export function Dashboard({results, initial, train}) {
  const [sprint,setSprint] = useState(()=>initial?.metric==='sprint'?initial:latestSprint(results))
  const {stroke,calm} = sprint
  const keyFor = id => id==='sprint'?sprintKey(stroke,calm):id
  const [metric,choose] = useState(()=>initial?.metric || Object.keys(metrics).find(id=>results[keyFor(id)]?.recent.length) || 'block')
  const key = keyFor(metric)
  const series = results[key]
  const n = series?.recent.length || 0
  const stats = practiceStats(metric,series)
  const start = () => train(metric==='sprint'?{metric,stroke,calm}:{metric})
  return <div className="pr-dashboard">
    <div className="pr-cards" role="group" aria-label="Senaste träningsresultat">
      {Object.keys(metrics).map(id=><MetricCard key={id} metric={id} series={results[keyFor(id)]}
        stroke={stroke} archived={id==='fifteen'&&results.previousFifteen} selected={id===metric} choose={()=>choose(id)}/>)}
    </div>
    <section className="pr-board" aria-label="Utvecklingskurva">
      <div className="pr-chart">
        <div className="pr-header">
          <h3>{label(metric,stroke)} <small>({unit(metric)})</small></h3>
          {n>0&&<span>{series.count>practiceWindow?'Senaste ':''}{n} försök</span>}
        </div>
        {metric==='sprint'&&<div className="pb-settings">
          <label>Simsätt<select value={stroke} onChange={e=>setSprint({stroke:e.target.value,calm})}>
            {sprintStrokes.map(id=><option key={id} value={id}>{strokeName(id)} · {results[sprintKey(id,calm)]?.count||0} försök</option>)}
          </select></label>
          <label>Tempo<select value={String(calm)} onChange={e=>setSprint({stroke,calm:e.target.value==='true'})}>
            {[false,true].map(slow=><option key={String(slow)} value={String(slow)}>
              {slow?'Lugnare':'Normalt'} · {results[sprintKey(stroke,slow)]?.count||0}
            </option>)}
          </select></label>
        </div>}
        <p>{metrics[metric].hint}</p>
        {metric==='sprint'&&results['previous-'+key]&&<>
          <p>Nu bygger tiden på din första längd i ett 50-meterslopp. Ditt äldre bästa på {value(metric,results['previous-'+key].best)} visas separat.</p>
          <History metric={metric} series={results['previous-'+key]} heading="Äldre tider på 25 m"/>
        </>}
        {metric==='block'&&!n&&<p>Gör en ny start i Startjakten eller 15-metersjakten för att få en reaktionstid.</p>}
        {metric==='fifteen'&&results.previousFifteen&&<>
          <p>Nu ingår frånskjutet i tiden. Ditt tidigare bästa på {value(metric,results.previousFifteen.best)} finns kvar och visas separat.</p>
          {results.previousFifteen.recent.length>0&&<History metric={metric} series={results.previousFifteen} heading="Äldre tider på 15 m"/>}
        </>}
        {n>0&&<>
          <div className="pr-legend"><span>↑ {metric==='glide'?'Längre':'Snabbare'}</span>
            {series.recent.some(point=>point[1]===series.best)&&<span><i>●</i> Träningsbästa</span>}
            {n>=5&&<span className="pr-average-key">┄ Snitt, senaste 5</span>}</div>
          <Curve key={key+series.count} {...{metric,series,stats}}/>
        </>}
        {metric==='block'&&<details className="pr-start-guide">
          <summary>Riktmärken för starten i spelet</summary>
          <div><span>Vanlig start</span><strong>0,70–0,80 s</strong></div>
          <div><span>Svensk elit</span><strong>0,60–0,65 s</strong></div>
          <div><span>Snabbaste världseliten</span><strong>ca 0,55 s</strong></div>
          <p>Exempel för avatarer. Startteknik och spänst kan ge ett snabbare frånskjut i spelet.</p>
        </details>}
      </div>
      {n>0?<Trend {...{metric,stats,n,series}} train={train&&start}/>:!train?
        <aside className="pr-empty"><h3>Inga försök i kurvan ännu</h3>
          <p>{series?.best!=null?'Ett äldre träningsbästa finns sparat. ':''}Kurvan börjar vid det första registrerade försöket.</p></aside>:<aside className="pr-empty">
        <div className="pb-eyebrow">Ditt första försök</div>
        <h3>Starta din kurva</h3>
        <p>{series?.best!=null?'Ditt tidigare bästa finns kvar. ':''}Slutför övningen så visas ditt resultat här. Varje försök räknas, även i fritt spel.</p>
        <button type="button" className="sc-primary" onClick={start}>{metrics[metric].action} →</button>
      </aside>}
    </section>
    {n>0&&<History key={key} {...{series,metric}}/>}
    <p className="pr-note">{n>0&&<>Tryck på en punkt för att se försöket. Kurvan visar upp till {practiceWindow} försök och pilarna jämför med förra gången. </>}
      {train?'Spelträningen påverkar varken Mina PB eller dina verkliga simtider.':'Kurvan visar spelträning. Testlopp och verkliga simtider hålls separat.'}</p>
  </div>
}

const failedGym=(metric,p)=>p[4]&&(repMetric(metric)?!p[1]:p[2]!==3)
const gymAttempt=p=>(p[4]?'PB-försök':'Träning')+' · '+p[2]+'/'+p[3]+' godkända'
function GymDashboard({results,initial,train}){
  const [metric,select]=useState(()=>initial?.gym||Object.keys(gymMetrics).sort((a,b)=>
    (results[b]?.recent[0]?.[0]||0)-(results[a]?.recent[0]?.[0]||0))[0])
  const series=results[metric]||{recent:[],count:0,best:0}
  const {recent,best,at,count}=series
  const reps=repMetric(metric)
  const records=recent.filter(p=>p[5])
  const progress=records.length>1?records[0][1]-records.at(-1)[1]:0
  return <div className="pr-dashboard">
    <GymTotal bests={Object.fromEntries(Object.entries(results).map(([id,row])=>[id,{value:row.best}]))}/>
    <div className="pr-cards pr-gym" role="group" aria-label="Mina gymrekord">
      {Object.entries(gymMetrics).map(([id,title])=>{
        const {best,count}=results[id]||{}
        return <button type="button" className="pr-metric" key={id} aria-pressed={metric===id} onClick={()=>select(id)}>
          <span><i>★</i>{title}</span>
          <strong>{best?gymValue(id,best):'–'}</strong>
          <span>{count===1?'1 serie':count?count+' serier':'Inga serier än'}</span>
        </button>
      })}
    </div>
    <section className="pr-board" aria-label="Gymutveckling">
      <div className="pr-chart">
        <div className="pr-header">
          <h3>{gymMetrics[metric]} <small>({reps?'i rad':metric==='weighted'?'extra kg':'kg'})</small></h3>
          {!!count&&<span>{count>recent.length?'Senaste ':''}{recent.length} {recent.length===1?'serie':'serier'}</span>}
        </div>
        <p>{reps?'Varje punkt visar din längsta svit i serien. I ett PB-försök tar serien slut vid första missen.':
          'Varje punkt visar '+(metric==='weighted'?'extravikten':'vikten på stången')+' du valde. Tre gröna repetitioner i ett PB-försök krävs för rekord.'}</p>
        {!!count&&<>
          <div className="pr-legend"><span>● Serie</span><span><i>●</i> Nytt PB</span><span className="gym-miss">◆ Missat försök</span></div>
          <Curve key={metric} gym series={series} metric={metric}/>
        </>}
      </div>
      <aside className="pr-trend">
        <div className="pb-eyebrow">{best?'Mitt personbästa':'Mitt första PB'}</div>
        {best?<div><h3><i>★</i> {gymValue(metric,best)}{!reps&&' × 3'}</h3>
          {at&&<small>{stamp.format(at)}</small>}</div>:<p>Välj PB-försök i gymmet. Det kostar ingen energi.</p>}
        {progress>0&&<p className="pr-gain">+{gymNumber(progress)} {reps?'reps':'kg'} sedan första rekordet i kurvan.</p>}
        {!!count&&<div className="pr-averages"><div>Träningsserier<strong>{recent.filter(p=>!p[4]).length}</strong></div>
          <div>PB-försök<strong>{recent.filter(p=>p[4]).length}</strong></div></div>}
        <button className="sc-primary" type="button" onClick={()=>train({gym:metric})}>Träna {gymMetrics[metric].toLowerCase()} →</button>
      </aside>
    </section>
    {!!count&&<details className="pr-history" key={metric}>
      <summary>Alla serier i kurvan <span>{recent.length} av {count}</span></summary>
      <ol reversed start={count}>
        {recent.map((p,i)=><li key={i}>
          <b>#{count-i}</b><span>{when(p)}<small>{gymAttempt(p)}</small></span>
          <strong className={failedGym(metric,p)?'gym-miss':''}>{p[5]&&<i>★ </i>}{gymValue(metric,p[1])}</strong>
        </li>)}
      </ol>
    </details>}
    <p className="pr-note">Bara du ser dina gymkurvor. De visar de senaste {gymHistoryLimit} serierna per gren. Alla vikter gäller din avatar.</p>
  </div>
}

export default function PracticeResults({save,demoKey,demoMemory,onRevoked,initial,train,gym=false}) {
  const [results,setResults] = useState(null)
  const [error,setError] = useState('')
  const [retry,refresh] = useState(0)
  const request = useRef(save)
  request.current = save
  useEffect(()=>{
    let active = true
    async function open() {
      setError('')
      try {
        const key=gym?'gym':'practice'
        const view=gym?gymView:practiceView
        const data = request.current ? (await request.current({action:'practice-open',...(gym&&{gym:true})}))?.[key] :
          view(demoTraining(demoKey&&demoKey+'-training',demoMemory).state)
        if (!data || typeof data!=='object') throw new Error('Dina träningsresultat kunde inte läsas.')
        if (active) setResults(data)
      } catch (e) {
        if (!active) return
        if (e.status===403) onRevoked?.()
        setError(e.message||'Kunde inte hämta dina träningsresultat.')
      }
    }
    open()
    return ()=>{active=false}
  },[retry,demoKey,demoMemory,gym])
  if (error) return <div className="sc-error" role="alert">{error}
    <button type="button" onClick={()=>refresh(retry+1)}>Försök igen</button></div>
  const Board=gym?GymDashboard:Dashboard
  return results?<Board {...{results,initial,train}}/>:<p role="status">Hämtar dina träningsresultat…</p>
}
