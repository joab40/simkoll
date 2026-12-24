import React,{useId,useLayoutEffect,useRef,useState} from 'react'
import { eventLabel, kmTime } from '../shared/legends-km-engine.js'
import { classes } from '../shared/legends-tour.js'
import { calendarPhase, careerRows, seasonId, seasons, seasonStats, shortDate, turnGap } from '../shared/legends-tour-season.js'
import { hundredths } from '../shared/legends-trial-analysis.js'
import { recordsFor } from '../shared/legends-trials.js'
import TrialReview from './legends-trial-review.jsx'
import TourMap from './legends-tour-map.jsx'

const badgeIcons={flag:'⚑',map:'◎',waves:'≋',bolt:'ϟ',star:'★',calendar:'▦',cup:'♛'}
const metals=['Guld','Silver','Brons']
const tones=[['#fffaaf','#ffc236','#a34a08'],['#ffffff','#c2daf0','#516681'],['#ffe1bb','#f59559','#853619']]
const ribbons=[['#0873d8','#56dafa'],['#1054af','#ffdb43'],['#c11e48','#fff4ed'],['#39147e','#fbd575']]
const headings={medals:'Mitt prisskåp',career:'Min tävlingskarriär',goals:'Mina säsongsmål'}
const poolName=row=>eventLabel(row.award)+' · '+row.meet.pool+' m-bassäng'

function Medal({place,level}){
  const id=useId(),fill='url(#'+id+')'
  const [light,mid,dark]=tones[place-1],[base,stripe]=ribbons[level-1]
  return <svg viewBox="0 0 100 120" className="tc-medal" role="img" aria-label={metals[place-1]+' · '+classes[level-1]}>
    <defs><linearGradient id={id} x1="0" x2=".64" y2="1">
      {[mid,light,mid,dark,mid,light,mid].map((c,i)=><stop key={i} stopColor={c} offset={[0,.22,.38,.54,.66,.85,1][i]}/>)}
    </linearGradient></defs>
    {[1,-1].map(s=><g key={s} transform={s===1?'':'translate(100 0) scale(-1 1)'}>
      <path d="M9 2H36L61 42H32Z" fill={base} stroke="#001934" strokeWidth="2"/>
      <path d="M15 2L38 42M29 2L55 42" stroke={stripe} strokeWidth="4"/>
    </g>)}
    <rect x="34" y="29" width="32" height="14" rx="4" fill="none" stroke={mid} strokeWidth="5"/>
    <circle cx="50" cy="76" r="41" fill={fill} stroke={dark} strokeWidth="2"/>
    <circle cx="50" cy="76" r="36" fill={level===3?'#143058':dark} stroke={light} strokeWidth="1.6"/>
    <circle cx="50" cy="76" r="32" fill={level===3?'#0c2249':mid} stroke={mid} strokeDasharray="1 3" strokeWidth="3"/>
    {level===4&&<path d="M50 46L74 57L71 84L50 102L29 84L26 57Z" stroke={light} strokeWidth="2.5" fill="#34185c"/>}
    <g fill={level>=3?fill:dark}>
      {[-1,1].map(s=><path key={s} transform={'translate(50 76) scale('+s+' 1)'} d="M-10 23Q-23 23 -25 12L-17 18Q-28 10 -28 0L-21 8Q-28 -5 -21 -13L-18 1L-14 -6Q-18 7 -14 15L-11 10Z"/>)}
      <text x="50" y="86" textAnchor="middle" fontWeight="950" fontSize="31">{place}</text>
      <path d="M50 49L52 54H58L53 57L55 62L50 59L45 62L47 57L42 54H48Z"/>
    </g>
    <path d="M17 62Q29 36 59 40" fill="none" stroke="white" opacity=".8" strokeWidth="3" strokeLinecap="round"/>
  </svg>
}

function Detail({row,person,back}){
  const {award,meet,swim,date}=row
  const detail=useRef(null)
  useLayoutEffect(()=>{detail.current.scrollIntoView({block:'start'});detail.current.focus({preventScroll:true})},[])
  return <section className="tour-cabinet" ref={detail} tabIndex={-1}>
    <div><button type="button" onClick={back}>← Tillbaka</button></div>
    <div className="tc-hero tc-detail" style={{'--hall':'url(/swim-tour/'+meet.venue+'.jpg)'}}>
      {award.place<=3&&<Medal place={award.place} level={meet.level}/>}
      <div><span className="pb-eyebrow">{meet.city} · {date} · {classes[meet.level-1]}</span>
        <h2>{meet.name}</h2><p>{poolName(row)}</p>
        <strong>{kmTime(award.total)} · Plats {award.place} av 4</strong>
        <p>+{award.gainz} Gainz · +{award.coins} mynt {swim?.pb?' · ★ PB vid målgång':''}</p>
      </div>
    </div>
    {swim?.times?<TrialReview row={{...swim,km:true,meetId:meet.id}} person={person} pb={null} event={award} pool={meet.pool}/>
      :<p>För det här äldre loppet finns bara resultat och tävlingsdatum. Mellantider saknas för en repris.</p>}
  </section>
}

function Goals({data,season,tour,busy,request}){
  const saved=tour.targets[season.id]
  const [number,choose]=useState(saved||Math.min(3,season.meets.length))
  const {badges,meets}=data
  return <>
    <div className="tc-block tc-target">
      <div><span className="pb-eyebrow">Mitt eget mål</span><h3>{meets>=number?'Målet nått!':meets+' av '+number+' tävlingar'}</h3>
        <progress value={meets} max={number}/></div>
      <label>Tävlingar <select value={number} onChange={e=>choose(Number(e.target.value))}>
        {season.meets.map((m,i)=><option key={m.id}>{i+1}</option>)}
      </select></label>
      <button type="button" className="sc-primary" disabled={busy||number===saved}
        onClick={()=>request({action:'trial-goal',season:season.id,target:number})}>{saved===number?'✓ Sparat':'Spara mål'}</button>
    </div>
    <h3>Säsongsmärken · {badges.filter(([, ,n,max])=>n>=max).length} / {badges.length}</h3>
    <div className="tc-badges">
      {badges.map(([title,text,n,max,icon])=><div className="tc-block" key={icon} data-done={n>=max}>
        <i aria-hidden="true">{n>=max?'✓':badgeIcons[icon]}</i>
        <div><b>{title}</b><small>{text}</small><progress value={n} max={max}/></div>
        <strong>{Math.min(n,max)}/{max}</strong>
      </div>)}
    </div>
  </>
}

function Trend({races,book}){
  const fade=useId()
  const times=races.map(r=>r.award.total)
  const best=Math.min(...times),slow=Math.max(...times)
  const pb=recordsFor(book,races[0].key).best
  const gap=times.at(-1)-times[0]
  const points=times.map((t,i)=>[64+i*306/(times.length-1||1),slow===best?46:10+72*(t-best)/(slow-best)])
  return <div className="tc-block tc-trend">
    <div><small>Säsongsbästa</small><strong>{kmTime(best)}</strong></div>
    <div><small>PB i spelet</small><strong>{kmTime(Math.min(best,pb?.total??Infinity))}</strong></div>
    {times.length>1?<><svg viewBox="0 0 380 92" role="img" aria-label="Sluttider i datumordning. Snabbare tider högre upp.">
      <defs><linearGradient id={fade} x2="0" y2="1">
        <stop stopColor="#31e2ff" stopOpacity=".36"/><stop offset="1" stopColor="#31e2ff" stopOpacity="0"/>
      </linearGradient></defs>
      <path d="M56 10H380M56 46H380M56 82H380" stroke="#28608a" strokeDasharray="4 5"/>
      <g fill="#b8d5ea" fontWeight="700" fontSize="12">
        <text y={slow===best?50:14}>{kmTime(best)}</text>
        {slow!==best&&<text y="86">{kmTime(slow)}</text>}
      </g>
      <polygon points={[[64,92],...points,[370,92]].join(' ')} fill={'url(#'+fade+')'}/>
      <polyline points={points.join(' ')} stroke="#4fe5f7" fill="none" strokeWidth="2.5" strokeLinejoin="round"/>
      {points.map(([x,y],i)=><circle cx={x} cy={y} r={times[i]===best?6:4} key={i} fill={times[i]===best?'#ffcf40':'white'}><title>{races[i].date} · {kmTime(times[i])}</title></circle>)}
    </svg>
      <small>{shortDate(races[0].date)} – {shortDate(races.at(-1).date)} · {gap===0?'Samma tid':hundredths(gap)+' s '+(gap<0?'snabbare':'långsammare')} sedan första loppet</small></>:
      <small>Simma samma gren igen på touren för att se din utveckling.</small>}
  </div>
}

function Career({rows,data,inspect,book}){
  const [key,filter]=useState('')
  const events=new Map(rows.map(row=>[row.key,poolName(row)]))
  const races=rows.filter(r=>!key||r.key===key)
  return <>
    <div className="tc-history">
      <div><select aria-label="Visa utveckling per gren" value={key} onChange={e=>filter(e.target.value)}>
        <option value="">Alla grenar · {rows.length} lopp</option>
        {[...events].map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
        {key?<Trend {...{races,book}}/>:<small>Välj en gren för att jämföra dina tider i samma bassänglängd.</small>}
        {races.slice().reverse().map(r=><button type="button" key={r.id} onClick={()=>inspect(r.id)}>
          <div><small>{shortDate(r.date)} · {r.meet.name}</small>{poolName(r)}
            {r.swim&&<small>Start {hundredths(r.swim.reactions[0])} s{turnGap(r)!=null?' · Vändning i snitt '+turnGap(r)+' ms från signalen':''}</small>}</div>
          <div>{kmTime(r.award.total)}<small>Plats {r.award.place}{r.swim?.pb?' · PB':''}</small></div>
        </button>)}</div>
      <div className="tc-block tc-map"><b>Mina resor · {data.visited.length} orter</b><TourMap visited={data.visited}/><small>{data.visited.join(' · ')}</small></div>
    </div>
  </>
}

export default function Cabinet({tab,go,book,tour,person,season,setSeason,busy,request}){
  const all=careerRows(book.ledger||{},tour.log)
  const last=all.at(-1)
  const active=seasons.find(s=>s.id===(season||(last&&seasonId(last.meet))))||
    seasons.find(s=>s.meets.some(m=>calendarPhase(m,tour.today,tour.config).canPlan))||seasons.at(-1)
  const rules=tour.config.seasons[active.id]
  const rows=all.filter(r=>seasonId(r.meet)===active.id)
  const data=seasonStats(rows,active)
  const [selected,inspect]=useState(null)
  const row=rows.find(r=>r.id===selected)
  const closed=active.meets.every(m=>calendarPhase(m,tour.today,tour.config).status==='Arkiverad')
  if(row)return <Detail row={row} person={person} back={()=>inspect(null)}/>
  return <section className="tour-cabinet">
    <div className="pb-between"><div><span className="pb-eyebrow">{closed?'Avslutad säsong':'Sverigetouren'} · {person.nickname}</span>
      <h2>{headings[tab]}</h2></div>
      <select aria-label="Säsong" value={active.id} onChange={e=>setSeason(e.target.value)}>
        {seasons.slice().reverse().map(s=><option key={s.id} value={s.id}>{tour.config.seasons[s.id].name}</option>)}
      </select></div>
    <div className="tc-hero">
      <div className="tc-podium">{[2,1,3].map(p=><div key={p}><Medal level={p===1?4:p} place={p}/>
        <strong>{data.medals[p-1]}</strong> {metals[p-1]}</div>)}</div>
      <div className="tc-facts">{[[data.meets,'Tävlingar'],[rows.length,'Lopp'],[data.pbs,'PB'],[data.visited.length,'Orter'],[data.coins,'Prismynt']].map(([n,label])=>
        <div key={label}><strong>{n}</strong><small>{label}</small></div>)}</div>
    </div>
    {rows.some(r=>!r.swim)&&<small>Äldre resultat utan mellantider räknas med, men saknar PB-markering.</small>}
    {tab==='goals'?<Goals {...{data,tour,busy,request}} key={active.id} season={active}/>:!rows.length?
      <div className="tc-block"><h3>Din säsong börjar med ett lopp</h3><p>Här sparas varje målgång i Sverigetouren.</p>
        <button type="button" onClick={()=>go('calendar')}>Öppna kalendern →</button></div>:
      tab==='career'?<Career key={active.id} {...{data,rows,inspect,book}}/>:<>
        <div className="pb-between"><h3>Mina medaljer · {rules.name}</h3><button type="button" onClick={()=>go('career')}>Alla resultat →</button></div>
        {!data.medals.some(Boolean)&&<p>Ditt första lopp är sparat. En topp tre-placering ger en medalj här.</p>}
        <div className="tc-shelves">{rows.slice().reverse().filter(r=>r.award.place<=3).map(r=>
          <button type="button" key={r.id} onClick={()=>inspect(r.id)}>
            <Medal place={r.award.place} level={r.meet.level}/>
            <div><small>{shortDate(r.date)} · {classes[r.meet.level-1]}</small>
              <b>{r.meet.name}</b><small>{eventLabel(r.award)} · {r.meet.pool} m</small>
              <strong>{kmTime(r.award.total)}{r.swim?.pb?' ★ PB':''}</strong></div>
          </button>)}</div>
      </>}
  </section>
}
